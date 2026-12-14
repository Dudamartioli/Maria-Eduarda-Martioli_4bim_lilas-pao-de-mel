
const express = require("express");

const multer = require("multer");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const router = express.Router();

const pool = require("../database");

const verificarAutenticacao = require("../middlewares/autenticacao");
const checkoutController = require("../controllers/checkoutController");

// =====================================================
// SOLICITAR ENCOMENDA
// =====================================================

// Mantém o checkout que já está funcionando.
router.post(
    "/solicitar",
    verificarAutenticacao,
    checkoutController.solicitar
);


// Editar pedido pendente com as mesmas validações de preço, agenda e estoque.
router.put('/pedidos/:id/editar', verificarAutenticacao, checkoutController.solicitar);


// =====================================================
// FINALIZAR ETAPA DE PAGAMENTO
// =====================================================

router.patch(
    "/pedidos/:id/finalizar-pagamento",
    verificarAutenticacao,
    async (req, res) => {

        const id = Number(req.params.id);

        if (!Number.isSafeInteger(id) || id <= 0) {
            return res.status(400).json({
                sucesso: false,
                mensagem: "ID do pedido inválido."
            });
        }

        const c = await pool.connect();
        try {
            await c.query('BEGIN');
            const r = await c.query(`SELECT *, data_desejada::text AS data_texto FROM pedido_encomenda
                WHERE id_pedido=$1 AND id_usuario=$2 FOR UPDATE`, [id, req.usuario.id_usuario]);
            const pedido = r.rows[0];
            if (!pedido || pedido.status !== 'Aguardando pagamento' || pedido.pagamento_status !== 'Aguardando pagamento') {
                await c.query('ROLLBACK');
                return res.status(409).json({sucesso:false,mensagem:'Pedido indisponível para finalização.'});
            }
            if (!pedido.pagamento_finalizado_em) {
                const itens = (await c.query(`SELECT i.id_item,i.id_produto,i.quantidade,i.quantidade_reservada,
                    p.estoque_pronto,p.disponivel,cat.regra_producao
                    FROM item_encomenda i JOIN produto p ON p.id_produto=i.id_produto
                    JOIN categoria cat ON cat.id_categoria=p.id_categoria
                    WHERE i.id_pedido=$1 ORDER BY p.id_produto FOR UPDATE OF p,i`,[id])).rows;
                if (!itens.length || itens.some(i=>!i.disponivel)) throw new Error('Produto indisponível. Entre em contato com a Lila\'s.');
                const rapido = itens.reduce((n,i)=>n+Number(i.quantidade),0)<=20 && itens.every(i=>i.regra_producao==='estoque' && Number(i.estoque_pronto)+Number(i.quantidade_reservada)>=Number(i.quantidade));
                const dias = rapido ? 1 : 7;
                const hoje = new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
                const partes = Object.fromEntries(hoje.map(x=>[x.type,x.value]));
                const minima = new Date(Date.UTC(+partes.year,+partes.month-1,+partes.day+dias)).toISOString().slice(0,10);
                if (pedido.data_texto.slice(0,10)<minima) throw new Error('O estoque ou prazo mudou. Revise a data do pedido antes de finalizar. Se já pagou, fale com a Lila\'s.');
                await require('../services/agenda').verificarAgenda(pedido.data_texto.slice(0,10),dias,c);
                for (const i of itens) {
                    const anterior = Number(i.quantidade_reservada);
                    const reserva = rapido && pedido.data_texto.slice(0,10) < new Date(Date.UTC(+partes.year,+partes.month-1,+partes.day+7)).toISOString().slice(0,10) ? Number(i.quantidade) : 0;
                    await c.query('UPDATE produto SET estoque_pronto=estoque_pronto+$1 WHERE id_produto=$2',[anterior-reserva,i.id_produto]);
                    await c.query('UPDATE item_encomenda SET quantidade_reservada=$1 WHERE id_item=$2',[reserva,i.id_item]);
                }
                await c.query('UPDATE pedido_encomenda SET pagamento_finalizado_em=NOW() WHERE id_pedido=$1',[id]);
            }
            await c.query('COMMIT');
            return res.json({sucesso:true,id_pedido:id,mensagem:'Etapa de pagamento finalizada. Aguardando confirmação da Lila\'s.'});
        } catch (erro) {
            await c.query('ROLLBACK');
            console.error('Erro ao finalizar pagamento:',erro);
            return res.status(409).json({sucesso:false,mensagem:erro.code ? 'Não foi possível finalizar o pagamento.' : erro.message});
        } finally { c.release(); }
    }
);


