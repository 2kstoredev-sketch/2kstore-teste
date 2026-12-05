'use strict';
// Impressão: relatórios, etiquetas de produto com código de barras (EAN-13 e EAN-8) e cartaz de oferta.

const cssImpressao = `body{font:12px Arial,Helvetica,sans-serif;color:#000;margin:0}h1{font-size:18px;margin:0 0 4px}p{margin:0 0 10px}
table{width:100%;border-collapse:collapse}th,td{border-bottom:1px solid #999;padding:4px 6px;text-align:left}.n{text-align:right}thead{display:table-header-group}tr{page-break-inside:avoid}`;
function imprimirHtml(corpo, titulo = '2kStore', css = '', pagina = '@page{margin:12mm}') {
 const f = document.createElement('iframe');
 f.setAttribute('aria-hidden', 'true'); f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
 document.body.append(f);
 const d = f.contentDocument;
 d.open(); d.write(`<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>${esc(titulo)}</title><style>${cssImpressao}${typeof CSS_ASS !== 'undefined' ? CSS_ASS : ''}${pagina}${css}</style><body>${corpo}${/data-kinfor|class="folha"/.test(corpo) || typeof rodapeKinfor !== 'function' ? '' : rodapeKinfor('', /size:\s*\d+mm auto/.test(pagina))}</body></html>`); d.close();
 const remover = () => setTimeout(() => f.remove(), 500);
 f.contentWindow.onafterprint = remover;
 setTimeout(() => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (err) { logErros.gravar('imprimir', err.message, err.stack); } setTimeout(() => f.remove(), 120000); }, 250);
}

// ---------- código de barras ----------
const EAN_L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const EAN_R = EAN_L.map(s => [...s].map(b => b === '1' ? '0' : '1').join(''));
const EAN_G = EAN_R.map(s => [...s].reverse().join(''));
const EAN_PARIDADE = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
function modulosEan(c) {
 const d = [...c].map(Number);
 if (c.length === 13) return '101' + [1, 2, 3, 4, 5, 6].map(i => (EAN_PARIDADE[d[0]][i - 1] === 'L' ? EAN_L : EAN_G)[d[i]]).join('') + '01010' + [7, 8, 9, 10, 11, 12].map(i => EAN_R[d[i]]).join('') + '101';
 return '101' + d.slice(0, 4).map(n => EAN_L[n]).join('') + '01010' + d.slice(4).map(n => EAN_R[n]).join('') + '101';
}
// Devolve o SVG do código de barras, ou '' se o código não for um EAN válido (nesse caso, só o número é impresso).
function barrasSvg(codigo, altura = 36) {
 let c = soDigitos(codigo);
 if (c.length === 12 && gtinValido(c)) c = '0' + c;
 if (!((c.length === 13 || c.length === 8) && gtinValido(c))) return '';
 const m = modulosEan(c), larg = m.length + 18;
 let barras = '', i = 0;
 while (i < m.length) { if (m[i] === '1') { let j = i; while (j < m.length && m[j] === '1') j++; barras += `<rect x="${9 + i}" y="0" width="${j - i}" height="${altura}"/>`; i = j; } else i++; }
 const texto = c.length === 13 ? `${c[0]} ${c.slice(1, 7)} ${c.slice(7)}` : `${c.slice(0, 4)} ${c.slice(4)}`;
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${larg} ${altura + 11}" role="img" aria-label="Código de barras ${c}"><rect width="${larg}" height="${altura + 11}" fill="#fff"/><g fill="#000">${barras}</g><text x="${larg / 2}" y="${altura + 9}" text-anchor="middle" font-size="8" font-family="Arial,sans-serif">${texto}</text></svg>`;
}

