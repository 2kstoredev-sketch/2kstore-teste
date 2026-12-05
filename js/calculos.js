'use strict';
// Regras de cálculo únicas da 2kStore. O mesmo arquivo roda na retaguarda (navegador), no 2K Service e na 2Kcloud,
// para os relatórios da loja e da Cloud saírem sempre iguais. Qualquer mudança de regra é feita SÓ aqui.
//
// Dia e hora: as datas ficam gravadas em UTC (ISO). O dia do relatório é o dia NO FUSO DA LOJA:
// uma venda às 22h de 29/11 em Fortaleza é 01h de 30/11 em UTC, mas pertence ao dia 29.
const CALC = (() => {
 const FUSO_PADRAO = 'America/Fortaleza';
 const fmts = new Map();
 const fmt = fuso => { let f = fmts.get(fuso); if (!f) { f = new Intl.DateTimeFormat('sv-SE', {timeZone:fuso, year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', second:'2-digit', hourCycle:'h23'}); fmts.set(fuso, f); } return f; };
 // "2026-11-29 22:05:00" no fuso da loja
 function local(iso, fuso = FUSO_PADRAO) {
  const t = Date.parse(iso); if (!Number.isFinite(t)) return '';
  return fmt(fuso || FUSO_PADRAO).format(new Date(t)).replace('T', ' ');
 }
 const diaLocal = (iso, fuso) => local(iso, fuso).slice(0, 10);
 const horaLocal = (iso, fuso) => Number(local(iso, fuso).slice(11, 13)) || 0;
 // Venda que entra em faturamento: concluída (não cancelada, não aberta, não orçamento).
 // 'alterada' = venda substituída por outra na alteração do caixa (a nova é que vale).
 const vendaValida = v => !!v && !['cancelada', 'aberta', 'orcamento', 'alterada'].includes(v.status);
 const brutoItem = i => Math.round((Number(i.qtd) || 0) * (Number(i.preco) || 0));
 const liquidoItem = i => brutoItem(i) - (Math.round(Number(i.desconto)) || 0);
 // Valor da venda = o total gravado pelo caixa (já com desconto e taxa de entrega).
 const valorVenda = v => Math.round(Number(v.total) || 0);
 const formaDe = p => String((p && typeof p.forma === 'object' ? p.forma?.descricao : p?.forma) || 'Não informado');
 // Comissão do item: % do produto, se tiver; senão % do vendedor. Produto marcado "não paga comissão" fica fora.
 function comissaoItem(i, produto, pctVendedor) {
  if (produto && produto.flags && produto.flags.comissao === false) return 0;
  const pct = produto && Number(produto.comissaoPct) > 0 ? Number(produto.comissaoPct) : Number(pctVendedor) || 0;
  return Math.round(liquidoItem(i) * pct / 100);
 }
 // Resumo de um conjunto de vendas (o que a Cloud confere com a loja, dia a dia).
 function resumoDia(vendas) {
  let qtd = 0, total = 0, canceladas = 0, valorCanceladas = 0;
  for (const v of vendas) { if (vendaValida(v)) { qtd++; total += valorVenda(v); } else if (v.status === 'cancelada') { canceladas++; valorCanceladas += valorVenda(v); } }
  return {qtd, total, canceladas, valorCanceladas};
 }
 // Valor por extenso para recibos: 123456 → "mil duzentos e trinta e quatro reais e cinquenta e seis centavos".
 function extenso(c) {
  const u = ['', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
  const d = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'], ce = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos'];
  const ate999 = n => { if (n === 100) return 'cem'; const p = []; if (n >= 100) p.push(ce[Math.floor(n / 100)]); const r = n % 100; if (r) p.push(r < 20 ? u[r] : d[Math.floor(r / 10)] + (r % 10 ? ' e ' + u[r % 10] : '')); return p.join(' e '); };
  // "e" antes do último grupo quando ele é menor que 100 ou centena redonda (mil e cem, um milhão e quinhentos mil).
  const inteiro = n => {
   if (!n) return 'zero';
   const g = [[1e9, 'bilhão', 'bilhões'], [1e6, 'milhão', 'milhões'], [1e3, 'mil', 'mil'], [1, '', '']], p = []; let resto = n;
   for (const [v, s, pl] of g) { const q = Math.floor(resto / v); resto %= v; if (q) p.push([q, v === 1e3 && q === 1 ? 'mil' : ate999(q) + (s ? ' ' + (q === 1 ? s : pl) : '')]); }
   return p.map(([q, t], i) => i === 0 ? t : (i === p.length - 1 && (q < 100 || q % 100 === 0) ? ' e ' : ' ') + t).join('');
  };
  c = Math.round(Math.abs(Number(c) || 0)); const r = Math.floor(c / 100), cs = c % 100, ri = r ? inteiro(r) : '';
  return [r ? ri + (r === 1 ? ' real' : /(lhão|lhões)$/.test(ri) ? ' de reais' : ' reais') : '', cs ? ate999(cs) + (cs === 1 ? ' centavo' : ' centavos') : ''].filter(Boolean).join(' e ') || 'zero real';
 }
 // Taxa e recebimentos de um pagamento, pela configuração da forma (Vendas › Formas de pagamento › Taxas e recebimento).
 // Devolve a taxa total, o líquido e cada recebimento previsto (dias depois da venda e valor líquido), em centavos.
 function taxasDaForma(forma, valor, parcelas = 1, diaVenda = '') {
  valor = Math.round(Number(valor) || 0); parcelas = Math.max(1, Math.min(Number(parcelas) || 1, Number(forma?.parcelasMax) || 1));
  const tabelaParc = {}; for (const m of String(forma?.taxasParcelas || '').matchAll(/(\d{1,2})\s*=\s*(\d+(?:[.,]\d+)?)/g)) tabelaParc[Number(m[1])] = Number(m[2].replace(',', '.'));
  const pct = parcelas > 1 && tabelaParc[parcelas] != null ? tabelaParc[parcelas] : Number(forma?.taxaPct) || 0;
  const taxa = valor > 0 ? Math.round(valor * pct / 100) + Math.round(Number(forma?.taxaFixa) || 0) : 0, liquido = valor - taxa;
  const prazo = Number(forma?.prazoDias) || 0, intervalo = Number(forma?.intervaloParcelas) || 30, dia = d => { if (!diaVenda) return ''; const x = new Date(diaVenda + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + d); return x.toISOString().slice(0, 10); };
  let rec;
  if (parcelas > 1 && forma?.recebeParcelado) { const base = Math.floor(liquido / parcelas); rec = Array.from({length:parcelas}, (_, i) => ({dias:prazo + i * intervalo, valor:i === parcelas - 1 ? liquido - base * (parcelas - 1) : base})); }
  else rec = [{dias:prazo, valor:liquido}];
  return {pct, taxa, liquido, parcelas, recebimentos:rec.map(r => ({...r, dia:dia(r.dias)}))};
 }
 return {taxasDaForma, extenso, FUSO_PADRAO, local, diaLocal, horaLocal, vendaValida, brutoItem, liquidoItem, valorVenda, formaDe, comissaoItem, resumoDia};
})();
if (typeof module !== 'undefined') module.exports = CALC;