// =====================================================
// CONSULTAR RESUMO DO PEDIDO
// =====================================================

router.get(
    "/pedidos/:id/resumo",
    verificarAutenticacao,
    async (req, res) => {

        const id = Number(req.params.id);

        if (!Number.isSafeInteger(id) || id <= 0) {
            return res.status(400).json({
                sucesso: false,
                mensagem: "ID inválido."
            });
        }

        try {

            // Buscar o pedido e o nome do cliente.
            const resultado = await pool.query(`
                SELECT
                    p.*,
                    u.nome AS cliente_nome
                FROM pedido_encomenda p
                JOIN usuario u
                    ON u.id_usuario = p.id_usuario
                WHERE p.id_pedido = $1
                  AND p.id_usuario = $2
            `, [
                id,
                req.usuario.id_usuario
            ]);

            if (resultado.rowCount === 0) {
                return res.status(404).json({
                    sucesso: false,
                    mensagem: "Pedido não encontrado."
                });
            }

            const pedido = resultado.rows[0];

            // Buscar os produtos da encomenda.
            const itens = await pool.query(`
                SELECT
                    i.id_item,
                    i.id_produto,
                    i.quantidade,
                    i.preco_unitario,
                    i.subtotal,
                    pr.nome_produto AS produto_nome,
                    s.nome_sabor AS sabor_nome
                FROM item_encomenda i
                JOIN produto pr
                    ON pr.id_produto = i.id_produto
                LEFT JOIN sabor s
                    ON s.id_sabor = pr.id_sabor
                WHERE i.id_pedido = $1
                ORDER BY i.id_item
            `, [id]);

            // Definir o texto exibido ao cliente.
            let statusExibicao = pedido.status;

            if (
                pedido.status === "Aguardando pagamento" &&
                pedido.pagamento_finalizado_em
            ) {
                statusExibicao =
                    "Aguardando confirmação de pagamento";
            }

            // Não enviar o código Pix nem dados internos
            // desnecessários nesta resposta.
            return res.json({
                sucesso: true,

                pedido: {
                    id_pedido: pedido.id_pedido,
                    cliente_nome: pedido.cliente_nome,

                    modalidade: pedido.modalidade,
                    cidade: pedido.cidade,
                    cep: pedido.cep,
                    rua: pedido.rua,
                    numero: pedido.numero,
                    complemento: pedido.complemento,
                    bairro: pedido.bairro,
                    referencia: pedido.referencia,

                    data_desejada: pedido.data_desejada,
                    horario_desejado: pedido.horario_desejado,
                    observacao: pedido.observacao,

                    subtotal: pedido.subtotal,
                    desconto: pedido.desconto,
                    frete: pedido.frete,
                    total: pedido.total,

                    status: statusExibicao,
                    pagamento_status: pedido.pagamento_status,
                    pagamento_finalizado_em:
                        pedido.pagamento_finalizado_em,

                    comprovante_enviado:
                        Boolean(pedido.comprovante_enviado_em),

                    itens: itens.rows
                }
            });

        } catch (erro) {

            console.error(
                "Erro ao consultar resumo:",
                erro
            );

            return res.status(500).json({
                sucesso: false,
                mensagem: "Erro ao consultar o pedido."
            });
        }
    }
);


// =====================================================
// COMPROVANTE PIX - CONFIGURAÇÃO
// =====================================================

// Pasta privada, fora do frontend.
const pastaComprovantes = path.join(
    __dirname,
    "..",
    "uploads",
    "comprovantes"
);

// Criar a pasta caso ainda não exista.
fs.mkdirSync(pastaComprovantes, {
    recursive: true
});

// Guardar o arquivo temporariamente na memória.
const uploadComprovante = multer({
    storage: multer.memoryStorage(),

    limits: {
        fileSize: 5 * 1024 * 1024
    }
});