// ---------- etiquetas ----------
const cssEtiqueta = (m) => `.folha{display:grid;grid-template-columns:repeat(${m.colunas},${m.largura}mm);gap:2mm}
.et{width:${m.largura}mm;height:${m.altura}mm;overflow:hidden;box-sizing:border-box;padding:1.5mm;display:flex;flex-direction:column;justify-content:space-between;font-family:Arial,Helvetica,sans-serif;color:#000;background:#fff}
.et .d{font-size:${Math.max(6, Math.min(10, m.altura / 3.2))}pt;font-weight:700;line-height:1.1;max-height:2.3em;overflow:hidden}
.et .c{font-size:6.5pt}.et .p{font-size:${Math.max(10, Math.min(20, m.altura / 1.7))}pt;font-weight:800}
.et svg{width:100%;height:${Math.max(7, m.altura * 0.3)}mm;display:block}`;
function etiquetaHtml(p, m, preco) {
 const barras = m.mBarras ? (barrasSvg(p.barras) || (p.barras ? `<div class="c">${esc(p.barras)}</div>` : '')) : '';
 return `<div class="et">${m.mDescricao ? `<div class="d">${esc(p.descricao)}</div>` : ''}${m.mCodigo ? `<div class="c">Cód. ${esc(p.codigo)}${p.referencia ? ' · ' + esc(p.referencia) : ''}</div>` : ''}${m.mPreco ? `<div class="p">${brl(preco)}</div>` : ''}${barras}</div>`;
}
document.body.insertAdjacentHTML('beforeend', `<dialog id="dlgEtiqueta" class="medio"><form id="formEtiqueta" novalidate><h2>Imprimir etiquetas</h2><p class="muted" id="etProduto"></p>
 <div class="campos"><label>Modelo da etiqueta<select name="modelo" id="etModelo"></select></label><label>Quantidade de etiquetas<input name="qtd" id="etQtd" inputmode="numeric" value="1" maxlength="3" autocomplete="off"><small class="erro" id="etErroQtd"></small></label>
 <label>Preço na etiqueta<select name="preco" id="etPreco"></select></label></div>
 <div class="previa" id="etPrevia" aria-label="Prévia da etiqueta"></div><p class="erro" id="etErro" role="alert"></p>
 <div class="rodape-dlg"><button type="button" id="etCancelar">Fechar <kbd>Esc</kbd></button><button class="primario" type="submit">${bi.imprimir}<span>Imprimir</span> <kbd>F10</kbd></button></div></form></dialog>`);
let etProduto = null;
const precosDoProduto = p => [['atual', `Preço atual (${brl(precoAtual(p))})`, precoAtual(p)], ['varejo', `Varejo (${brl(p.precoVarejo)})`, p.precoVarejo], ...(p.precoAtacado > 0 ? [['atacado', `Atacado (${brl(p.precoAtacado)})`, p.precoAtacado]] : [])];
function previaEtiqueta() {
 const m = tabela('etiquetas').porId(el('etModelo').value); if (!m || !etProduto) return;
 const preco = precosDoProduto(etProduto).find(x => x[0] === el('etPreco').value)?.[2] ?? 0;
 el('etPrevia').innerHTML = `<style>${cssEtiqueta(m)}.previa .et{border:1px dashed #999}</style>${etiquetaHtml(etProduto, m, preco)}`;
}
function abrirEtiquetas(p) {
 if (!p) return;
 const modelos = tabela('etiquetas').todos();
 if (!modelos.length) { aviso('Cadastre um modelo em Produtos > Etiquetas de produtos antes de imprimir.', true); return; }
 etProduto = p;
 el('etProduto').textContent = `${p.codigo} · ${p.descricao}${p.barras ? '' : ' · sem código de barras'}`;
 el('etModelo').innerHTML = modelos.map(m => `<option value="${esc(m.id)}">${esc(m.nome)}</option>`).join('');
 el('etPreco').innerHTML = precosDoProduto(p).map(([v, r]) => `<option value="${v}">${esc(r)}</option>`).join('');
 el('etQtd').value = '1'; el('etErroQtd').textContent = ''; el('etErro').textContent = '';
 previaEtiqueta(); abrirDialogo(el('dlgEtiqueta')); el('etQtd').focus(); el('etQtd').select();
}
el('etModelo').onchange = el('etPreco').onchange = previaEtiqueta;
el('etCancelar').onclick = () => el('dlgEtiqueta').close();
el('dlgEtiqueta').onF10 = () => el('formEtiqueta').requestSubmit();
el('formEtiqueta').onsubmit = e => {
 e.preventDefault();
 seguro('etiqueta', () => {
  const q = Number(el('etQtd').value), m = tabela('etiquetas').porId(el('etModelo').value);
  if (!Number.isInteger(q) || q < 1 || q > 500) { el('etErroQtd').textContent = 'Informe de 1 a 500 etiquetas.'; el('etQtd').focus(); return; }
  el('etErroQtd').textContent = '';
  if (m.mBarras && etProduto.barras && !barrasSvg(etProduto.barras)) { el('etErro').textContent = 'Este código de barras não é EAN-8 nem EAN-13. A etiqueta vai mostrar só o número.'; }
  const preco = precosDoProduto(etProduto).find(x => x[0] === el('etPreco').value)?.[2] ?? 0;
  imprimirHtml(`<div class="folha">${Array.from({length:q}, () => etiquetaHtml(etProduto, m, preco)).join('')}</div>`, 'Etiquetas', cssEtiqueta(m), '@page{margin:4mm}');
 });
};

