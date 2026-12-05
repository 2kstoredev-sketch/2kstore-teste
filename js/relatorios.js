'use strict';
// Relatórios padronizados: todo relatório sai com logomarca, mascote, telefone, site, versão do sistema, usuário e data,
// e pode ser impresso, baixado em PDF, Excel (.xlsx) e CSV, ou enviado por e-mail, Gmail, WhatsApp e Telegram.
// Estrutura de um relatório: {titulo, subtitulo?, filtros:[[rotulo, valor]], colunas:[{t, tipo}], linhas:[[valores]], resumo:[[rotulo, valor]], arquivo}
// tipos de coluna: texto, int, num, moeda (valor em centavos), pct, data (AAAA-MM-DD).

const formatarCelula = (v, tipo) => {
 if (v === null || v === undefined || v === '') return '';
 if (tipo === 'moeda') return brl(v);
 if (tipo === 'num') return fmtNum(v, 3).replace(/,?0+$/, m => m.includes(',') ? '' : m);
 if (tipo === 'int') return String(Math.round(v));
 if (tipo === 'pct') return fmtNum(v, 1) + ' %';
 if (tipo === 'data') return dataBr(v);
 return String(v);
};
const alinhaDireita = t => ['moeda', 'num', 'int', 'pct'].includes(t);
const textoRodapeMarca = () => `2kStore · versão ${versao} · ${config.marca} · ${config.telefones} · ${config.site} · ${config.instagram}`;
const emitidoPor = () => `Emitido por ${sessaoAtual()?.nome ?? 'sistema'} em ${dataHoraBr(new Date().toISOString())}`;

// ---------- HTML (tela e impressão) ----------
const cssRelatorio = `.rel{font-family:Arial,Helvetica,sans-serif;color:#111;background:#fff;font-size:11px}
.rel .cab{display:flex;align-items:center;justify-content:space-between;gap:16px;border-bottom:3px solid #4c318f;padding-bottom:8px;margin-bottom:10px}
.rel .cab img{height:58px;width:auto}.rel .cab div{text-align:right}.rel h1{font-size:18px;margin:0 0 2px;color:#241843}.rel .sub{color:#444;margin:0}
.rel .filtros{margin:0 0 8px;color:#333}.rel table{width:100%;border-collapse:collapse}.rel th{background:#4c318f;color:#fff;text-align:left;padding:5px 6px;font-size:10.5px}
.rel td{padding:4px 6px;border-bottom:1px solid #ddd}.rel tr:nth-child(even) td{background:#f4f2fb}.rel .d{text-align:right}
.rel .resumo{margin-top:10px;display:flex;flex-wrap:wrap;gap:6px 22px;font-weight:700}.rel .rod{margin-top:14px;border-top:1px solid #999;padding-top:6px;font-size:9.5px;color:#333;display:flex;justify-content:space-between;gap:10px}
.rel .vazio{padding:14px;color:#555}.rel .graf{margin:6px 0 12px;page-break-inside:avoid}.rel .graf h3{margin:0 0 4px;font-size:12px;color:#241843}.rel .graf svg{width:100%;height:auto;max-height:260px}
.rel .rod2{margin-top:14px;border-top:2px solid #4c318f;padding-top:6px;display:flex;align-items:center;gap:10px;font-size:9.5px;color:#333;line-height:1.4}.rel .rod2 img{height:44px;width:auto}.rel .rod2 .a{margin-left:auto;text-align:right}`;

