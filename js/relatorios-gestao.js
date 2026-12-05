'use strict';
// Relatórios de gestão: financeiro, vendas, estoque, fiscal, delivery, restaurante, pessoas e auditoria.
// Eles já estão prontos e leem tabelas que o PDV, o financeiro e o estoque vão gravar (valores em centavos).
// Enquanto essas tabelas estiverem vazias, cada relatório abre com as colunas certas e o aviso “sem movimento”.
//
// Modelo dos dados que os próximos módulos devem gravar (chave = '2kstore.' + nome):
//  vendas:      {data ISO, status:'concluida'|'cancelada'|'aberta', caixa, caixaSessao, operador, vendedorId, vendedor, clienteNome, canal:'balcao'|'mesa'|'delivery'|'app', mesa, garcom, turno,
//                desconto, devolvido, motivo, autorizadoPor, total, entrega:{bairro, taxa, taxaCusto, entregador, minPreparo, minEntrega}, comissaoCanalPct, pagamentos:[{forma, valor, taxa, previsto, recebido}],
//                itens:[{produtoId, codigo, descricao, categoriaId, qtd, preco, desconto, custo, promocao}], devolucoes:[{produtoId, descricao, qtd, valor, motivo}]}
//  caixas:      {data, caixa, operador, turno, abertura, suprimentos, sangrias, recebimentos, informado}
//  contasPagar / contasReceber: {fornecedor|cliente, titulo, tipo, emissao, vencimento, valor, pago, dataPagamento}
//  movEstoque:  {data, produtoId, descricao, tipo:'entrada'|'venda'|'devolucao'|'transferencia'|'ajuste'|'perda', qtd, saldo, usuario, motivo}
//  inventarios: {data, produtoId, contado}      compras: {data, fornecedor, produtoId, descricao, qtd, custo}
//  documentosFiscais: {tipo, numero, serie, data, situacao, valor, chave}      ponto: {funcionarioId, funcionario, data, situacao:'presente'|'falta'|'atraso', minutosAtraso, horas}
//  leads:       {nome, etapa}      auditoria: {em, usuario, acao, tabela, registro, detalhe}

const periodoRel = {de:hoje().slice(0, 8) + '01', ate:hoje()};
const lerTab = n => { try { return tabela(n).todos(); } catch { return []; } };
const diaDe = iso => CALC.diaLocal(iso); // dia no fuso da loja (mesma regra da 2Kcloud)
const noPeriodo = iso => diaDe(iso) >= periodoRel.de && diaDe(iso) <= periodoRel.ate;
const vendasValidas = () => lerTab('vendas').filter(v => CALC.vendaValida(v) && noPeriodo(v.data));
const itensDe = vs => vs.flatMap(v => (v.itens ?? []).map(i => ({...i, v})));
const brutoItem = i => Math.round((i.qtd ?? 0) * (i.preco ?? 0));
const liqItem = i => brutoItem(i) - (i.desconto ?? 0);
const somar = (l, f) => l.reduce((s, x) => s + (f(x) || 0), 0);
const pct = (a, b) => b ? a / b * 100 : 0;
const agrupar = (l, chave) => { const m = new Map(); for (const x of l) { const k = chave(x) || '(não informado)'; if (!m.has(k)) m.set(k, []); m.get(k).push(x); } return [...m]; };
const periodoTxt = () => `Período: ${dataBr(periodoRel.de)} a ${dataBr(periodoRel.ate)}`;
const SEM = ' · Sem movimento no período: os dados chegam com o PDV e os lançamentos';
const C = (t, tipo) => ({t, tipo});
const mk = (titulo, arquivo, colunas, linhas, extra = {}) => ({titulo, arquivo, subtitulo:(extra.semPeriodo ? '' : periodoTxt()) + (linhas.length || extra.semAviso ? '' : SEM), colunas, linhas, ...extra});
const diasPeriodo = () => Math.max(1, Math.round((Date.parse(periodoRel.ate) - Date.parse(periodoRel.de)) / 864e5) + 1);
const descCliente = v => v.clienteNome || 'Consumidor';
const nomeProduto = id => todosProdutos().find(p => p.id === id)?.descricao ?? '';
const classeAbc = acum => acum <= 80 ? 'A' : acum <= 95 ? 'B' : 'C';
const mais7 = d => new Date(Date.parse(d) - 7 * 864e5).toISOString().slice(0, 10);

function resumoDoDia(dia) {
 const todas = lerTab('vendas').filter(v => diaDe(v.data) === dia), ok = todas.filter(v => v.status !== 'cancelada' && v.status !== 'aberta');
 const bruto = somar(itensDe(ok), brutoItem), desc = somar(itensDe(ok), i => i.desconto) + somar(ok, v => v.desconto), dev = somar(ok, v => v.devolvido), canc = somar(todas.filter(v => v.status === 'cancelada'), v => v.total);
 const liq = bruto - desc - dev;
 return {bruto, desc, canc, dev, liq, n:ok.length, ticket:ok.length ? Math.round(liq / ok.length) : 0};
}
const baixasDoTitulo = c => c.baixas ?? (c.pago > 0 ? [{data:diaDe(c.dataPagamento), em:c.dataPagamento, valor:c.pago, forma:c.forma}] : []);
const cobrancaAberta = () => lerTab('contasReceber').filter(c => !(c.pago >= c.valor));

