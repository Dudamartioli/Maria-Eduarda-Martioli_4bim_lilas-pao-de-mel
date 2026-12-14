/* ========================================
   LILA'S PÃO DE MEL
   CADASTRO E LOGIN
   ======================================== */

// Endereço do backend
const URL_API = "http://localhost:3001";


// ========================================
// CADASTRO
// ========================================

// Procura o formulário de cadastro
const formCadastro = document.getElementById("formCadastro");

// Verifica se estamos na tela de cadastro
if (formCadastro) {
    const formConfirmacao = document.getElementById("formConfirmacao");
    const mensagem = document.getElementById("mensagem");
    const codigo = document.getElementById("codigoCadastro");
    const reenviar = document.getElementById("reenviarCodigo");
    const voltar = document.getElementById("voltarCadastro");
    const titulo = document.getElementById("tituloCadastro");
    const subtitulo = document.getElementById("subtituloCadastro");
    let id = null, timer = null, ocupado = false;
    async function enviar(rota, corpo) {
        const r = await fetch(URL_API + "/usuario/" + rota, { method: "POST", headers: {"Content-Type":"application/json"}, body: JSON.stringify(corpo) });
        const d = await r.json();
        if (!r.ok || !d.sucesso) throw new Error(d.mensagem || "Não foi possível concluir a operação.");
        return d;
    }
    function contagem() {
        clearInterval(timer);
        const fim = Date.now() + 60000;
        const atualizar = () => {
            const segundos = Math.max(0, Math.ceil((fim - Date.now()) / 1000));
            reenviar.disabled = segundos > 0 || ocupado;
            reenviar.textContent = segundos ? `Reenviar código em ${segundos}s` : "Reenviar código";
            if (!segundos) clearInterval(timer);
        };
        atualizar(); timer = setInterval(atualizar, 1000);
    }
    async function executar(botao, acao) {
        if (ocupado) return;
        ocupado = true; botao.disabled = true; voltar.disabled = true;
        try { await acao(); }
        catch (erro) { mensagem.textContent = erro instanceof TypeError ? "Erro ao conectar ao servidor." : erro.message; }
        finally { ocupado = false; botao.disabled = false; voltar.disabled = false; }
    }
    formCadastro.onsubmit = async (event) => {
        event.preventDefault();
        const dados = Object.fromEntries(["nome","email","telefone","senha"].map(c => [c,document.getElementById(c).value]));
        if (dados.senha !== document.getElementById("confirmarSenha").value) { mensagem.textContent = "As senhas não são iguais."; return; }
        await executar(formCadastro.querySelector("button"), async () => {
            mensagem.textContent = "Enviando código...";
            const d = await enviar("cadastrar", dados);
            id = d.id; document.getElementById("emailConfirmacao").textContent = d.email;
            formCadastro.hidden = true; formConfirmacao.hidden = false;
            titulo.textContent = "Confirme seu e-mail!"; subtitulo.textContent = "Falta só um passinho para criar sua conta.";
            mensagem.textContent = ""; codigo.value = ""; codigo.focus(); contagem();
        });
    };
    codigo.oninput = () => { codigo.value = codigo.value.replace(/[^0-9]/g, "").slice(0,6); };
    formConfirmacao.onsubmit = async event => {
        event.preventDefault();
        await executar(formConfirmacao.querySelector('[type="submit"]'), async () => {
            mensagem.textContent = "Confirmando código...";
            const d = await enviar("confirmar-cadastro", { id, codigo: codigo.value });
            clearInterval(timer); id = null; formCadastro.reset(); formConfirmacao.hidden = true;
            titulo.textContent = "Conta criada com sucesso!"; subtitulo.textContent = "Seu e-mail foi confirmado.";
            mensagem.textContent = d.mensagem; setTimeout(() => location.href = "login.html", 1500);
        });
    };
    reenviar.onclick = async () => {
        await executar(reenviar, async () => {
            mensagem.textContent = "Reenviando código...";
            const d = await enviar("reenviar-codigo", { id });
            mensagem.textContent = d.mensagem; codigo.value = ""; codigo.focus();
        });
        contagem();
    };
    voltar.onclick = () => {
        clearInterval(timer); id = null; formConfirmacao.hidden = true; formCadastro.hidden = false;
        titulo.textContent = "Crie sua conta!"; subtitulo.textContent = "Cadastre-se para aproveitar nossos doces.";
        mensagem.textContent = ""; document.getElementById("email").focus();
    };
}

