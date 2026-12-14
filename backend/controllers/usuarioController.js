
const pool = require("../database");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

// ==========================================
// CADASTRAR CLIENTE
// ==========================================

const crypto = require("crypto");
const { enviarEmailCadastro } = require("../services/emailService");
const pendentes = new Map();
const limites = new Map();
const validade = 10 * 60 * 1000;
const espera = 60 * 1000;
const janela = 15 * 60 * 1000;
const digest = (codigo) => crypto.createHmac("sha256", process.env.JWT_SECRET).update(codigo).digest();
const limpar = () => {
    const agora = Date.now();
    for (const [id, p] of pendentes) if (!p.ocupado && agora > p.limite) pendentes.delete(id);
    for (const [id, l] of limites) if (agora > l.fim) limites.delete(id);
};
setInterval(limpar, 60000).unref();
function permitir(chave, max) {
    let l = limites.get(chave);
    if (!l || Date.now() > l.fim) { l = { n: 0, fim: Date.now() + janela }; limites.set(chave, l); }
    if (l.n >= max) return false;
    l.n++; return true;
}
const falha = (res, status, mensagem) => res.status(status).json({ sucesso: false, mensagem });
async function emitir(p) {
    const codigo = String(crypto.randomInt(0, 1000000)).padStart(6, "0");
    await enviarEmailCadastro(p.email, codigo);
    p.hashCodigo = digest(codigo);
    p.expira = Date.now() + validade;
    p.reenvio = Date.now() + espera;
    p.tentativas = 0;
}
const cadastrar = async (req, res) => {
    try {
        limpar();
        const { nome, email, senha, telefone } = req.body || {};
        if (typeof nome !== "string" || !nome.trim() || typeof email !== "string" || typeof senha !== "string" || (telefone != null && typeof telefone !== "string")) return falha(res, 400, "Preencha os campos obrigatórios.");
        const emailUsuario = email.trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailUsuario) || emailUsuario.length > 254) return falha(res, 400, "Informe um e-mail válido.");
        if (senha.length < 6 || Buffer.byteLength(senha) > 72) return falha(res, 400, "A senha deve ter pelo menos 6 caracteres e no máximo 72 bytes.");
        if (!permitir("ip:" + req.ip, 12) || !permitir("email:" + emailUsuario, 3)) return falha(res, 429, "Muitas solicitações. Aguarde 15 minutos e tente novamente.");
        const procura = await pool.query("SELECT id_usuario FROM usuario WHERE email = $1", [emailUsuario]);
        if (procura.rows.length) return falha(res, 400, "Este e-mail já está cadastrado.");
        if (pendentes.size >= 1000) return falha(res, 503, "Muitas solicitações. Tente novamente em instantes.");
        const id = crypto.randomBytes(32).toString("hex");
        const p = { nome: nome.trim(), email: emailUsuario, telefone: telefone || null, senhaHash: await bcrypt.hash(senha, 10), limite: Date.now() + 30 * 60000, ocupado: true };
        pendentes.set(id, p);
        try { await emitir(p); } catch (erro) { pendentes.delete(id); throw erro; }
        p.ocupado = false;
        return res.status(202).json({ sucesso: true, id, email: p.email });
    } catch (erro) {
        console.error("Erro ao iniciar cadastro:", erro.message);
        return falha(res, 500, "Não foi possível enviar o código. Confira o e-mail e tente novamente.");
    }
};
const reenviarCodigo = async (req, res) => {
    limpar();
    const p = pendentes.get(req.body?.id);
    if (!p) return falha(res, 400, "Cadastro expirado. Volte e preencha seus dados novamente.");
    if (p.ocupado || Date.now() < p.reenvio) return falha(res, 429, "Aguarde um minuto antes de reenviar.");
    if (!permitir("ip:" + req.ip, 12) || !permitir("email:" + p.email, 3)) return falha(res, 429, "Muitas solicitações. Aguarde 15 minutos.");
    p.ocupado = true;
    try { await emitir(p); return res.json({ sucesso: true, mensagem: "Novo código enviado!" }); }
    catch (erro) { return falha(res, 500, "Não foi possível reenviar. Tente novamente."); }
    finally { p.ocupado = false; }
};
const confirmarCadastro = async (req, res) => {
    limpar();
    const { id, codigo } = req.body || {};
    const p = pendentes.get(id);
    if (!p) return falha(res, 400, "Cadastro expirado. Volte e preencha seus dados novamente.");
    if (p.ocupado) return falha(res, 409, "Aguarde a operação anterior.");
    if (Date.now() > p.expira || p.tentativas >= 5) return falha(res, 400, "Código expirado ou limite de tentativas atingido. Solicite outro código.");
    if (typeof codigo !== "string" || !/^\d{6}$/.test(codigo)) return falha(res, 400, "Informe os seis números do código.");
    p.tentativas++;
    if (!crypto.timingSafeEqual(digest(codigo), p.hashCodigo)) return falha(res, 400, p.tentativas >= 5 ? "Limite de tentativas atingido. Solicite outro código." : "Código incorreto. Confira o e-mail e tente novamente.");
    p.ocupado = true;
    try {
        const resultado = await pool.query(`INSERT INTO usuario (nome, email, senha_hash, telefone, tipo_usuario) VALUES ($1,$2,$3,$4,'cliente') RETURNING id_usuario, nome, email, tipo_usuario`, [p.nome,p.email,p.senhaHash,p.telefone]);
        pendentes.delete(id);
        return res.status(201).json({ sucesso: true, mensagem: "Cadastro realizado com sucesso!", usuario: resultado.rows[0] });
    } catch (erro) {
        if (erro.code === "23505") { pendentes.delete(id); return falha(res, 400, "Este e-mail já está cadastrado."); }
        console.error("Erro ao confirmar cadastro:", erro.message);
        return falha(res, 500, "Não foi possível concluir o cadastro. Tente novamente.");
    } finally { p.ocupado = false; }
};

