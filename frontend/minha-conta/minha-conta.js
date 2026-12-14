
// ==========================================
// LILA'S - MINHA CONTA
// ==========================================

// Endereço do backend
const URL_API = "http://localhost:3001";
// Executa as funções quando a página carregar
window.onload = function() {

    // Verifica se o usuário está logado
    verificarLogin();

    // Configura os botões da página
    configurarBotoes();
    configurarPerfil();
};

// ==========================================
// VERIFICAR LOGIN
// ==========================================

async function verificarLogin() {

    try {

        // Consulta o servidor para verificar o cookie
        const resposta = await fetch(URL_API + "/usuario/verificar", {
            credentials: "include"
        });

        // Converte a resposta para JSON
        const dados = await resposta.json();

        // Verifica se o usuário está autenticado
        if (resposta.ok && dados.sucesso) {

            // Mostra o nome do usuário
            document.getElementById("nomeUsuario").textContent =
                dados.usuario.nome;

            // Mostra o e-mail do usuário
            document.getElementById("emailUsuario").textContent =
                dados.usuario.email;

            // Recupera o tipo do usuário
            const tipoUsuario = dados.usuario.tipo_usuario;

            // Recupera o botão de administração
            const btnAdministracao =
                document.getElementById("btnAdministracao");

            // Somente usuários ambos podem trocar de área
            if (tipoUsuario === "ambos") {

                btnAdministracao.hidden = false;

            } else {

                btnAdministracao.hidden = true;
            }

        } else {

            // Redireciona para o login
            window.location.href = "../login/login.html";
        }

    } catch (erro) {

        // Mostra o erro no console
        console.log("Erro ao verificar login:", erro);

        // Informa que não foi possível verificar a sessão
        LilaAvisos.alerta("Não foi possível verificar sua conta.");

        // Volta para a página inicial
        window.location.href = "../menu/menu.html";
    }
}

// ==========================================
// CONFIGURAR BOTÕES
// ==========================================

function configurarBotoes() {

    // Recupera o botão de alterar senha
    const btnAlterarSenha = document.getElementById("btnAlterarSenha");

    // Recupera o botão de pedidos
    const btnPedidos = document.getElementById("btnPedidos");

    // Recupera o botão de administração
    const btnAdministracao =
        document.getElementById("btnAdministracao");

    // Recupera o botão de sair
    const btnSair = document.getElementById("btnSair");

    // Configura a alteração de senha
    btnAlterarSenha.onclick = function() {

        document.getElementById("formSenha").reset();
        document.getElementById("erroSenha").textContent = "";
        document.getElementById("modalSenha").hidden = false;
        document.getElementById("senhaAtual").focus();
    };

    document.getElementById("cancelarSenha").onclick = () => {
        document.getElementById("modalSenha").hidden = true;
    };
    document.getElementById("formSenha").addEventListener("submit", salvarNovaSenha);

    // Configura o histórico de pedidos
    btnPedidos.onclick = function() {

        window.location.href = "../meus-pedidos/meus-pedidos.html";
    };

    // Configura a entrada na administração
    btnAdministracao.onclick = entrarAdministracao;

    // Configura o logout
    btnSair.onclick = logout;
}

// ==========================================
// ENTRAR NA ADMINISTRAÇÃO
// ==========================================

async function entrarAdministracao() {

    try {

        // Verifica a permissão administrativa no backend
        const resposta = await fetch(URL_API + "/admin/verificar", {
            credentials: "include"
        });

        // Recebe a resposta do servidor
        const dados = await resposta.json();

        // Se o acesso for permitido, abre o painel
        if (resposta.ok && dados.sucesso) {

            window.location.href = "../administrador/admin.html";

        } else {

            // Informa que o acesso não foi permitido
            LilaAvisos.alerta("Você não possui permissão administrativa.");
        }

    } catch (erro) {

        // Mostra o erro no console
        console.log("Erro ao acessar administração:", erro);

        // Informa o problema
        LilaAvisos.alerta("Não foi possível acessar a administração.");
    }
}

// ==========================================
// SAIR DA CONTA
// ==========================================

