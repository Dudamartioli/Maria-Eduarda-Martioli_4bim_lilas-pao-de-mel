const pool = require("../database");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const { enviarEmailRecibo } = require("../services/emailService");
const pendentes = new Map(), limites = new Map(), ocupados = new Set();
const falha = (res, status, mensagem) => res.status(status).json({sucesso:false,mensagem});
const digest = codigo => crypto.createHmac("sha256", process.env.JWT_SECRET).update(codigo).digest();
setInterval(() => {
    for (const [id,p] of pendentes) if (p.expira < Date.now() && !ocupados.has(id)) pendentes.delete(id);
    for (const [id,p] of limites) if (p.fim < Date.now()) limites.delete(id);
}, 60000).unref();
function permitir(chave, max) {
    let l = limites.get(chave);
    if (!l || l.fim < Date.now()) { l = {n:0,fim:Date.now()+900000}; limites.set(chave,l); }
    if (l.n >= max) return false;
    l.n++; return true;
}
async function consultar(req,res) {
    try {
        const {rows} = await pool.query("SELECT nome,email,telefone FROM usuario WHERE id_usuario=$1",[req.usuario.id_usuario]);
        if (!rows.length) return falha(res,401,"Conta não encontrada.");
        res.json({sucesso:true,usuario:rows[0]});
    } catch(e) { return falha(res,500,"Não foi possível consultar seus dados."); }
}
async function gravar(id,p) {
    const r = await pool.query("UPDATE usuario SET nome=$1,email=$2,telefone=$3 WHERE id_usuario=$4 AND email=$5 AND senha_hash=$6 RETURNING nome,email,telefone",[p.nome,p.email,p.telefone,id,p.emailAnterior,p.hashSenha]);
    return r.rows[0];
}
async function editar(req,res) {
    const id = req.usuario.id_usuario;
    if (ocupados.has(id)) return falha(res,429,"Aguarde a operação anterior.");
    if (!permitir("usuario:"+id,10) || !permitir("ip:"+req.ip,40)) return falha(res,429,"Aguarde 15 minutos para tentar novamente.");
    ocupados.add(id);
    try {
        let {nome,email,telefone,senhaAtual} = req.body || {};
        if (![nome,email,telefone,senhaAtual].every(v=>typeof v==="string")) return falha(res,400,"Preencha os dados corretamente.");
        nome=nome.trim(); email=email.trim().toLowerCase(); telefone=telefone.trim();
        if (!nome || nome.length>100 || email.length>100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || telefone.length>20 || !senhaAtual || Buffer.byteLength(senhaAtual)>72) return falha(res,400,"Confira nome, e-mail, telefone e senha.");
        const {rows} = await pool.query("SELECT email,senha_hash FROM usuario WHERE id_usuario=$1",[id]);
        const u=rows[0];
        if (!u || !u.senha_hash || !await bcrypt.compare(senhaAtual,u.senha_hash)) return falha(res,400,"Senha atual incorreta.");
        const p={nome,email,telefone:telefone||null,emailAnterior:u.email,hashSenha:u.senha_hash};
        if (email===u.email) {
            pendentes.delete(id);
            const usuario=await gravar(id,p);
            if (!usuario) return falha(res,409,"Dados alterados. Reabra o formulário.");
            return res.json({sucesso:true,usuario,mensagem:"Dados atualizados!"});
        }
        const anterior=pendentes.get(id);
        if (anterior && anterior.reenvio>Date.now()) return falha(res,429,"Aguarde 60 segundos antes de solicitar outro código.");
        if (!permitir("email:"+email,3)) return falha(res,429,"Aguarde 15 minutos antes de solicitar outro código.");
        const duplicado=await pool.query("SELECT id_usuario FROM usuario WHERE lower(email)=$1 AND id_usuario<>$2",[email,id]);
        if (duplicado.rows.length) return falha(res,400,"Este e-mail já está cadastrado.");
        const codigo=String(crypto.randomInt(1000000)).padStart(6,"0");
        await enviarEmailRecibo(email,{subject:"Lila's - Confirme seu novo e-mail",text:`Código para alterar seu e-mail: ${codigo}. Válido por 10 minutos.`,html:`<div style="background:#FFE49A;padding:24px;font-family:Arial;color:#5C3A2E"><div style="max-width:440px;margin:auto;background:#FFF3D1;border-radius:24px;overflow:hidden;text-align:center"><div style="background:#5C3A2E;color:#FFE49A;padding:24px;font-size:24px;font-weight:bold">Lila's • Pão de Mel</div><div style="padding:24px"><h2>Confirme seu novo e-mail</h2><p>Digite este código na tela Minha conta.</p><div style="background:#FFE49A;border-radius:14px;padding:18px;font-size:30px;font-weight:bold;letter-spacing:8px">${codigo}</div><p>Válido por 10 minutos. Não compartilhe o código.</p><p>Se não solicitou a alteração, ignore este e-mail.</p></div></div></div>`});
        pendentes.set(id,{...p,digest:digest(codigo),expira:Date.now()+600000,reenvio:Date.now()+60000,tentativas:0});
        return res.status(202).json({sucesso:true,confirmacao:true,email});
    } catch(e) { return falha(res,e.code==="23505"?400:500,e.code==="23505"?"Este e-mail já está cadastrado.":"Não foi possível atualizar os dados ou enviar o código."); }
    finally { ocupados.delete(id); }
}
async function confirmar(req,res) {
    const id=req.usuario.id_usuario, p=pendentes.get(id), codigo=req.body?.codigo;
    if (ocupados.has(id)) return falha(res,429,"Aguarde a operação anterior.");
    if (!p || p.expira<Date.now() || p.tentativas>=5) return falha(res,400,"Código expirado ou limite atingido. Solicite outro código.");
    if (typeof codigo!=="string" || !/^\d{6}$/.test(codigo)) return falha(res,400,"Informe os seis números.");
    p.tentativas++;
    if (!crypto.timingSafeEqual(p.digest,digest(codigo))) return falha(res,400,"Código incorreto.");
    ocupados.add(id);
    try {
        const duplicado=await pool.query("SELECT id_usuario FROM usuario WHERE lower(email)=$1 AND id_usuario<>$2",[p.email,id]);
        if (duplicado.rows.length) {pendentes.delete(id);return falha(res,400,"Este e-mail já está cadastrado.");}
        const usuario=await gravar(id,p); pendentes.delete(id);
        if (!usuario) return falha(res,409,"Dados alterados. Reabra o formulário.");
        return res.json({sucesso:true,usuario,mensagem:"Dados atualizados!"});
    } catch(e) { return falha(res,e.code==="23505"?400:500,e.code==="23505"?"Este e-mail já está cadastrado.":"Não foi possível confirmar a alteração."); }
    finally {ocupados.delete(id);}
}
module.exports={consultar,editar,confirmar};