// Conferir o conteúdo real do arquivo.
function identificarComprovante(arquivo) {

    const dados = arquivo.buffer;

    // PDF: assinatura %PDF-
    if (
        dados.length >= 5 &&
        dados.subarray(0, 5).toString("ascii") === "%PDF-"
    ) {
        return {
            extensao: ".pdf",
            tipo: "application/pdf"
        };
    }

    // PNG: assinatura binária.
    const assinaturaPng =
        Buffer.from("89504e470d0a1a0a", "hex");

    if (
        dados.length >= 8 &&
        dados.subarray(0, 8).equals(assinaturaPng)
    ) {
        return {
            extensao: ".png",
            tipo: "image/png"
        };
    }

    // JPG/JPEG: assinatura inicial.
    if (
        dados.length >= 3 &&
        dados[0] === 0xff &&
        dados[1] === 0xd8 &&
        dados[2] === 0xff
    ) {
        return {
            extensao: ".jpg",
            tipo: "image/jpeg"
        };
    }

    return null;
}

// =====================================================
// ENVIAR COMPROVANTE
// =====================================================

router.post(
    "/pedidos/:id/comprovante",
    verificarAutenticacao,

    (req, res, next) => {

        uploadComprovante.single("comprovante")(
            req,
            res,
            erro => {

                if (erro) {
                    return res.status(400).json({
                        sucesso: false,
                        mensagem:
                            "Arquivo inválido ou maior que 5 MB."
                    });
                }

                next();
            }
        );
    },

    async (req, res) => {

        const id = Number(req.params.id);

        if (!Number.isSafeInteger(id) || id <= 0) {
            return res.status(400).json({
                sucesso: false,
                mensagem: "Pedido inválido."
            });
        }

        if (!req.file) {
            return res.status(400).json({
                sucesso: false,
                mensagem: "Selecione um comprovante."
            });
        }

        const formato = identificarComprovante(req.file);

        if (!formato) {
            return res.status(400).json({
                sucesso: false,
                mensagem:
                    "O comprovante precisa ser PDF, JPG ou PNG."
            });
        }

        let nomeArquivo = null;

        try {

            // Somente o dono pode enviar o comprovante.
            const consulta = await pool.query(`
                SELECT
                    id_pedido,
                    status,
                    pagamento_status,
                    pagamento_finalizado_em,
                    comprovante_caminho
                FROM pedido_encomenda
                WHERE id_pedido = $1
                  AND id_usuario = $2
            `, [
                id,
                req.usuario.id_usuario
            ]);

            if (consulta.rowCount === 0) {
                return res.status(404).json({
                    sucesso: false,
                    mensagem: "Pedido não encontrado."
                });
            }

            const pedido = consulta.rows[0];

            if (
                pedido.status !== "Aguardando pagamento" ||
                pedido.pagamento_status !== "Aguardando pagamento" ||
                pedido.pagamento_finalizado_em ||
                pedido.comprovante_caminho
            ) {
                return res.status(409).json({
                    sucesso: false,
                    mensagem:
                        "Este pedido não permite um novo comprovante."
                });
            }

            // Nome aleatório, sem utilizar o nome original.
            nomeArquivo =
                crypto.randomUUID() + formato.extensao;

            const destino = path.join(
                pastaComprovantes,
                nomeArquivo
            );

            // Criar arquivo sem sobrescrever outro.
            await fs.promises.writeFile(
                destino,
                req.file.buffer,
                { flag: "wx" }
            );

            // Associar ao pedido no PostgreSQL.
            const atualizado = await pool.query(`
                UPDATE pedido_encomenda
                SET
                    comprovante_caminho = $1,
                    comprovante_enviado_em = NOW()
                WHERE id_pedido = $2
                  AND id_usuario = $3
                  AND status = 'Aguardando pagamento'
                  AND pagamento_status = 'Aguardando pagamento'
                  AND pagamento_finalizado_em IS NULL
                  AND comprovante_caminho IS NULL
                RETURNING id_pedido
            `, [
                nomeArquivo,
                id,
                req.usuario.id_usuario
            ]);

            if (atualizado.rowCount === 0) {

                await fs.promises.unlink(destino);

                return res.status(409).json({
                    sucesso: false,
                    mensagem:
                        "O pedido foi alterado. Atualize a página."
                });
            }

            return res.json({
                sucesso: true,
                mensagem: "Comprovante enviado com sucesso!"
            });

        } catch (erro) {

            // Remover arquivo caso o banco falhe.
            if (nomeArquivo) {

                const destino = path.join(
                    pastaComprovantes,
                    nomeArquivo
                );

                await fs.promises.unlink(destino)
                    .catch(() => {});
            }

            console.error(
                "Erro ao enviar comprovante:",
                erro
            );

            return res.status(500).json({
                sucesso: false,
                mensagem: "Erro ao salvar o comprovante."
            });
        }
    }
);