const relatoriosGestao = [
 // ----- painel -----
 {id:'painel-dia', grupo:'Painel do dia', nome:'Painel do dia', desc:'Vendas líquidas, recebido, a receber, margem e reposição.', icone:'grafico', gerar() {
  const hj = hoje(), r = resumoDoDia(hj), vs = lerTab('vendas').filter(v => diaDe(v.data) === hj && v.status !== 'cancelada' && v.status !== 'aberta');
  const custo = somar(itensDe(vs), i => Math.round((i.qtd ?? 0) * (i.custo ?? 0)));
  const rec = recebidoNoDia(hj), aReceber = somar(cobrancaAberta(), c => c.valor - (c.pago ?? 0)), repor = todosProdutos().filter(p => p.ativo && p.minimo > 0 && p.estoque < p.minimo).length;
  return mk('Painel do dia', 'painel-do-dia', [C('Indicador'), C('Valor'), C('Onde ver os registros')], [['Vendas líquidas de hoje', brl(r.liq), 'Resumo diário de vendas'], ['Recebido hoje', brl(somar(rec, x => x[3])), 'Recebido hoje (quem pagou, quando e como)'],
   ['Saldo a receber', brl(aReceber), 'Contas a receber'], ['Margem bruta de hoje', `${brl(r.liq - custo)} (${pct(r.liq - custo, r.liq).toFixed(1).replace('.', ',')}%)`, 'Margem bruta e CMV'], ['Produtos que precisam de reposição', String(repor), 'Estoque abaixo do mínimo']],
   {semPeriodo:true, subtitulo:'Hoje, ' + dataBr(hj), semAviso:true});
 }},
 {id:'recebido-hoje', grupo:'Painel do dia', nome:'Recebido hoje', desc:'Quem pagou, quanto, horário e forma, inclusive de vendas de outros dias.', icone:'financeiro', gerar() {
  const l = recebidoNoDia(hoje());
  return mk('Recebido hoje', 'recebido-hoje', [C('Horário'), C('Cliente'), C('Forma'), C('Valor', 'moeda'), C('Origem')], l.map(x => [x[0], x[1], x[2], x[3], x[4]]), {semPeriodo:true, subtitulo:'Hoje, ' + dataBr(hoje()) + (l.length ? '' : SEM), semAviso:true, resumo:[['Total recebido', brl(somar(l, x => x[3]))]]});
 }},
 // ----- vendas -----
 {id:'resumo-diario', grupo:'Vendas', nome:'Resumo diário de vendas', desc:'Brutas, descontos, cancelamentos, líquidas e ticket; compara com a semana anterior.', icone:'vendas', gerar() {
  const a = resumoDoDia(periodoRel.ate), b = resumoDoDia(mais7(periodoRel.ate)), linha = (n, k, tipo) => [n, a[k], b[k], tipo === 'pct' ? 0 : pct(a[k] - b[k], Math.abs(b[k]))];
  return mk('Resumo diário de vendas', 'resumo-diario-de-vendas', [C('Indicador'), C(dataBr(periodoRel.ate), 'moeda'), C('Mesmo dia na semana anterior', 'moeda'), C('Variação', 'pct')],
   [linha('Vendas brutas', 'bruto'), linha('Descontos', 'desc'), linha('Cancelamentos', 'canc'), linha('Devoluções', 'dev'), linha('Vendas líquidas', 'liq'), ['Quantidade de vendas', a.n, b.n, pct(a.n - b.n, b.n)], linha('Ticket médio', 'ticket')]
    .map(l => l[0] === 'Quantidade de vendas' ? [l[0], String(l[1]), String(l[2]), l[3]] : l), {subtitulo:'Dia ' + dataBr(periodoRel.ate), semAviso:true});
 }},
 {id:'vendas-vendedor', grupo:'Vendas', nome:'Vendas por período e vendedor', desc:'Faturamento, ticket e comissão por vendedor.', icone:'pessoas', gerar() {
  const vs = vendasValidas(), com = Object.fromEntries(lerTab('funcionarios').map(f => [f.id, f.comissao ?? 0]));
  const l = agrupar(vs, v => v.vendedor).map(([n, g]) => { const t = somar(g, x => x.total); return [n, g.length, t, g.length ? Math.round(t / g.length) : 0, Math.round(t * (com[g[0].vendedorId] ?? 0) / 100)]; }).sort((a, b) => b[2] - a[2]);
  return mk('Vendas por período e vendedor', 'vendas-por-vendedor', [C('Vendedor'), C('Vendas', 'int'), C('Valor', 'moeda'), C('Ticket médio', 'moeda'), C('Comissão', 'moeda')], l, {resumo:[['Total', brl(somar(l, x => x[2]))]]});
 }},
 {id:'ticket-medio', grupo:'Vendas', nome:'Ticket médio', desc:'Valor médio e itens por venda, dia a dia.', icone:'grafico', gerar() {
  const l = agrupar(vendasValidas(), v => diaDe(v.data)).sort((a, b) => a[0].localeCompare(b[0])).map(([d, g]) => { const t = somar(g, x => x.total), it = somar(g, x => somar(x.itens ?? [], i => i.qtd)); return [dataBr(d), g.length, t, Math.round(t / g.length), it / g.length]; });
  return mk('Ticket médio', 'ticket-medio', [C('Dia'), C('Vendas', 'int'), C('Valor', 'moeda'), C('Ticket médio', 'moeda'), C('Itens por venda', 'num')], l);
 }},
 {id:'vendas-forma', grupo:'Vendas', nome:'Vendas por forma de pagamento', desc:'Quantidade e valor por forma; mostra cada parte do pagamento misto.', icone:'financeiro', gerar() {
  const pg = vendasValidas().flatMap(v => (v.pagamentos ?? []).map(p => ({...p, v}))), tot = somar(pg, p => p.valor);
  const l = agrupar(pg, p => p.forma).map(([f, g]) => [f, g.length, somar(g, p => p.valor), pct(somar(g, p => p.valor), tot)]).sort((a, b) => b[2] - a[2]);
  return mk('Vendas por forma de pagamento', 'vendas-por-forma-de-pagamento', [C('Forma'), C('Pagamentos', 'int'), C('Valor', 'moeda'), C('%', 'pct')], l, {resumo:[['Total', brl(tot)]]});
 }},
 {id:'vendas-produto', grupo:'Vendas', nome:'Vendas por produto', desc:'Quantidade, faturamento, descontos e margem por produto.', icone:'cubo', gerar() {
  const l = agrupar(itensDe(vendasValidas()), i => i.descricao).map(([n, g]) => { const f = somar(g, liqItem), c = somar(g, i => Math.round((i.qtd ?? 0) * (i.custo ?? 0))); return [n, somar(g, i => i.qtd), somar(g, i => i.desconto), f, f - c, pct(f - c, f)]; }).sort((a, b) => b[3] - a[3]);
  return mk('Vendas por produto', 'vendas-por-produto', [C('Produto'), C('Quantidade', 'num'), C('Descontos', 'moeda'), C('Faturamento', 'moeda'), C('Margem', 'moeda'), C('Margem %', 'pct')], l);
 }},
 {id:'vendas-grupo', grupo:'Vendas', nome:'Vendas por grupo (categoria)', desc:'Faturamento e margem por categoria.', icone:'categorias', gerar() {
  const l = agrupar(itensDe(vendasValidas()), i => rotuloRef('categorias', i.categoriaId)).map(([n, g]) => { const f = somar(g, liqItem), c = somar(g, i => Math.round((i.qtd ?? 0) * (i.custo ?? 0))); return [n, somar(g, i => i.qtd), f, f - c, pct(f - c, f)]; }).sort((a, b) => b[2] - a[2]);
  return mk('Vendas por grupo', 'vendas-por-grupo', [C('Categoria'), C('Quantidade', 'num'), C('Faturamento', 'moeda'), C('Margem', 'moeda'), C('Margem %', 'pct')], l);
 }},
 {id:'vendas-hora', grupo:'Vendas', nome:'Vendas por faixa de horário', desc:'Horários de pico.', icone:'relogio', gerar() {
  const l = agrupar(vendasValidas(), v => String(CALC.horaLocal(v.data)).padStart(2, '0') + ':00').sort((a, b) => a[0].localeCompare(b[0])).map(([h, g]) => [h, g.length, somar(g, x => x.total)]);
  return mk('Vendas por faixa de horário', 'vendas-por-horario', [C('Hora'), C('Vendas', 'int'), C('Valor', 'moeda')], l);
 }},
 {id:'margem-cmv', grupo:'Vendas', nome:'Margem bruta e CMV', desc:'Receita líquida, custo da mercadoria vendida e margem.', icone:'financeiro', gerar() {
  const l = agrupar(itensDe(vendasValidas()), i => i.descricao).map(([n, g]) => { const r = somar(g, liqItem), c = somar(g, i => Math.round((i.qtd ?? 0) * (i.custo ?? 0))); return [n, somar(g, i => i.qtd), r, c, r - c, pct(r - c, r)]; }).sort((a, b) => a[5] - b[5]);
  const r = somar(l, x => x[2]), c = somar(l, x => x[3]);
  return mk('Margem bruta e custo da mercadoria vendida (CMV)', 'margem-bruta-cmv', [C('Produto'), C('Qtd.', 'num'), C('Receita líquida', 'moeda'), C('CMV', 'moeda'), C('Margem', 'moeda'), C('Margem %', 'pct')], l, {subtitulo:periodoTxt() + ' · do menor para o maior percentual' + (l.length ? '' : SEM), resumo:[['Receita', brl(r)], ['CMV', brl(c)], ['Margem bruta', `${brl(r - c)} (${pct(r - c, r).toFixed(1).replace('.', ',')}%)`]]});
 }},
 {id:'abc-produtos', grupo:'Vendas', nome:'Curva ABC de produtos', desc:'Classe A, B e C pelo faturamento.', icone:'grafico', gerar() {
  const g = agrupar(itensDe(vendasValidas()), i => i.descricao).map(([n, x]) => [n, somar(x, liqItem)]).sort((a, b) => b[1] - a[1]), tot = somar(g, x => x[1]); let ac = 0;
  return mk('Curva ABC de produtos', 'curva-abc-de-produtos', [C('Produto'), C('Faturamento', 'moeda'), C('% do total', 'pct'), C('% acumulado', 'pct'), C('Classe')], g.map(([n, v]) => { ac += pct(v, tot); return [n, v, pct(v, tot), ac, classeAbc(ac - pct(v, tot) + 0.0001)]; }), {subtitulo:periodoTxt() + ' · A até 80%, B até 95%, C o restante' + (g.length ? '' : SEM)});
 }},
 {id:'abc-clientes', grupo:'Vendas', nome:'Curva ABC de clientes', desc:'Clientes por relevância no faturamento.', icone:'pessoas', gerar() {
  const g = agrupar(vendasValidas(), descCliente).map(([n, x]) => [n, somar(x, v => v.total), x.length]).sort((a, b) => b[1] - a[1]), tot = somar(g, x => x[1]); let ac = 0;
  return mk('Curva ABC de clientes', 'curva-abc-de-clientes', [C('Cliente'), C('Compras', 'int'), C('Faturamento', 'moeda'), C('% acumulado', 'pct'), C('Classe')], g.map(([n, v, q]) => { const ant = ac; ac += pct(v, tot); return [n, q, v, ac, classeAbc(ant + 0.0001)]; }));
 }},
 {id:'vendas-cliente', grupo:'Vendas', nome:'Vendas por cliente (atacado)', desc:'Compras, última compra e valor por cliente.', icone:'pessoas', gerar() {
  const l = agrupar(vendasValidas(), descCliente).map(([n, g]) => [n, g.length, somar(g, v => somar(v.itens ?? [], i => i.qtd)), somar(g, v => v.total), dataBr(g.map(v => diaDe(v.data)).sort().pop())]).sort((a, b) => b[3] - a[3]);
  return mk('Vendas por cliente', 'vendas-por-cliente', [C('Cliente'), C('Compras', 'int'), C('Itens', 'num'), C('Valor', 'moeda'), C('Última compra')], l);
 }},
 {id:'cancelamentos', grupo:'Vendas', nome:'Cancelamentos, descontos e devoluções', desc:'Valor, motivo, operador e quem autorizou.', icone:'listagem', gerar() {
  const todas = lerTab('vendas').filter(v => noPeriodo(v.data)), l = [];
  for (const v of todas) {
   if (v.status === 'cancelada') l.push([v.data, 'Cancelamento', v.operador, v.autorizadoPor, v.motivo, v.total]);
   if (v.status !== 'cancelada' && (v.desconto || somar(v.itens ?? [], i => i.desconto))) l.push([v.data, 'Desconto', v.operador, v.autorizadoPor, v.motivo, (v.desconto ?? 0) + somar(v.itens ?? [], i => i.desconto)]);
   for (const d of v.devolucoes ?? []) l.push([v.data, 'Devolução: ' + d.descricao, v.operador, v.autorizadoPor, d.motivo, d.valor]);
  }
  l.sort((a, b) => String(b[0]).localeCompare(String(a[0])));
  return mk('Cancelamentos, descontos e devoluções', 'cancelamentos-descontos-devolucoes', [C('Quando'), C('Tipo'), C('Operador'), C('Autorizado por'), C('Motivo'), C('Valor', 'moeda')], l.map(x => [dataHoraBr(x[0]), ...x.slice(1)]), {resumo:[['Total', brl(somar(l, x => x[5]))]]});
 }},
 {id:'promocoes', grupo:'Vendas', nome:'Desempenho das promoções', desc:'Itens vendidos em promoção e desconto concedido.', icone:'promocao', gerar() {
  const l = agrupar(itensDe(vendasValidas()).filter(i => i.promocao), i => i.promocao).map(([n, g]) => [n, somar(g, i => i.qtd), somar(g, i => i.desconto), somar(g, liqItem)]);
  return mk('Desempenho das promoções', 'desempenho-das-promocoes', [C('Promoção'), C('Quantidade', 'num'), C('Desconto concedido', 'moeda'), C('Faturamento', 'moeda')], l);
 }},
 {id:'funil', grupo:'Vendas', nome:'Funil de vendas (CRM)', desc:'Conversão de leads em cada etapa.', icone:'grafico', gerar() {
  const etapas = ['Lead', 'Contato', 'Proposta', 'Negociação', 'Fechado'], leads = lerTab('leads'); let ant = 0;
  const l = etapas.map((e, i) => { const n = leads.filter(x => etapas.indexOf(x.etapa) >= i).length; const r = [e, n, i ? pct(n, ant) : 100]; ant = n; return r; });
  return mk('Funil de vendas (CRM)', 'funil-de-vendas', [C('Etapa'), C('Leads', 'int'), C('Conversão da etapa anterior', 'pct')], l, {semPeriodo:true, semAviso:true, subtitulo:leads.length ? '' : 'Sem leads cadastrados: o CRM entra numa etapa própria'});
 }},
 // ----- caixa e recebimentos -----
 {id:'fechamento-caixa', grupo:'Caixa e recebimentos', nome:'Fechamento e conferência de caixa', desc:'Esperado × informado e diferença por caixa, operador e turno.', icone:'financeiro', gerar() {
  const vs = lerTab('vendas'), l = lerTab('caixas').filter(c => noPeriodo(c.data)).map(c => {
   const din = somar(vs.filter(v => v.caixaSessao === c.id && v.status !== 'cancelada'), v => somar((v.pagamentos ?? []).filter(p => /dinheiro/i.test(p.forma)), p => p.valor));
   const esp = (c.abertura ?? 0) + din + (c.recebimentos ?? 0) + (c.suprimentos ?? 0) - (c.sangrias ?? 0);
   return [dataBr(diaDe(c.data)), c.caixa, c.operador, c.turno, c.abertura ?? 0, din, c.recebimentos ?? 0, c.suprimentos ?? 0, c.sangrias ?? 0, esp, c.informado ?? 0, (c.informado ?? 0) - esp];
  });
  return mk('Fechamento e conferência de caixa', 'fechamento-de-caixa', [C('Data'), C('Caixa'), C('Operador'), C('Turno'), C('Abertura', 'moeda'), C('Vendas em dinheiro', 'moeda'), C('Recebimentos', 'moeda'), C('Suprimentos', 'moeda'), C('Sangrias', 'moeda'), C('Esperado', 'moeda'), C('Informado', 'moeda'), C('Diferença', 'moeda')], l, {resumo:[['Diferença total', brl(somar(l, x => x[11]))]]});
 }},
 {id:'conciliacao', grupo:'Caixa e recebimentos', nome:'Valores a receber e conciliação', desc:'Venda, taxa, líquido, previsão, recebido e divergência (cartão, TEF, aplicativos).', icone:'financeiro', gerar() {
  const l = vendasValidas().flatMap(v => (v.pagamentos ?? []).filter(p => !/dinheiro/i.test(p.forma)).map(p => { const liq = (p.valor ?? 0) - (p.taxa ?? 0); return [dataBr(diaDe(v.data)), p.forma, p.valor ?? 0, p.taxa ?? 0, liq, p.previsto ? dataBr(p.previsto) : '', p.recebido ?? 0, p.recebido == null ? 0 : p.recebido - liq]; }));
  return mk('Valores a receber e conciliação', 'conciliacao-de-recebimentos', [C('Data'), C('Forma'), C('Venda', 'moeda'), C('Taxa', 'moeda'), C('Líquido', 'moeda'), C('Previsto'), C('Recebido', 'moeda'), C('Divergência', 'moeda')], l, {resumo:[['A receber (líquido)', brl(somar(l, x => x[4]))], ['Divergência total', brl(somar(l, x => x[7]))]]});
 }},
 {id:'formas-taxas', grupo:'Caixa e recebimentos', nome:'Formas de pagamento com e sem taxa', desc:'Quanto entrou por forma: valor da venda, taxa da maquininha/Pix/crédito e o líquido que fica.', icone:'financeiro', gerar() {
  const m = new Map(); for (const v of vendasValidas()) for (const p of v.pagamentos ?? []) { const k = CALC.formaDe(p), x = m.get(k) ?? [k, 0, 0, 0, 0]; x[1]++; x[2] += p.valor ?? 0; x[3] += p.taxa ?? 0; x[4] += (p.valor ?? 0) - (p.taxa ?? 0); m.set(k, x); }
  const l = [...m.values()].sort((a, b) => b[2] - a[2]).map(x => [...x, x[2] ? x[3] / x[2] * 100 : 0]);
  return mk('Formas de pagamento com e sem taxa', 'formas-com-e-sem-taxa', [C('Forma'), C('Pagamentos', 'int'), C('Com taxa (bruto)', 'moeda'), C('Taxa', 'moeda'), C('Sem taxa (líquido)', 'moeda'), C('Taxa média', 'pct')], l,
   {resumo:[['Bruto', brl(somar(l, x => x[2]))], ['Taxas', brl(somar(l, x => x[3]))], ['Líquido', brl(somar(l, x => x[4]))]], grafico:{tipo:'barras', titulo:'Taxa por forma', rotulos:l.map(x => x[0].slice(0, 14)), valores:l.map(x => x[3]), moeda:true}});
 }},
 {id:'agenda-recebiveis', grupo:'Caixa e recebimentos', nome:'Agenda de recebíveis (cartão, Pix, crédito)', desc:'O que cai em cada dia, já sem a taxa, pelas vendas do período (parcela a parcela quando a forma recebe parcelado).', icone:'calendario', gerar() {
  const dias = new Map(); for (const v of vendasValidas()) for (const p of v.pagamentos ?? []) { if (/dinheiro/i.test(p.tipo || p.forma)) continue; for (const r of p.recebimentos ?? [{dia:p.previsto || diaDe(v.data), valor:(p.valor ?? 0) - (p.taxa ?? 0)}]) { const k = (r.dia || diaDe(v.data)) + '|' + CALC.formaDe(p), x = dias.get(k) ?? [r.dia || diaDe(v.data), CALC.formaDe(p), 0, 0]; x[2]++; x[3] += r.valor; dias.set(k, x); } }
  const l = [...dias.values()].sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1])).map(x => [dataBr(x[0]), x[1], x[2], x[3]]);
  return mk('Agenda de recebíveis', 'agenda-de-recebiveis', [C('Dia'), C('Forma'), C('Recebimentos', 'int'), C('Líquido previsto', 'moeda')], l, {resumo:[['Total líquido previsto', brl(somar(l, x => x[3]))]], subtitulo:periodoTxt() + ' · vendas do período; os dias podem ser futuros'});
 }},
 // ----- financeiro -----
 {id:'fluxo-caixa', grupo:'Financeiro', nome:'Fluxo de caixa', desc:'Entradas e saídas realizadas e previstas, com saldo acumulado.', icone:'financeiro', gerar() {
  const dias = new Map(), pon = (d, e, s) => { const a = dias.get(d) ?? [0, 0]; a[0] += e; a[1] += s; dias.set(d, a); };
  for (const c of lerTab('contasReceber')) { for (const b of baixasDoTitulo(c)) if (b.valor > 0 && noPeriodo(b.data ?? b.em)) pon(diaDe(b.data ?? b.em), b.valor, 0); if (c.valor > (c.pago ?? 0) && noPeriodo(c.vencimento)) pon(diaDe(c.vencimento), c.valor - (c.pago ?? 0), 0); }
  for (const c of lerTab('contasPagar')) { for (const b of baixasDoTitulo(c)) if (b.valor > 0 && noPeriodo(b.data ?? b.em)) pon(diaDe(b.data ?? b.em), 0, b.valor); if (c.valor > (c.pago ?? 0) && noPeriodo(c.vencimento)) pon(diaDe(c.vencimento), 0, c.valor - (c.pago ?? 0)); }
  for (const v of vendasValidas()) pon(diaDe(v.data), somar((v.pagamentos ?? []).filter(p => /dinheiro|pix|d[eé]bito/i.test(p.forma)), p => p.valor), 0);
  let saldo = 0;
  return mk('Fluxo de caixa', 'fluxo-de-caixa', [C('Dia'), C('Entradas', 'moeda'), C('Saídas', 'moeda'), C('Saldo do dia', 'moeda'), C('Saldo acumulado', 'moeda')], [...dias].sort((a, b) => a[0].localeCompare(b[0])).map(([d, [e, s]]) => { saldo += e - s; return [dataBr(d), e, s, e - s, saldo]; }),
   {subtitulo:periodoTxt() + ' · dias futuros mostram o previsto (títulos em aberto)' + (dias.size ? '' : SEM)});
 }},
 {id:'dre', grupo:'Financeiro', nome:'DRE gerencial', desc:'Receita, custo, despesas e resultado do período.', icone:'financeiro', gerar() {
  const vs = vendasValidas(), it = itensDe(vs), bruto = somar(it, brutoItem), desc = somar(it, i => i.desconto) + somar(vs, v => v.desconto), dev = somar(vs, v => v.devolvido), liq = bruto - desc - dev, cmv = somar(it, i => Math.round((i.qtd ?? 0) * (i.custo ?? 0)));
  const desp = lerTab('contasPagar').flatMap(c => baixasDoTitulo(c).filter(b => b.valor > 0 && noPeriodo(b.data ?? b.em)).map(b => ({tipo:c.tipo, pago:b.valor}))), porTipo = agrupar(desp, c => c.tipo).map(([n, g]) => ['   (−) ' + n, -somar(g, c => c.pago)]);
  const totDesp = somar(desp, c => c.pago), lucroBruto = liq - cmv;
  return mk('DRE gerencial', 'dre-gerencial', [C('Conta'), C('Valor', 'moeda')], [['Receita bruta', bruto], ['(−) Descontos', -desc], ['(−) Devoluções', -dev], ['Receita líquida', liq], ['(−) Custo da mercadoria vendida', -cmv], ['Lucro bruto', lucroBruto], ...porTipo, ['(−) Total de despesas', -totDesp], ['Resultado do período (lucro ou prejuízo)', lucroBruto - totDesp]],
   {semAviso:true, resumo:[[lucroBruto - totDesp >= 0 ? 'Lucro' : 'Prejuízo', brl(Math.abs(lucroBruto - totDesp))]]});
 }},
 {id:'contas-pagar', grupo:'Financeiro', nome:'Contas a pagar', desc:'Compromissos por vencimento.', icone:'financeiro', gerar() { return listaTitulos('contasPagar', 'Contas a pagar', 'Fornecedor', 'contas-a-pagar'); }},
 {id:'contas-receber', grupo:'Financeiro', nome:'Contas a receber', desc:'Valores pendentes de clientes por vencimento.', icone:'financeiro', gerar() { return listaTitulos('contasReceber', 'Contas a receber', 'Cliente', 'contas-a-receber'); }},
 {id:'inadimplencia', grupo:'Financeiro', nome:'Inadimplência', desc:'Títulos vencidos e clientes em atraso.', icone:'financeiro', gerar() {
  const hj = hoje(), l = cobrancaAberta().filter(c => diaDe(c.vencimento) < hj).map(c => [c.cliente, c.titulo ?? '', dataBr(diaDe(c.vencimento)), Math.round((Date.parse(hj) - Date.parse(diaDe(c.vencimento))) / 864e5), c.valor - (c.pago ?? 0)]).sort((a, b) => b[3] - a[3]);
  return mk('Inadimplência', 'inadimplencia', [C('Cliente'), C('Título'), C('Vencimento'), C('Dias em atraso', 'int'), C('Valor devido', 'moeda')], l, {semPeriodo:true, subtitulo:'Posição em ' + dataBr(hj) + (l.length ? '' : SEM), semAviso:true, resumo:[['Total em atraso', brl(somar(l, x => x[4]))], ['Clientes', String(new Set(l.map(x => x[0])).size)]]});
 }},
 // ----- estoque e compras -----
 {id:'posicao-estoque', grupo:'Estoque e compras', nome:'Posição de estoque (inventário)', desc:'Quantidade atual e valor parado em mercadorias.', icone:'estoque', gerar() {
  const l = todosProdutos().filter(p => p.ativo && p.estoque > 0).sort((a, b) => b.estoque * b.custo - a.estoque * a.custo);
  return mk('Posição de estoque', 'posicao-de-estoque', [C('Código'), C('Descrição'), C('Un.'), C('Estoque', 'num'), C('Custo', 'moeda'), C('Valor em estoque', 'moeda'), C('Valor de venda', 'moeda')], l.map(p => [p.codigo, p.descricao, rotuloRef('unidades', p.unidadeId, 'sigla'), p.estoque, p.custo, Math.round(p.estoque * p.custo), Math.round(p.estoque * p.precoVarejo)]),
   {semPeriodo:true, subtitulo:'Posição em ' + dataBr(hoje()), semAviso:true, resumo:[['Valor parado (custo)', brl(somar(l, p => Math.round(p.estoque * p.custo)))], ['Valor de venda', brl(somar(l, p => Math.round(p.estoque * p.precoVarejo)))]]});
 }},
 {id:'giro', grupo:'Estoque e compras', nome:'Giro de estoque e cobertura', desc:'Velocidade de saída e dias de cobertura.', icone:'estoque', gerar() {
  const vend = new Map(agrupar(itensDe(vendasValidas()), i => i.produtoId).map(([k, g]) => [k, somar(g, i => i.qtd)])), dias = diasPeriodo();
  const l = todosProdutos().filter(p => p.ativo && vend.has(p.id)).map(p => { const q = vend.get(p.id), media = q / dias; return [p.codigo, p.descricao, q, media, p.estoque, p.estoque ? q / p.estoque : 0, media ? p.estoque / media : 0]; }).sort((a, b) => b[5] - a[5]);
  return mk('Giro de estoque e cobertura', 'giro-de-estoque', [C('Código'), C('Descrição'), C('Vendido', 'num'), C('Média por dia', 'num'), C('Estoque', 'num'), C('Giro', 'num'), C('Cobertura (dias)', 'num')], l);
 }},
 {id:'parados', grupo:'Estoque e compras', nome:'Produtos parados', desc:'Com estoque e sem nenhuma venda no período.', icone:'estoque', gerar() {
  const temVendas = lerTab('vendas').length > 0, vend = new Set(itensDe(vendasValidas()).map(i => i.produtoId));
  const l = temVendas ? todosProdutos().filter(p => p.ativo && p.estoque > 0 && !vend.has(p.id)).map(p => [p.codigo, p.descricao, p.estoque, Math.round(p.estoque * p.custo)]) : [];
  return mk('Produtos parados', 'produtos-parados', [C('Código'), C('Descrição'), C('Estoque', 'num'), C('Valor parado', 'moeda')], l, {resumo:[['Valor parado', brl(somar(l, x => x[3]))]]});
 }},
 {id:'sugestao-compras', grupo:'Estoque e compras', nome:'Sugestão de compras', desc:'Estoque mínimo × média de vendas: o que pedir aos fornecedores.', icone:'estoque', gerar() {
  const COBERTURA = 15, vend = new Map(agrupar(itensDe(vendasValidas()), i => i.produtoId).map(([k, g]) => [k, somar(g, i => i.qtd)])), dias = diasPeriodo();
  const l = todosProdutos().filter(p => p.ativo && p.tipo !== 'servico').map(p => { const media = (vend.get(p.id) ?? 0) / dias, alvo = Math.max(p.minimo || 0, Math.ceil(media * COBERTURA)), sug = Math.max(0, alvo - p.estoque); return [p.codigo, p.descricao, p.estoque, p.minimo || 0, media, sug, Math.round(sug * p.custo)]; }).filter(x => x[5] > 0).sort((a, b) => b[6] - a[6]);
  return mk('Sugestão de compras', 'sugestao-de-compras', [C('Código'), C('Descrição'), C('Estoque', 'num'), C('Mínimo', 'num'), C('Média por dia', 'num'), C('Sugerido', 'num'), C('Custo estimado', 'moeda')], l, {subtitulo:`Cobertura desejada: ${COBERTURA} dias · ${periodoTxt()}`, semAviso:true, resumo:[['Compra estimada', brl(somar(l, x => x[6]))]]});
 }},
 {id:'kardex', grupo:'Estoque e compras', nome:'Movimento de estoque (Kardex)', desc:'Entradas, vendas, devoluções, transferências e ajustes.', icone:'listagem', gerar() {
  const l = lerTab('movEstoque').filter(m => noPeriodo(m.data)).sort((a, b) => String(a.data).localeCompare(String(b.data)));
  return mk('Movimento de estoque (Kardex)', 'kardex', [C('Data'), C('Produto'), C('Tipo'), C('Quantidade', 'num'), C('Saldo', 'num'), C('Usuário'), C('Motivo')], l.map(m => [dataHoraBr(m.data), m.descricao ?? nomeProduto(m.produtoId), m.tipo, m.qtd, m.saldo, m.usuario ?? '', m.motivo ?? '']));
 }},
 {id:'inventario', grupo:'Estoque e compras', nome:'Inventário: contagem × sistema', desc:'Diferença entre a contagem física e o saldo.', icone:'estoque', gerar() {
  const l = lerTab('inventarios').filter(i => noPeriodo(i.data)).map(i => { const p = todosProdutos().find(x => x.id === i.produtoId); const sis = i.sistema ?? p?.estoque; return p ? [p.codigo, p.descricao, sis, i.contado, i.contado - sis, Math.round((i.contado - sis) * p.custo)] : null; }).filter(Boolean);
  return mk('Inventário: contagem × sistema', 'inventario', [C('Código'), C('Descrição'), C('Sistema', 'num'), C('Contado', 'num'), C('Diferença', 'num'), C('Valor', 'moeda')], l, {resumo:[['Diferença em valor', brl(somar(l, x => x[5]))]]});
 }},
 {id:'compras-fornecedor', grupo:'Estoque e compras', nome:'Compras por fornecedor', desc:'Histórico, custo anterior, custo atual e variação.', icone:'notas', gerar() {
  const todas = lerTab('compras').sort((a, b) => String(a.data).localeCompare(String(b.data))), ult = new Map(), l = [];
  for (const c of todas) { const k = c.produtoId + '|' + c.fornecedor, ant = ult.get(c.produtoId); if (noPeriodo(c.data)) l.push([c.fornecedor, c.descricao ?? nomeProduto(c.produtoId), dataBr(diaDe(c.data)), c.qtd, ant ?? 0, c.custo, ant ? pct(c.custo - ant, ant) : 0]); ult.set(c.produtoId, c.custo); }
  return mk('Compras por fornecedor', 'compras-por-fornecedor', [C('Fornecedor'), C('Produto'), C('Data'), C('Qtd.', 'num'), C('Custo anterior', 'moeda'), C('Custo atual', 'moeda'), C('Variação', 'pct')], l.sort((a, b) => a[0].localeCompare(b[0])));
 }},
 {id:'perdas', grupo:'Estoque e compras', nome:'Perdas e descartes', desc:'Vencimento, quebra e descarte, em quantidade e valor.', icone:'estoque', gerar() {
  const l = lerTab('movEstoque').filter(m => m.tipo === 'perda' && noPeriodo(m.data)).map(m => { const p = todosProdutos().find(x => x.id === m.produtoId); return [dataBr(diaDe(m.data)), m.descricao ?? p?.descricao ?? '', Math.abs(m.qtd), m.motivo ?? '', Math.round(Math.abs(m.qtd) * (p?.custo ?? 0))]; });
  return mk('Perdas e descartes', 'perdas-e-descartes', [C('Data'), C('Produto'), C('Quantidade', 'num'), C('Motivo'), C('Valor (custo)', 'moeda')], l, {resumo:[['Total perdido', brl(somar(l, x => x[4]))]]});
 }},
 // ----- fiscal -----
 {id:'documentos-fiscais', grupo:'Fiscal', nome:'Documentos fiscais', desc:'NF-e e NFC-e por situação, com a chave para baixar o XML.', icone:'notas', gerar() {
  const l = lerTab('documentosFiscais').filter(d => noPeriodo(d.data)).sort((a, b) => String(b.data).localeCompare(String(a.data)));
  return mk('Documentos fiscais', 'documentos-fiscais', [C('Data'), C('Tipo'), C('Série'), C('Número'), C('Situação'), C('Valor', 'moeda'), C('Chave de acesso')], l.map(d => [dataBr(diaDe(d.data)), d.tipo, d.serie, d.numero, d.situacao, d.valor, d.chave ?? '']),
   {resumo:['autorizada', 'rejeitada', 'cancelada', 'pendente'].map(s => [s[0].toUpperCase() + s.slice(1) + 's', String(l.filter(d => norm(d.situacao ?? '').startsWith(s.slice(0, 5))).length)])});
 }},
 // ----- delivery -----
 {id:'delivery-bairro', grupo:'Delivery', nome:'Pedidos por canal e bairro', desc:'Pedidos, valor e taxas por canal, bairro e horário.', icone:'veiculo', gerar() {
  const l = agrupar(vendasValidas().filter(v => v.canal === 'delivery' || v.canal === 'app'), v => (v.canal ?? '') + '|' + (v.entrega?.bairro ?? '')).map(([k, g]) => { const [c, b] = k.split('|'); return [c || '(não informado)', b || '(não informado)', g.length, somar(g, v => v.total), somar(g, v => v.entrega?.taxa), Math.round(somar(g, v => v.entrega?.minPreparo) / g.length)]; }).sort((a, b) => b[3] - a[3]);
  return mk('Pedidos por canal e bairro', 'pedidos-por-canal-e-bairro', [C('Canal'), C('Bairro'), C('Pedidos', 'int'), C('Valor', 'moeda'), C('Taxas', 'moeda'), C('Preparo médio (min)', 'int')], l);
 }},
 {id:'entregadores', grupo:'Delivery', nome:'Entregas por entregador', desc:'Entregas, tempo médio e acerto de dinheiro.', icone:'veiculo', gerar() {
  const l = agrupar(vendasValidas().filter(v => v.entrega?.entregador), v => v.entrega.entregador).map(([n, g]) => [n, g.length, somar(g, v => v.entrega.taxa), Math.round(somar(g, v => v.entrega.minEntrega) / g.length), somar(g, v => somar((v.pagamentos ?? []).filter(p => /dinheiro/i.test(p.forma)), p => p.valor))]);
  return mk('Entregas por entregador', 'entregas-por-entregador', [C('Entregador'), C('Entregas', 'int'), C('Taxas', 'moeda'), C('Tempo médio (min)', 'int'), C('Dinheiro a acertar', 'moeda')], l);
 }},
 {id:'delivery-sobra', grupo:'Delivery', nome:'Quanto sobra por pedido', desc:'Valor após comissão do aplicativo, desconto e custo de entrega.', icone:'financeiro', gerar() {
  const l = agrupar(vendasValidas().filter(v => v.canal === 'delivery' || v.canal === 'app'), v => v.canal).map(([c, g]) => { const t = somar(g, v => v.total), com = somar(g, v => Math.round(v.total * (v.comissaoCanalPct ?? 0) / 100)), d = somar(g, v => v.desconto), ent = somar(g, v => v.entrega?.taxaCusto ?? 0), cm = somar(itensDe(g), i => Math.round((i.qtd ?? 0) * (i.custo ?? 0))); return [c, g.length, t, com, d, ent, Math.round((t - com - ent - cm) / g.length)]; });
  return mk('Quanto sobra por pedido', 'sobra-por-pedido', [C('Canal'), C('Pedidos', 'int'), C('Valor', 'moeda'), C('Comissão', 'moeda'), C('Descontos', 'moeda'), C('Custo de entrega', 'moeda'), C('Sobra por pedido', 'moeda')], l);
 }},
 // ----- restaurante e balança -----
 {id:'mesas-garcom', grupo:'Restaurante e balança', nome:'Vendas por mesa, garçom e turno', desc:'Faturamento e ticket por mesa, comanda, garçom e turno.', icone:'setores', gerar() {
  const l = agrupar(vendasValidas().filter(v => v.mesa || v.garcom), v => (v.garcom ?? '') + '|' + (v.turno ?? '')).map(([k, g]) => { const [gc, t] = k.split('|'); return [gc || '(sem garçom)', t || '-', g.length, new Set(g.map(v => v.mesa)).size, somar(g, v => v.total), Math.round(somar(g, v => v.total) / g.length)]; }).sort((a, b) => b[4] - a[4]);
  return mk('Vendas por mesa, garçom e turno', 'vendas-por-mesa-garcom-turno', [C('Garçom'), C('Turno'), C('Contas', 'int'), C('Mesas', 'int'), C('Valor', 'moeda'), C('Ticket por conta', 'moeda')], l);
 }},
 {id:'contas-abertas', grupo:'Restaurante e balança', nome:'Contas abertas por mesa', desc:'Recebimentos parciais e saldo pendente.', icone:'setores', gerar() {
  const l = lerTab('vendas').filter(v => v.status === 'aberta').map(v => { const pago = somar(v.pagamentos ?? [], p => p.valor); return [v.mesa ?? v.comanda ?? '', v.garcom ?? '', dataHoraBr(v.data), v.total ?? 0, pago, (v.total ?? 0) - pago]; });
  return mk('Contas abertas por mesa', 'contas-abertas', [C('Mesa ou comanda'), C('Garçom'), C('Abertura'), C('Total', 'moeda'), C('Pago', 'moeda'), C('Saldo', 'moeda')], l, {semPeriodo:true, semAviso:true, subtitulo:'Posição em ' + dataBr(hoje()) + (l.length ? '' : SEM), resumo:[['Saldo pendente', brl(somar(l, x => x[5]))]]});
 }},
 // Taxa de serviço e couvert artístico (gravados na venda pelo caixa ao fechar a mesa/comanda) e as retiradas da auditoria.
 {id:'taxa-servico-garcom', grupo:'Restaurante e balança', nome:'Taxa de serviço e couvert por garçom', desc:'Quanto cada garçom gerou de taxa de serviço e couvert artístico, para o repasse.', icone:'setores', gerar() {
  const vs = vendasValidas().filter(v => v.taxaServico?.valor || v.couvert?.valor || v.mesa);
  const l = agrupar(vs, v => v.garcom || v.vendedor || v.operador).map(([g, x]) => [g, x.length, somar(itensDe(x), liqItem), somar(x, v => v.taxaServico?.valor), x.filter(v => v.mesa && !v.taxaServico?.valor).length, somar(x, v => (v.couvert?.h || 0) + (v.couvert?.m || 0)), somar(x, v => v.couvert?.valor), somar(x, v => (v.taxaServico?.valor || 0) + (v.couvert?.valor || 0))]).sort((a, b) => b[3] - a[3]);
  return mk('Taxa de serviço e couvert por garçom', 'taxa-servico-couvert-por-garcom', [C('Garçom'), C('Contas', 'int'), C('Consumo', 'moeda'), C('Taxa de serviço', 'moeda'), C('Contas sem taxa', 'int'), C('Pessoas (couvert)', 'int'), C('Couvert', 'moeda'), C('Total', 'moeda')], l,
   {resumo:[['Taxa de serviço', brl(somar(vs, v => v.taxaServico?.valor))], ['Couvert artístico', brl(somar(vs, v => v.couvert?.valor))], ['Contas', String(vs.length)]]});
 }},
 {id:'taxa-servico-contas', grupo:'Restaurante e balança', nome:'Taxa de serviço e couvert por conta', desc:'Cada mesa ou comanda fechada: consumo, percentual, taxa, couvert e total.', icone:'setores', gerar() {
  const vs = vendasValidas().filter(v => v.taxaServico?.valor || v.couvert?.valor || v.mesa).sort((a, b) => String(a.data).localeCompare(String(b.data)));
  const l = vs.map(v => [dataHoraBr(v.data), v.numero, v.mesa || '-', v.garcom || v.operador || '', somar(v.itens ?? [], liqItem), v.taxaServico?.pct ?? 0, v.taxaServico?.valor ?? 0, (v.couvert?.h || 0) + (v.couvert?.m || 0), v.couvert?.valor ?? 0, v.total ?? 0]);
  return mk('Taxa de serviço e couvert por conta', 'taxa-servico-couvert-por-conta', [C('Data'), C('Venda'), C('Mesa ou comanda'), C('Garçom'), C('Consumo', 'moeda'), C('% serviço', 'num'), C('Taxa de serviço', 'moeda'), C('Pessoas', 'int'), C('Couvert', 'moeda'), C('Total', 'moeda')], l,
   {resumo:[['Taxa de serviço', brl(somar(vs, v => v.taxaServico?.valor))], ['Couvert artístico', brl(somar(vs, v => v.couvert?.valor))]]});
 }},
 {id:'taxa-servico-retiradas', grupo:'Restaurante e balança', nome:'Taxa de serviço e couvert retirados', desc:'Quem tirou a taxa ou o couvert, de qual conta, quanto, o motivo e quem autorizou.', icone:'auditoria', gerar() {
  const l = lerTab('auditoria').filter(a => /^(Taxa de serviço retirada|Couvert retirado)/.test(a.acao || '') && noPeriodo(a.em)).sort((a, b) => String(b.em).localeCompare(String(a.em)));
  return mk('Taxa de serviço e couvert retirados', 'taxa-servico-couvert-retirados', [C('Quando'), C('O quê'), C('Conta, valor e motivo'), C('Usuário'), C('Autorizado por'), C('Caixa')], l.map(a => [dataHoraBr(a.em), a.acao, a.detalhe, a.usuario || '', a.autorizadoPor || '', a.caixa || '']),
   {resumo:[['Retiradas', String(l.length)]]});
 }},
 {id:'margem-prato', grupo:'Restaurante e balança', nome:'Custo e margem por prato', desc:'Pratos com ficha técnica: custo, venda e margem.', icone:'componentes', gerar() {
  const l = todosProdutos().filter(p => p.ativo && p.componentes.length).map(p => [p.codigo, p.descricao, p.componentes.length, p.custo, p.precoVarejo, p.precoVarejo - p.custo, margemLucro(p)]).sort((a, b) => a[6] - b[6]);
  return mk('Custo e margem por prato', 'custo-e-margem-por-prato', [C('Código'), C('Prato'), C('Ingredientes', 'int'), C('Custo', 'moeda'), C('Venda', 'moeda'), C('Lucro', 'moeda'), C('Margem', 'pct')], l, {semPeriodo:true, semAviso:true, subtitulo:'Pelo cadastro (ficha técnica) · ' + (l.length ? 'do menor para o maior percentual' : 'nenhum prato com ficha técnica cadastrada')});
 }},
 {id:'pesaveis', grupo:'Restaurante e balança', nome:'Produtos pesáveis', desc:'Quantidade em quilos e valor em reais.', icone:'balanca', gerar() {
  const pes = new Set(todosProdutos().filter(p => p.flags.balanca).map(p => p.id));
  const l = agrupar(itensDe(vendasValidas()).filter(i => pes.has(i.produtoId)), i => i.descricao).map(([n, g]) => [n, somar(g, i => i.qtd), somar(g, liqItem)]).sort((a, b) => b[2] - a[2]);
  return mk('Produtos pesáveis', 'produtos-pesaveis', [C('Produto'), C('Quantidade (kg)', 'num'), C('Valor', 'moeda')], l);
 }},
 // ----- pessoas e auditoria -----
 {id:'absenteismo', grupo:'Pessoas e auditoria', nome:'Absenteísmo, atrasos e horas trabalhadas', desc:'Faltas, atrasos e horas por funcionário.', icone:'relogio', gerar() {
  const l = agrupar(lerTab('ponto').filter(p => noPeriodo(p.data)), p => p.funcionario).map(([n, g]) => { const f = g.filter(x => x.situacao === 'falta').length; return [n, g.length, f, g.filter(x => x.situacao === 'atraso').length, somar(g, x => x.minutosAtraso), somar(g, x => x.horas), pct(f, g.length)]; });
  return mk('Absenteísmo, atrasos e horas trabalhadas', 'absenteismo', [C('Funcionário'), C('Dias', 'int'), C('Faltas', 'int'), C('Atrasos', 'int'), C('Minutos de atraso', 'int'), C('Horas trabalhadas', 'num'), C('Absenteísmo', 'pct')], l);
 }},
 {id:'turnover', grupo:'Pessoas e auditoria', nome:'Turnover (rotatividade)', desc:'Admissões, desligamentos e taxa de rotatividade.', icone:'pessoas', gerar() {
  const fs = lerTab('funcionarios'), adm = fs.filter(f => f.admissao && noPeriodo(f.admissao)), dem = fs.filter(f => f.demissao && noPeriodo(f.demissao)), ativos = fs.filter(f => !f.demissao || f.demissao > periodoRel.ate).length;
  const l = [...adm.map(f => [f.nome, 'Admissão', dataBr(f.admissao)]), ...dem.map(f => [f.nome, 'Desligamento', dataBr(f.demissao)])];
  return mk('Turnover (rotatividade)', 'turnover', [C('Funcionário'), C('Evento'), C('Data')], l, {semAviso:true, subtitulo:periodoTxt() + (l.length ? '' : ' · Nenhuma admissão ou desligamento no período'), resumo:[['Ativos', String(ativos)], ['Turnover', (ativos ? ((adm.length + dem.length) / 2 / ativos * 100) : 0).toFixed(1).replace('.', ',') + '%']]});
 }},
 {id:'aniversariantes', grupo:'Pessoas e auditoria', nome:'Aniversariantes', desc:'Funcionários que fazem aniversário no período.', icone:'pessoas', gerar() {
  const md = d => d.slice(5), de = md(periodoRel.de), ate = md(periodoRel.ate), l = lerTab('funcionarios').filter(f => f.nascimento && (de <= ate ? md(f.nascimento) >= de && md(f.nascimento) <= ate : md(f.nascimento) >= de || md(f.nascimento) <= ate)).map(f => [f.nome, dataBr(f.nascimento), f.telefone ?? '']);
  return mk('Aniversariantes', 'aniversariantes', [C('Nome'), C('Nascimento'), C('Telefone')], l, {semAviso:true});
 }},
 {id:'auditoria', grupo:'Pessoas e auditoria', nome:'Auditoria do sistema (logs)', desc:'Quem criou, alterou ou excluiu dados importantes.', icone:'config', gerar() {
  const a = lerTab('auditoria').map(x => [x.em, x.usuario, x.acao, x.tabela, x.registro ?? '', x.detalhe ?? '']);
  const h = todosProdutos().flatMap(p => p.historico.map(x => [x.em, x.usuario, 'Alterou', 'Produtos', p.descricao, x.texto]));
  const l = [...a, ...h].filter(x => noPeriodo(x[0])).sort((x, y) => String(y[0]).localeCompare(String(x[0])));
  return mk('Auditoria do sistema (logs)', 'auditoria-do-sistema', [C('Quando'), C('Usuário'), C('Ação'), C('Onde'), C('Registro'), C('Detalhe')], l.slice(0, 3000).map(x => [dataHoraBr(x[0]), ...x.slice(1)]));
 }}
];