// ========================================
// LOGIN COM COOKIES
// ========================================

// Procura o formulário de login
const formLogin = document.getElementById("formLogin");

// Verifica se estamos na tela de login
if (formLogin) {

    formLogin.onsubmit = async function(event) {

        // Impede o recarregamento da página
        event.preventDefault();

        // Recebe os dados
        const email = document.getElementById("email").value;
        const senha = document.getElementById("senha").value;

        // Local onde aparecerão as mensagens
        const mensagem = document.getElementById("mensagem");

        try {

            // Envia as credenciais para validação
            const resposta = await fetch(URL_API + "/usuario/login", {

                method: "POST",

                // Permite receber o cookie do backend
                credentials: "include",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify({
                    email: email,
                    senha: senha
                })
            });

            // Recebe a resposta
            const dados = await resposta.json();

            if (dados.senhaNaoDefinida) {
                document.getElementById("senha").value = "";
                formLogin.hidden = true;
                formLogin.style.display = "none";
                mensagem.textContent = "";
                const painel = document.getElementById("definirSenha");
                painel.hidden = false;
                const botao = document.getElementById("enviarLinkSenha");
                botao.disabled = false;
                document.getElementById("voltarLogin").onclick = () => {
                    painel.hidden = true;
                    formLogin.hidden = false;
                    formLogin.style.display = "";
                    mensagem.textContent = "";
                };
                botao.onclick = async () => {
                    botao.disabled = true;
                    mensagem.textContent = "Enviando link...";
                    try {
                        const r = await fetch(URL_API + "/recuperacao/solicitar", {
                            method: "POST", headers: {"Content-Type": "application/json"},
                            body: JSON.stringify({email, primeiroAcesso: true})
                        });
                        const d = await r.json();
                        mensagem.textContent = d.mensagem;
                    } catch (erro) {
                        mensagem.textContent = "Não foi possível conectar ao servidor.";
                    } finally { botao.disabled = false; }
                };
                return;
            }
            // Verifica se o login foi autorizado
            if (resposta.ok && dados.sucesso) {

                mensagem.textContent = "Login realizado com sucesso!";

                // Retorna ao checkout se o login foi iniciado pelo carrinho.
                const tipo_usuario = dados.usuario.tipo_usuario;

const veioCheckout =
    sessionStorage.getItem("lilas_voltar_checkout") === "1";

sessionStorage.removeItem("lilas_voltar_checkout");

// ADMINISTRADOR
if (tipo_usuario === "admin") {

    if (veioCheckout) {

        formLogin.style.display = "none";

        mensagem.innerHTML = `
            <div class="aviso-admin">
                <div class="aviso-admin-icone">🍯</div>

                <h2>Acesso administrativo</h2>

                <p>
                    Esta conta possui acesso exclusivo à
                    administração da Lila's.
                </p>

                <p>
                    Para realizar compras, entre com uma
                    conta de cliente.
                </p>

                <a href="../administrador/admin.html"
                   class="botao-admin">
                    Abrir painel administrativo
                </a>
            </div>
        `;

        return;
    }

    window.location.href = "../administrador/admin.html";
    return;
}

// CLIENTE
if (tipo_usuario === "cliente") {

    window.location.href = veioCheckout
        ? "../checkout/checkout.html"
        : "../menu/menu.html";

    return;
}

// AMBOS
if (tipo_usuario === "ambos") {

    if (veioCheckout) {
        window.location.href = "../checkout/checkout.html";
    } else {
        window.location.href =
            "../escolher-acesso/escolher-acesso.html";
    }

    return;
}

mensagem.textContent = "Tipo de usuário não reconhecido.";

            } else {

                mensagem.textContent = dados.mensagem;
            }

        } catch (erro) {

            mensagem.textContent = "Erro ao conectar ao servidor.";
            console.log("Erro no login:", erro);
        }
    };
}