// ==========================================
// REALIZAR LOGIN
// ==========================================

const login = async (req, res) => {

    try {

        // Recebe as credenciais
        const { email, senha } = req.body;

        // Verifica os campos
        if (typeof email !== "string" ||
            typeof senha !== "string" ||
            !email.trim()) {

            return res.status(400).json({
                sucesso: false,
                mensagem: "Informe o e-mail."
            });
        }

        // Procura o usuário no banco
        const resultado = await pool.query(
            "SELECT * FROM usuario WHERE email = $1",
            [email.trim().toLowerCase()]
        );

        // Verifica se encontrou o usuário
        if (resultado.rows.length === 0) {

            return res.status(401).json({
                sucesso: false,
                mensagem: "E-mail ou senha incorretos."
            });
        }

        // Guarda o usuário encontrado
        const usuario = resultado.rows[0];

        if (usuario.senha_hash === null) {
            return res.status(403).json({ sucesso: false, senhaNaoDefinida: true, mensagem: "Sua conta ainda não possui senha." });
        }

        // Compara a senha com o hash
        const senhaCorreta = await bcrypt.compare(
            senha,
            usuario.senha_hash
        );

        // Verifica se a senha está correta
        if (!senhaCorreta) {

            return res.status(401).json({
                sucesso: false,
                mensagem: "E-mail ou senha incorretos."
            });
        }

        // Cria o token do usuário
        const token = jwt.sign(
            {
                id_usuario: usuario.id_usuario,
                tipo_usuario: usuario.tipo_usuario
            },
            process.env.JWT_SECRET,
            { expiresIn: "2h" }
        );

        // Cria o cookie de autenticação
        res.cookie("token", token, {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: "lax",
            maxAge: 2 * 60 * 60 * 1000
        });

        // Retorna a confirmação do login
        res.json({
            sucesso: true,
            mensagem: "Login realizado com sucesso!",
            usuario: {
                id_usuario: usuario.id_usuario,
                nome: usuario.nome,
                email: usuario.email,
                tipo_usuario: usuario.tipo_usuario
            }
        });

    } catch (erro) {

        console.log("Erro no login:", erro);

        res.status(500).json({
            sucesso: false,
            mensagem: "Erro ao realizar login."
        });
    }
};


 // ==========================================
 // VERIFICAR USUÁRIO LOGADO
 // ==========================================

const verificar = async (req, res) => {

    try {

        // Recupera o ID do usuário pelo token
        const id_usuario = req.usuario.id_usuario;

        // Procura o usuário no banco de dados
        const resultado = await pool.query(
            `SELECT id_usuario, nome, email, tipo_usuario
             FROM usuario
             WHERE id_usuario = $1`,
            [id_usuario]
        );

        // Verifica se o usuário ainda existe
        if (resultado.rows.length === 0) {

            return res.status(401).json({
                sucesso: false,
                mensagem: "Usuário não encontrado."
            });
        }

        // Guarda os dados encontrados
        const usuario = resultado.rows[0];

        // Retorna os dados do usuário logado
        res.json({
            sucesso: true,
            mensagem: "Usuário autenticado.",
            usuario: usuario
        });

    } catch (erro) {

        console.log("Erro ao verificar usuário:", erro);

        res.status(500).json({
            sucesso: false,
            mensagem: "Erro ao verificar autenticação."
        });
    }
};


 // ==========================================
 // LOGOUT DO USUÁRIO
 // ==========================================

const logout = (req, res) => {

    // Apaga o cookie utilizado no login
    res.clearCookie("token", { //pede ao navegador que apague o cookie criado durante o login.
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax"
    });

    // Retorna a confirmação do logout
    res.json({
        sucesso: true,
        mensagem: "Logout realizado com sucesso!"
    });
};



// Alteração de senha autenticada: exige a senha atual.
const alterarSenha = async (req, res) => {
    try {
        const { senhaAtual, novaSenha } = req.body || {};
        if (typeof senhaAtual !== "string" || typeof novaSenha !== "string" || !senhaAtual || novaSenha.length < 6 || novaSenha.length > 72) {
            return res.status(400).json({ sucesso: false, mensagem: "Informe a senha atual e uma nova senha de 6 a 72 caracteres." });
        }
        const resultado = await pool.query("SELECT senha_hash FROM usuario WHERE id_usuario = $1", [req.usuario.id_usuario]);
        if (!resultado.rows.length) return res.status(401).json({ sucesso: false, mensagem: "Conta não encontrada." });
        if (!(await bcrypt.compare(senhaAtual, resultado.rows[0].senha_hash))) {
            return res.status(400).json({ sucesso: false, mensagem: "A senha atual está incorreta." });
        }
        if (await bcrypt.compare(novaSenha, resultado.rows[0].senha_hash)) {
            return res.status(400).json({ sucesso: false, mensagem: "A nova senha precisa ser diferente da atual." });
        }
        const hash = await bcrypt.hash(novaSenha, 10);
        await pool.query("UPDATE usuario SET senha_hash = $1 WHERE id_usuario = $2", [hash, req.usuario.id_usuario]);
        return res.json({ sucesso: true, mensagem: "Senha alterada com sucesso!" });
    } catch (erro) {
        console.error("Erro ao alterar senha:", erro);
        return res.status(500).json({ sucesso: false, mensagem: "Não foi possível alterar a senha." });
    }
};

module.exports = {
    cadastrar,
    confirmarCadastro,
    reenviarCodigo,
    login,
    verificar,
    logout,
    alterarSenha
};