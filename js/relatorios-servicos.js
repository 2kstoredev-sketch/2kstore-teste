'use strict';
// Relatórios de Ordem de serviço, Notas fiscais (NF-e/NFC-e) e NFS-e: tabelas dos mais procurados e gráficos.
// Usam o período escolhido na tela de Relatórios e saem com o rodapé K’INFOR (logomarca, mascote, telefones, site e versão).
const FIS_ROT = {autorizada:'Autorizada', pendente:'Pendente', rejeitada:'Rejeitada', cancelada:'Cancelada', rascunho:'Rascunho', emitida:'Emitida', erro:'Com erro'};
const osNoPeriodo = () => lerTab('ordensServico').filter(o => noPeriodo(o.entradaDia ?? o.criadoEm));
const osValor = o => osTotais(o).total;
const dataEntregaOS = o => diaDe(o.entregueEm ?? '');
const osFaturadas = () => lerTab('ordensServico').filter(o => o.vendaId && noPeriodo(o.entregueEm ?? o.atualizadoEm));
const notasPeriodo = () => lerTab('notasFiscais').filter(n => noPeriodo(n.emissao));
const nfsePeriodo = () => lerTab('nfse').filter(n => noPeriodo(n.emDia ?? n.criadoEm));
const modeloRot = m => Number(m) === 55 ? 'NF-e' : Number(m) === 65 ? 'NFC-e' : String(m ?? '');
const diasEntreDatas = (a, b) => Math.max(0, Math.round((Date.parse(b) - Date.parse(a)) / 864e5));
const mesDe = d => diaDe(d).slice(0, 7), mesBr = m => m ? m.slice(5) + '/' + m.slice(0, 4) : '';
const ordemChave = (l, f) => l.sort((a, b) => f(a).localeCompare(f(b)));
const serieTempo = (itens, dataDe, valorDe) => { const longo = diasPeriodo() > 62, ag = agrupar(itens, x => longo ? mesDe(dataDe(x)) : diaDe(dataDe(x))).sort((a, b) => a[0].localeCompare(b[0])); return {longo, linhas:ag.map(([k, g]) => [longo ? mesBr(k) : dataBr(k), g, somar(g, valorDe)])}; };
const OS_ABERTO = ['analise', 'orcamento', 'aprovado', 'em-reparo', 'aguardando-peca', 'pronto'];
const G = 'Ordem de serviço', GF = 'Notas fiscais e NFS-e';