// =====================================================
// VISUALIZAR COMPROVANTE DO PRÓPRIO PEDIDO
// =====================================================

router.get(
    "/pedidos/:id/comprovante",
    verificarAutenticacao,
    async (req, res) => {

        const id = Number(req.params.id);

        if (!Number.isSafeInteger(id) || id <= 0) {
            return res.status(400).json({
                sucesso: false,
                mensagem: "Pedido inválido."
            });
        }

        try {

            const resultado = await pool.query(`
                SELECT comprovante_caminho
                FROM pedido_encomenda
                WHERE id_pedido = $1
                  AND id_usuario = $2
            `, [
                id,
                req.usuario.id_usuario
            ]);

            if (resultado.rowCount === 0) {
                return res.status(404).json({
                    sucesso: false,
                    mensagem: "Pedido não encontrado."
                });
            }

            const nome =
                resultado.rows[0].comprovante_caminho;

            if (!nome) {
                return res.status(404).json({
                    sucesso: false,
                    mensagem: "Nenhum comprovante enviado."
                });
            }

            // Impedir acesso a caminhos fora da pasta.
            if (path.basename(nome) !== nome) {
                return res.status(400).json({
                    sucesso: false,
                    mensagem: "Arquivo inválido."
                });
            }

            const arquivo = path.join(
                pastaComprovantes,
                nome
            );

            res.setHeader(
                "Content-Disposition",
                "inline"
            );

            res.setHeader(
                "X-Content-Type-Options",
                "nosniff"
            );

            return res.sendFile(arquivo);

        } catch (erro) {

            console.error(
                "Erro ao consultar comprovante:",
                erro
            );

            return res.status(500).json({
                sucesso: false,
                mensagem: "Erro ao consultar comprovante."
            });
        }
    }
);


// Recuperar um Pix pendente do próprio cliente, sem criar outro pedido.
router.get("/pedidos/:id/pix", verificarAutenticacao, async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) {
        return res.status(400).json({ sucesso: false, mensagem: "ID inválido." });
    }
    try {
        const resultado = await pool.query(`
            SELECT id_pedido, total, frete, desconto, pix_copia_cola
            FROM pedido_encomenda
            WHERE id_pedido = $1 AND id_usuario = $2
              AND status = 'Aguardando pagamento'
              AND pagamento_status = 'Aguardando pagamento'
              AND pagamento_finalizado_em IS NULL
        `, [id, req.usuario.id_usuario]);
        if (!resultado.rowCount) {
            return res.status(404).json({
                sucesso: false,
                mensagem: "Pedido pendente não encontrado."
            });
        }
        return res.json({ sucesso: true, ...resultado.rows[0] });
    } catch (erro) {
        console.error("Erro ao recuperar Pix:", erro);
        return res.status(500).json({
            sucesso: false, mensagem: "Erro ao recuperar o Pix."
        });
    }
});