// ---------- cartaz de oferta ----------
document.body.insertAdjacentHTML('beforeend', `<dialog id="dlgCartaz" class="medio"><form id="formCartaz" novalidate><h2>Cartaz de oferta</h2><p class="muted" id="ctProduto"></p>
 <div class="campos"><label>Tamanho do papel<select id="ctTamanho"><option value="A4">A4 (210 × 297 mm)</option><option value="A5">A5 (148 × 210 mm)</option></select></label>
 <label>Título do cartaz<input id="ctTitulo" maxlength="30" value="OFERTA" autocomplete="off"></label>
 <label class="chave larga"><input type="checkbox" id="ctDe" checked><span class="trilho"></span><span>Mostrar “de … por …” quando houver oferta</span></label></div>
 <div class="previa" id="ctPrevia" aria-label="Prévia do cartaz"></div>
 <div class="rodape-dlg"><button type="button" id="ctCancelar">Fechar <kbd>Esc</kbd></button><button class="primario" type="submit">${bi.imprimir}<span>Imprimir</span> <kbd>F10</kbd></button></div></form></dialog>`);
const cssCartaz = `.cartaz{font-family:Arial,Helvetica,sans-serif;text-align:center;display:flex;flex-direction:column;justify-content:center;align-items:center;gap:6mm;color:#000;background:#fff;box-sizing:border-box;padding:10mm}
.cartaz .t{font-size:34pt;font-weight:800;letter-spacing:.06em;color:#b00020}.cartaz .d{font-size:30pt;font-weight:700;line-height:1.15}.cartaz .de{font-size:20pt;text-decoration:line-through;color:#444}.cartaz .p{font-size:96pt;font-weight:900;line-height:1}.cartaz .r{font-size:11pt;color:#444}`;
let ctProduto = null;
function cartazHtml(escala = 1) {
 const p = ctProduto, a5 = el('ctTamanho').value === 'A5', vigente = ofertaVigente(p) && p.precoOferta < p.precoVarejo;
 const k = a5 ? 0.7 : 1;
 return `<div class="cartaz" style="width:${a5 ? 148 : 210}mm;height:${a5 ? 210 : 297}mm;transform-origin:top left;${escala !== 1 ? `transform:scale(${escala});` : ''}"><div class="t" style="font-size:${34 * k}pt">${esc(el('ctTitulo').value)}</div><div class="d" style="font-size:${30 * k}pt">${esc(p.descricao)}</div>${vigente && el('ctDe').checked ? `<div class="de" style="font-size:${20 * k}pt">de ${brl(p.precoVarejo)} por</div>` : ''}<div class="p" style="font-size:${96 * k}pt">${brl(precoAtual(p))}</div><div class="r">${esc(p.referencia ? 'Ref. ' + p.referencia : 'Cód. ' + p.codigo)}${vigente && p.ofertaFim ? ' · oferta válida até ' + dataBr(p.ofertaFim) : ''}</div></div>`;
}
function previaCartaz() {
 if (!ctProduto) return;
 const a5 = el('ctTamanho').value === 'A5', escala = 0.22;
 el('ctPrevia').innerHTML = `<style>${cssCartaz}</style><div style="width:${(a5 ? 148 : 210) * escala * 3.78}px;height:${(a5 ? 210 : 297) * escala * 3.78}px;border:1px solid #999;overflow:hidden;background:#fff">${cartazHtml(escala * 3.78 / (96 / 25.4) * (96 / 25.4) * 1)}</div>`;
}
function abrirCartaz(p) {
 if (!p) return;
 ctProduto = p; el('ctProduto').textContent = `${p.codigo} · ${p.descricao} · ${brl(precoAtual(p))}${ofertaVigente(p) ? ' (oferta vigente)' : ''}`;
 el('ctTitulo').value = ofertaVigente(p) ? 'OFERTA' : 'PROMOÇÃO';
 previaCartaz(); abrirDialogo(el('dlgCartaz')); el('ctTitulo').focus();
}
for (const id of ['ctTamanho', 'ctTitulo', 'ctDe']) el(id).addEventListener('input', previaCartaz);
el('ctCancelar').onclick = () => el('dlgCartaz').close();
el('dlgCartaz').onF10 = () => el('formCartaz').requestSubmit();
el('formCartaz').onsubmit = e => {
 e.preventDefault();
 seguro('cartaz', () => { const a5 = el('ctTamanho').value === 'A5'; imprimirHtml(cartazHtml(), 'Cartaz', cssCartaz, `@page{size:${a5 ? 'A5' : 'A4'} portrait;margin:0}`); });
};
