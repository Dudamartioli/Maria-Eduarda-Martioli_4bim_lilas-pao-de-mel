// =============================================
// RESUMO DO PEDIDO - LILA'S
// =============================================

const API_RESUMO = "http://localhost:3001";

const parametros = new URLSearchParams(
    window.location.search
);

const idPedido = Number(
    parametros.get("id")
);

const elemento = id =>
    document.getElementById(id);

function moeda(numero) {
    return Number(numero).toLocaleString(
        "pt-BR",
        {
            style: "currency",
            currency: "BRL"
        }
    );
}

function formatarData(data) {

    if (!data) return "Não informada";

    const partes = String(data)
        .slice(0, 10)
        .split("-");

    if (partes.length !== 3) return data;

    return [
        partes[2],
        partes[1],
        partes[0]
    ].join("/");
}

function criarInfoProduto(rotulo, valor) {

    const info = document.createElement("div");
    info.className = "info-produto";

    const titulo = document.createElement("span");
    titulo.textContent = rotulo;

    const conteudo = document.createElement("small");
    conteudo.textContent = valor;

    info.append(titulo, conteudo);

    return info;
}

function mostrarProdutos(itens) {

    const lista = elemento("listaProdutos");

    lista.replaceChildren();

    for (const item of itens) {

        const card = document.createElement("div");
        card.className = "produto";

        const cabecalho = document.createElement("div");
        cabecalho.className = "produto-cabecalho";

        const nome = document.createElement("strong");
        nome.textContent = item.produto_nome;

        const quantidade = document.createElement("span");
        quantidade.className = "produto-quantidade";
        quantidade.textContent = `${item.quantidade} unidade${item.quantidade > 1 ? 's' : ''}`;

        cabecalho.append(nome, quantidade);

        const infos = document.createElement("div");
        infos.className = "produto-infos";

        infos.append(
            criarInfoProduto(
                "Sabor",
                item.sabor_nome || "Não informado"
            ),
            criarInfoProduto(
                "Subtotal",
                moeda(item.subtotal)
            )
        );

        card.append(cabecalho, infos);

        lista.append(card);
    }
}

async function carregarResumo() {

    if (
        !Number.isSafeInteger(idPedido) ||
        idPedido <= 0
    ) {
        elemento("mensagem").textContent =
            "Pedido inválido.";
        return;
    }

    try {

        const resposta = await fetch(
            API_RESUMO +
            "/checkout/pedidos/" +
            idPedido +
            "/resumo",
            {
                credentials: "include"
            }
        );

        if (resposta.status === 401) {

            elemento("mensagem").textContent =
                "Sua sessão expirou. Faça login novamente.";

            return;
        }

        const dados = await resposta.json();

        if (!resposta.ok || !dados.sucesso) {
            throw new Error(
                dados.mensagem ||
                "Não foi possível consultar o pedido."
            );
        }

        const pedido = dados.pedido;

        elemento("numeroPedido").textContent =
            "#" + pedido.id_pedido;

        elemento("nomeCliente").textContent =
            pedido.cliente_nome;

        elemento("status").textContent =
            pedido.status;

        mostrarProdutos(pedido.itens || []);

        const entrega =
            pedido.modalidade === "entrega";

        elemento("modalidade").textContent =
            entrega ? "Entrega" : "Retirada";

        elemento("dataPedido").textContent =
            formatarData(pedido.data_desejada);

        elemento("horarioPedido").textContent =
            String(pedido.horario_desejado || "")
                .slice(0, 5) || "Não informado";

        if (entrega) {

            elemento("areaEndereco").hidden = false;

            const endereco = [
                pedido.rua,
                pedido.numero,
                pedido.complemento,
                pedido.bairro,
                pedido.cidade,
                pedido.cep
            ].filter(Boolean).join(", ");

            elemento("enderecoPedido").textContent =
                endereco || "Não informado";
        } else {
            elemento("areaEndereco").hidden = true;
            elemento("enderecoPedido").textContent = "";
        }

        elemento("subtotal").textContent =
            moeda(pedido.subtotal);

        elemento("desconto").textContent =
            moeda(pedido.desconto);

        elemento("frete").textContent =
            moeda(pedido.frete);

        elemento("total").textContent =
            moeda(pedido.total);

        elemento("comprovanteStatus").textContent =
            pedido.comprovante_enviado
                ? "✓ Comprovante recebido para conferência."
                : "Nenhum comprovante anexado.";

        const acoesResumo = elemento('acoesResumo');
        acoesResumo.querySelector('.botao-recibo')?.remove();
        acoesResumo.prepend(criarBotaoRecibo(idPedido,pedido.pagamento_status,pedido.status));
        elemento("conteudo").hidden = false;

        elemento("mensagem").textContent = "";

    } catch (erro) {

        console.error(erro);

        elemento("mensagem").textContent =
            erro.message;
    }
}

carregarResumo();