// =====================================================
// MEUS PEDIDOS - LISTAGEM DO CLIENTE LOGADO
// =====================================================
router.get("/meus-pedidos", verificarAutenticacao, async (req, res) => {
    try {
        const resultado = await pool.query(`
            SELECT
                p.id_pedido, p.status, p.pagamento_status,
                p.pagamento_finalizado_em, p.comprovante_enviado_em,
                p.criado_em, p.data_desejada, p.horario_desejado,
                p.modalidade, p.total, p.frete, p.desconto,
                p.cancelado_em, p.motivo_cancelamento,
                p.reembolso_status, p.valor_reembolso,
                COUNT(i.id_item)::integer AS quantidade_itens,
                COALESCE(SUM(i.quantidade), 0)::integer AS unidades
            FROM pedido_encomenda p
            LEFT JOIN item_encomenda i ON i.id_pedido = p.id_pedido
            WHERE p.id_usuario = $1 AND (p.pix_copia_cola IS NULL OR p.pagamento_finalizado_em IS NOT NULL OR p.status <> 'Aguardando pagamento' OR p.pagamento_status = 'Confirmado')
            GROUP BY p.id_pedido
            ORDER BY p.id_pedido DESC
        `, [req.usuario.id_usuario]);

        const pedidos = resultado.rows.map(p => ({
            ...p,
            status_exibicao:
                p.status === "Aguardando pagamento" && p.pagamento_finalizado_em
                    ? "Aguardando confirmação de pagamento"
                    : p.status,
            comprovante_enviado: Boolean(p.comprovante_enviado_em)
        }));

        return res.json({ sucesso: true, pedidos });
    } catch (erro) {
        console.error("Erro em Meus Pedidos:", erro);
        return res.status(500).json({
            sucesso: false, mensagem: "Não foi possível consultar seus pedidos."
        });
    }
});

// Envio sob solicitação: o destinatário e os valores vêm do banco.
const { enviarEmailRecibo } = require('../services/emailService');
const { montarRecibo } = require('../services/reciboEmail');
const limiteRecibos = new Map();
router.post('/pedidos/:id/recibo-email', verificarAutenticacao, async (req,res) => {
    const id = Number(req.params.id);
    const usuario = req.usuario.id_usuario;
    if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({sucesso:false,mensagem:'Pedido inválido.'});
    const chave = String(usuario);
    const agora = Date.now();
    for (const [k,v] of limiteRecibos) if (!v.enviando && v.ate <= agora) limiteRecibos.delete(k);
    if (limiteRecibos.has(chave)) return res.status(429).json({sucesso:false,mensagem:'Aguarde um minuto antes de solicitar outro e-mail.'});
    limiteRecibos.set(chave,{enviando:true,ate:agora+60000});
    let enviado = false;
    try {
        const resultado = await pool.query(`SELECT p.*, p.data_desejada::text AS data_texto, u.nome AS cliente_nome, u.email AS cliente_email
            FROM pedido_encomenda p JOIN usuario u ON u.id_usuario=p.id_usuario
            WHERE p.id_pedido=$1 AND p.id_usuario=$2 AND (p.pix_copia_cola IS NULL OR p.pagamento_finalizado_em IS NOT NULL OR p.status <> 'Aguardando pagamento' OR p.pagamento_status='Confirmado')`,[id,usuario]);
        const pedido = resultado.rows[0];
        if (!pedido) return res.status(404).json({sucesso:false,mensagem:'Pedido não encontrado ou ainda não finalizado.'});
        if (!pedido.cliente_email) return res.status(400).json({sucesso:false,mensagem:'Não há e-mail cadastrado para este pedido.'});
        const itens = await pool.query(`SELECT i.quantidade,i.subtotal,pr.nome_produto AS produto_nome,s.nome_sabor AS sabor_nome
            FROM item_encomenda i JOIN produto pr ON pr.id_produto=i.id_produto LEFT JOIN sabor s ON s.id_sabor=pr.id_sabor
            WHERE i.id_pedido=$1 ORDER BY i.id_item`,[id]);
        const documento = montarRecibo(pedido,itens.rows);
        await enviarEmailRecibo(pedido.cliente_email,documento);
        enviado = true;
        return res.json({sucesso:true,mensagem:(documento.pago?'Recibo de pagamento':'Resumo da encomenda')+' enviado ao seu e-mail cadastrado.'});
    } catch(erro) {
        console.error('Erro ao enviar documento do pedido:',erro.code || erro.name);
        return res.status(500).json({sucesso:false,mensagem:'Não foi possível enviar o e-mail. Tente novamente.'});
    } finally {
        // Também limita tentativas que falham, para evitar sobrecarga.
        limiteRecibos.set(chave,{enviando:false,ate:Date.now()+(enviado?60000:15000)});
    }
});

module.exports = router;