// ---------- gráficos (barras, linha e pizza) em SVG para a tela e vetorial para o PDF ----------
// g = {tipo:'barras'|'linha'|'pizza', titulo, rotulos:[], valores:[], moeda:true|false}
const PALETA_GRAF = ['#4c318f', '#1747d1', '#e91e8c', '#f59e0b', '#10b981', '#06b6d4', '#8b5cf6', '#ef4444', '#64748b', '#84cc16'];
const valorGraf = (g, v) => g.moeda ? brl(v) : (Number.isInteger(v) ? String(v) : fmtNum(v, 1));
function graficoHtml(g) {
 if (!g?.valores?.length || !g.valores.some(v => v > 0)) return '';
 const W = 720, H = 240, n = g.valores.length, max = g.moeda ? Math.max(...g.valores, 1) : Math.ceil(Math.max(...g.valores, 1)), passosY = !g.moeda && max <= 4 ? max : 4, esq = 70, dir = 12, topo = 18, base = H - 46, larg = W - esq - dir;
 let corpo = '';
 if (g.tipo === 'pizza') {
  const tot = g.valores.reduce((a, b) => a + b, 0), cx = 120, cy = 120, rr = 100; let ang = -Math.PI / 2;
  g.valores.forEach((v, i) => { if (v <= 0) return; const a2 = ang + v / tot * 2 * Math.PI, grande = a2 - ang > Math.PI ? 1 : 0; corpo += v === tot ? `<circle cx="${cx}" cy="${cy}" r="${rr}" fill="${PALETA_GRAF[i % 10]}"/>` : `<path d="M${cx} ${cy} L${(cx + rr * Math.cos(ang)).toFixed(1)} ${(cy + rr * Math.sin(ang)).toFixed(1)} A${rr} ${rr} 0 ${grande} 1 ${(cx + rr * Math.cos(a2)).toFixed(1)} ${(cy + rr * Math.sin(a2)).toFixed(1)} Z" fill="${PALETA_GRAF[i % 10]}" stroke="#fff" stroke-width="1.5"/>`; ang = a2; });
  corpo += g.valores.slice(0, 10).map((v, i) => `<rect x="260" y="${14 + i * 21}" width="12" height="12" fill="${PALETA_GRAF[i % 10]}"/><text x="278" y="${24 + i * 21}" font-size="12" fill="#222">${esc(String(g.rotulos[i]).slice(0, 34))} · ${esc(valorGraf(g, v))} (${(v / tot * 100).toFixed(0)}%)</text>`).join('');
 } else {
  for (let k = 0; k <= passosY; k++) { const y = base - (base - topo) * k / passosY; corpo += `<line x1="${esq}" x2="${W - dir}" y1="${y}" y2="${y}" stroke="#ddd"/><text x="${esq - 6}" y="${y + 4}" font-size="10" text-anchor="end" fill="#555">${esc(valorGraf(g, max * k / passosY).replace(/,\d+$/, ''))}</text>`; }
  const passo = larg / n, pulo = Math.ceil(n / 14);
  if (g.tipo === 'linha') {
   const pts = g.valores.map((v, i) => [esq + passo * (i + .5), base - (base - topo) * v / max]); corpo += `<polyline fill="none" stroke="#4c318f" stroke-width="2.4" points="${pts.map(p => p.map(x => x.toFixed(1)).join(',')).join(' ')}"/>` + pts.map((p, i) => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3.2" fill="#e91e8c"/>`).join('');
  } else g.valores.forEach((v, i) => { const h = (base - topo) * v / max, x = esq + passo * i + passo * .15; corpo += `<rect x="${x.toFixed(1)}" y="${(base - h).toFixed(1)}" width="${(passo * .7).toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="${PALETA_GRAF[0]}"/>` + (n <= 16 ? `<text x="${(x + passo * .35).toFixed(1)}" y="${(base - h - 4).toFixed(1)}" font-size="9.5" text-anchor="middle" fill="#222">${esc(valorGraf(g, v).replace(/,\d+$/, ''))}</text>` : ''); });
  corpo += g.rotulos.map((r, i) => i % pulo ? '' : `<text x="${(esq + passo * (i + .5)).toFixed(1)}" y="${base + 14}" font-size="10" text-anchor="middle" fill="#333">${esc(String(r).slice(0, 18))}</text>`).join('');
 }
 return `<div class="graf">${g.titulo ? `<h3>${esc(g.titulo)}</h3>` : ''}<svg viewBox="0 0 ${W} ${g.tipo === 'pizza' ? 240 : H}" role="img" aria-label="${esc(g.titulo ?? 'Gráfico')}">${corpo}</svg></div>`;
}
const hexPdf = h => [1, 3, 5].map(i => (parseInt(h.slice(i, i + 2), 16) / 255).toFixed(3)).join(' ');
// Desenha o gráfico no PDF; devolve as operações. txt(x, y, texto, tam, negrito, cor) é do gerador do relatório.
function graficoPdf(g, x0, yTopo, w, h, txt) {
 if (!g?.valores?.length || !g.valores.some(v => v > 0)) return '';
 let o = ''; const n = g.valores.length, max = g.moeda ? Math.max(...g.valores, 1) : Math.ceil(Math.max(...g.valores, 1)), passosY = !g.moeda && max <= 4 ? max : 4;
 if (g.titulo) o += txt(x0, yTopo - 9, g.titulo, 9.5, true, '0.14 0.09 0.26');
 const topo = yTopo - 20, base = yTopo - h + 18;
 if (g.tipo === 'pizza') {
  const tot = g.valores.reduce((a, b) => a + b, 0), r = Math.min((topo - base + 14) / 2, 70), cx = x0 + r + 10, cy = (topo + base) / 2; let ang = Math.PI / 2;
  g.valores.forEach((v, i) => { if (v <= 0) return; const a2 = ang - v / tot * 2 * Math.PI, passos = Math.max(2, Math.ceil(Math.abs(a2 - ang) / .12)); let p = `${cx.toFixed(1)} ${cy.toFixed(1)} m `; for (let k = 0; k <= passos; k++) { const a = ang + (a2 - ang) * k / passos; p += `${(cx + r * Math.cos(a)).toFixed(1)} ${(cy + r * Math.sin(a)).toFixed(1)} l `; } o += `${hexPdf(PALETA_GRAF[i % 10])} rg ${p}h f\n`; ang = a2; });
  g.valores.slice(0, 10).forEach((v, i) => { const yy = topo - 4 - i * 12; o += `${hexPdf(PALETA_GRAF[i % 10])} rg ${x0 + 2 * r + 40} ${yy - 2} 8 8 re f\n` + txt(x0 + 2 * r + 52, yy, cortarTexto(`${g.rotulos[i]} · ${valorGraf(g, v)} (${(v / tot * 100).toFixed(0)}%)`, w - 2 * r - 60, 7.5, false), 7.5); });
  return o;
 }
 const esq = x0 + 46, larg = w - 56, passo = larg / n, pulo = Math.ceil(n / 12);
 for (let k = 0; k <= passosY; k++) { const y = base + (topo - base) * k / passosY, t = valorGraf(g, max * k / passosY).replace(/,\d+$/, ''); o += `0.85 0.85 0.85 RG 0.4 w ${esq} ${y.toFixed(1)} m ${x0 + w} ${y.toFixed(1)} l S\n` + txt(esq - 4 - larguraTexto(t, 7, false), y - 2.5, t, 7, false, '0.35 0.35 0.35'); }
 if (g.tipo === 'linha') {
  const pts = g.valores.map((v, i) => [esq + passo * (i + .5), base + (topo - base) * v / max]); o += `${hexPdf(PALETA_GRAF[0])} RG 1.8 w ${pts.map((p, i) => `${p[0].toFixed(1)} ${p[1].toFixed(1)} ${i ? 'l' : 'm'}`).join(' ')} S\n` + pts.map(p => `${hexPdf(PALETA_GRAF[2])} rg ${(p[0] - 2).toFixed(1)} ${(p[1] - 2).toFixed(1)} 4 4 re f\n`).join('');
 } else g.valores.forEach((v, i) => { const hh = (topo - base) * v / max, x = esq + passo * i + passo * .15; o += `${hexPdf(PALETA_GRAF[0])} rg ${x.toFixed(1)} ${base} ${(passo * .7).toFixed(1)} ${hh.toFixed(1)} re f\n`; if (n <= 14) { const t = valorGraf(g, v).replace(/,\d+$/, ''); o += txt(x + passo * .35 - larguraTexto(t, 6.5, false) / 2, base + hh + 2, t, 6.5); } });
 g.rotulos.forEach((r, i) => { if (i % pulo) return; const t = cortarTexto(String(r), Math.max(passo * pulo - 2, 30), 6.5, false); o += txt(esq + passo * (i + .5) - larguraTexto(t, 6.5, false) / 2, base - 10, t, 6.5, false, '0.2 0.2 0.2'); });
 return o;
}
function relatorioHtml(r) {
 const linhas = r.linhas.map(l => `<tr>${r.colunas.map((c, i) => `<td class="${alinhaDireita(c.tipo) ? 'd' : ''}">${esc(formatarCelula(l[i], c.tipo))}</td>`).join('')}</tr>`).join('');
 return `<div class="rel"><div class="cab"><img src="${MARCA_JPG}" alt="${esc(config.marca)}"><div><h1>${esc(r.titulo)}</h1>${r.subtitulo ? `<p class="sub">${esc(r.subtitulo)}</p>` : ''}<p class="sub">${esc(emitidoPor())}</p></div></div>
 ${r.filtros?.length ? `<p class="filtros">${r.filtros.map(([k, v]) => `<b>${esc(k)}:</b> ${esc(v)}`).join(' &nbsp;·&nbsp; ')}</p>` : ''}
 ${(r.graficos ?? (r.grafico ? [r.grafico] : [])).map(graficoHtml).join('')}
 <table><thead><tr>${r.colunas.map(c => `<th class="${alinhaDireita(c.tipo) ? 'd' : ''}">${esc(c.t)}</th>`).join('')}</tr></thead><tbody>${linhas}</tbody></table>
 ${r.linhas.length ? '' : '<p class="vazio">Nada para mostrar com esses filtros.</p>'}
 <div class="resumo"><span>${r.linhas.length} linha(s)</span>${(r.resumo ?? []).map(([k, v]) => `<span>${esc(k)}: ${esc(v)}</span>`).join('')}</div>
 <div class="rod2" data-kinfor="1"><img src="${MASCOTE_JPG}" alt="K’INFOR"><div><b>${esc(config.marca)}</b> · ${esc(config.telefones)} · ${esc(config.site)} · ${esc(config.instagram)}<br>2kStore versão ${esc(versao)} · Tecnologia que impulsiona seu negócio!</div><div class="a">${esc(emitidoPor())}</div></div></div>`;
}

// ---------- Excel (.xlsx), gerado aqui mesmo, sem biblioteca ----------
const bytesTexto = t => new TextEncoder().encode(t);
const tabelaCrc = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = b => { let c = -1; for (const x of b) c = tabelaCrc[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
function zipar(partes) { // partes: {caminho: texto}; sem compressão
 const blocos = [], dir = []; let desloc = 0;
 const u16 = n => [n & 255, (n >> 8) & 255], u32 = n => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255];
 for (const [caminho, texto] of Object.entries(partes)) {
  const nome = bytesTexto(caminho), dados = bytesTexto(texto), crc = crc32(dados);
  const lh = new Uint8Array([0x50, 0x4b, 3, 4, ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(dados.length), ...u32(dados.length), ...u16(nome.length), ...u16(0)]);
  blocos.push(lh, nome, dados);
  dir.push(new Uint8Array([0x50, 0x4b, 1, 2, ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(dados.length), ...u32(dados.length), ...u16(nome.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(desloc)]), nome);
  desloc += lh.length + nome.length + dados.length;
 }
 const tamDir = dir.reduce((s, b) => s + b.length, 0), n = Object.keys(partes).length;
 const fim = new Uint8Array([0x50, 0x4b, 5, 6, ...u16(0), ...u16(0), ...u16(n), ...u16(n), ...u32(tamDir), ...u32(desloc), ...u16(0)]);
 return new Blob([...blocos, ...dir, fim], {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
const colExcel = i => { let s = ''; for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
const xmlEsc = t => String(t).replace(/[&<>"]/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;'}[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
function relatorioXlsx(r) {
 const linhasXml = []; let n = 0;
 const celulaTxt = (i, t, est = 0) => `<c r="${colExcel(i)}${n}" t="inlineStr"${est ? ` s="${est}"` : ''}><is><t xml:space="preserve">${xmlEsc(t)}</t></is></c>`;
 const nova = cels => { n++; linhasXml.push(`<row r="${n}">${cels.join('')}</row>`); };
 nova([celulaTxt(0, r.titulo, 3)]); if (r.subtitulo) nova([celulaTxt(0, r.subtitulo)]);
 nova([celulaTxt(0, config.marca)]); nova([celulaTxt(0, emitidoPor())]);
 for (const [k, v] of r.filtros ?? []) nova([celulaTxt(0, `${k}: ${v}`)]);
 nova([]);
 nova(r.colunas.map((c, i) => celulaTxt(i, c.t, 1)));
 for (const l of r.linhas) nova(r.colunas.map((c, i) => {
  const v = l[i]; if (v === null || v === undefined || v === '') return '';
  if (c.tipo === 'moeda') return `<c r="${colExcel(i)}${n}" s="2"><v>${(v / 100).toFixed(2)}</v></c>`;
  if (['num', 'int', 'pct'].includes(c.tipo)) return `<c r="${colExcel(i)}${n}" s="${c.tipo === 'int' ? 0 : 4}"><v>${Number(v)}</v></c>`;
  return celulaTxt(i, formatarCelula(v, c.tipo));
 }));
 nova([]); for (const [k, v] of r.resumo ?? []) nova([celulaTxt(0, `${k}: ${v}`)]);
 nova([]); nova([celulaTxt(0, textoRodapeMarca())]);
 const larg = r.colunas.map((c, i) => Math.min(60, Math.max(c.t.length, ...r.linhas.slice(0, 200).map(l => formatarCelula(l[i], c.tipo).length)) + 2));
 const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', pk = 'http://schemas.openxmlformats.org/package/2006/relationships';
 const nomeAba = xmlEsc(r.titulo.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Relatório');
 return zipar({
  '[Content_Types].xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
  '_rels/.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${pk}"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
  'xl/workbook.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="${ns}" xmlns:r="${rel}"><sheets><sheet name="${nomeAba}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
  'xl/_rels/workbook.xml.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${pk}"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${rel}/styles" Target="styles.xml"/></Relationships>`,
  'xl/styles.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="${ns}"><numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;R$&quot; #,##0.00"/></numFmts><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="14"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF4C318F"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="5"><xf/><xf fontId="1" fillId="2" applyFont="1" applyFill="1"/><xf numFmtId="164" applyNumberFormat="1"/><xf fontId="2" applyFont="1"/><xf numFmtId="4" applyNumberFormat="1"/></cellXfs></styleSheet>`,
  'xl/worksheets/sheet1.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="${ns}"><cols>${larg.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${linhasXml.join('')}</sheetData></worksheet>`
 });
}
function relatorioCsv(r) {
 const l = [[r.titulo], [config.marca], [emitidoPor()], ...(r.filtros ?? []).map(([k, v]) => [`${k}: ${v}`]), [], r.colunas.map(c => c.t), ...r.linhas.map(x => r.colunas.map((c, i) => c.tipo === 'moeda' ? reais(x[i]) : formatarCelula(x[i], c.tipo))), [], ...(r.resumo ?? []).map(([k, v]) => [`${k}: ${v}`]), [textoRodapeMarca()]];
 return l.map(x => x.map(celulaCsv).join(';')).join('\r\n');
}

// ---------- PDF, gerado aqui mesmo (fonte Helvetica, logomarca em JPEG) ----------
const largHelv = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
const baseAcento = c => c.normalize('NFD').replace(/[̀-ͯ]/g, '')[0] || '?';
const larguraTexto = (t, tam, negrito) => { let w = 0; for (const c of String(t)) { const b = baseAcento(c), k = b.charCodeAt(0); w += (k >= 32 && k <= 126 ? largHelv[k - 32] : 556) * (negrito ? 1.06 : 1); } return w * tam / 1000; };
const cp1252 = { '’':0x92, '‘':0x91, '“':0x93, '”':0x94, '–':0x96, '—':0x97, '•':0x95, '€':0x80, '…':0x85 };
const pdfTexto = t => { let s = ''; for (const c of String(t)) { const k = cp1252[c] ?? (c.charCodeAt(0) < 256 ? c.charCodeAt(0) : 63); s += (k === 40 || k === 41 || k === 92) ? '\\' + String.fromCharCode(k) : String.fromCharCode(k); } return s; };
function cortarTexto(t, max, tam, negrito) { t = String(t); if (larguraTexto(t, tam, negrito) <= max) return t; while (t.length > 1 && larguraTexto(t + '…', tam, negrito) > max) t = t.slice(0, -1); return t + '…'; }
function relatorioPdf(r) {
 const paisagem = r.colunas.length > 6, W = paisagem ? 842 : 595, H = paisagem ? 595 : 842, M = 34, util = W - 2 * M;
 const tam = 8, alt = 15, topoCab = 64, rodapeAlt = 42;
 const textos = r.linhas.map(l => r.colunas.map((c, i) => formatarCelula(l[i], c.tipo)));
 let pesos = r.colunas.map((c, i) => Math.min(60, Math.max(larguraTexto(c.t, tam, true), ...textos.slice(0, 300).map(l => larguraTexto(l[i], tam, false))) + 10));
 const soma = pesos.reduce((a, b) => a + b, 0); pesos = pesos.map(p => p * util / soma);
 let ops, y;
 const cor = (r_, g, b) => `${r_} ${g} ${b}`;
 const txt = (x, yy, t, t_ = tam, neg = false, cr = '0 0 0') => `BT /F${neg ? 2 : 1} ${t_} Tf ${cr} rg ${x.toFixed(1)} ${yy.toFixed(1)} Td (${pdfTexto(t)}) Tj ET\n`;
 const cabTabela = () => { let x = M; ops += `${cor(0.298, 0.192, 0.561)} rg ${M} ${y - alt + 3} ${util} ${alt} re f\n`; r.colunas.forEach((c, i) => { const t = cortarTexto(c.t, pesos[i] - 8, tam, true), w = larguraTexto(t, tam, true); ops += txt(alinhaDireita(c.tipo) ? x + pesos[i] - 4 - w : x + 4, y - alt + 8, t, tam, true, '1 1 1'); x += pesos[i]; }); y -= alt; };
 const novaPagina = primeira => {
  ops = ''; y = H - M;
  if (primeira) {
   ops += `q ${(58 * 509 / 179).toFixed(1)} 0 0 58 ${M} ${H - M - 58} cm /Im1 Do Q\n`;
   const tt = cortarTexto(r.titulo, util - 190, 15, true); ops += txt(W - M - larguraTexto(tt, 15, true), H - M - 14, tt, 15, true, cor(0.14, 0.09, 0.26));
   if (r.subtitulo) ops += txt(W - M - larguraTexto(r.subtitulo, 9, false), H - M - 28, r.subtitulo, 9, false, '0.3 0.3 0.3');
   const em = emitidoPor(); ops += txt(W - M - larguraTexto(em, 8, false), H - M - 41, em, 8, false, '0.3 0.3 0.3');
   ops += `${cor(0.298, 0.192, 0.561)} RG 2 w ${M} ${H - M - 66} m ${W - M} ${H - M - 66} l S\n`; y = H - M - topoCab - 12;
   if (r.filtros?.length) { const f = cortarTexto(r.filtros.map(([k, v]) => `${k}: ${v}`).join('  ·  '), util, 8.5, false); ops += txt(M, y, f, 8.5); y -= 14; }
   for (const g of (r.graficos ?? (r.grafico ? [r.grafico] : []))) { const o = graficoPdf(g, M, y, util, 150, txt); if (o) { ops += o; y -= 158; } }
  } else { ops += txt(M, y - 6, r.titulo, 10, true, cor(0.14, 0.09, 0.26)); y -= 22; }
  cabTabela();
 };
 const pags = []; novaPagina(true); pags.push(ops);
 const fechar = () => { pags[pags.length - 1] = ops; };
 textos.forEach((l, ri) => {
  if (y - alt < M + rodapeAlt + 10) { fechar(); novaPagina(false); pags.push(ops); }
  if (ri % 2) ops += `0.957 0.949 0.984 rg ${M} ${y - alt + 3} ${util} ${alt} re f\n`;
  let x = M; r.colunas.forEach((c, i) => { const t = cortarTexto(l[i], pesos[i] - 8, tam, false), w = larguraTexto(t, tam, false); ops += txt(alinhaDireita(c.tipo) ? x + pesos[i] - 4 - w : x + 4, y - alt + 8, t); x += pesos[i]; });
  y -= alt;
 });
 if (!textos.length) { ops += txt(M + 4, y - 12, 'Nada para mostrar com esses filtros.', 9); y -= 20; }
 y -= 8; if (y < M + rodapeAlt + 30) { fechar(); novaPagina(false); pags.push(ops); y -= 6; }
 ops += txt(M, y - 4, `${r.linhas.length} linha(s)${(r.resumo ?? []).map(([k, v]) => `   ·   ${k}: ${v}`).join('')}`, 9, true);
 fechar();
 const total = pags.length, rod = `${config.marca} · ${config.telefones} · ${config.site} · ${config.instagram}`, rod2 = `2kStore versão ${versao} · Tecnologia que impulsiona seu negócio! · ${emitidoPor()}`;
 const conteudos = pags.map((o, i) => o + `0.298 0.192 0.561 RG 1.2 w ${M} ${M + 27} m ${W - M} ${M + 27} l S\nq ${(26 * MASCOTE_LARG / MASCOTE_ALT).toFixed(1)} 0 0 26 ${M} ${M - 1} cm /Im2 Do Q\n` + txt(M + 36, M + 14, cortarTexto(rod, util - 110, 7.5, true), 7.5, true, '0.14 0.09 0.26') + txt(M + 36, M + 4, cortarTexto(rod2, util - 110, 6.5, false), 6.5, false, '0.25 0.25 0.25') + txt(W - M - larguraTexto(`Página ${i + 1} de ${total}`, 7, false), M + 8, `Página ${i + 1} de ${total}`, 7, false, '0.25 0.25 0.25'));
 // monta o arquivo
 const jpg = Uint8Array.from(atob(MARCA_JPG.split(',')[1]), c => c.charCodeAt(0));
 const objs = []; // cada objeto: array de Uint8Array
 const T = s => new Uint8Array([...s].map(c => c.charCodeAt(0) & 255));
 objs[1] = [T('<< /Type /Catalog /Pages 2 0 R >>')];
 objs[3] = [T('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>')];
 objs[4] = [T('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>')];
 objs[5] = [T(`<< /Type /XObject /Subtype /Image /Width 509 /Height 179 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`), jpg, T('\nendstream')];
 const mj = Uint8Array.from(atob(MASCOTE_JPG.split(',')[1]), c => c.charCodeAt(0));
 objs[6] = [T(`<< /Type /XObject /Subtype /Image /Width ${MASCOTE_LARG} /Height ${MASCOTE_ALT} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${mj.length} >>\nstream\n`), mj, T('\nendstream')];
 const ids = [];
 conteudos.forEach((c, i) => { const cid = 7 + i * 2, pid = 8 + i * 2, b = T(c); ids.push(pid);
  objs[cid] = [T(`<< /Length ${b.length} >>\nstream\n`), b, T('\nendstream')];
  objs[pid] = [T(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Contents ${cid} 0 R /Resources << /Font << /F1 3 0 R /F2 4 0 R >> /XObject << /Im1 5 0 R /Im2 6 0 R >> >> >>`)]; });
 objs[2] = [T(`<< /Type /Pages /Kids [${ids.map(i => i + ' 0 R').join(' ')}] /Count ${ids.length} >>`)];
 const partes = [T('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n')], desloc = []; let pos = partes[0].length;
 for (let i = 1; i < objs.length; i++) { desloc[i] = pos; const cab = T(`${i} 0 obj\n`), fim = T('\nendobj\n'); partes.push(cab, ...objs[i], fim); pos += cab.length + objs[i].reduce((s, b) => s + b.length, 0) + fim.length; }
 const xref = `xref\n0 ${objs.length}\n0000000000 65535 f \n` + desloc.slice(1).map(d => String(d).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<< /Size ${objs.length} /Root 1 0 R >>\nstartxref\n${pos}\n%%EOF`;
 partes.push(T(xref));
 return new Blob(partes, {type:'application/pdf'});
}

// ---------- arquivos e ações ----------
function baixarBlob(blob, nome) {
 const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = nome; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
}
const nomeArquivo = (r, ext) => `${(r.arquivo || r.titulo).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${hoje()}.${ext}`;
const gerarArquivo = (r, fmt) => fmt === 'pdf' ? relatorioPdf(r) : fmt === 'xlsx' ? relatorioXlsx(r) : new Blob(['﻿' + relatorioCsv(r)], {type:'text/csv;charset=utf-8'});
let relatorioAberto = null;
document.body.insertAdjacentHTML('beforeend', `<dialog id="dlgRelatorio" class="janela relatorio"><div class="jan-topo"><h2 id="relTitulo">Relatório</h2>
 <div class="jan-botoes"><button type="button" class="btn-barra" data-rel="imprimir">${bi.imprimir}<span>Imprimir</span></button><button type="button" class="btn-barra" data-rel="pdf">${bi.exportar}<span>PDF</span></button><button type="button" class="btn-barra" data-rel="xlsx">${bi.exportar}<span>Excel</span></button><button type="button" class="btn-barra" data-rel="csv">${bi.exportar}<span>CSV</span></button></div>
 <button type="button" class="jan-x" id="relFechar" aria-label="Fechar o relatório" title="Fechar">${bi.cancelar}</button></div>
 <div class="rel-envio"><strong>Enviar por</strong><button type="button" class="btn-barra" data-env="email">E-mail</button><button type="button" class="btn-barra" data-env="gmail">Gmail</button><button type="button" class="btn-barra" data-env="whatsapp">WhatsApp</button><button type="button" class="btn-barra" data-env="telegram">Telegram</button><button type="button" class="btn-barra" data-env="sistema" id="relCompartilhar">Compartilhar…</button></div>
 <div class="jan-corpo"><div class="papel" id="relCorpo"></div></div></dialog>`);
function abrirRelatorio(r) {
 relatorioAberto = r; el('relTitulo').textContent = r.titulo;
 el('relCorpo').innerHTML = `<style>${cssRelatorio}</style>${relatorioHtml(r)}`;
 el('relCompartilhar').hidden = !navigator.canShare;
 if (!el('dlgRelatorio').open) abrirDialogo(el('dlgRelatorio'));
}
el('relFechar').onclick = () => el('dlgRelatorio').close();
el('dlgRelatorio').addEventListener('click', e => {
 const r = relatorioAberto, b = e.target.closest('[data-rel]'), v = e.target.closest('[data-env]');
 if (b) seguro('relatorio', () => {
  const f = b.dataset.rel;
  if (f === 'imprimir') imprimirHtml(relatorioHtml(r), r.titulo, cssRelatorio + `body{padding:0 0 12mm}`, `@page{size:A4 ${r.colunas.length > 6 ? 'landscape' : 'portrait'};margin:12mm}`);
  else { baixarBlob(gerarArquivo(r, f), nomeArquivo(r, f)); aviso('Arquivo baixado: ' + nomeArquivo(r, f)); }
 });
 if (v) seguro('relatorio', () => abrirEnvio({canal:v.dataset.env, titulo:r.titulo, mensagem:`${r.titulo}\n${emitidoPor()}\n${r.linhas.length} linha(s).\n\n${config.marca} · ${config.telefones} · ${config.site}`, relatorio:r}));
});

// ---------- catálogo de relatórios ----------
const relatoriosCatalogo = [
 {id:'listagem', nome:'Listagem de produtos', desc:'Todos os produtos ativos com preços, custo e estoque.', icone:'listagem', gerar() {
  const l = todosProdutos().filter(p => p.ativo).sort((a, b) => a.descricao.localeCompare(b.descricao, 'pt-BR'));
  return {titulo:'Listagem de produtos', arquivo:'listagem-de-produtos', filtros:[['Situação', 'Ativos']], colunas:[{t:'Código'}, {t:'Descrição'}, {t:'Categoria'}, {t:'Un.'}, {t:'Varejo', tipo:'moeda'}, {t:'Custo', tipo:'moeda'}, {t:'Estoque', tipo:'num'}],
   linhas:l.map(p => [p.codigo, p.descricao, rotuloRef('categorias', p.categoriaId), rotuloRef('unidades', p.unidadeId, 'sigla'), p.precoVarejo, p.custo, p.estoque]), resumo:[['Valor em estoque (custo)', brl(l.reduce((s, p) => s + Math.round(p.estoque * p.custo), 0))]]};
 }},
 {id:'minimo', nome:'Estoque abaixo do mínimo', desc:'Produtos que precisam de reposição.', icone:'estoque', gerar() {
  const l = todosProdutos().filter(p => p.ativo && p.minimo > 0 && p.estoque < p.minimo).sort((a, b) => (a.estoque - a.minimo) - (b.estoque - b.minimo));
  return {titulo:'Estoque abaixo do mínimo', arquivo:'estoque-abaixo-do-minimo', colunas:[{t:'Código'}, {t:'Descrição'}, {t:'Estoque', tipo:'num'}, {t:'Mínimo', tipo:'num'}, {t:'Falta', tipo:'num'}, {t:'Custo', tipo:'moeda'}, {t:'Valor da reposição', tipo:'moeda'}],
   linhas:l.map(p => [p.codigo, p.descricao, p.estoque, p.minimo, p.minimo - p.estoque, p.custo, Math.round((p.minimo - p.estoque) * p.custo)]), resumo:[['Reposição estimada', brl(l.reduce((s, p) => s + Math.round((p.minimo - p.estoque) * p.custo), 0))]]};
 }},
 {id:'pendencias', nome:'Pendências de cadastro', desc:'Produtos ativos sem preço, código de barras, NCM ou categoria.', icone:'config', gerar() {
  const falta = p => [!(p.precoVarejo > 0) && 'preço', !p.barras && 'código de barras', !p.ncm && 'NCM', !p.categoriaId && 'categoria'].filter(Boolean);
  const l = todosProdutos().filter(p => p.ativo && falta(p).length).sort((a, b) => falta(b).length - falta(a).length);
  return {titulo:'Pendências de cadastro', arquivo:'pendencias-de-cadastro', subtitulo:'Corrija para evitar erro na venda e na nota fiscal', colunas:[{t:'Código'}, {t:'Descrição'}, {t:'O que falta'}], linhas:l.map(p => [p.codigo, p.descricao, falta(p).join(', ')])};
 }},
 {id:'margem', nome:'Margem de lucro', desc:'Do menor para o maior lucro sobre a venda.', icone:'financeiro', gerar() {
  const l = todosProdutos().filter(p => p.ativo && p.precoVarejo > 0).map(p => ({p, m:(p.precoVarejo - p.custo) / p.precoVarejo * 100})).sort((a, b) => a.m - b.m);
  return {titulo:'Margem de lucro dos produtos', arquivo:'margem-de-lucro', subtitulo:'Margem = (venda − custo) ÷ venda', colunas:[{t:'Código'}, {t:'Descrição'}, {t:'Custo', tipo:'moeda'}, {t:'Venda', tipo:'moeda'}, {t:'Lucro', tipo:'moeda'}, {t:'Margem', tipo:'pct'}], linhas:l.map(({p, m}) => [p.codigo, p.descricao, p.custo, p.precoVarejo, p.precoVarejo - p.custo, m])};
 }},
 {id:'historico', nome:'Movimentação de produtos', desc:'Alterações de preço, custo e estoque registradas no histórico.', icone:'listagem', gerar() {
  const l = todosProdutos().flatMap(p => p.historico.map(h => [h.em, p.codigo, p.descricao, h.usuario, h.texto])).sort((a, b) => b[0].localeCompare(a[0]));
  return {titulo:'Movimentação de produtos', arquivo:'movimentacao-de-produtos', colunas:[{t:'Quando'}, {t:'Código'}, {t:'Produto'}, {t:'Usuário'}, {t:'Evento'}], linhas:l.slice(0, 2000).map(x => [dataHoraBr(x[0]), ...x.slice(1)])};
 }}
];
function telaRelatorios() {
 const visiveis = relatoriosCatalogo.filter(r => !r.modulo || typeof moduloAtivo !== 'function' || moduloAtivo(r.modulo));
 const grupos = [...new Set(visiveis.map(r => r.grupo ?? 'Produtos e cadastro'))];
 const ordem = ['Painel do dia', 'Vendas', 'Caixa e recebimentos', 'Financeiro', 'Estoque e compras', 'Fiscal', 'Ordem de serviço', 'Notas fiscais e NFS-e', 'Delivery', 'Restaurante e balança', 'Pessoas e auditoria', 'Agenda', 'Produção', 'Produtos e cadastro'];
 grupos.sort((a, b) => (ordem.indexOf(a) + 100) % 100 - (ordem.indexOf(b) + 100) % 100);
 let n = 0;
 const blocos = grupos.map(g => `<h2 class="rel-grupo">${esc(g)}</h2><div class="grade sub">${visiveis.filter(r => (r.grupo ?? 'Produtos e cadastro') === g).map(r => `<a class="cartao" href="#relatorios/${r.id}" style="${estiloBloco(n++)}" data-n="${esc(norm(r.nome + ' ' + g))}" title="${esc(r.desc)}"><span class="cartao-nome">${esc(r.nome)}</span>${ic[r.icone] ?? ic.listagem}</a>`).join('')}</div>`).join('');
 tela.innerHTML = cabecalho(ic.listagem, [['Relatórios']]) + `<p class="muted">Todo relatório sai com a marca da K’INFOR, a versão do sistema e o usuário, e pode ser impresso, baixado em PDF, Excel ou CSV, ou enviado por e-mail, Gmail, WhatsApp e Telegram. Os de vendas, caixa, financeiro e estoque movimentado mostram dados assim que o PDV e os lançamentos gravarem movimento.</p>
 <div class="rel-periodo"><label>Período de<input type="date" id="relDe" value="${periodoRel.de}"></label><label>até<input type="date" id="relAte" value="${periodoRel.ate}"></label><small class="erro" id="relErro"></small></div>
 <div id="grade">${blocos}${pode('configuracoes') ? `<h2 class="rel-grupo">Sistema</h2><div class="grade sub"><a class="cartao" href="#relatorios/diagnostico" style="${estiloBloco(n)}" data-n="diagnostico sistema"><span class="cartao-nome">Diagnóstico do sistema</span>${ic.config}</a></div>` : ''}</div>`;
 const trocar = () => { const de = el('relDe').value, ate = el('relAte').value; if (!de || !ate || de > ate) { el('relErro').textContent = 'A data inicial precisa ser menor ou igual à final.'; return; } el('relErro').textContent = ''; periodoRel.de = de; periodoRel.ate = ate; };
 el('relDe').onchange = el('relAte').onchange = trocar;
 definirBusca('Procurando algo?', q => { for (const c of tela.querySelectorAll('.cartao')) c.hidden = !c.dataset.n.includes(norm(q.trim())); });
}
function rotaRelatorio(sub) {
 telaRelatorios();
 if (!sub) return;
 const r = sub === 'diagnostico' && pode('configuracoes') ? {gerar:relatorioDiagnostico} : relatoriosCatalogo.find(x => x.id === sub);
 if (r) { history.replaceState(null, '', '#relatorios'); abrirRelatorio(r.gerar()); }
}
