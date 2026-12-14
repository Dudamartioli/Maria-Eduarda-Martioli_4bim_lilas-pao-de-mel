// Modelos de documentos solicitados pelo cliente.
const escapar = valor => String(valor ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const moeda = valor => Number(valor || 0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const data = valor => String(valor || '').slice(0,10).split('-').reverse().join('/') || 'Não informada';
function montarRecibo(p, itens) {
    const cancelado = p.status === 'Cancelado';
    const pago = p.pagamento_status === 'Confirmado' && !cancelado;
    const titulo = pago ? 'Recibo de pagamento' : 'Resumo da encomenda';
    const situacao = cancelado ? 'Pedido cancelado' : pago ? 'Pagamento confirmado' : p.pagamento_finalizado_em ? 'Aguardando confirmação de pagamento' : 'Aguardando pagamento';
    const descricao = cancelado ? 'Consulte a situação do cancelamento abaixo.' : pago ? 'Confirmamos o recebimento do pagamento da sua encomenda!' : 'Sua encomenda foi registrada. O pagamento ainda não foi confirmado pela Lila’s.';
    const linhas = [['Cliente',p.cliente_nome],['Modalidade',p.modalidade==='entrega'?'Entrega':'Retirada'],['Data prevista',data(p.data_texto)],['Horário previsto',String(p.horario_desejado||'').slice(0,5)||'Não informado']];
    if(p.modalidade==='entrega') linhas.push(['Endereço',[p.rua,p.numero,p.complemento,p.bairro,p.cidade,p.cep].filter(Boolean).join(', ')]);
    const valores = [['Subtotal',moeda(p.subtotal)],['Desconto',moeda(p.desconto)],['Frete',moeda(p.frete)],['Forma de pagamento','Pix']];
    if(pago && p.confirmado_em) valores.push(['Pagamento confirmado em',new Date(p.confirmado_em).toLocaleDateString('pt-BR',{timeZone:'America/Sao_Paulo'})]);
    if(cancelado && p.reembolso_status && p.reembolso_status !== 'Não necessário') valores.push(['Reembolso',p.reembolso_status+' — '+moeda(p.valor_reembolso)]);
    const tabela = pares => pares.map(([a,b])=>`<tr><td style="padding:7px 0;color:#79553C">${escapar(a)}</td><td align="right" style="padding:7px 0;font-weight:bold;color:#5C3A2E;overflow-wrap:anywhere">${escapar(b)}</td></tr>`).join('');
    const produtos = itens.map(i=>`<tr><td style="padding:12px 0;border-bottom:1px solid #DEC28E"><strong>${escapar(i.produto_nome)}</strong><br><span style="font-size:13px;color:#79553C">${escapar(i.sabor_nome||'Sabor não informado')} · ${escapar(i.quantidade)} unidade(s)</span></td><td align="right" style="border-bottom:1px solid #DEC28E;font-weight:bold">${moeda(i.subtotal)}</td></tr>`).join('');
    const totalRotulo = pago ? 'Total pago' : 'Total do pedido';
    const rodape = pago ? 'Recibo não fiscal.' : 'Este documento não comprova o pagamento.';
    const html = `<div style="background:#FFE49A;padding:16px;font-family:Arial,sans-serif;color:#5C3A2E"><div style="max-width:540px;margin:auto;background:#FFF3D1;border:1px solid #D6AA65;border-radius:24px;overflow:hidden"><div style="background:#5C3A2E;color:#FFE49A;text-align:center;padding:26px 15px"><div style="font-size:30px;font-weight:bold">Lila’s</div><div style="font-size:11px;letter-spacing:3px">PÃO DE MEL</div><div style="font-size:32px;margin-top:18px">${pago?'✓':cancelado?'—':'⌛'}</div><h2 style="margin:8px 0">${titulo}</h2><div>Pedido nº ${escapar(p.id_pedido)}</div></div><div style="padding:22px"><p style="text-align:center;line-height:1.6">${descricao}</p><h3>Dados da encomenda</h3><table width="100%" cellspacing="0" cellpadding="0">${tabela(linhas)}</table><h3>Produtos</h3><table width="100%" cellspacing="0" cellpadding="0">${produtos}</table><table width="100%" cellspacing="0" cellpadding="0" style="margin-top:18px">${tabela(valores)}</table><table width="100%" style="background:#5C3A2E;color:#FFE49A;border-radius:12px;margin:18px 0"><tr><td style="padding:16px;font-weight:bold">${totalRotulo}</td><td align="right" style="padding:16px;font-size:22px;font-weight:bold">${moeda(p.total)}</td></tr></table><div style="background:${pago?'#E6ECD1':'#F3D68E'};color:${pago?'#426438':'#5C3A2E'};padding:15px;border-radius:12px;text-align:center;font-weight:bold">${escapar(situacao)}</div><p style="text-align:center;font-size:12px">${rodape}</p><p style="text-align:center;font-size:13px">Obrigada por adoçar seu dia com a Lila’s! 🍯</p></div></div></div>`;
    const text = [titulo+' — Pedido #'+p.id_pedido,descricao,...linhas.map(x=>x.join(': ')),...itens.map(i=>`${i.produto_nome} — ${i.sabor_nome||''} — ${i.quantidade} un. — ${moeda(i.subtotal)}`),...valores.map(x=>x.join(': ')),totalRotulo+': '+moeda(p.total),situacao,rodape].join('\n');
    return {subject:`Lila's — ${titulo} #${p.id_pedido}`,html,text,pago};
}
module.exports = { montarRecibo };
