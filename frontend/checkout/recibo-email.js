// Botão compartilhado apenas pelas duas telas de pedidos.
window.criarBotaoRecibo = function(id, pagamento, status) {
    const botao = document.createElement('button');
    botao.type = 'button';
    botao.className = 'botao secundario botao-recibo';
    const pago = pagamento === 'Confirmado' && status !== 'Cancelado';
    const rotulo = pago ? 'Enviar recibo para meu e-mail' : 'Enviar resumo para meu e-mail';
    botao.textContent = rotulo;
    botao.addEventListener('click', async () => {
        botao.disabled = true;
        botao.textContent = 'Enviando...';
        let sucesso = false;
        const avisar = (texto,titulo) => {
            if (window.LilaAvisos?.toast) window.LilaAvisos.toast(texto,titulo);
            else if(window.LilaAvisos?.alerta) window.LilaAvisos.alerta(texto,titulo);
            else window.alert(texto);
        };
        try {
            const resposta = await fetch(`http://localhost:3001/checkout/pedidos/${id}/recibo-email`,{method:'POST',credentials:'include'});
            const dados = await resposta.json();
            if(!resposta.ok || !dados.sucesso) throw new Error(dados.mensagem || 'Não foi possível enviar.');
            sucesso = true;
            avisar(dados.mensagem,'E-mail enviado!');
        } catch(erro) {
            avisar(erro.message || 'Tente novamente.','Não foi possível enviar');
        } finally {
            botao.textContent = sucesso ? 'E-mail enviado ✓' : rotulo;
            if(sucesso) setTimeout(()=>{botao.disabled=false;botao.textContent=rotulo;},60000);
            else botao.disabled=false;
        }
    });
    return botao;
};