function recebidoNoDia(dia) { // [horário, cliente, forma, valor, origem] — inclui recebimentos de vendas de outros dias
 const l = [], hora = iso => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString('pt-BR', {hour:'2-digit', minute:'2-digit'}); };
 for (const c of lerTab('contasReceber')) for (const b of baixasDoTitulo(c)) if (b.valor > 0 && diaDe(b.data ?? b.em) === dia) l.push([hora(b.em), c.cliente ?? '', b.forma ?? '', b.valor, 'Título de ' + dataBr(diaDe(c.emissao))]);
 for (const v of lerTab('vendas').filter(x => x.status !== 'cancelada' && x.status !== 'aberta' && diaDe(x.data) === dia)) for (const p of v.pagamentos ?? []) {
  const avista = /dinheiro|pix|d[eé]bito/i.test(p.forma), valor = avista ? p.valor : (diaDe(p.previsto) === dia ? p.recebido ?? 0 : 0);
  if (valor > 0) l.push([hora(v.data), descCliente(v), p.forma, valor, avista ? 'Venda de hoje' : 'Repasse de ' + dataBr(diaDe(v.data))]);
 }
 return l.sort((a, b) => a[0].localeCompare(b[0]));
}
function listaTitulos(tab, titulo, quem, arq) {
 const hj = hoje(), l = lerTab(tab).filter(c => noPeriodo(c.vencimento)).map(c => { const dev = c.valor - (c.pago ?? 0); return [c[quem === 'Cliente' ? 'cliente' : 'fornecedor'], c.titulo ?? '', dataBr(diaDe(c.vencimento)), c.valor, c.pago ?? 0, dev, dev <= 0 ? 'Quitado' : diaDe(c.vencimento) < hj ? 'Vencido' : 'A vencer', diaDe(c.vencimento)]; }).sort((a, b) => a[7].localeCompare(b[7]));
 return mk(titulo, arq, [C(quem), C('Título'), C('Vencimento'), C('Valor', 'moeda'), C('Pago', 'moeda'), C('Devido', 'moeda'), C('Situação')], l.map(x => x.slice(0, 7)), {subtitulo:periodoTxt() + ' (por vencimento)' + (l.length ? '' : SEM), semAviso:true, resumo:[['Em aberto', brl(somar(l, x => Math.max(0, x[5])))]]});
}
relatoriosCatalogo.push(...relatoriosGestao);