async function logout() {

    try {

        // Solicita o logout ao servidor
        const resposta = await fetch(URL_API + "/usuario/logout", {
            method: "POST",
            credentials: "include"
        });

        // Converte a resposta para JSON
        const dados = await resposta.json();

        // Verifica se o logout funcionou
        if (resposta.ok && dados.sucesso) {

            // Volta para a página inicial
            window.location.href = "../menu/menu.html";

        } else {

            // Mostra a mensagem enviada pelo servidor
            LilaAvisos.alerta(dados.mensagem);
        }

    } catch (erro) {

        // Mostra o erro no console
        console.log("Erro ao sair da conta:", erro);

        // Informa o problema
        LilaAvisos.alerta("Não foi possível sair da conta.");
    }
}

async function salvarNovaSenha(evento) {
    evento.preventDefault();
    const senhaAtual = document.getElementById("senhaAtual").value;
    const novaSenha = document.getElementById("novaSenha").value;
    const confirmacao = document.getElementById("confirmarSenha").value;
    const erro = document.getElementById("erroSenha");
    const botao = document.getElementById("salvarSenha");
    erro.textContent = "";
    if (novaSenha !== confirmacao) {
        erro.textContent = "As novas senhas não coincidem.";
        return;
    }
    botao.disabled = true;
    try {
        const resposta = await fetch(URL_API + "/usuario/alterar-senha", {
            method: "POST", credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ senhaAtual, novaSenha })
        });
        const dados = await resposta.json();
        if (!resposta.ok || !dados.sucesso) throw new Error(dados.mensagem || "Erro ao alterar senha.");
        document.getElementById("modalSenha").hidden = true;
        document.getElementById("formSenha").reset();
    } catch (e) {
        erro.textContent = e.message || "Não foi possível alterar a senha.";
    } finally {
        botao.disabled = false;
    }
}

function configurarPerfil() {
    const el = id => document.getElementById(id);
    const modal=el("modalDados"), form=el("formDados"), salvar=el("salvarDados"), erro=el("erroDados");
    let confirmando=false, ocupado=false;
    const campos=["perfilNome","perfilEmail","perfilTelefone","perfilSenha"];
    function etapa(codigo) {
        confirmando=codigo;
        el("camposDados").hidden=codigo; el("camposCodigo").hidden=!codigo;
        campos.forEach(id=>el(id).disabled=codigo);
        el("perfilCodigo").disabled=!codigo; el("perfilCodigo").required=codigo;
        el("perfilCodigo").value=""; el("perfilSenha").value="";
        salvar.textContent=codigo?"Confirmar alteração":"Salvar dados";
    }
    async function api(caminho,body) {
        const r=await fetch(URL_API+"/usuario/perfil"+caminho,{credentials:"include",...(body?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{})});
        const d=await r.json(); if(!r.ok||!d.sucesso) throw new Error(d.mensagem||"Não foi possível concluir a operação."); return d;
    }
    el("btnEditarDados").onclick=async()=>{
        if(ocupado)return; ocupado=true; salvar.disabled=true; form.reset(); etapa(false); erro.textContent=""; modal.hidden=false;
        try {const {usuario}=await api(""); el("perfilNome").value=usuario.nome;el("perfilEmail").value=usuario.email;el("perfilTelefone").value=usuario.telefone||"";el("perfilNome").focus();}
        catch(e){erro.textContent=e.message;}
        finally{ocupado=false;salvar.disabled=false;}
    };
    el("cancelarDados").onclick=()=>{if(!ocupado){modal.hidden=true;form.reset();el("btnEditarDados").focus();}};
    el("voltarDados").onclick=()=>{if(!ocupado){etapa(false);erro.textContent="";el("perfilSenha").focus();}};
    modal.addEventListener("keydown",e=>{if(e.key==="Escape")el("cancelarDados").click();});
    form.addEventListener("submit",async e=>{
        e.preventDefault();if(ocupado)return;ocupado=true;salvar.disabled=true;erro.textContent="";
        try {
            const d=confirmando?await api("/confirmar",{codigo:el("perfilCodigo").value}):await api("",{nome:el("perfilNome").value,email:el("perfilEmail").value,telefone:el("perfilTelefone").value,senhaAtual:el("perfilSenha").value});
            if(d.confirmacao){etapa(true);el("destinoCodigo").textContent="Enviamos um código para "+d.email;el("perfilCodigo").focus();return;}
            el("nomeUsuario").textContent=d.usuario.nome;el("emailUsuario").textContent=d.usuario.email;modal.hidden=true;form.reset();el("btnEditarDados").focus();
        } catch(e){erro.textContent=e.message;} finally{ocupado=false;salvar.disabled=false;}
    });
}