const relatoriosServicos = [
 // ---------- ordem de serviço ----------
 {id:'os-painel', grupo:G, modulo:'os', nome:'Painel de OS', desc:'Quantidade e valor por situação, com gráfico.', icone:'grafico', gerar() {
  const l = OS_STATUS.map(([k, r]) => { const g = osNoPeriodo().filter(o => o.status === k); return [r, g.length, somar(g, osValor)]; }).filter(x => x[1]);
  return mk('Painel de ordens de serviço', 'painel-de-os', [C('Situação'), C('OS', 'int'), C('Valor', 'moeda')], l, {resumo:[['Total de OS', String(somar(l, x => x[1]))], ['Valor', brl(somar(l, x => x[2]))]], grafico:{tipo:'pizza', titulo:'OS por situação', rotulos:l.map(x => x[0]), valores:l.map(x => x[1])}});
 }},
 {id:'os-lista', grupo:G, modulo:'os', nome:'OS do período', desc:'Todas as OS abertas no período, com situação e valor.', icone:'listagem', gerar() {
  const l = osNoPeriodo().sort((a, b) => b.numero - a.numero).map(o => [osNum(o), dataBr(o.entradaDia), o.cliente, [o.equipamento?.tipo, o.equipamento?.marca, o.equipamento?.modelo].filter(Boolean).join(' '), o.tecnico || '—', osRotulo(o.status), osValor(o)]);
  return mk('Ordens de serviço do período', 'os-do-periodo', [C('OS'), C('Entrada'), C('Cliente'), C('Equipamento'), C('Técnico'), C('Situação'), C('Valor', 'moeda')], l, {resumo:[['Valor total', brl(somar(l, x => x[6]))]]});
 }},
 {id:'os-abertas', grupo:G, modulo:'os', nome:'OS em aberto e atrasadas', desc:'O que ainda não foi entregue, com dias parado e atraso na previsão.', icone:'relogio', gerar() {
  const h = hoje(), l = lerTab('ordensServico').filter(o => OS_ABERTO.includes(o.status)).map(o => [osNum(o), dataBr(o.entradaDia), diasEntreDatas(o.entradaDia, h), o.cliente, osRotulo(o.status), o.tecnico || '—', o.previsao ? dataBr(o.previsao) : '—', o.previsao && o.previsao < h ? diasEntreDatas(o.previsao, h) : 0]).sort((a, b) => b[7] - a[7] || b[2] - a[2]);
  return mk('OS em aberto e atrasadas', 'os-em-aberto', [C('OS'), C('Entrada'), C('Dias parada', 'int'), C('Cliente'), C('Situação'), C('Técnico'), C('Previsão'), C('Dias de atraso', 'int')], l, {semPeriodo:true, subtitulo:'Posição de hoje · atrasadas primeiro', resumo:[['Em aberto', String(l.length)], ['Atrasadas', String(l.filter(x => x[7] > 0).length)]]});
 }},
 {id:'os-tecnico', grupo:G, modulo:'os', nome:'Produtividade por técnico', desc:'OS, entregues, faturamento e tempo médio por técnico.', icone:'usuario', gerar() {
  const l = agrupar(osNoPeriodo(), o => o.tecnico).map(([t, g]) => { const ent = g.filter(o => o.status === 'entregue'), tempos = ent.filter(o => o.entregueEm).map(o => diasEntreDatas(o.entradaDia, dataEntregaOS(o))); return [t, g.length, ent.length, somar(ent, osValor), ent.length ? Math.round(somar(ent, osValor) / ent.length) : 0, tempos.length ? somar(tempos, x => x) / tempos.length : 0]; }).sort((a, b) => b[3] - a[3]);
  return mk('Produtividade por técnico', 'os-por-tecnico', [C('Técnico'), C('OS', 'int'), C('Entregues', 'int'), C('Faturado', 'moeda'), C('Ticket', 'moeda'), C('Dias médios até entregar', 'num')], l, {grafico:{tipo:'barras', titulo:'Faturamento por técnico', rotulos:l.map(x => x[0]), valores:l.map(x => x[3]), moeda:true}});
 }},
 {id:'os-faturamento', grupo:G, modulo:'os', nome:'Faturamento de OS', desc:'Serviços x peças faturados, por dia ou mês, com gráfico.', icone:'financeiro', gerar() {
  const f = osFaturadas(), s = serieTempo(f, o => o.entregueEm ?? o.atualizadoEm, o => osValor(o)), t = somar(f, o => osTotais(o).servicos), p = somar(f, o => osTotais(o).pecas);
  return mk('Faturamento de ordens de serviço', 'faturamento-de-os', [C(s.longo ? 'Mês' : 'Dia'), C('OS', 'int'), C('Faturado', 'moeda')], s.linhas.map(([d, g, v]) => [d, g.length, v]), {resumo:[['Serviços', brl(t)], ['Peças', brl(p)], ['Descontos', brl(somar(f, o => o.desconto ?? 0))], ['Total', brl(somar(f, osValor))]], grafico:{tipo:'barras', titulo:'OS faturadas', rotulos:s.linhas.map(x => x[0]), valores:s.linhas.map(x => x[2]), moeda:true}});
 }},
 {id:'os-orcamentos', grupo:G, modulo:'os', nome:'Orçamentos e conversão', desc:'Aprovados, reprovados e pendentes; taxa de aprovação.', icone:'grafico', gerar() {
  const g = osNoPeriodo().filter(o => (o.historico ?? []).some(h => h.status === 'orcamento') || o.status === 'orcamento'), ap = g.filter(o => ['aprovado', 'em-reparo', 'aguardando-peca', 'pronto', 'entregue'].includes(o.status)), re = g.filter(o => o.status === 'reprovado'), pe = g.filter(o => o.status === 'orcamento');
  const h = hoje(), l = pe.map(o => [osNum(o), dataBr(o.entradaDia), diasEntreDatas(o.entradaDia, h), o.cliente, o.fone || '', osValor(o)]).sort((a, b) => b[2] - a[2]);
  return mk('Orçamentos e taxa de aprovação', 'os-orcamentos', [C('OS'), C('Entrada'), C('Dias aguardando', 'int'), C('Cliente'), C('Telefone'), C('Valor', 'moeda')], l, {subtitulo:periodoTxt() + ' · tabela: orçamentos ainda pendentes (cobrar o cliente)', semAviso:true, resumo:[['Orçamentos', String(g.length)], ['Aprovados', String(ap.length)], ['Reprovados', String(re.length)], ['Pendentes', String(pe.length)], ['Aprovação', fmtNum(pct(ap.length, ap.length + re.length), 1) + '%']], grafico:{tipo:'pizza', titulo:'Destino dos orçamentos', rotulos:['Aprovados', 'Reprovados', 'Pendentes'], valores:[ap.length, re.length, pe.length]}});
 }},
 {id:'os-defeitos', grupo:G, modulo:'os', nome:'Equipamentos e defeitos mais comuns', desc:'Ranking por tipo/marca e por defeito relatado.', icone:'listagem', gerar() {
  const os = osNoPeriodo(), l = agrupar(os, o => [o.equipamento?.tipo, o.equipamento?.marca].filter(Boolean).join(' ')).map(([k, g]) => [k, g.length, somar(g, osValor)]).sort((a, b) => b[1] - a[1]), d = agrupar(os, o => String(o.defeito ?? '').trim().toLowerCase().slice(0, 40)).map(([k, g]) => [k, g.length]).sort((a, b) => b[1] - a[1]).slice(0, 10);
  return mk('Equipamentos e defeitos mais comuns', 'os-equipamentos-defeitos', [C('Equipamento (tipo e marca)'), C('OS', 'int'), C('Valor', 'moeda')], l, {resumo:d.slice(0, 5).map(([k, n]) => ['Defeito: ' + k, String(n)]), graficos:[{tipo:'barras', titulo:'Equipamentos com mais OS', rotulos:l.slice(0, 10).map(x => x[0]), valores:l.slice(0, 10).map(x => x[1])}, {tipo:'barras', titulo:'Defeitos mais relatados', rotulos:d.map(x => x[0]), valores:d.map(x => x[1])}]});
 }},
 {id:'os-itens', grupo:G, modulo:'os', nome:'Peças e serviços mais usados', desc:'Itens das OS faturadas: quantidade, valor e margem.', icone:'cubo', gerar() {
  const it = osFaturadas().flatMap(o => (o.itens ?? []).map(i => ({...i, o}))), l = agrupar(it, i => (i.tipo === 'peca' ? 'Peça · ' : 'Serviço · ') + i.descricao).map(([n, g]) => { const v = somar(g, i => Math.round(i.qtd * i.preco)), c = somar(g, i => Math.round(i.qtd * (i.custo ?? 0))); return [n, somar(g, i => i.qtd), v, c ? v - c : 0, c ? pct(v - c, v) : 0]; }).sort((a, b) => b[2] - a[2]);
  return mk('Peças e serviços mais usados nas OS', 'os-pecas-e-servicos', [C('Item'), C('Qtd.', 'num'), C('Valor', 'moeda'), C('Margem', 'moeda'), C('Margem %', 'pct')], l, {grafico:{tipo:'barras', titulo:'Maiores valores', rotulos:l.slice(0, 10).map(x => x[0].replace(/^(Peça|Serviço) · /, '').slice(0, 14)), valores:l.slice(0, 10).map(x => x[2]), moeda:true}});
 }},
 {id:'os-garantias', grupo:G, modulo:'os', nome:'Garantias em vigor e a vencer', desc:'OS entregues ainda dentro da garantia, pelas que vencem primeiro.', icone:'relogio', gerar() {
  const h = hoje(), l = lerTab('ordensServico').filter(o => o.status === 'entregue' && o.entregueEm && o.garantiaDias > 0).map(o => { const v = somaDias(diaDe(o.entregueEm), o.garantiaDias); return [osNum(o), o.cliente, o.fone || '', dataBr(diaDe(o.entregueEm)), dataBr(v), diasEntreDatas(h, v) * (v < h ? -1 : 1), v]; }).filter(x => x[6] >= h).sort((a, b) => a[6].localeCompare(b[6])).map(x => x.slice(0, 6));
  return mk('Garantias em vigor e a vencer', 'os-garantias', [C('OS'), C('Cliente'), C('Telefone'), C('Entregue em'), C('Garantia até'), C('Dias restantes', 'int')], l, {semPeriodo:true, subtitulo:'Posição de hoje'});
 }},
 {id:'os-clientes', grupo:G, modulo:'os', nome:'Clientes com mais OS', desc:'Quem mais traz equipamentos e quanto gastou.', icone:'usuario', gerar() {
  const l = agrupar(osNoPeriodo(), o => o.cliente).map(([c, g]) => [c, g[0].fone || '', g.length, somar(g.filter(o => o.status === 'entregue'), osValor)]).sort((a, b) => b[2] - a[2]);
  return mk('Clientes com mais OS', 'os-clientes', [C('Cliente'), C('Telefone'), C('OS', 'int'), C('Total entregue', 'moeda')], l);
 }},
 // ---------- notas fiscais ----------
 {id:'fis-resumo', grupo:GF, modulo:'notas', nome:'Resumo fiscal NF-e e NFC-e', desc:'Quantidade e valor por modelo e situação, com gráfico.', icone:'grafico', gerar() {
  const n = notasPeriodo(), l = agrupar(n, x => modeloRot(x.modelo) + ' · ' + (FIS_ROT[x.status] ?? x.status)).map(([k, g]) => [k, g.length, somar(g, x => x.total)]).sort((a, b) => a[0].localeCompare(b[0])), aut = n.filter(x => x.status === 'autorizada');
  return mk('Resumo fiscal de NF-e e NFC-e', 'resumo-fiscal', [C('Modelo e situação'), C('Notas', 'int'), C('Valor', 'moeda')], l, {resumo:[['Autorizadas', String(aut.length)], ['Valor autorizado', brl(somar(aut, x => x.total))], ['Rejeitadas/pendentes', String(n.filter(x => ['rejeitada', 'pendente'].includes(x.status)).length)], ['Canceladas', String(n.filter(x => x.status === 'cancelada').length)]], grafico:{tipo:'pizza', titulo:'Valor por modelo e situação', rotulos:l.map(x => x[0]), valores:l.map(x => x[2]), moeda:true}});
 }},
 {id:'fis-emitidas', grupo:GF, modulo:'notas', nome:'Notas emitidas (NF-e e NFC-e)', desc:'Todas as notas do período com número, destinatário, valor e situação.', icone:'listagem', gerar() {
  const l = notasPeriodo().sort((a, b) => b.emissao.localeCompare(a.emissao)).map(x => [dataHoraBr(x.emissao), modeloRot(x.modelo), x.serie + '/' + x.numero, x.destinatario || 'Consumidor', FIS_ROT[x.status] ?? x.status, x.ambiente || '', x.total]);
  return mk('Notas fiscais emitidas', 'notas-emitidas', [C('Emissão'), C('Modelo'), C('Série/Nº'), C('Destinatário'), C('Situação'), C('Ambiente'), C('Valor', 'moeda')], l, {resumo:[['Valor autorizado', brl(somar(notasPeriodo().filter(x => x.status === 'autorizada'), x => x.total))]]});
 }},
 {id:'fis-dia', grupo:GF, modulo:'notas', nome:'Notas autorizadas por dia', desc:'Evolução do faturamento fiscal, com gráfico.', icone:'grafico', gerar() {
  const s = serieTempo(notasPeriodo().filter(x => x.status === 'autorizada'), x => x.emissao, x => x.total);
  return mk('Notas autorizadas por ' + (s.longo ? 'mês' : 'dia'), 'notas-por-dia', [C(s.longo ? 'Mês' : 'Dia'), C('Notas', 'int'), C('Valor', 'moeda')], s.linhas.map(([d, g, v]) => [d, g.length, v]), {grafico:{tipo:s.longo ? 'barras' : 'linha', titulo:'Valor autorizado', rotulos:s.linhas.map(x => x[0]), valores:s.linhas.map(x => x[2]), moeda:true}});
 }},
 {id:'fis-problemas', grupo:GF, modulo:'notas', nome:'Notas rejeitadas e pendentes', desc:'O que precisa de correção ou consulta, com o motivo da SEFAZ.', icone:'config', gerar() {
  const l = notasPeriodo().filter(x => ['rejeitada', 'pendente'].includes(x.status)).sort((a, b) => b.emissao.localeCompare(a.emissao)).map(x => [dataHoraBr(x.emissao), modeloRot(x.modelo), x.serie + '/' + x.numero, x.destinatario || 'Consumidor', FIS_ROT[x.status], (x.cstat ? x.cstat + ' ' : '') + (x.motivo ?? ''), x.total]);
  return mk('Notas rejeitadas e pendentes', 'notas-rejeitadas-pendentes', [C('Emissão'), C('Modelo'), C('Série/Nº'), C('Destinatário'), C('Situação'), C('Motivo'), C('Valor', 'moeda')], l);
 }},
 {id:'fis-canceladas', grupo:GF, modulo:'notas', nome:'Notas canceladas', desc:'Cancelamentos com justificativa e protocolo.', icone:'cancelar', gerar() {
  const l = notasPeriodo().filter(x => x.status === 'cancelada').map(x => [dataHoraBr(x.emissao), modeloRot(x.modelo), x.serie + '/' + x.numero, x.destinatario || 'Consumidor', x.motivoCancelamento ?? '', x.protocoloCancelamento ?? '', x.total]);
  return mk('Notas canceladas', 'notas-canceladas', [C('Emissão'), C('Modelo'), C('Série/Nº'), C('Destinatário'), C('Justificativa'), C('Protocolo'), C('Valor', 'moeda')], l, {resumo:[['Valor cancelado', brl(somar(l, x => x[6]))]]});
 }},
 {id:'fis-sequencia', grupo:GF, modulo:'notas', nome:'Conferência de numeração', desc:'Procura buracos na sequência de notas por modelo e série.', icone:'relogio', gerar() {
  const l = []; for (const [k, g] of agrupar(lerTab('notasFiscais'), x => modeloRot(x.modelo) + ' · série ' + x.serie)) { const ns = [...new Set(g.map(x => Number(x.numero)).filter(Boolean))].sort((a, b) => a - b); for (let i = 1; i < ns.length; i++) if (ns[i] - ns[i - 1] > 1) l.push([k, ns[i - 1] + 1, ns[i] - 1, ns[i] - ns[i - 1] - 1]); }
  return mk('Conferência de numeração das notas', 'notas-numeracao', [C('Modelo e série'), C('Do número', 'int'), C('Até o número', 'int'), C('Faltando', 'int')], l, {semPeriodo:true, subtitulo:'Números que não aparecem no sistema: confira se precisam ser inutilizados na SEFAZ', semAviso:true});
 }},
 {id:'fis-sem-nota', grupo:GF, modulo:'notas', nome:'Vendas sem nota fiscal', desc:'Vendas concluídas sem NFC-e/NF-e autorizada.', icone:'financeiro', gerar() {
  const com = new Set(lerTab('notasFiscais').filter(n => ['autorizada', 'pendente'].includes(n.status)).map(n => n.vendaId)), l = vendasValidas().filter(v => !com.has(v.id) && v.status === 'concluida').sort((a, b) => b.data.localeCompare(a.data)).map(v => [dataHoraBr(v.data), v.numero ?? '', descCliente(v), v.operador || '', v.total]);
  return mk('Vendas sem nota fiscal', 'vendas-sem-nota', [C('Data'), C('Venda'), C('Cliente'), C('Operador'), C('Valor', 'moeda')], l, {resumo:[['Vendas', String(l.length)], ['Valor sem nota', brl(somar(l, x => x[4]))]], subtitulo:periodoTxt() + ' · clientes não fiscais (cupom de conferência) aparecem aqui por natureza'});
 }},
 {id:'fis-destinatarios', grupo:GF, modulo:'notas', nome:'Notas por destinatário', desc:'Quem mais recebeu NF-e/NFC-e identificada.', icone:'usuario', gerar() {
  const l = agrupar(notasPeriodo().filter(x => x.status === 'autorizada' && x.destinatario), x => x.destinatario).map(([d, g]) => [d, g[0].documento || '', g.length, somar(g, x => x.total)]).sort((a, b) => b[3] - a[3]);
  return mk('Notas por destinatário', 'notas-por-destinatario', [C('Destinatário'), C('CPF/CNPJ'), C('Notas', 'int'), C('Valor', 'moeda')], l, {grafico:{tipo:'barras', titulo:'Maiores destinatários', rotulos:l.slice(0, 10).map(x => x[0].slice(0, 14)), valores:l.slice(0, 10).map(x => x[3]), moeda:true}});
 }},
 // ---------- NFS-e ----------
 {id:'nfse-emitidas', grupo:GF, modulo:'nfse', nome:'NFS-e emitidas', desc:'Notas de serviço do período com tomador, valor e ISS.', icone:'listagem', gerar() {
  const l = nfsePeriodo().sort((a, b) => String(b.emDia).localeCompare(String(a.emDia))).map(n => [dataBr(n.emDia), n.numeroNota || '—', n.numeroRps, n.tomador, n.osNumero ? String(n.osNumero).padStart(5, '0') : '', FIS_ROT[n.status] ?? n.status, n.valor, Math.round(n.valor * (n.aliquota ?? 0) / 100)]);
  return mk('NFS-e emitidas', 'nfse-emitidas', [C('Data'), C('Nota'), C('RPS'), C('Tomador'), C('OS'), C('Situação'), C('Valor', 'moeda'), C('ISS', 'moeda')], l, {resumo:[['Valor das emitidas', brl(somar(l.filter(x => x[5] === 'Emitida'), x => x[6]))], ['ISS', brl(somar(l.filter(x => x[5] === 'Emitida'), x => x[7]))]]});
 }},
 {id:'nfse-iss', grupo:GF, modulo:'nfse', nome:'ISS por mês', desc:'Serviços faturados e ISS devido por mês, com gráfico.', icone:'financeiro', gerar() {
  const l = agrupar(nfsePeriodo().filter(n => n.status === 'emitida'), n => mesDe(n.emDia)).sort((a, b) => a[0].localeCompare(b[0])).map(([m, g]) => [mesBr(m), g.length, somar(g, n => n.valor), Math.round(somar(g, n => n.valor * (n.aliquota ?? 0) / 100))]);
  return mk('ISS por mês (NFS-e emitidas)', 'nfse-iss-por-mes', [C('Mês'), C('Notas', 'int'), C('Serviços', 'moeda'), C('ISS', 'moeda')], l, {subtitulo:periodoTxt() + ' · conferir a alíquota com seu contador (Simples Nacional não soma o ISS por fora)', grafico:{tipo:'barras', titulo:'Serviços faturados por mês', rotulos:l.map(x => x[0]), valores:l.map(x => x[2]), moeda:true}});
 }},
 {id:'nfse-tomadores', grupo:GF, modulo:'nfse', nome:'NFS-e por tomador', desc:'Clientes que mais receberam nota de serviço.', icone:'usuario', gerar() {
  const l = agrupar(nfsePeriodo().filter(n => n.status === 'emitida'), n => n.tomador).map(([t, g]) => [t, g[0].tomadorDoc || '', g.length, somar(g, n => n.valor)]).sort((a, b) => b[3] - a[3]);
  return mk('NFS-e por tomador', 'nfse-por-tomador', [C('Tomador'), C('CPF/CNPJ'), C('Notas', 'int'), C('Valor', 'moeda')], l, {grafico:{tipo:'barras', titulo:'Maiores tomadores', rotulos:l.slice(0, 10).map(x => x[0].slice(0, 14)), valores:l.slice(0, 10).map(x => x[3]), moeda:true}});
 }},
 {id:'nfse-pendentes', grupo:GF, modulo:'nfse', nome:'OS faturadas sem NFS-e', desc:'Serviços já faturados que ainda não têm nota de serviço, e notas com erro.', icone:'config', gerar() {
  const emitidas = new Set(lerTab('nfse').filter(n => ['emitida', 'rascunho'].includes(n.status)).map(n => n.osId)), l = [...osFaturadas().filter(o => !emitidas.has(o.id) && osTotais(o).servicos > 0).map(o => [osNum(o), dataBr(diaDe(o.entregueEm ?? o.atualizadoEm)), o.cliente, 'Sem NFS-e', osTotais(o).servicos]), ...lerTab('nfse').filter(n => n.status === 'erro').map(n => ['OS ' + (n.osNumero ?? ''), dataBr(n.emDia), n.tomador, 'Erro: ' + String(n.motivo ?? '').slice(0, 60), n.valor])];
  return mk('OS faturadas sem NFS-e e notas com erro', 'nfse-pendentes', [C('OS'), C('Data'), C('Cliente'), C('Situação'), C('Valor dos serviços', 'moeda')], l, {resumo:[['A emitir', brl(somar(l, x => x[4]))]]});
 }},
 {id:'nfse-canceladas', grupo:GF, modulo:'nfse', nome:'NFS-e canceladas', desc:'Cancelamentos de nota de serviço.', icone:'cancelar', gerar() {
  const l = nfsePeriodo().filter(n => n.status === 'cancelada').map(n => [dataBr(n.emDia), n.numeroNota || '—', n.tomador, n.motivoCancelamento ?? '', n.valor]);
  return mk('NFS-e canceladas', 'nfse-canceladas', [C('Data'), C('Nota'), C('Tomador'), C('Justificativa'), C('Valor', 'moeda')], l);
 }},
 {id:'fis-geral', grupo:GF, modulo:'notas', nome:'Faturamento fiscal geral', desc:'NFC-e + NF-e + NFS-e por mês, com gráfico.', icone:'grafico', gerar() {
  const meses = new Set(); const a = n => { const k = mesDe(n); meses.add(k); return k; };
  const nf = agrupar(notasPeriodo().filter(n => n.status === 'autorizada'), n => a(n.emissao)), sv = agrupar(nfsePeriodo().filter(n => n.status === 'emitida'), n => a(n.emDia)), por = (ag, m, f) => somar(ag.find(x => x[0] === m)?.[1] ?? [], f);
  const l = [...meses].sort().map(m => { const c65 = por(nf, m, n => Number(n.modelo) === 65 ? n.total : 0), n55 = por(nf, m, n => Number(n.modelo) === 55 ? n.total : 0), s = por(sv, m, n => n.valor); return [mesBr(m), c65, n55, s, c65 + n55 + s]; });
  return mk('Faturamento fiscal geral', 'faturamento-fiscal-geral', [C('Mês'), C('NFC-e', 'moeda'), C('NF-e', 'moeda'), C('NFS-e', 'moeda'), C('Total', 'moeda')], l, {resumo:[['Total', brl(somar(l, x => x[4]))]], grafico:{tipo:'barras', titulo:'Faturamento fiscal por mês', rotulos:l.map(x => x[0]), valores:l.map(x => x[4]), moeda:true}});
 }}
];
relatoriosCatalogo.push(...relatoriosServicos);
if (typeof registrarModulo === 'function') registrarModulo('relatorios-servicos', 'Relatórios de OS e fiscais', versao);
