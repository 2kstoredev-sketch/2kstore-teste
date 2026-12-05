'use strict';
// Tributos aproximados na nota (Lei 12.741/2012 e Decreto 8.264/2014): na venda ao consumidor, o documento fiscal informa o valor
// aproximado dos tributos federais, estaduais e municipais, em três valores separados, no campo próprio (vTotTrib) ou em
// "Informações complementares". A fonte é a tabela do IBPT (De Olho no Imposto), por NCM e por UF, renovada a cada semestre.
// Modo: auto = NFC-e e NF-e para quem não tem inscrição estadual (consumidor final); sempre; nunca.
const tribCfg = () => ({modo:'auto', cupom:true, ...cfgLer('tributosAprox')});
const ibptTabela = () => armazem.ler('2kstore.cfg.ibpt', null);
const ORIGEM_IMPORTADA = ['1', '2', '3', '8'];
// Lê o CSV do IBPT: codigo;ex;tipo;descricao;nacionalfederal;importadosfederal;estadual;municipal;vigenciainicio;vigenciafim;chave;versao;fonte
function importarIbpt(texto, nomeArquivo = '') {
 const linhas = String(texto).split(/\r?\n/).filter(l => l.trim());
 const cab = linhas.shift()?.toLowerCase().split(';').map(x => x.trim()) ?? [];
 const ix = k => cab.indexOf(k), need = ['codigo', 'ex', 'tipo', 'nacionalfederal', 'importadosfederal', 'estadual', 'municipal'];
 if (need.some(k => ix(k) < 0)) throw new ErroOperacao('Este arquivo não é a tabela do IBPT.', 'Baixe a tabela da sua UF em deolhonoimposto.ibpt.org.br (arquivo .csv, “TabelaIBPTax…”) e importe de novo.');
 const n = v => Number(String(v ?? '').replace(',', '.')) || 0, itens = {}; let meta = null;
 for (const l of linhas) {
  const c = l.split(';'); if (c.length < need.length) continue;
  itens[`${c[ix('tipo')].trim()}|${c[ix('codigo')].trim()}|${c[ix('ex')].trim()}`] = [n(c[ix('nacionalfederal')]), n(c[ix('importadosfederal')]), n(c[ix('estadual')]), n(c[ix('municipal')])];
  if (!meta) { const data = s => { const m = /(\d{2})\/(\d{2})\/(\d{4})/.exec(s || ''); return m ? `${m[3]}-${m[2]}-${m[1]}` : ''; }; meta = {vigIni:data(c[ix('vigenciainicio')]), vigFim:data(c[ix('vigenciafim')]), chave:(c[ix('chave')] || '').trim(), versao:(c[ix('versao')] || '').trim(), fonte:(c[ix('fonte')] || 'IBPT').trim()}; }
 }
 const qtd = Object.keys(itens).length; if (!qtd) throw new ErroOperacao('A tabela do IBPT veio vazia.', 'Confira se baixou o arquivo certo (.csv da sua UF).');
 const uf = (/IBPTax([A-Z]{2})/i.exec(nomeArquivo) ?? [])[1]?.toUpperCase() || cfgLer('loja').uf || '';
 armazem.gravar('2kstore.cfg.ibpt', {...meta, uf, arquivo:nomeArquivo, importadaEm:new Date().toISOString(), qtd, itens});
 return {qtd, ...meta, uf};
}
const ibptVencida = t => !!t?.vigFim && t.vigFim < hoje();
// Percentuais do produto (federal conforme a origem nacional/importada, estadual e municipal); null se o NCM não está na tabela.
function percentuaisIbpt(p) {
 const t = ibptTabela(); if (!t || !p) return null;
 const ncm = soDigitos(p.ncm), servico = p.tipo === 'servico', l = t.itens[`${servico ? 1 : 0}|${ncm}|${p.exTipi || ''}`] ?? t.itens[`0|${ncm}|`] ?? t.itens[`0|${ncm}|0`];
 if (!l) return null;
 return {fed:ORIGEM_IMPORTADA.includes(String(p.origem ?? '0')) ? l[1] : l[0], est:l[2], mun:l[3]};
}
// Valores em centavos sobre o valor líquido do item.
function tributosItem(p, valor) {
 const pc = percentuaisIbpt(p); if (!pc || !(valor > 0)) return null;
 const fed = Math.round(valor * pc.fed / 100), est = Math.round(valor * pc.est / 100), mun = Math.round(valor * pc.mun / 100);
 return {fed, est, mun, total:fed + est + mun};
}
const mostrarTributos = (modelo, dest) => { const m = tribCfg().modo; return m === 'sempre' || (m === 'auto' && (modelo === 65 || !soDigitos(dest?.ie))); };
const textoTributos = t => { const tb = ibptTabela(); return `Trib aprox R$ ${fmtNum(t.fed / 100)} Federal, R$ ${fmtNum(t.est / 100)} Estadual e R$ ${fmtNum(t.mun / 100)} Municipal. Fonte: ${tb?.fonte || 'IBPT'}${tb?.chave ? ' ' + tb.chave : ''}${tb?.versao ? ' ' + tb.versao : ''}`; };
// Soma da venda (para o cupom de conferência): itens {produtoId, qtd, preco, desconto}.
function tributosDaVenda(itens) {
 let s = null;
 for (const i of itens || []) { const t = tributosItem(porIdProduto(i.produtoId), Math.round(i.qtd * i.preco) - (i.desconto || 0)); if (!t) continue; s = s || {fed:0, est:0, mun:0, total:0}; for (const k in t) s[k] += t[k]; }
 return s;
}
// ---------- tela (em Notas fiscais › Configuração fiscal) ----------
function blocoTributosHtml() {
 const c = tribCfg(), t = ibptTabela(), venc = ibptVencida(t);
 return `<div class="bloco" id="blTrib"><h3>Tributos aproximados na nota (Lei 12.741/2012)</h3>
 <p class="muted">Na venda ao consumidor a lei manda informar o valor aproximado dos tributos federais, estaduais e municipais. O sistema calcula pela tabela do IBPT (De Olho no Imposto), item a item, e coloca na nota (campo próprio e informações complementares) e no DANFE. A tabela é por UF e vence a cada semestre: baixe a da sua UF em deolhonoimposto.ibpt.org.br e importe aqui.</p>
 <div class="campos"><label>Mostrar os tributos<select id="trModo"><option value="auto" ${c.modo === 'auto' ? 'selected' : ''}>Automático: NFC-e e NF-e para consumidor final (recomendado)</option><option value="sempre" ${c.modo === 'sempre' ? 'selected' : ''}>Sempre, em todas as notas</option><option value="nunca" ${c.modo === 'nunca' ? 'selected' : ''}>Nunca (não recomendado na venda ao consumidor)</option></select></label>
 <label class="chave"><input type="checkbox" id="trCupom" ${c.cupom ? 'checked' : ''}><span class="trilho"></span><span>Mostrar também no cupom de conferência (não fiscal)</span></label>
 <div class="larga"><button class="btn-barra" type="button" id="trImportar">${bi.exportar}<span>Importar tabela do IBPT (.csv)</span></button><input type="file" id="trArq" accept=".csv,text/csv" hidden>
  <span class="${!t || venc ? 'erro' : 'muted'}">${t ? `Tabela ${esc(t.uf || '')} ${esc(t.versao || '')} · ${t.qtd} códigos · válida ${t.vigIni ? 'de ' + dataBr(t.vigIni) + ' ' : ''}até ${t.vigFim ? dataBr(t.vigFim) : '?'}${venc ? ' · VENCIDA: baixe a nova no site do IBPT' : ''}` : 'Nenhuma tabela importada: as notas saem sem os tributos aproximados.'}</span></div></div>
 ${c.modo === 'nunca' ? '<p class="erro">Atenção: na venda ao consumidor a informação é obrigatória (Lei 12.741/2012); deixar sem pode gerar autuação do Procon.</p>' : ''}</div>`;
}
function ligarBlocoTributos(refazer) {
 el('trModo').onchange = () => { armazem.gravar('2kstore.cfg.tributosAprox', {...tribCfg(), modo:el('trModo').value}); refazer(); };
 el('trCupom').onchange = () => armazem.gravar('2kstore.cfg.tributosAprox', {...tribCfg(), cupom:el('trCupom').checked});
 el('trImportar').onclick = () => el('trArq').click();
 el('trArq').onchange = e => seguro('ibpt', async () => { const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const buf = await f.arrayBuffer(); let txt = new TextDecoder('utf-8').decode(buf); if (txt.includes('�')) txt = new TextDecoder('latin1').decode(buf);
  const r = importarIbpt(txt, f.name); aviso(`Tabela do IBPT importada: ${r.qtd} códigos${r.vigFim ? ', válida até ' + dataBr(r.vigFim) : ''}.`); refazer(); });
}
if (typeof registrarModulo === 'function') registrarModulo('tributos-aprox', 'Tributos aproximados (Lei 12.741)', versao);
