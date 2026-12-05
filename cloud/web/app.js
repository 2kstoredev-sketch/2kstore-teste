'use strict';
// 2Kcloud — telas do painel (matriz e filiais). Valores em centavos, como na 2kStore.
const VERSAO = '1.3.1';
const SUPORTE = {whatsapp:'5585987653651', telefone:'(85) 98765-3651', horario:'todos os dias, das 7h às 23h40', site:'https://www.kinfor.com.br'};
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
const brl = c => new Intl.NumberFormat('pt-BR', {style:'currency', currency:'BRL'}).format((Number(c) || 0) / 100);
const num = (n, d = 0) => new Intl.NumberFormat('pt-BR', {maximumFractionDigits:d, minimumFractionDigits:d}).format(Number(n) || 0);
const qtd = n => num(n, Number.isInteger(Number(n)) ? 0 : 3);
const FUSO = 'America/Fortaleza';
const dataHora = iso => iso ? new Date(iso).toLocaleString('pt-BR', {timeZone:FUSO, day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit'}) : '';
const dataBr = d => d ? String(d).slice(0, 10).split('-').reverse().join('/') : '';
const doc = d => { d = String(d || '').replace(/\D/g, ''); return d.length === 11 ? d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : d.length === 14 ? d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5') : d; };
const somaDias = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };

// ---------- avisos e erros ----------
function aviso(t, erro = false) { const a = document.createElement('div'); a.className = 'aviso' + (erro ? ' erro' : ''); a.textContent = t; document.body.append(a); setTimeout(() => a.remove(), 3500); }
class ErroApi extends Error { constructor(m, st, tipo, codigo) { super(m); this.status = st; this.tipo = tipo; this.codigo = codigo; } }
const relatorioErro = e => [`2Kcloud ${VERSAO} · ${new Date().toLocaleString('pt-BR')}`, `Tela: ${location.hash || '#painel'}`, e.codigo ? `Código: ${e.codigo}` : '', `Tipo: ${e.tipo || 'tela'}`, `Mensagem: ${e.message}`,
 e.stack && e.tipo !== 'uso' ? `Detalhe:\n${e.stack}` : '', `Navegador: ${navigator.userAgent}`].filter(Boolean).join('\n');
async function copiar(t, msg = 'Copiado.') { try { await navigator.clipboard.writeText(t); aviso(msg); } catch { aviso('Selecione o texto e copie.', true); } }
// Engano de uso: explica o que corrigir. Falha do sistema: código, "Copiar erro" e envio ao suporte.
function mostrarErro(e) {
 if (e?.tipo === 'uso' || e?.tipo === 'acesso') return janela(e.tipo === 'acesso' ? 'Sem acesso' : 'Atenção', `<p class="dica">${esc(e.message)}</p><p class="sub">${e.tipo === 'acesso' ? 'Peça ao dono da rede para liberar esta parte no seu usuário (Usuários › Permissões).' : 'Corrija a informação indicada e tente de novo.'}</p>`);
 const rede = e?.tipo === 'rede', t = relatorioErro(e || new Error('Erro desconhecido'));
 janela(rede ? 'Sem conexão' : 'Algo deu errado', `<p>${esc(e?.message)}</p>${rede ? '' : `<p class="sub">O erro já ficou registrado para a K'INFOR corrigir. Se precisar de ajuda agora, copie e envie ao suporte.</p><div class="erro-caixa">${esc(t)}</div>`}`,
  rede ? [] : [['Copiar erro', () => copiar(t, 'Erro copiado. Cole na conversa com o suporte.')], ['Enviar ao suporte', () => window.open(`https://wa.me/${SUPORTE.whatsapp}?text=${encodeURIComponent('Suporte 2Kcloud:\n' + t)}`, '_blank', 'noopener')]]);
}
function reportar(m, d) { fetch('/api/erros', {method:'POST', headers:{'content-type':'application/json', 'x-2k':'1'}, body:JSON.stringify({pagina:location.hash, mensagem:String(m).slice(0, 500), detalhe:String(d || '').slice(0, 4000)})}).catch(() => {}); }
let ultErro = 0;
addEventListener('error', ev => { reportar(ev.message, ev.error?.stack); if (Date.now() - ultErro > 5000) { ultErro = Date.now(); mostrarErro(Object.assign(ev.error || new Error(ev.message), {tipo:'tela'})); } });
addEventListener('unhandledrejection', ev => { const e = ev.reason || new Error('Falha'); if (!(e instanceof ErroApi)) reportar(e.message, e.stack); mostrarErro(e instanceof ErroApi ? e : Object.assign(e, {tipo:'tela'})); });
async function api(m, p, corpo) {
 let r; try { r = await fetch(p, {method:m, credentials:'same-origin', headers:{...(corpo !== undefined ? {'content-type':'application/json'} : {}), 'x-2k':'1'}, body:corpo !== undefined ? JSON.stringify(corpo) : undefined}); }
 catch { throw new ErroApi('Sem conexão com a 2Kcloud. Confira a internet e tente de novo.', 0, 'rede'); }
 const j = await r.json().catch(() => ({}));
 if (r.status === 401) { location.href = '/entrar'; await new Promise(() => {}); }
 if (!r.ok) throw new ErroApi(j.erro || 'Falha ' + r.status, r.status, j.tipo || (r.status >= 500 ? 'sistema' : 'uso'), j.codigo);
 return j;
}

// ---------- janela ----------
function janela(titulo, corpo, botoes = [], aoAbrir) {
 const d = $('#dlg'); d.classList.remove('doc'); $('#dlgTit').textContent = titulo; $('#dlgCorpo').innerHTML = corpo; const pe = $('#dlgPe'); pe.innerHTML = '';
 for (const [rot, fn, cls] of botoes) { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn ' + (cls || ''); b.textContent = rot; b.onclick = async () => { b.disabled = true; try { await fn(d); } catch (e) { mostrarErro(e); } finally { b.disabled = false; } }; pe.append(b); }
 if (!d.open) d.showModal(); aoAbrir?.($('#dlgCorpo'));
 return d;
}
$('#dlgFechar').onclick = () => $('#dlg').close();
const fechar = () => $('#dlg').close();

// ---------- estado ----------
const E = {eu:null, rede:null, lojas:[], periodo:{de:'', ate:''}, lojasSel:[], menuAberto:false};
try { Object.assign(E.periodo, JSON.parse(sessionStorage.getItem('periodo') || '{}')); } catch {}
const qs = (extra = {}) => { const p = new URLSearchParams({de:E.periodo.de, ate:E.periodo.ate, ...(E.lojasSel.length ? {lojas:E.lojasSel.join(',')} : {}), ...(E.rede ? {rede:E.rede} : {}), ...extra}); return '?' + p; };
const pode = p => E.eu?.usuario.permissoes.includes(p);
const nomeLoja = id => { const l = E.lojas.find(x => x.id === id); return l ? l.apelido || l.nome : '#' + id; };

const TELAS = [
 ['Visão geral', [['painel', 'Painel', 'dashboard'], ['lojas', 'Lojas', 'lojas', true]]],
 ['Vendas', [['vendas', 'Vendas e cupons', 'vendas'], ['caixas', 'Resumo de caixa', 'caixas'], ['vendedores', 'Vendedores e comissão', 'vendedores'], ['clientes', 'Clientes', 'clientes'], ['prevenda', 'Nova pré-venda', 'prevendas']]],
 ['Produtos', [['estoque', 'Estoque por loja', 'produtos'], ['precos', 'Preços e promoções', 'precos'], ['enviar', 'Enviar produtos às lojas', 'cadastro'], ['transferencias', 'Transferências', 'transferencias']]],
 ['Relatórios', [['relatorios', 'Relatórios', 'relatorios'], ['notas', 'Notas fiscais', 'notas'], ['auditoria', 'Auditoria', 'auditoria'], ['envios', 'Envios às lojas', 'dashboard'], ['conferencia', 'Conferência com as lojas', 'dashboard']]],
 ['Conta', [['usuarios', 'Usuários', 'usuarios'], ['conta', 'Minha conta', null], ['erros', 'Erros do sistema', 'kinfor']]],
];
function desenharMenu() {
 const aba = location.hash.slice(1).split('/')[0] || 'painel';
 $('#menu').innerHTML = `<a class="marca" href="#painel">${LOGO}</a>` +
  (E.eu.redes.length > 1 || E.eu.usuario.papel === 'kinfor' ? `<label class="filtros"><select id="selRede">${E.eu.redes.map(r => `<option value="${r.id}" ${r.id === E.rede ? 'selected' : ''}>${esc(r.nome)}</option>`).join('')}</select></label>` : '') +
  TELAS.map(([g, l]) => { const v = l.filter(([, , p]) => p === null || (p === 'kinfor' ? E.eu.usuario.papel === 'kinfor' : pode(p))); return v.length ? `<h3>${g}</h3>` + v.map(([id, rot]) => `<a href="#${id}" class="${aba === id ? 'ativo' : ''}">${rot}</a>`).join('') : ''; }).join('');
 const s = $('#selRede'); if (s) s.onchange = () => { E.rede = Number(s.value); E.lojasSel = []; carregarLojas().then(render); };
}
$('#bMenu').onclick = () => { $('#menu').classList.add('aberto'); $('#veu').hidden = false; };
$('#veu').onclick = () => { $('#menu').classList.remove('aberto'); $('#veu').hidden = true; };
addEventListener('hashchange', () => { $('#veu').click(); render(); });

// ---------- marca, mascote e rodapé ----------
// Logomarca 2Kcloud (o K em mosaico entra peça por peça quando as animações estão ligadas).
const LOGO = `<svg class="marca-logo" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 200" role="img" aria-label="2Kcloud">  <defs><linearGradient id="f" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7c3aed"/><stop offset="1" stop-color="#3b0764"/></linearGradient></defs>  <g transform="translate(10 10) scale(0.352)">    <rect width="512" height="512" rx="112" fill="url(#f)"/>    <g fill="#fff"><circle cx="262" cy="228" r="112"/><circle cx="150" cy="292" r="80"/><circle cx="370" cy="282" r="90"/><rect x="150" y="262" width="220" height="110" rx="8"/><rect x="70" y="292" width="390" height="80" rx="40"/></g>    <text x="196" y="345" font-family="Montserrat, Arial Black, Arial, sans-serif" font-weight="900" font-size="132" fill="#5b21b6" text-anchor="middle">2</text>    <g transform="translate(250 206) scale(1.62)"><polygon points="4,0 22,0 4,40" fill="#2f7bff"/><polygon points="22,0 22,40 4,40" fill="#19b5fe"/><polygon points="4,40 22,40 22,80" fill="#1fcf7a"/><polygon points="4,40 22,80 4,80" fill="#0f9d8a"/><polygon points="22,26 38,0 64,0" fill="#ff3ea5"/><polygon points="22,26 64,0 22,52" fill="#b13cff"/><polygon points="30,42 64,80 38,80" fill="#ff7a18"/><polygon points="30,42 38,80 22,60" fill="#ffd200"/><polygon points="22,60 38,80 22,80" fill="#ff3d3d"/></g>  </g>  <text x="212" y="128" font-family="Montserrat, Arial Black, Arial, sans-serif" font-weight="900" font-size="100" class="t2">2</text>  <g class="marca-k" transform="translate(276 44) scale(1.06)"><polygon class="p1" points="4,0 22,0 4,40" fill="#2f7bff"/><polygon class="p2" points="22,0 22,40 4,40" fill="#19b5fe"/><polygon class="p3" points="4,40 22,40 22,80" fill="#1fcf7a"/><polygon class="p4" points="4,40 22,80 4,80" fill="#0f9d8a"/><polygon class="p5" points="22,26 38,0 64,0" fill="#ff3ea5"/><polygon class="p6" points="22,26 64,0 22,52" fill="#b13cff"/><polygon class="p7" points="30,42 64,80 38,80" fill="#ff7a18"/><polygon class="p8" points="30,42 38,80 22,60" fill="#ffd200"/><polygon class="p9" points="22,60 38,80 22,80" fill="#ff3d3d"/></g>  <text x="352" y="128" font-family="Montserrat, Arial Black, Arial, sans-serif" font-weight="900" font-size="100" class="tc">cloud</text>  <text x="214" y="168" font-family="Montserrat, Arial, sans-serif" font-weight="600" font-size="24" class="ts" letter-spacing="1">MATRIZ E FILIAIS · K'INFOR</text></svg>`;
const marcaK = `<svg class="marca-k" viewBox="0 0 64 80" aria-hidden="true" width="22" height="28"><g><polygon class="p1" points="4,0 22,0 4,40" fill="#2f7bff"/><polygon class="p2" points="22,0 22,40 4,40" fill="#19b5fe"/><polygon class="p3" points="4,40 22,40 22,80" fill="#1fcf7a"/><polygon class="p4" points="4,40 22,80 4,80" fill="#0f9d8a"/><polygon class="p5" points="22,26 38,0 64,0" fill="#ff3ea5"/><polygon class="p6" points="22,26 64,0 22,52" fill="#b13cff"/><polygon class="p7" points="30,42 64,80 38,80" fill="#ff7a18"/><polygon class="p8" points="30,42 38,80 22,60" fill="#ffd200"/><polygon class="p9" points="22,60 38,80 22,80" fill="#ff3d3d"/></g></svg>`;
const rodape = () => `<footer class="rodape-kinfor"><img src="/mascote.png" alt=""><span>2Kcloud ${VERSAO} · K'INFOR SISTEMA PDV · ${SUPORTE.telefone} · <a href="${SUPORTE.site}" target="_blank" rel="noopener">kinfor.com.br</a> · Suporte ${SUPORTE.horario}</span></footer>`;
// Aparência: mesmas paletas, organização e cantos da retaguarda da 2kStore (js/temas.js). Fica salva neste aparelho.
const lerPref = k => { try { return localStorage.getItem('cloud.' + k); } catch { return null; } };
const gravarPref = (k, v) => { try { localStorage.setItem('cloud.' + k, v); } catch {} };
function aplicarTema() {
 const r = document.documentElement, t = (TEMAS.find(x => x.id === lerPref('tema')) ?? TEMAS.find(x => x.id === 'claro')).tela;
 const v = {'--roxo':t.pri, '--roxo2':t.pri2, '--tx':t.tx, '--tx2':t.tx2, '--borda':t.borda, '--fundo':t.fundo, '--cartao':t.cartao, '--cabec':t.cabec, '--priTx':t.priTx, '--ok':t.ok, '--okf':t.okf, '--erro':t.erro, '--errof':t.errof, '--av':t.av, '--avf':t.avf};
 for (const [k, x] of Object.entries(v)) r.style.setProperty(k, x);
 r.style.colorScheme = /^#(0|1|2|3)/.test(t.fundo) ? 'dark' : 'light';
 document.querySelector('meta[name=theme-color]')?.setAttribute('content', t.pri);
 r.dataset.modelo = MODELOS_TELA.some(m => m.id === lerPref('modelo')) ? lerPref('modelo') : 'cartoes';
 const c = lerPref('cantos'); if (c && c !== 'tema') r.dataset.cantos = c; else delete r.dataset.cantos;
}
function preferencias() {
 const r = document.documentElement;
 r.dataset.animacoes = lerPref('animacoes') || (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'off' : 'on'); r.dataset.mascote = lerPref('mascote') || 'on';
 aplicarTema();
}
function alternar(k) { const r = document.documentElement, n = r.dataset[k] === 'on' ? 'off' : 'on'; r.dataset[k] = n; gravarPref(k, n); return n; }
function mascote() {
 const m = document.createElement('div'); m.className = 'mascote'; m.setAttribute('aria-hidden', 'true'); m.innerHTML = '<span class="fala" hidden></span><img src="/mascote.png" alt="" width="223" height="190" draggable="false">'; document.body.append(m);
 const falas = ['Toque em "Receita" no painel para ver cada loja.', 'Selo verde: os números batem com o caixa da loja.', 'Promoção com data: o caixa troca o preço sozinho, mesmo sem internet.', 'Precisa de ajuda? WhatsApp ' + SUPORTE.telefone + '.', 'Dá para me esconder em Minha conta.'];
 let i = 0, t; const f = m.querySelector('.fala');
 m.onclick = () => { m.classList.remove('pulando'); void m.offsetWidth; m.classList.add('pulando'); f.textContent = falas[i++ % falas.length]; f.hidden = false; clearTimeout(t); t = setTimeout(() => { f.hidden = true; }, 6000); };
}

// ---------- pedaços de tela ----------
const titulo = (t, sub = '') => { $('#titulo').innerHTML = `${esc(t)}${sub ? `<small>${esc(sub)}</small>` : ''}`; document.title = t + ' · 2Kcloud'; };
function filtrosHtml({periodo = true, lojas = true, extra = ''} = {}) {
 return `<div class="filtros">${periodo ? `<label>Período<select id="fPer"><option value="">Personalizado</option><option value="hoje">Hoje</option><option value="ontem">Ontem</option><option value="7">Últimos 7 dias</option><option value="mes">Este mês</option><option value="mesAnt">Mês passado</option></select></label>
  <label>De<input type="date" id="fDe" value="${E.periodo.de}"></label><label>Até<input type="date" id="fAte" value="${E.periodo.ate}"></label>` : ''}
  ${lojas && E.lojas.length > 1 ? `<label>Loja<select id="fLoja"><option value="">Todas as lojas (${E.lojas.length})</option>${E.lojas.map(l => `<option value="${l.id}" ${E.lojasSel.length === 1 && E.lojasSel[0] === l.id ? 'selected' : ''}>${esc(l.apelido || l.nome)}${l.matriz ? ' (matriz)' : ''}</option>`).join('')}</select></label>` : ''}${extra}</div>`;
}
function ligarFiltros(depois) {
 const hoje = E.eu.hoje, per = $('#fPer');
 if (per) per.onchange = () => { const v = per.value, m = hoje.slice(0, 8) + '01';
  const [de, ate] = v === 'hoje' ? [hoje, hoje] : v === 'ontem' ? [somaDias(hoje, -1), somaDias(hoje, -1)] : v === '7' ? [somaDias(hoje, -6), hoje] : v === 'mes' ? [m, hoje] : v === 'mesAnt' ? [somaDias(m, -1).slice(0, 8) + '01', somaDias(m, -1)] : [E.periodo.de, E.periodo.ate];
  E.periodo = {de, ate, rapido:v}; $('#fDe').value = de; $('#fAte').value = ate; salvarPeriodo(); depois(); };
 if (per) per.value = E.periodo.rapido || '';
 for (const id of ['fDe', 'fAte']) { const i = $('#' + id); if (i) i.onchange = () => { E.periodo = {de:$('#fDe').value || hoje, ate:$('#fAte').value || hoje, rapido:''}; salvarPeriodo(); depois(); }; }
 const l = $('#fLoja'); if (l) l.onchange = () => { E.lojasSel = l.value ? [Number(l.value)] : []; depois(); };
}
const salvarPeriodo = () => { try { sessionStorage.setItem('periodo', JSON.stringify(E.periodo)); } catch {} };
// Selo de garantia: até quando os dados de cada loja estão recebidos e se a conferência com a loja bateu.
function garantia(lojas) {
 if (!lojas?.length) return '';
 const off = lojas.filter(l => !l.online), dif = lojas.filter(l => l.divergentes > 0), fila = lojas.filter(l => l.pendentes > 0);
 const ultimo = lojas.map(l => l.ultimoContato).filter(Boolean).sort()[0];
 return `<div class="garantia">${!off.length && !dif.length && !fila.length ? '<span class="selo ok">✓ Conferido com o caixa das lojas</span>' : ''}
  ${dif.length ? `<span class="selo erro">Em conferência: ${dif.map(l => esc(l.nome)).join(', ')} (a loja está reenviando)</span>` : ''}
  ${fila.length ? `<span class="selo av">Recebendo dados: ${fila.map(l => esc(l.nome)).join(', ')}</span>` : ''}
  ${off.length ? `<span class="selo av">Offline: ${off.map(l => `${esc(l.nome)} (dados até ${l.ultimoContato ? dataHora(l.ultimoContato) : 'nunca enviou'})`).join(', ')}</span>` : ''}
  ${ultimo ? `<span>Dados recebidos até ${dataHora(ultimo)}</span>` : ''}</div>`;
}
// Tabela com total, ordenação simples e exportação para planilha (CSV).
function tabela(id, cols, linhas, {total, clic, vazio = 'Nada no período.'} = {}) {
 TABS[id] = {cols, linhas};
 if (!linhas.length) return `<div class="vazio">${vazio}</div>`;
 const fmt = (c, v) => c.t === 'moeda' ? brl(v) : c.t === 'qtd' ? qtd(v) : c.t === 'pct' ? num(v, 1) + '%' : c.t === 'dh' ? dataHora(v) : c.t === 'd' ? dataBr(v) : c.t === 'html' ? v : esc(v);
 return `<div class="tab"><table><thead><tr>${cols.map(c => `<th class="${['moeda', 'qtd', 'pct', 'int'].includes(c.t) ? 'n' : ''}">${esc(c.r)}</th>`).join('')}</tr></thead><tbody>
  ${linhas.map((l, i) => `<tr ${clic ? `class="clic" data-i="${i}"` : ''}>${cols.map(c => `<td class="${['moeda', 'qtd', 'pct', 'int'].includes(c.t) ? 'n' : ''}">${fmt(c, typeof c.v === 'function' ? c.v(l) : l[c.k])}</td>`).join('')}</tr>`).join('')}</tbody>
  ${total ? `<tfoot><tr>${cols.map((c, i) => `<td class="${['moeda', 'qtd', 'pct', 'int'].includes(c.t) ? 'n' : ''}">${i === 0 ? 'Total' : total[c.k] !== undefined ? fmt(c, total[c.k]) : ''}</td>`).join('')}</tr></tfoot>` : ''}</table></div>`;
}
const TABS = {};
function csv(id, nome) {
 const t = TABS[id]; if (!t) return;
 const val = (c, l) => { const v = typeof c.v === 'function' ? c.v(l) : l[c.k]; return c.t === 'moeda' ? ((Number(v) || 0) / 100).toFixed(2).replace('.', ',') : c.t === 'html' ? String(v).replace(/<[^>]+>/g, '') : c.t === 'dh' ? dataHora(v) : String(v ?? '').replace('.', c.t === 'qtd' || c.t === 'pct' ? ',' : '.'); };
 const txt = '﻿' + [t.cols.map(c => c.r), ...t.linhas.map(l => t.cols.map(c => val(c, l)))].map(l => l.map(x => `"${String(x).replace(/"/g, '""')}"`).join(';')).join('\r\n');
 const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], {type:'text/csv'})); a.download = `${nome}-${E.periodo.de}-a-${E.periodo.ate}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
const bCsv = (id, nome) => `<button class="btn peq" type="button" data-csv="${id}" data-nome="${nome}">Planilha</button>`;
function ligarCsv(raiz = document) { for (const b of $$('[data-csv]', raiz)) b.onclick = () => csv(b.dataset.csv, b.dataset.nome); }
const rel = (nome, extra) => api('GET', `/api/rel/${nome}` + qs(extra));
const tela = h => { $('#tela').innerHTML = h + rodape(); ligarCsv(); };

// ---------- telas ----------
const R = {};
R.painel = async () => {
 titulo('Painel', E.lojasSel.length === 1 ? nomeLoja(E.lojasSel[0]) : 'Todas as lojas');
 const [r, h] = await Promise.all([rel('resumo'), rel('porHora')]), d = r.dados, on = E.lojas.filter(l => l.online).length;
 const max = Math.max(1, ...d.formas.map(f => f.valor)), maxH = Math.max(1, ...h.dados.map(x => x.total)), maxD = Math.max(1, ...d.dias.map(x => x.t));
 tela(filtrosHtml() + garantia(r.lojas) + `<div class="cards">
  <button class="card clic" id="cReceita"><div class="rot">Receita total</div><div class="val">${brl(d.receita)}</div><div class="sub">toque para ver por loja</div></button>
  <button class="card clic" id="cVendas"><div class="rot">Vendas</div><div class="val">${num(d.vendas)}</div><div class="sub">ticket médio ${brl(d.ticket)}</div></button>
  <div class="card"><div class="rot">Itens vendidos</div><div class="val">${qtd(d.itens)}</div></div>
  <div class="card"><div class="rot">Lucro bruto</div><div class="val">${brl(d.lucroBruto)}</div><div class="sub">${d.receita ? num(d.lucroBruto / d.receita * 100, 1) + '% da receita' : ''}</div></div>
  <div class="card"><div class="rot">Descontos</div><div class="val">${brl(d.descontos)}</div></div>
  <a class="card clic" href="#vendas/canceladas"><div class="rot">Canceladas</div><div class="val">${num(d.canceladas)}</div><div class="sub">${brl(d.valorCanceladas)}</div></a>
  <a class="card clic" href="#caixas"><div class="rot">Caixas abertos agora</div><div class="val">${num(d.caixasAbertos)}</div></a>
  <a class="card clic" href="#lojas"><div class="rot">Lojas online</div><div class="val">${on} / ${E.lojas.length}</div></a></div>
  <div class="caixa"><h2>Formas de pagamento <span class="acoes">${bCsv('formas', 'formas-de-pagamento')}</span></h2>${d.formas.length ? d.formas.map(f => `<div class="linhas"><div><span>${esc(f.forma)} <small class="sub">(${f.vendas} venda${f.vendas === 1 ? '' : 's'})</small></span><b>${brl(f.valor)}</b></div></div><div class="barra"><i style-w="${Math.round(f.valor / max * 100)}"></i></div>`).join('') : '<div class="vazio">Sem vendas no período.</div>'}</div>
  <div class="caixa"><h2>Lojas no período <span class="acoes">${bCsv('lojasRes', 'vendas-por-loja')}</span></h2>${tabela('lojasRes', [{r:'Loja', k:'nome'}, {r:'Vendas', k:'vendas', t:'int'}, {r:'Ticket médio', k:'ticket', t:'moeda'}, {r:'Receita', k:'total', t:'moeda'}, {r:'Participação', v:l => d.receita ? l.total / d.receita * 100 : 0, t:'pct'}], d.lojas, {total:{vendas:d.vendas, total:d.receita, ticket:d.ticket}, clic:true})}</div>
  ${d.dias.length > 1 ? `<div class="caixa"><h2>Receita por dia</h2><div class="graf">${d.dias.map(x => `<div title="${dataBr(x.dia)}: ${brl(x.t)}" style-h="${Math.round(x.t / maxD * 100)}"></div>`).join('')}</div><div class="graf-rot">${d.dias.map(x => `<span>${x.dia.slice(8)}</span>`).join('')}</div></div>` : ''}
  <div class="caixa"><h2>Vendas por hora</h2><div class="graf">${h.dados.map(x => `<div title="${x.hora}h: ${x.vendas} vendas, ${brl(x.total)}" style-h="${Math.round(x.total / maxH * 100)}"></div>`).join('')}</div><div class="graf-rot">${h.dados.map(x => `<span>${x.hora}</span>`).join('')}</div></div>
  <a class="propaganda" href="${SUPORTE.site}" target="_blank" rel="noopener"><img src="/kinfor-banner.jpg" alt="K'INFOR"><div><b>2kStore, 2KPDV e 2Kclick</b><span>Gestão, caixa com NFC-e e TEF, e o catálogo digital da sua rede. K'INFOR ${SUPORTE.telefone}</span></div></a>`);
 TABS.formas = {cols:[{r:'Forma', k:'forma'}, {r:'Vendas', k:'vendas', t:'int'}, {r:'Valor', k:'valor', t:'moeda'}], linhas:d.formas};
 aplicarTamanhos(); ligarFiltros(R.painel);
 const porLoja = campo => janela(campo === 'total' ? 'Receita por loja' : 'Vendas por loja', `<p class="sub">${dataBr(E.periodo.de)} a ${dataBr(E.periodo.ate)}</p>` + d.lojas.map(l => `<div class="linhas"><div><span><b>${esc(l.nome)}</b><br><small class="sub">${l.vendas} vendas · ticket ${brl(l.ticket)}</small></span><b>${campo === 'total' ? brl(l.total) : num(l.vendas)}</b></div></div>`).join(''), [['Fechar', fechar, 'pri']]);
 $('#cReceita').onclick = () => porLoja('total'); $('#cVendas').onclick = () => porLoja('vendas');
 for (const tr of $$('tr.clic')) tr.onclick = () => { E.lojasSel = [d.lojas[tr.dataset.i].id]; R.painel(); };
};
// Larguras e alturas dos gráficos sem estilo embutido (a página só aceita CSS do próprio arquivo).
function aplicarTamanhos() {
 for (const i of $$('[style-w]')) i.style.width = i.getAttribute('style-w') + '%';
 for (const i of $$('[style-h]')) i.style.height = Math.max(2, i.getAttribute('style-h')) + '%';
}

R.lojas = async () => {
 titulo('Lojas', 'Monitoramento de todas as filiais'); await carregarLojas();
 const pl = pode('lojas');
 tela(`<div class="filtros"><span class="selo ${E.lojas.some(l => !l.online) ? 'av' : 'ok'}">${E.lojas.filter(l => l.online).length} / ${E.lojas.length} online</span><button class="btn peq" id="bAtu">Atualizar</button>${pl ? '<button class="btn pri peq" id="bNova">+ Nova loja</button>' : ''}${E.eu.usuario.papel === 'kinfor' ? '<button class="btn peq" id="bRede">+ Nova rede (cliente)</button>' : ''}</div>
  <div class="lojas-grade">${E.lojas.map(l => `<div class="loja ${l.online ? 'on' : ''}"><div class="info">${l.matriz ? 'MATRIZ' : 'FILIAL'}${l.cidade ? ' · ' + esc(l.cidade) + '/' + esc(l.uf) : ''}</div><h3>${esc(l.apelido || l.nome)}</h3><div class="info">${esc(l.nome)}${l.cnpj ? ' · ' + doc(l.cnpj) : ''}</div>
   <p><span class="selo ${l.online ? 'ok' : 'erro'}">${l.online ? 'Online' : 'Offline'}</span> ${l.versao ? `<span class="selo roxo">2K Service ${esc(l.versao)}</span>` : ''} ${l.conferencia.divergentes ? '<span class="selo erro">Em conferência</span>' : l.ultimoContato ? '<span class="selo ok">Conferida</span>' : ''}</p>
   <div class="info">Último contato: ${l.ultimoContato ? dataHora(l.ultimoContato) : 'ainda não conectou'}${l.pendentes ? ' · enviando dados' : ''}</div>
   ${l.estacoes.length ? `<div class="info">Caixas: ${l.estacoes.map(e => `${esc(e.rotulo)} ${e.online ? '🟢' : '⚪'}`).join(' · ')}</div>` : ''}
   ${pl ? `<p><button class="btn peq" data-ed="${l.id}">Editar</button> <button class="btn peq" data-tk="${l.id}">Novo token</button></p>` : ''}</div>`).join('') || '<div class="vazio">Nenhuma loja cadastrada.</div>'}</div>`);
 $('#bAtu').onclick = R.lojas;
 if ($('#bRede')) $('#bRede').onclick = () => janela('Nova rede (cliente da K\'INFOR)', '<div class="form"><label>Nome da rede<input id="nR"></label><label>CNPJ<input id="nD"></label><label>Nome do dono<input id="nDono"></label><label>E-mail do dono<input id="nE" type="email"></label></div>',
  [['Cancelar', fechar], ['Criar rede', async () => { const r = await api('POST', '/api/redes', {nome:$('#nR').value, documento:$('#nD').value, dono:$('#nDono').value, email:$('#nE').value}); janela('Rede criada', `<p>Senha do dono (entregue a ele):</p><div class="token">${esc(r.senhaDono || 'sem dono criado')}</div>`, [['Copiar', () => copiar(r.senhaDono || '')], ['Recarregar', () => location.reload(), 'pri']]); }, 'pri']]);
 const form = l => `<div class="form"><label class="larga">Razão social / nome<input name="nome" value="${esc(l?.nome)}" required></label><label>Apelido (aparece nos relatórios)<input name="apelido" value="${esc(l?.apelido)}" placeholder="Filial Itaperi"></label>
  <label>CNPJ<input name="cnpj" value="${esc(doc(l?.cnpj))}" inputmode="numeric"></label><label>Cidade<input name="cidade" value="${esc(l?.cidade)}"></label><label>UF<input name="uf" value="${esc(l?.uf)}" maxlength="2"></label>
  <label>Fuso horário<select name="fuso">${['America/Fortaleza', 'America/Sao_Paulo', 'America/Manaus', 'America/Cuiaba', 'America/Belem', 'America/Recife', 'America/Bahia', 'America/Porto_Velho', 'America/Rio_Branco', 'America/Noronha'].map(f => `<option ${f === (l?.fuso || 'America/Fortaleza') ? 'selected' : ''}>${f}</option>`).join('')}</select></label>
  <label class="larga checks"><label><input type="checkbox" name="matriz" ${l?.matriz ? 'checked' : ''}> Esta é a matriz</label>${l ? `<label><input type="checkbox" name="ativa" ${l.ativa ? 'checked' : ''}> Loja ativa</label>` : ''}</label></div>`;
 const ler = c => ({nome:$('[name=nome]', c).value, apelido:$('[name=apelido]', c).value, cnpj:$('[name=cnpj]', c).value, cidade:$('[name=cidade]', c).value, uf:$('[name=uf]', c).value, fuso:$('[name=fuso]', c).value, matriz:$('[name=matriz]', c).checked, ...($('[name=ativa]', c) ? {ativa:$('[name=ativa]', c).checked} : {}), rede:E.rede});
 const mostrarToken = (t, nome) => janela('Token da loja ' + nome, `<p>Na loja, abra a 2kStore › Integrações › 2K Service › <b>2Kcloud</b>, cole o endereço e este token e clique em Testar.</p><p>Endereço: <b>${esc(location.origin)}</b></p><div class="token">${esc(t)}</div><p class="dica">O token aparece só agora. Guarde em lugar seguro; se perder, gere outro (o antigo deixa de funcionar).</p>`, [['Copiar token', () => copiar(t)], ['Fechar', fechar, 'pri']]);
 if ($('#bNova')) $('#bNova').onclick = () => janela('Nova loja', form(null), [['Cancelar', fechar], ['Criar loja', async () => { const r = await api('POST', '/api/lojas', ler($('#dlgCorpo'))); await R.lojas(); mostrarToken(r.token, 'nova'); }, 'pri']]);
 for (const b of $$('[data-ed]')) b.onclick = () => { const l = E.lojas.find(x => x.id === Number(b.dataset.ed)); janela('Editar loja', form(l), [['Cancelar', fechar], ['Salvar', async () => { await api('PUT', '/api/lojas/' + l.id, ler($('#dlgCorpo'))); fechar(); aviso('Loja salva.'); R.lojas(); }, 'pri']]); };
 for (const b of $$('[data-tk]')) b.onclick = () => { const l = E.lojas.find(x => x.id === Number(b.dataset.tk)); janela('Gerar novo token', `<p>O 2K Service da <b>${esc(l.apelido || l.nome)}</b> vai parar de enviar até receber o token novo. Continuar?</p>`, [['Cancelar', fechar], ['Gerar', async () => { const r = await api('POST', `/api/lojas/${l.id}/token`); mostrarToken(r.token, l.apelido || l.nome); }, 'perigo']]); };
};

R.vendas = async (sub) => {
 titulo('Vendas e cupons');
 const st = sub === 'canceladas' ? 'cancelada' : (E.filtroVendas?.status ?? 'validas');
 const busca = E.filtroVendas?.busca || '';
 const r = await rel('vendas', {status:st, busca, pagina:E.pagVendas || 1});
 const d = r.dados;
 tela(filtrosHtml({extra:`<label>Situação<select id="fSt"><option value="validas">Concluídas</option><option value="cancelada">Canceladas</option><option value="">Todas</option></select></label><label>Buscar<input id="fBusca" type="search" value="${esc(busca)}" placeholder="Nº, cliente, CPF, vendedor, operador"></label>`}) + garantia(r.lojas) +
  `<div class="caixa"><h2>${num(d.total)} venda(s) · ${brl(d.valor)} <span class="acoes">${bCsv('vendas', 'vendas')}</span></h2>${tabela('vendas', [{r:'Data', k:'data', t:'dh'}, {r:'Nº', k:'numero'}, {r:'Loja', k:'loja'}, {r:'Cliente', v:v => v.cliente_nome || (v.cliente_doc ? doc(v.cliente_doc) : 'Consumidor')}, {r:'Vendedor', k:'vendedor'}, {r:'Operador', k:'operador'}, {r:'Fiscal', v:v => v.fiscal === 'autorizada' ? '<span class="selo ok">NFC-e</span>' : v.status === 'cancelada' ? '<span class="selo erro">Cancelada</span>' : '<span class="selo">Não fiscal</span>', t:'html'}, {r:'Total', k:'total', t:'moeda'}], d.lista, {clic:true, vazio:'Nenhuma venda encontrada.'})}
  ${d.total > d.porPagina ? `<p><button class="btn peq" id="pAnt" ${d.pagina <= 1 ? 'disabled' : ''}>‹ Anterior</button> Página ${d.pagina} de ${Math.ceil(d.total / d.porPagina)} <button class="btn peq" id="pProx" ${d.pagina * d.porPagina >= d.total ? 'disabled' : ''}>Próxima ›</button></p>` : ''}</div>`);
 $('#fSt').value = st;
 const de = () => { E.pagVendas = 1; R.vendas(); };
 ligarFiltros(de); $('#fSt').onchange = () => { E.filtroVendas = {...E.filtroVendas, status:$('#fSt').value}; de(); };
 $('#fBusca').onchange = () => { E.filtroVendas = {...E.filtroVendas, busca:$('#fBusca').value.trim()}; de(); };
 if ($('#pAnt')) { $('#pAnt').onclick = () => { E.pagVendas = d.pagina - 1; R.vendas(sub); }; $('#pProx').onclick = () => { E.pagVendas = d.pagina + 1; R.vendas(sub); }; }
 for (const tr of $$('tr.clic')) tr.onclick = () => abrirVenda(d.lista[tr.dataset.i].loja_id, d.lista[tr.dataset.i].id);
};

// Venda completa: itens, pagamentos, reimpressão do cupom, recibo e nota.
async function abrirVenda(lojaId, id) {
 const r = await api('GET', `/api/vendas/${lojaId}/${encodeURIComponent(id)}`), v = r.venda;
 janela(`Venda ${v.numero ?? ''} · ${nomeLoja(lojaId)}`, `<div class="linhas"><div><span>Data</span><b>${dataHora(v.data)}</b></div><div><span>Situação</span><b>${v.status === 'cancelada' ? 'Cancelada' + (v.motivo ? ' — ' + esc(v.motivo) : '') : 'Concluída'}</b></div>
  <div><span>Cliente</span><b>${esc(v.clienteNome || 'Consumidor')} ${v.clienteDoc ? doc(v.clienteDoc) : ''}</b></div><div><span>Vendedor</span><b>${esc(v.vendedor || '—')}</b></div><div><span>Operador / caixa</span><b>${esc(v.operador || '—')} · caixa ${esc(v.caixa || '—')}</b></div>
  ${v.entrega ? `<div><span>Entrega</span><b>${esc([v.entrega.endereco, v.entrega.numero, v.entrega.bairro].filter(Boolean).join(', '))} · taxa ${brl(v.entrega.taxa)}</b></div>` : ''}</div>
  <h3>Itens</h3>${tabela('vItens', [{r:'Código', k:'codigo'}, {r:'Produto', k:'descricao'}, {r:'Qtd.', k:'qtd', t:'qtd'}, {r:'Preço', k:'preco', t:'moeda'}, {r:'Desconto', k:'desconto', t:'moeda'}, {r:'Total', v:i => Math.round(i.qtd * i.preco) - (i.desconto || 0), t:'moeda'}], v.itens || [])}
  ${(v.cancelados || []).length ? `<p class="sub">Itens cancelados durante a venda: ${v.cancelados.map(i => esc(i.descricao)).join(', ')}</p>` : ''}
  <h3>Pagamento</h3><div class="linhas">${(v.pagamentos || []).map(p => `<div><span>${esc(typeof p.forma === 'object' ? p.forma?.descricao : p.forma)}</span><b>${brl(p.valor)}</b></div>`).join('')}${v.troco ? `<div><span>Troco</span><b>${brl(v.troco)}</b></div>` : ''}<div><span><b>Total</b></span><b>${brl(v.total)}</b></div></div>
  ${r.nota ? `<p><span class="selo ${r.nota.status === 'autorizada' ? 'ok' : 'av'}">${r.nota.modelo === 65 ? 'NFC-e' : 'NF-e'} ${r.nota.numero} · ${esc(r.nota.status)}</span></p>` : ''}`,
  [['Reimprimir cupom', () => imprimirCupom(r)], ['Pedido A4', () => verDocumento('venda', v, r.loja, {cliente:{nome:v.clienteNome, doc:v.clienteDoc}})], ['Recibo', () => imprimirRecibo({valor:v.total, cliente:v.clienteNome, doc:v.clienteDoc, ref:`venda nº ${v.numero}${r.nota ? ` (${r.nota.modelo === 65 ? 'NFC-e' : 'NF-e'} nº ${r.nota.numero})` : ''}`, data:v.data, loja:r.loja, formas:v.pagamentos})], ...(r.nota ? [['Ver nota', () => abrirNota(lojaId, r.nota.id)]] : []), ['Fechar', fechar, 'pri']]);
}
function imprimir(html, a4 = false, pagina = '') {
 estiloDocumentos(); const p = $('#impressao'); p.className = a4 ? 'a4' : ''; p.innerHTML = html;
 try { if (!document.__folhaPag) { document.__folhaPag = new CSSStyleSheet(); document.adoptedStyleSheets = [...document.adoptedStyleSheets, document.__folhaPag]; } document.__folhaPag.replaceSync(pagina || (a4 ? '@page{size:A4;margin:10mm}' : '@page{margin:3mm}')); } catch {}
 setTimeout(() => print(), 50);
}
// Segunda via do cupom de conferência, no mesmo modelo e com a mesma logo da loja (js/documentos.js).
function imprimirCupom({venda:v, loja, nota}) { verDocumento('cupom', v, loja, {segundaVia:true, nota, largura:72}); }
const extenso = c => CALC.extenso(c); // mesma regra do recibo da 2kStore
function imprimirRecibo({valor, cliente, doc:d, ref, data, loja, formas}) { verDocumento('recibo', {valor, cliente, doc:d, referente:ref, data, formas}, loja); }

R.caixas = async () => {
 titulo('Resumo de caixa');
 const aba = E.abaCaixa || 'sessoes';
 const r = await rel(aba === 'sessoes' ? 'caixas' : 'caixaPorOperador');
 const cab = filtrosHtml() + garantia(r.lojas) + `<div class="abas"><button data-a="sessoes" class="${aba === 'sessoes' ? 'ativo' : ''}">Por abertura de caixa</button><button data-a="op" class="${aba === 'op' ? 'ativo' : ''}">Por operador</button></div>`;
 if (aba === 'sessoes') {
  const l = r.dados, tot = {vendas:l.reduce((s, c) => s + c.vendas, 0), total:l.reduce((s, c) => s + c.total, 0), sangrias:l.reduce((s, c) => s + c.sangrias, 0), suprimentos:l.reduce((s, c) => s + c.suprimentos, 0), diferenca:l.reduce((s, c) => s + (c.diferenca || 0), 0)};
  tela(cab + `<div class="caixa"><h2>${l.length} caixa(s) <span class="acoes">${bCsv('cx', 'resumo-de-caixa')}</span></h2>${tabela('cx', [{r:'Abertura', k:'data', t:'dh'}, {r:'Loja', k:'loja'}, {r:'Caixa', k:'caixa'}, {r:'Operador', k:'operador'}, {r:'Situação', v:c => c.aberto ? '<span class="selo av">Aberto</span>' : '<span class="selo">Fechado</span>', t:'html'}, {r:'Vendas', k:'vendas', t:'int'}, {r:'Vendido', k:'total', t:'moeda'}, {r:'Sangrias', k:'sangrias', t:'moeda'}, {r:'Suprimentos', k:'suprimentos', t:'moeda'}, {r:'Diferença', k:'diferenca', t:'moeda'}], l, {total:tot, clic:true, vazio:'Nenhum caixa aberto no período.'})}</div>`);
  for (const tr of $$('tr.clic')) tr.onclick = () => { const c = l[tr.dataset.i]; janela(`Caixa ${c.caixa} · ${c.loja}`, `<div class="linhas"><div><span>Operador</span><b>${esc(c.operador)}</b></div><div><span>Abertura</span><b>${dataHora(c.data)} · fundo ${brl(c.abertura)}</b></div><div><span>Fechamento</span><b>${c.fechado_em ? dataHora(c.fechado_em) + (c.fechadoPor ? ' por ' + esc(c.fechadoPor) : '') : 'ainda aberto'}</b></div>
   <div><span>Vendas</span><b>${c.vendas} · ${brl(c.total)}</b></div><div><span>Canceladas</span><b>${c.canceladas}</b></div><div><span>Sangrias</span><b>${brl(c.sangrias)}</b></div><div><span>Suprimentos</span><b>${brl(c.suprimentos)}</b></div>
   ${c.esperado != null ? `<div><span>Esperado na gaveta</span><b>${brl(c.esperado)}</b></div><div><span>Informado</span><b>${brl(c.informado)}</b></div><div><span>Diferença</span><b class="${c.diferenca ? 'selo erro' : ''}">${brl(c.diferenca)}</b></div>` : ''}</div>
   <h3>Por forma de pagamento</h3><div class="linhas">${c.formas.map(f => `<div><span>${esc(f.forma)}</span><b>${brl(f.valor)}</b></div>`).join('') || '<div><span>Sem vendas</span></div>'}</div>`, [['Ver as vendas deste caixa', () => { fechar(); E.filtroVendas = {status:'', busca:''}; location.hash = 'vendas'; }], ['Fechar', fechar, 'pri']]); };
 } else {
  const l = r.dados;
  tela(cab + `<div class="caixa"><h2>Caixa por operador <span class="acoes">${bCsv('op', 'caixa-por-operador')}</span></h2>${tabela('op', [{r:'Operador', k:'operador'}, {r:'Caixas', k:'caixas', t:'int'}, {r:'Vendas', k:'vendas', t:'int'}, {r:'Vendido', k:'total', t:'moeda'}, {r:'Canceladas', k:'canceladas', t:'int'}, {r:'Sangrias', k:'sangrias', t:'moeda'}, {r:'Suprimentos', k:'suprimentos', t:'moeda'}, {r:'Diferença', k:'diferenca', t:'moeda'}, {r:'Formas', v:o => Object.entries(o.formas).map(([f, v]) => `${esc(f)} ${brl(v)}`).join(' · '), t:'html'}], l)}</div>`);
 }
 ligarFiltros(R.caixas); for (const b of $$('[data-a]')) b.onclick = () => { E.abaCaixa = b.dataset.a; R.caixas(); };
};

R.vendedores = async () => {
 titulo('Vendedores e comissão');
 const r = await rel('vendedores'), l = r.dados, tot = {vendas:l.reduce((s, x) => s + x.vendas, 0), total:l.reduce((s, x) => s + x.total, 0), comissao:l.reduce((s, x) => s + x.comissao, 0), itens:l.reduce((s, x) => s + x.itens, 0)};
 tela(filtrosHtml() + garantia(r.lojas) + `<p class="dica">Comissão: usa o % do produto quando ele tem; senão o % do vendedor (cadastro de funcionários). Produto marcado "não paga comissão" fica fora. É a mesma regra do relatório da 2kStore.</p>
  <div class="caixa"><h2>Ranking de vendedores <span class="acoes">${bCsv('vd', 'comissoes')}</span></h2>${tabela('vd', [{r:'Vendedor', k:'vendedor'}, {r:'Lojas', k:'lojas'}, {r:'Vendas', k:'vendas', t:'int'}, {r:'Itens', k:'itens', t:'qtd'}, {r:'Ticket médio', k:'ticket', t:'moeda'}, {r:'Vendido', k:'total', t:'moeda'}, {r:'Comissão', k:'comissao', t:'moeda'}], l, {total:tot, clic:true})}</div>`);
 ligarFiltros(R.vendedores);
 for (const tr of $$('tr.clic')) tr.onclick = () => { E.filtroVendas = {status:'validas', busca:l[tr.dataset.i].vendedor}; location.hash = 'vendas'; };
};

R.clientes = async () => {
 titulo('Clientes');
 const aba = E.abaCli || 'ranking';
 const cab = filtrosHtml() + `<div class="abas"><button data-a="ranking" class="${aba === 'ranking' ? 'ativo' : ''}">Vendas por cliente</button><button data-a="produto" class="${aba === 'produto' ? 'ativo' : ''}">Quem comprou um produto</button></div>`;
 if (aba === 'ranking') {
  const r = await rel('clientes', {busca:E.buscaCli || ''}), l = r.dados;
  tela(cab + garantia(r.lojas) + `<div class="filtros"><label>Buscar cliente<input id="bCli" type="search" value="${esc(E.buscaCli || '')}" placeholder="Nome ou CPF/CNPJ"></label></div><div class="caixa"><h2>${l.length} cliente(s) <span class="acoes">${bCsv('cli', 'vendas-por-cliente')}</span></h2>${tabela('cli', [{r:'Cliente', k:'nome'}, {r:'CPF/CNPJ', v:c => doc(c.doc)}, {r:'Compras', k:'vendas', t:'int'}, {r:'Ticket médio', k:'ticket', t:'moeda'}, {r:'Total', k:'total', t:'moeda'}, {r:'Última compra', k:'ultima', t:'dh'}, {r:'Lojas', k:'lojas', t:'int'}], l, {clic:true, vazio:'Nenhuma venda com cliente informado no período.'})}</div>`);
  $('#bCli').onchange = () => { E.buscaCli = $('#bCli').value.trim(); R.clientes(); };
  for (const tr of $$('tr.clic')) tr.onclick = () => { const c = l[tr.dataset.i]; E.filtroVendas = {status:'validas', busca:c.doc || c.nome}; location.hash = 'vendas'; };
 } else {
  const p = E.prodCli || '', r = p ? await rel('clientesDoProduto', {produto:p}) : null;
  tela(cab + `<div class="filtros"><label>Produto (código ou parte do nome)<input id="bProd" type="search" value="${esc(p)}" placeholder="Ex.: 100 ou cobertor"></label><button class="btn pri" id="bProdOk">Buscar</button></div>` + (r ? garantia(r.lojas) +
   `<div class="caixa"><h2>Produtos encontrados</h2>${tabela('cp1', [{r:'Código', k:'codigo'}, {r:'Produto', k:'descricao'}, {r:'Qtd. vendida', k:'qtd', t:'qtd'}, {r:'Total', k:'total', t:'moeda'}], r.dados.produtos)}</div>
   <div class="caixa"><h2>Clientes que compraram <span class="acoes">${bCsv('cp2', 'clientes-do-produto')}</span></h2>${tabela('cp2', [{r:'Data', k:'data', t:'dh'}, {r:'Loja', k:'loja'}, {r:'Cliente', v:c => c.nome || 'Consumidor (sem identificação)'}, {r:'CPF/CNPJ', v:c => doc(c.doc)}, {r:'Venda', k:'numero'}, {r:'Vendedor', k:'vendedor'}, {r:'Produto', k:'descricao'}, {r:'Qtd.', k:'qtd', t:'qtd'}, {r:'Total', k:'total', t:'moeda'}], r.dados.clientes, {clic:true})}</div>` : '<p class="dica">Digite o código ou o nome do produto para ver quem comprou, quando, em qual loja e com qual vendedor.</p>'));
  const ir = () => { E.prodCli = $('#bProd').value.trim(); R.clientes(); };
  $('#bProdOk').onclick = ir; $('#bProd').onkeydown = e => { if (e.key === 'Enter') ir(); };
  if (r) for (const tr of $$('#tela tbody tr.clic')) tr.onclick = () => { const c = r.dados.clientes[tr.dataset.i]; abrirVenda(c.loja_id, c.venda_id); };
 }
 ligarFiltros(R.clientes); for (const b of $$('[data-a]')) b.onclick = () => { E.abaCli = b.dataset.a; R.clientes(); };
};

R.estoque = async () => {
 titulo('Estoque por loja');
 const r = await rel('estoque', {busca:E.buscaEst || '', abaixoMinimo:E.minimo ? '1' : '', pagina:E.pagEst || 1}), d = r.dados;
 tela(filtrosHtml({periodo:false, extra:`<label>Buscar<input id="bEst" type="search" value="${esc(E.buscaEst || '')}" placeholder="Código, barras ou nome"></label><label class="checks"><label><input type="checkbox" id="bMin" ${E.minimo ? 'checked' : ''}> Só abaixo do mínimo</label></label>`}) + garantia(r.lojas) +
  `<div class="caixa"><h2>${num(d.total)} produto(s) por loja <span class="acoes">${bCsv('est', 'estoque')}</span></h2>${tabela('est', [{r:'Código', k:'codigo'}, {r:'Produto', k:'descricao'}, {r:'Loja', k:'loja'}, {r:'Saldo', k:'saldo', t:'qtd'}, {r:'Mínimo', k:'minimo', t:'qtd'}, {r:'Situação', v:x => x.minimo > 0 && x.saldo < x.minimo ? '<span class="selo erro">Abaixo do mínimo</span>' : x.saldo <= 0 ? '<span class="selo av">Zerado</span>' : '', t:'html'}, {r:'Preço', k:'preco', t:'moeda'}, {r:'Oferta', v:x => x.oferta ? `${brl(x.oferta)} <small class="sub">${dataBr(x.ofertaIni)}–${dataBr(x.ofertaFim)}</small>` : '', t:'html'}, {r:'Custo', k:'custo', t:'moeda'}], d.lista, {clic:true, vazio:'Nenhum produto encontrado.'})}
  ${d.total > 100 ? `<p><button class="btn peq" id="pAnt" ${(E.pagEst || 1) <= 1 ? 'disabled' : ''}>‹</button> Página ${E.pagEst || 1} de ${Math.ceil(d.total / 100)} <button class="btn peq" id="pProx" ${(E.pagEst || 1) * 100 >= d.total ? 'disabled' : ''}>›</button></p>` : ''}</div>`);
 ligarFiltros(R.estoque);
 $('#bEst').onchange = () => { E.buscaEst = $('#bEst').value.trim(); E.pagEst = 1; R.estoque(); }; $('#bMin').onchange = () => { E.minimo = $('#bMin').checked; E.pagEst = 1; R.estoque(); };
 if ($('#pAnt')) { $('#pAnt').onclick = () => { E.pagEst--; R.estoque(); }; $('#pProx').onclick = () => { E.pagEst = (E.pagEst || 1) + 1; R.estoque(); }; }
 for (const tr of $$('tr.clic')) tr.onclick = async () => { const x = d.lista[tr.dataset.i], n = await api('GET', '/api/rel/produtoNasLojas' + qs({codigo:x.codigo, lojas:''}));
  janela(`${x.codigo} · ${x.descricao}`, '<p class="sub">O mesmo produto em todas as lojas</p>' + tabela('pnl', [{r:'Loja', k:'loja'}, {r:'Saldo', v:l => l.produto ? l.produto.estoque : '—', t:'qtd'}, {r:'Preço', v:l => l.produto?.precoVarejo || 0, t:'moeda'}, {r:'Oferta', v:l => l.produto?.precoOferta ? brl(l.produto.precoOferta) : '', t:'html'}, {r:'Situação', v:l => l.produto ? '' : '<span class="selo av">Sem cadastro</span>', t:'html'}], n.dados)); };
};

R.relatorios = async () => {
 titulo('Relatórios');
 const tipo = E.tipoRel || 'abc';
 const ops = [['abc', 'Curva ABC de vendas (faturamento)'], ['abcLucro', 'Curva ABC de lucro'], ['abcQtd', 'Produtos mais vendidos (quantidade)'], ['formas', 'Formas de pagamento com e sem taxa (curva ABC)'], ['recebiveis', 'Agenda de recebíveis (cartão, Pix, crédito)'], ['lojas', 'Vendas por loja'], ['hora', 'Vendas por hora']];
 const cab = filtrosHtml({extra:`<label>Relatório<select id="fRel">${ops.map(([v, t]) => `<option value="${v}" ${v === tipo ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`});
 let r, corpo;
 if (tipo.startsWith('abc')) { r = await rel('produtos', {ordem:{abc:'total', abcLucro:'lucro', abcQtd:'qtd'}[tipo]}); corpo = tabela('rel', [{r:'Classe', k:'classe'}, {r:'Código', k:'codigo'}, {r:'Produto', k:'descricao'}, {r:'Qtd.', k:'qtd', t:'qtd'}, {r:'Faturamento', k:'total', t:'moeda'}, {r:'Lucro bruto', k:'lucro', t:'moeda'}, {r:'Participação', k:'participacao', t:'pct'}, {r:'Acumulado', k:'acumulado', t:'pct'}], r.dados); }
 else if (tipo === 'formas') { r = await rel('formas'); const tot = k => r.dados.reduce((s2, x) => s2 + (x[k] || 0), 0); corpo = tabela('rel', [{r:'Classe', k:'classe'}, {r:'Forma', k:'forma'}, {r:'Vendas', k:'vendas', t:'int'}, {r:'Com taxa (bruto)', k:'valor', t:'moeda'}, {r:'Taxa', k:'taxa', t:'moeda'}, {r:'Sem taxa (líquido)', k:'liquido', t:'moeda'}, {r:'Taxa média', v:x => x.valor ? x.taxa / x.valor * 100 : 0, t:'pct'}, {r:'Participação', k:'participacao', t:'pct'}], r.dados, {total:{vendas:tot('vendas'), valor:tot('valor'), taxa:tot('taxa'), liquido:tot('liquido')}}); }
 else if (tipo === 'recebiveis') { r = await rel('recebiveis'); corpo = tabela('rel', [{r:'Dia', k:'dia', t:'d'}, {r:'Forma', k:'forma'}, {r:'Recebimentos', k:'recebimentos', t:'int'}, {r:'Líquido previsto', k:'liquido', t:'moeda'}], r.dados, {total:{recebimentos:r.dados.reduce((s2, x) => s2 + x.recebimentos, 0), liquido:r.dados.reduce((s2, x) => s2 + x.liquido, 0)}}); }
 else if (tipo === 'lojas') { r = await rel('porLoja'); corpo = tabela('rel', [{r:'Loja', k:'nome'}, {r:'Vendas', k:'vendas', t:'int'}, {r:'Ticket médio', k:'ticket', t:'moeda'}, {r:'Receita', k:'total', t:'moeda'}], r.dados, {total:{vendas:r.dados.reduce((s, x) => s + x.vendas, 0), total:r.dados.reduce((s, x) => s + x.total, 0)}}); }
 else { r = await rel('porHora'); corpo = tabela('rel', [{r:'Hora', v:x => String(x.hora).padStart(2, '0') + 'h'}, {r:'Vendas', k:'vendas', t:'int'}, {r:'Valor', k:'total', t:'moeda'}], r.dados.filter(x => x.vendas)); }
 tela(cab + garantia(r.lojas) + `<div class="caixa"><h2>${esc(ops.find(o => o[0] === tipo)[1])} <span class="acoes">${bCsv('rel', tipo)}<button class="btn peq" id="bImp">Imprimir</button></span></h2>${corpo}</div>`);
 ligarFiltros(R.relatorios); $('#fRel').onchange = () => { E.tipoRel = $('#fRel').value; R.relatorios(); };
 $('#bImp').onclick = () => imprimir(`<h2>${esc(ops.find(o => o[0] === tipo)[1])}</h2><p>${dataBr(E.periodo.de)} a ${dataBr(E.periodo.ate)} · ${E.lojasSel.length === 1 ? esc(nomeLoja(E.lojasSel[0])) : 'Todas as lojas'}</p>${corpo}<p>2Kcloud ${VERSAO} · K'INFOR ${SUPORTE.telefone} · impresso em ${dataHora(new Date().toISOString())}</p>`, true);
};

// Fiscal: NF-e/NFC-e, MDF-e, NFS-e e pedidos de emissão (quem emite é a loja, com o certificado e o ACBr dela).
const FISCAL_ABAS = [['nfe', 'NF-e e NFC-e'], ['mdfe', 'MDF-e'], ['nfse', 'NFS-e'], ['fornecedores', 'Notas de fornecedores'], ['pedidos', 'Pedidos de emissão']];
// Folhas de estilo do DANFE/DAMDFE (de js/documentos.js) aplicadas sem estilo embutido na página.
function estiloDocumentos() { if (document.__estDocs) return; try { const f = new CSSStyleSheet(); f.replaceSync(CSS_DOCUMENTOS.replace(/@page[^}]*}/g, '')); document.adoptedStyleSheets = [...document.adoptedStyleSheets, f]; document.__estDocs = true; } catch {} }
// Modelos dos documentos (os mesmos da 2kStore), guardados neste aparelho; a logo e os dados vêm da identidade que a loja publica.
DOC.prefs = () => { try { return JSON.parse(lerPref('docs') || '{}'); } catch { return {}; } };
DOC.loja = () => E.lojaDoc || {};
const lojaParaDoc = l => ({...(l || {}), nome:l?.nome || l?.apelido || ''});
// Documento com troca de modelo na própria janela; "Imprimir" usa a folha certa (A4, paisagem, bobina).
function verDocumento(tipo, dado, loja, extra = {}) {
 estiloDocumentos(); E.lojaDoc = lojaParaDoc(loja); let modelo = modeloDoc(tipo), d = documentoImpressao(tipo, dado, modelo, {...extra, loja:E.lojaDoc});
 const desenhar = () => { E.lojaDoc = lojaParaDoc(loja); d = documentoImpressao(tipo, dado, modelo, {...extra, loja:E.lojaDoc}); $('#dcPrev').innerHTML = d.html; $('#dcPrev').className = 'previa-doc folha-' + tipo + ' m-' + modelo; };
 janela(d.titulo, `<div class="filtros"><label>Modelo<select id="dcMod">${MODELOS_DOC[tipo].lista.map(([v, r]) => `<option value="${v}" ${v === modelo ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select></label><label class="chk"><input type="checkbox" id="dcSempre"> Usar sempre este modelo neste aparelho</label></div><div id="dcPrev"></div>`,
  [['Imprimir', () => { if ($('#dcSempre').checked) gravarPref('docs', JSON.stringify({...DOC.prefs(), [tipo]:modelo})); imprimir(d.html, !['nfce', 'cupom'].includes(tipo) && modelo !== 'bobina', d.pagina); }], ['Fechar', fechar, 'pri']],
  () => { $('#dlg').classList.add('doc'); desenhar(); $('#dcMod').onchange = () => { modelo = $('#dcMod').value; desenhar(); }; });
}
const soDigitos = v => String(v ?? '').replace(/\D/g, ''); const versao = '2Kcloud ' + VERSAO; // usados por js/documentos.js
R.notas = async () => {
 titulo('Notas fiscais', 'NF-e, NFC-e, MDF-e e NFS-e das lojas');
 const aba = E.abaFiscal || 'nfe', emite = pode('emitirFiscal');
 const cab = `<div class="abas">${FISCAL_ABAS.map(([k, t]) => `<button data-fa="${k}" class="${k === aba ? 'ativo' : ''}">${t}</button>`).join('')}</div>${emite ? '<p><button class="btn pri peq" id="fNfe">+ Pedir NF-e</button> <button class="btn peq" id="fMdfe">+ Pedir MDF-e</button> <span class="sub">A nota sai pela loja escolhida (certificado e ACBr dela).</span></p>' : ''}`;
 if (aba === 'nfe') {
  const f = E.fNotas || {modelo:'', status:'', busca:''};
  const r = await rel('notas', f), d = r.dados;
  tela(cab + filtrosHtml({extra:`<label>Modelo<select id="nMod"><option value="">Todos</option><option value="65">NFC-e</option><option value="55">NF-e</option></select></label><label>Situação<select id="nSt"><option value="">Todas</option><option value="autorizada">Autorizada</option><option value="cancelada">Cancelada</option><option value="rejeitada">Rejeitada</option><option value="pendente">Pendente</option><option value="contingencia">Contingência</option></select></label><label>Buscar<input id="nBusca" type="search" value="${esc(f.busca)}" placeholder="Nº, destinatário, CPF/CNPJ, chave"></label>`}) + garantia(r.lojas) +
   `<div class="caixa"><h2>${d.lista.length} nota(s) <span class="acoes">${bCsv('nf', 'notas-fiscais')}</span></h2>${Object.keys(d.totais).length ? `<div class="linhas">${Object.entries(d.totais).map(([k, v]) => `<div><span>${esc(k)}</span><b>${brl(v)}</b></div>`).join('')}</div>` : ''}
   ${tabela('nf', [{r:'Emissão', k:'emissao', t:'dh'}, {r:'Loja', k:'loja'}, {r:'Modelo', v:n => n.modelo === 65 ? 'NFC-e' : n.modelo === 55 ? 'NF-e' : n.modelo}, {r:'Série/Nº', v:n => `${n.serie}/${n.numero}`}, {r:'Destinatário', v:n => n.destinatario || 'Consumidor'}, {r:'Situação', v:n => `<span class="selo ${n.status === 'autorizada' ? 'ok' : n.status === 'rejeitada' || n.status === 'cancelada' ? 'erro' : 'av'}">${esc(n.status)}</span>`, t:'html'}, {r:'Total', k:'total', t:'moeda'}], d.lista, {clic:true, vazio:'Nenhuma nota no período.'})}</div>`);
  $('#nMod').value = f.modelo; $('#nSt').value = f.status;
  const at = () => { E.fNotas = {modelo:$('#nMod').value, status:$('#nSt').value, busca:$('#nBusca').value.trim()}; R.notas(); };
  ligarFiltros(R.notas); $('#nMod').onchange = at; $('#nSt').onchange = at; $('#nBusca').onchange = at;
  for (const tr of $$('tr.clic')) tr.onclick = () => abrirNota(d.lista[tr.dataset.i].loja_id, d.lista[tr.dataset.i].id);
 } else {
  const tipo = aba === 'pedidos' ? 'solicitacoes' : aba, l = (await api('GET', '/api/fiscal/docs' + qs({tipo}))).lista;
  const cols = aba === 'mdfe' ? [{r:'Emissão', k:'quando', t:'dh'}, {r:'Loja', k:'loja'}, {r:'Nº', k:'numero'}, {r:'Percurso', v:m => [m.ufIni, ...(m.percurso || []), m.ufFim].join(' → ')}, {r:'Motoristas', v:m => (m.condutores || [{nome:m.condutor}]).map(c => c.nome).join(', ')}, {r:'Carga', k:'valorCarga', t:'moeda'}, {r:'Situação', v:m => `<span class="selo ${m.status === 'autorizado' ? 'ok' : m.status === 'encerrado' ? '' : 'erro'}">${esc(m.status)}</span>`, t:'html'}]
   : aba === 'fornecedores' ? [{r:'Emissão', k:'emissao', t:'d'}, {r:'Loja', k:'loja'}, {r:'Fornecedor', k:'emitente'}, {r:'CNPJ', v:x => x.cnpjEmitente}, {r:'Valor', k:'valor', t:'moeda'}, {r:'Manifestação', v:x => x.manifestacao || '—'}, {r:'Entrada', v:x => x.entrada ? '<span class="selo ok">feita</span>' : '<span class="selo av">pendente</span>', t:'html'}]
   : aba === 'nfse' ? [{r:'Emissão', k:'quando', t:'dh'}, {r:'Loja', k:'loja'}, {r:'Número', v:x => x.numero || x.numeroRps || ''}, {r:'Tomador', k:'tomador'}, {r:'Valor', k:'valor', t:'moeda'}, {r:'Situação', v:x => `<span class="selo">${esc(x.status || '')}</span>`, t:'html'}]
   : [{r:'Pedido em', k:'pedidoEm', t:'dh'}, {r:'Loja', k:'loja'}, {r:'Documento', v:x => x.tipo === 'nfe' ? 'NF-e' : 'MDF-e'}, {r:'Pedido por', k:'por'}, {r:'Situação', v:x => `<span class="selo ${x.status === 'emitida' ? 'ok' : x.status === 'erro' ? 'erro' : 'av'}">${esc({pendente:'esperando a loja', processando:'emitindo', emitida:'emitida', erro:'erro'}[x.status] || x.status)}</span>`, t:'html'}, {r:'Resultado', k:'resultado'}];
  tela(cab + (aba === 'pedidos' ? '<p class="dica">A loja emite os pedidos sozinha quando um computador dela está marcado em Notas fiscais › Configuração fiscal › "Este computador emite os pedidos da 2Kcloud". Sem isso, alguém da loja clica em "Pedidos da 2Kcloud".</p>' : filtrosHtml()) + `<div class="caixa">${tabela('fd', cols, l, {clic:aba === 'mdfe' || aba === 'nfse', vazio:'Nada por aqui.'})}</div>`);
  if (aba !== 'pedidos') ligarFiltros(R.notas);
  if (aba === 'mdfe' || aba === 'nfse') for (const tr of $$('tr.clic')) tr.onclick = () => verDocCloud(l[tr.dataset.i].loja_id, aba, l[tr.dataset.i].id);
 }
 for (const b of $$('[data-fa]')) b.onclick = () => { E.abaFiscal = b.dataset.fa; R.notas(); };
 if ($('#fNfe')) $('#fNfe').onclick = pedirNfe; if ($('#fMdfe')) $('#fMdfe').onclick = pedirMdfe;
};
async function verDocCloud(lojaId, tab, id) {
 const r = await api('GET', `/api/fiscal/${lojaId}/${tab}/${encodeURIComponent(id)}`), x = r.doc;
 if (tab !== 'nfse' && !x.ini) return mostrarErro(new ErroApi('Este documento ainda não foi enviado à SEFAZ: não há dados para montar a visualização.', 400, 'uso'));
 verDocumento(tab === 'mdfe' ? 'mdfe' : tab === 'nfse' ? 'nfse' : x.modelo === 65 ? 'nfce' : 'nfe', x, r.loja, tab === 'nfse' ? {cfg:{}} : {});
}
async function pedirNfe() {
 const lj = E.lojasSel[0] || E.lojas[0]?.id;
 janela('Pedir NF-e à loja', `<div class="form"><label>Loja que emite<select id="pnLoja">${E.lojas.map(l => `<option value="${l.id}" ${l.id === lj ? 'selected' : ''}>${esc(l.apelido || l.nome)}</option>`).join('')}</select></label>
  <label>Origem<select id="pnOrig"><option value="venda">Venda já feita (não baixa estoque de novo)</option><option value="prevenda">Pré-venda aberta (baixa estoque e registra a venda)</option></select></label>
  <label class="larga">Qual<select id="pnQual"></select></label><label class="larga">Destinatário (cliente cadastrado na loja; vazio = o cliente da venda)<input id="pnCli" list="pnCliL" placeholder="Nome ou CPF/CNPJ"><datalist id="pnCliL"></datalist></label>
  <label>Natureza da operação<input id="pnNat" value="VENDA DE MERCADORIA" maxlength="60"></label><label class="larga">Informações complementares<input id="pnInfo" maxlength="300"></label></div>`,
  [['Cancelar', fechar], ['Enviar pedido', async () => {
   const cli = E.__clis?.find(c => c.nome === $('#pnCli').value.trim());
   const r = await api('POST', '/api/fiscal/solicitar', {loja:Number($('#pnLoja').value), tipo:'nfe', dados:{origem:{tipo:$('#pnOrig').value, id:$('#pnQual').value}, clienteId:cli?.id || '', natOp:$('#pnNat').value, informacoes:$('#pnInfo').value}});
   fechar(); aviso('Pedido enviado à loja. Acompanhe em Pedidos de emissão.'); E.abaFiscal = 'pedidos'; R.notas(); }, 'pri']],
  async c => {
   const carregar = async () => { const l = Number($('#pnLoja', c).value), o = $('#pnOrig', c).value, x = (await api('GET', `/api/lojas/${l}/${o === 'venda' ? 'vendasSemNota' : 'prevendasAbertas'}`)).lista;
    $('#pnQual', c).innerHTML = x.map(v => `<option value="${esc(v.id)}">${o === 'venda' ? `Venda ${v.numero} · ${dataHora(v.data)} · ${esc(v.cliente_nome || 'Consumidor')} · ${brl(v.total)}` : `${dataHora(v.data)} · ${esc(v.cliente || 'Consumidor')} · ${brl(v.total)} · ${esc(v.operador)}`}</option>`).join('') || '<option value="">Nada disponível nesta loja</option>'; };
   $('#pnLoja', c).onchange = carregar; $('#pnOrig', c).onchange = carregar; await carregar();
   let t; $('#pnCli', c).oninput = () => { clearTimeout(t); t = setTimeout(async () => { const q = $('#pnCli', c).value.trim(); if (q.length < 3) return; E.__clis = (await api('GET', `/api/lojas/${$('#pnLoja', c).value}/clientes?busca=${encodeURIComponent(q)}`)).lista; $('#pnCliL', c).innerHTML = E.__clis.map(x => `<option value="${esc(x.nome)}">${esc(x.doc)}</option>`).join(''); }, 300); };
  });
}
async function pedirMdfe() {
 const lj = E.lojasSel[0] || E.lojas[0]?.id;
 janela('Pedir MDF-e à loja', `<div class="form"><label>Loja que emite<select id="pmLoja">${E.lojas.map(l => `<option value="${l.id}" ${l.id === lj ? 'selected' : ''}>${esc(l.apelido || l.nome)}</option>`).join('')}</select></label><label>Peso bruto (kg; vazio = pelo cadastro)<input id="pmPeso" inputmode="decimal"></label></div>
  <h3>NF-e da carga</h3><div class="checks" id="pmNotas"></div><h3>Veículo e motoristas</h3><div class="form"><label>Tração (caminhão ou cavalo)<select id="pmTr"></select></label>${[1, 2, 3].map(k => `<label>Carreta ${k}<select class="pmRe"></select></label>`).join('')}${[1, 2, 3].map(k => `<label>${k === 1 ? 'Motorista' : k + 'º motorista (opcional)'}<select class="pmMo"></select></label>`).join('')}</div>
  <p class="dica">Carregamento, descarga, estados do percurso, valor e produto predominante saem das notas, na loja.</p>`,
  [['Cancelar', fechar], ['Enviar pedido', async () => {
   const mot = $$('.pmMo').map(x => x.value).filter(Boolean);
   await api('POST', '/api/fiscal/solicitar', {loja:Number($('#pmLoja').value), tipo:'mdfe', dados:{notaIds:$$('[name=pmN]:checked').map(x => x.value), tracaoId:$('#pmTr').value, reboques:$$('.pmRe').map(x => x.value).filter(Boolean), condutores:mot.map(id => ({id})), peso:Number(String($('#pmPeso').value).replace(',', '.')) || 0}});
   fechar(); aviso('Pedido de MDF-e enviado à loja.'); E.abaFiscal = 'pedidos'; R.notas(); }, 'pri']],
  async c => {
   const carregar = async () => { const l = $('#pmLoja', c).value, [n, v, m] = await Promise.all(['nfeSemMdfe', 'veiculos', 'motoristas'].map(k => api('GET', `/api/lojas/${l}/${k}`).then(r => r.lista)));
    $('#pmNotas', c).innerHTML = n.map(x => `<label><input type="checkbox" name="pmN" value="${esc(x.id)}"> NF-e ${esc(x.numero)} · ${esc(x.destinatario || '')} · ${esc(x.cidade)}/${esc(x.uf)} · ${brl(x.total)}</label>`).join('') || '<span class="sub">Nenhuma NF-e autorizada sem manifesto nesta loja.</span>';
    $('#pmTr', c).innerHTML = v.filter(x => x.tipo !== 'Reboque').map(x => `<option value="${esc(x.id)}">${esc(x.placa)}${x.tpRod === '03' ? ' · cavalo' : ''}</option>`).join('') || '<option value="">Cadastre o veículo na loja</option>';
    for (const s of $$('.pmRe', c)) s.innerHTML = '<option value="">(nenhuma)</option>' + v.filter(x => x.tipo === 'Reboque').map(x => `<option value="${esc(x.id)}">${esc(x.placa)}</option>`).join('');
    $$('.pmMo', c).forEach((s, k) => { s.innerHTML = (k ? '<option value="">(nenhum)</option>' : '') + m.map(x => `<option value="${esc(x.id)}">${esc(x.nome)}</option>`).join(''); }); };
   $('#pmLoja', c).onchange = carregar; await carregar();
  });
}
async function abrirNota(lojaId, id) {
 const r = await api('GET', `/api/notas/${lojaId}/${encodeURIComponent(id)}`), n = r.nota, nome = n.modelo === 65 ? 'NFC-e' : 'NF-e';
 const venda = r.venda;
 janela(`${nome} ${n.serie}/${n.numero} · ${r.loja.apelido || r.loja.nome}`, `<div class="linhas"><div><span>Situação</span><b>${esc(n.status)} ${n.cstat ? '· ' + esc(n.cstat) : ''}</b></div><div><span>Emissão</span><b>${dataHora(n.emissao)} · ${esc(n.ambiente || '')}</b></div>
  <div><span>Destinatário</span><b>${esc(n.destinatario || 'Consumidor')} ${doc(n.documento)}</b></div><div><span>Total</span><b>${brl(n.total)}</b></div>${n.protocolo ? `<div><span>Protocolo</span><b>${esc(n.protocolo)}</b></div>` : ''}${n.motivo ? `<div><span>Retorno</span><b>${esc(n.motivo)}</b></div>` : ''}</div>
  ${n.chave ? `<p>Chave de acesso<br><span class="token">${esc(n.chave.replace(/(\d{4})/g, '$1 '))}</span></p>` : ''}${n.qr ? `<img class="qr" alt="QR Code da NFC-e" src="${QR.png(n.qr, 240)}">` : ''}`,
  [['Ver DANFE', () => verDocCloud(lojaId, 'notasFiscais', id)], ...(n.temXml ? [['Baixar XML', () => { location.href = `/api/notas/${lojaId}/${encodeURIComponent(id)}/xml`; }]] : []), ...(n.chave ? [['Copiar chave', () => copiar(n.chave)]] : []),
   ...(venda ? [['Reimprimir', () => imprimirDanfeSimples(n, r.loja, venda)], ['Recibo', () => imprimirRecibo({valor:n.total, cliente:n.destinatario || venda.clienteNome, doc:n.documento || venda.clienteDoc, ref:`${nome} nº ${n.numero}, série ${n.serie}`, data:n.emissao, loja:r.loja, formas:venda.pagamentos})]] : [['Recibo', () => imprimirRecibo({valor:n.total, cliente:n.destinatario, doc:n.documento, ref:`${nome} nº ${n.numero}, série ${n.serie}`, data:n.emissao, loja:r.loja})]]), ['Fechar', fechar, 'pri']]);
}
// Segunda via da NFC-e/NF-e: o DANFE completo quando a nota tem os dados da emissão; senão, o cupom com a chave.
async function imprimirDanfeSimples(n, loja, v) {
 try { const r = await api('GET', `/api/fiscal/${loja.id}/notasFiscais/${encodeURIComponent(n.id)}`); if (r.doc?.ini) return verDocumento(r.doc.modelo === 65 ? 'nfce' : 'nfe', r.doc, r.loja); } catch {}
 verDocumento('cupom', v, loja, {segundaVia:true, nota:n, largura:72});
}

// ---------- pré-venda ----------
R.prevenda = async () => {
 titulo('Nova pré-venda', 'Vai para o caixa da loja escolhida');
 const pv = E.pv ||= {loja:E.lojasSel[0] || E.lojas.find(l => l.online)?.id || E.lojas[0]?.id, itens:[], cliente:{nome:'', doc:''}, vendedorId:'', obs:''};
 const vend = pv.loja ? (await api('GET', `/api/lojas/${pv.loja}/funcionarios`)).lista : [];
 const total = pv.itens.reduce((s, i) => s + Math.round(i.qtd * i.preco) - i.desconto, 0);
 tela(`<div class="caixa"><div class="form"><label>Loja<select id="pvLoja">${E.lojas.map(l => `<option value="${l.id}" ${l.id === pv.loja ? 'selected' : ''}>${esc(l.apelido || l.nome)}${l.online ? '' : ' (offline: recebe ao voltar)'}</option>`).join('')}</select></label>
  <label>Cliente<input id="pvCli" value="${esc(pv.cliente.nome)}" placeholder="Nome ou CPF para buscar" list="pvCliL"><datalist id="pvCliL"></datalist></label><label>CPF/CNPJ<input id="pvDoc" value="${esc(doc(pv.cliente.doc))}" inputmode="numeric"></label>
  <label>Vendedor<select id="pvVend"><option value="">Nenhum</option>${vend.map(v => `<option value="${esc(v.id)}" ${v.id === pv.vendedorId ? 'selected' : ''}>${esc(v.nome)}</option>`).join('')}</select></label><label class="larga">Observação<input id="pvObs" value="${esc(pv.obs)}" maxlength="200"></label></div></div>
  <div class="caixa"><h2>Adicionar produto</h2><div class="filtros"><label>Código, barras ou nome<input id="pvBusca" type="search" placeholder="Digite e tecle Enter" autocomplete="off"></label><button class="btn" id="pvBuscar">Buscar produto</button></div><div id="pvRes"></div></div>
  <div class="caixa"><h2>Itens (${pv.itens.length}) <span class="acoes"><b>${brl(total)}</b></span></h2>${tabela('pvi', [{r:'Produto', v:i => `${esc(i.codigo)} ${esc(i.descricao)}`, t:'html'}, {r:'Qtd.', k:'qtd', t:'qtd'}, {r:'Preço', k:'preco', t:'moeda'}, {r:'Desconto', k:'desconto', t:'moeda'}, {r:'Total', v:i => Math.round(i.qtd * i.preco) - i.desconto, t:'moeda'}, {r:'', v:(i) => `<button class="btn peq perigo" data-rm="${pv.itens.indexOf(i)}">Excluir</button>`, t:'html'}], pv.itens, {vazio:'Nenhum item adicionado.'})}
  <p><button class="btn" id="pvLimpar">Cancelar</button> <button class="btn pri" id="pvEnviar" ${pv.itens.length ? '' : 'disabled'}>Enviar ao caixa da loja</button></p></div>`);
 const ler = () => { pv.cliente = {nome:$('#pvCli').value.trim(), doc:$('#pvDoc').value.replace(/\D/g, '')}; pv.vendedorId = $('#pvVend').value; pv.obs = $('#pvObs').value; };
 $('#pvLoja').onchange = () => { ler(); if (pv.itens.length && !confirm('Trocar de loja apaga os itens. Continuar?')) return R.prevenda(); pv.loja = Number($('#pvLoja').value); pv.itens = []; R.prevenda(); };
 let tc; $('#pvCli').oninput = () => { clearTimeout(tc); tc = setTimeout(async () => { const t = $('#pvCli').value.trim(); if (t.length < 3) return; const l = (await api('GET', `/api/lojas/${pv.loja}/clientes?busca=${encodeURIComponent(t)}`)).lista; $('#pvCliL').innerHTML = l.map(c => `<option value="${esc(c.nome)}">${esc(doc(c.doc))}</option>`).join(''); const ex = l.find(c => c.nome === t); if (ex) $('#pvDoc').value = doc(ex.doc); }, 300); };
 const buscar = async () => { const t = $('#pvBusca').value.trim(); if (t.length < 2) return aviso('Digite pelo menos 2 letras ou o código.', true);
  const l = (await api('GET', `/api/lojas/${pv.loja}/produtos?busca=${encodeURIComponent(t)}`)).lista;
  $('#pvRes').innerHTML = l.length ? tabela('pvr', [{r:'Produto', v:p => `${esc(p.codigo)} ${esc(p.descricao)}`, t:'html'}, {r:'Estoque', k:'estoque', t:'qtd'}, {r:'Varejo', k:'precoVarejo', t:'moeda'}, {r:'Atacado', k:'precoAtacado', t:'moeda'}, {r:'Preço 3', k:'preco3', t:'moeda'}, {r:'Oferta', v:p => p.oferta ? brl(p.oferta) : '', t:'html'}], l, {clic:true}) : '<div class="vazio">Nenhum produto.</div>';
  for (const tr of $$('#pvRes tr.clic')) tr.onclick = () => { const p = l[tr.dataset.i]; ler();
   const precos = [['Varejo', p.precoVarejo], ['Atacado', p.precoAtacado], ['Preço 3', p.preco3], ['Oferta', p.oferta]].filter(x => x[1] > 0);
   janela('Confirmar item', `<p><b>${esc(p.descricao)}</b> · estoque ${qtd(p.estoque)}</p><div class="form"><label>Preço<select id="ciTab">${precos.map(([n, v]) => `<option value="${v}">${n} ${brl(v)}</option>`).join('')}</select></label><label>Quantidade<input id="ciQ" type="number" min="0.001" step="any" value="1"></label><label>Preço unitário (R$)<input id="ciP" type="number" step="0.01" min="0" value="${((precos[0]?.[1] || 0) / 100).toFixed(2)}"></label><label>Desconto (R$)<input id="ciD" type="number" step="0.01" min="0" value="0"></label></div>`,
    [['Cancelar', fechar], ['Adicionar', () => { const q = Number($('#ciQ').value), pr = Math.round(Number($('#ciP').value) * 100), ds = Math.round(Number($('#ciD').value) * 100); if (!(q > 0) || !(pr > 0)) throw new ErroApi('Informe quantidade e preço maiores que zero.', 400, 'uso'); if (ds > Math.round(q * pr)) throw new ErroApi('O desconto não pode passar do valor do item.', 400, 'uso');
     pv.itens.push({codigo:p.codigo, descricao:p.descricao, qtd:q, preco:pr, desconto:ds}); fechar(); R.prevenda(); }, 'pri']], () => { $('#ciTab').onchange = () => { $('#ciP').value = (Number($('#ciTab').value) / 100).toFixed(2); }; $('#ciQ').focus(); $('#ciQ').select(); }); }; };
 $('#pvBuscar').onclick = buscar; $('#pvBusca').onkeydown = e => { if (e.key === 'Enter') buscar(); };
 for (const b of $$('[data-rm]')) b.onclick = () => { ler(); pv.itens.splice(Number(b.dataset.rm), 1); R.prevenda(); };
 $('#pvLimpar').onclick = () => { E.pv = null; R.prevenda(); };
 $('#pvEnviar').onclick = async () => { ler(); const r = await api('POST', '/api/prevendas', {loja:pv.loja, itens:pv.itens.map(i => ({codigo:i.codigo, qtd:i.qtd, preco:i.preco / 100, desconto:i.desconto / 100})), cliente:pv.cliente, vendedorId:pv.vendedorId, obs:pv.obs});
  E.pv = null; janela('Pré-venda enviada', `<p>Pré-venda nº <b>${r.id}</b> de <b>${brl(r.total)}</b> enviada para <b>${esc(nomeLoja(pv.loja))}</b>.</p><p>No caixa da loja: <b>Puxar venda salva</b>. Se a loja estiver offline, ela recebe assim que voltar. A situação fica em Envios às lojas.</p>`, [['Nova pré-venda', () => { fechar(); R.prevenda(); }, 'pri']]); };
};

// ---------- preços e promoções ----------
R.precos = async () => {
 titulo('Preços e promoções');
 const aba = E.abaPreco || 'reajuste';
 const cab = `<div class="abas"><button data-a="reajuste" class="${aba === 'reajuste' ? 'ativo' : ''}">Reajuste em massa</button><button data-a="promo" class="${aba === 'promo' ? 'ativo' : ''}">Promoções (saldão, Black Friday)</button></div>`;
 const lojasChk = (sel = []) => `<div class="checks">${E.lojas.map(l => `<label><input type="checkbox" name="lj" value="${l.id}" ${sel.includes(l.id) || !sel.length ? 'checked' : ''}> ${esc(l.apelido || l.nome)}</label>`).join('')}</div>`;
 const lojasMarcadas = () => $$('[name=lj]:checked').map(i => Number(i.value));
 if (aba === 'reajuste') {
  tela(cab + `<div class="caixa"><h2>Quais produtos</h2><div class="form"><label class="larga">Códigos (separe por vírgula ou um por linha)<textarea id="rjCod" rows="2" placeholder="100, 200, 300"></textarea></label><label>ou Categoria (nome)<input id="rjCat"></label><label>ou Parte do nome<input id="rjBusca"></label></div>
   <h2>Em quais lojas</h2>${lojasChk()}<h2>Como</h2><div class="form"><label>Preço<select id="rjCampo"><option value="precoVarejo">Varejo</option><option value="precoAtacado">Atacado</option><option value="preco3">Preço 3</option><option value="custo">Custo</option></select></label>
   <label>Tipo<select id="rjTipo"><option value="percentual">Aumentar/diminuir %</option><option value="valor">Somar/subtrair R$</option><option value="definir">Definir preço R$</option></select></label><label>Valor (use − para diminuir)<input id="rjValor" type="number" step="0.01"></label>
   <label>Arredondar<select id="rjArr"><option value="">Não arredondar</option><option value="90">Terminar em ,90</option><option value="99">Terminar em ,99</option></select></label></div><p><button class="btn pri" id="rjPrev">Ver prévia</button></p></div><div id="rjRes"></div>
   <div class="caixa"><h2>Últimos envios de preço</h2><div id="rjLotes"></div></div>`);
  const corpo = () => ({lojas:lojasMarcadas(), codigos:$('#rjCod').value.split(/[\s,;]+/).filter(Boolean), categoria:$('#rjCat').value.trim(), busca:$('#rjBusca').value.trim(), campo:$('#rjCampo').value, tipo:$('#rjTipo').value, valor:Number($('#rjValor').value), arredondar:$('#rjArr').value});
  $('#rjPrev').onclick = async () => { const c = corpo(); if (!c.codigos.length && !c.categoria && !c.busca) return mostrarErro(new ErroApi('Informe os códigos, a categoria ou parte do nome dos produtos.', 400, 'uso'));
   const r = await api('POST', '/api/precos/previa', c);
   $('#rjRes').innerHTML = `<div class="caixa"><h2>Prévia: ${r.lista.length} preço(s) vão mudar <span class="acoes">${bCsv('rjp', 'previa-reajuste')}</span></h2>${tabela('rjp', [{r:'Loja', k:'loja'}, {r:'Código', k:'codigo'}, {r:'Produto', k:'descricao'}, {r:'Antes', k:'antes', t:'moeda'}, {r:'Depois', k:'depois', t:'moeda'}], r.lista, {vazio:'Nenhum preço muda com esses filtros.'})}${r.lista.length ? '<p class="dica">Ao aplicar, cada loja recebe o preço novo (a que estiver offline recebe quando voltar). Dá para desfazer depois em "Últimos envios de preço".</p><p><button class="btn pri" id="rjAplicar">Aplicar nas lojas</button></p>' : ''}</div>`;
   ligarCsv($('#rjRes'));
   if ($('#rjAplicar')) $('#rjAplicar').onclick = async () => { const a = await api('POST', '/api/precos/aplicar', c); aviso(`${a.produtos} preço(s) enviados para ${a.lojas} loja(s).`); $('#rjRes').innerHTML = ''; lotes(); }; };
  const lotes = async () => { const l = (await api('GET', '/api/comandos' + (E.rede ? '?rede=' + E.rede : ''))).comandos.filter(c => /preço|Desfazer/.test(c.descricao));
   const por = new Map(); for (const c of l) { const x = por.get(c.lote) || {lote:c.lote, descricao:c.descricao, criado:c.criado, por:c.por, lojas:0, aplicados:0}; x.lojas++; if (c.status === 'aplicado') x.aplicados++; por.set(c.lote, x); }
   const ls = [...por.values()].slice(0, 20);
   $('#rjLotes').innerHTML = tabela('lotes', [{r:'Quando', k:'criado', t:'dh'}, {r:'O quê', k:'descricao'}, {r:'Por', k:'por'}, {r:'Lojas', v:x => `${x.aplicados}/${x.lojas} aplicadas`}, {r:'', v:x => /^Desfazer/.test(x.descricao) ? '' : `<button class="btn peq" data-desf="${x.lote}">Desfazer</button>`, t:'html'}], ls, {vazio:'Nenhum reajuste ainda.'});
   for (const b of $$('[data-desf]')) b.onclick = () => janela('Desfazer reajuste', '<p>Os produtos voltam ao preço de antes deste reajuste em todas as lojas que o receberam. Continuar?</p>', [['Cancelar', fechar], ['Desfazer', async () => { await api('POST', `/api/lotes/${b.dataset.desf}/desfazer`); fechar(); aviso('Preços anteriores enviados.'); lotes(); }, 'perigo']]); };
  lotes();
 } else {
  const l = (await api('GET', '/api/promocoes' + (E.rede ? '?rede=' + E.rede : ''))).promocoes;
  tela(cab + `<div class="caixa"><h2>Nova promoção</h2><p class="dica">O caixa de cada loja troca para o preço de oferta no primeiro dia e volta ao normal depois do último, sozinho e mesmo sem internet.</p>
   <div class="form"><label>Nome<input id="prNome" placeholder="Black Friday"></label><label>Início<input id="prIni" type="date" value="${E.eu.hoje}"></label><label>Fim<input id="prFim" type="date" value="${E.eu.hoje}"></label>
   <label class="larga">Produtos: um por linha, "código; preço" ou "código; 20%"<textarea id="prItens" rows="5" placeholder="100; 15,90&#10;200; 20%"></textarea></label></div><h2>Lojas</h2>${lojasChk()}<p><button class="btn pri" id="prCriar">Criar e enviar às lojas</button></p></div>
   <div class="caixa"><h2>Promoções</h2>${tabela('promos', [{r:'Nome', k:'nome'}, {r:'Período', v:p => `${dataBr(p.inicio)} a ${dataBr(p.fim)}`}, {r:'Produtos', v:p => p.itens.length, t:'int'}, {r:'Lojas', v:p => p.lojas.map(nomeLoja).join(', ')}, {r:'Situação', v:p => `<span class="selo ${p.situacao === 'em vigor' ? 'ok' : p.situacao === 'agendada' ? 'roxo' : ''}">${p.situacao}</span>`, t:'html'}, {r:'', v:p => p.situacao === 'agendada' || p.situacao === 'em vigor' ? `<button class="btn peq perigo" data-canc="${p.id}">Encerrar</button>` : '', t:'html'}], l, {vazio:'Nenhuma promoção.'})}</div>`);
  $('#prCriar').onclick = async () => {
   const itens = $('#prItens').value.split('\n').map(x => x.split(/[;\t]/).map(s => s.trim())).filter(x => x[0]).map(([codigo, v = '']) => v.endsWith('%') ? {codigo, percentual:Number(v.slice(0, -1).replace(',', '.'))} : {codigo, preco:Number(v.replace(/\./g, '').replace(',', '.'))});
   const r = await api('POST', '/api/promocoes', {nome:$('#prNome').value, inicio:$('#prIni').value, fim:$('#prFim').value, lojas:lojasMarcadas(), itens, rede:E.rede});
   aviso(`Promoção enviada: ${r.produtos} preço(s) de oferta.`); R.precos(); };
  for (const b of $$('[data-canc]')) b.onclick = () => janela('Encerrar promoção', '<p>Os produtos voltam ao preço normal nas lojas. Continuar?</p>', [['Cancelar', fechar], ['Encerrar', async () => { await api('POST', `/api/promocoes/${b.dataset.canc}/cancelar`); fechar(); R.precos(); }, 'perigo']]);
 }
 for (const b of $$('[data-a]')) b.onclick = () => { E.abaPreco = b.dataset.a; R.precos(); };
};

R.enviar = async () => {
 titulo('Enviar produtos às lojas');
 const mat = E.lojas.find(l => l.matriz) || E.lojas[0];
 tela(`<div class="caixa"><p class="dica">Cadastre o produto (com preço, categoria, NCM e tributação) na loja de origem, normalmente a matriz, e envie para as filiais. Se a filial já tiver o mesmo código, o cadastro dela é atualizado; não cria outro.</p>
  <div class="form"><label>Loja de origem<select id="enOrig">${E.lojas.map(l => `<option value="${l.id}" ${l.id === mat?.id ? 'selected' : ''}>${esc(l.apelido || l.nome)}</option>`).join('')}</select></label><label>O que enviar<select id="enCampos"><option value="tudo">Cadastro completo</option><option value="precos">Só preços e custo</option></select></label>
  <label class="larga">Códigos (vírgula ou um por linha)<textarea id="enCod" rows="3"></textarea></label></div><h2>Para as lojas</h2><div class="checks">${E.lojas.map(l => `<label><input type="checkbox" name="en" value="${l.id}" ${l.matriz ? '' : 'checked'}> ${esc(l.apelido || l.nome)}</label>`).join('')}</div>
  <p><button class="btn pri" id="enOk">Enviar</button></p></div>`);
 $('#enOk').onclick = async () => { const r = await api('POST', '/api/produtos/enviar', {origem:Number($('#enOrig').value), campos:$('#enCampos').value, codigos:$('#enCod').value.split(/[\s,;]+/).filter(Boolean), lojas:$$('[name=en]:checked').map(i => Number(i.value))});
  aviso(`${r.produtos} produto(s) enviados para ${r.lojas} loja(s).`); location.hash = 'envios'; };
};

R.transferencias = async () => {
 titulo('Transferências de estoque');
 const l = (await api('GET', '/api/transferencias' + (E.rede ? '?rede=' + E.rede : ''))).transferencias;
 tela(`<p><button class="btn pri" id="trNova">+ Nova transferência</button></p><div class="caixa"><h2>Transferências <span class="acoes">${bCsv('tr', 'transferencias')}</span></h2>${tabela('tr', [{r:'Nº', k:'numero'}, {r:'Data', k:'criada', t:'dh'}, {r:'De', k:'origem'}, {r:'Para', k:'destino'}, {r:'Itens', v:t => t.itens.length, t:'int'}, {r:'Situação', v:t => `<span class="selo ${t.status === 'recebida' ? 'ok' : t.status === 'enviada' ? 'av' : t.status === 'cancelada' ? '' : 'erro'}">${t.status === 'enviada' ? 'em trânsito' : esc(t.status)}</span>`, t:'html'}, {r:'Por', k:'por'}], l, {clic:true, vazio:'Nenhuma transferência.'})}</div>`);
 $('#trNova').onclick = () => janela('Nova transferência', `<div class="form"><label>De (sai agora)<select id="trO">${E.lojas.map(x => `<option value="${x.id}">${esc(x.apelido || x.nome)}</option>`).join('')}</select></label><label>Para (entra quando a loja confirmar)<select id="trD">${E.lojas.map((x, i) => `<option value="${x.id}" ${i === 1 ? 'selected' : ''}>${esc(x.apelido || x.nome)}</option>`).join('')}</select></label>
  <label class="larga">Itens: um por linha, "código; quantidade"<textarea id="trI" rows="6" placeholder="100; 10&#10;200; 5"></textarea></label><label class="larga">Observação<input id="trObs"></label></div>`,
  [['Cancelar', fechar], ['Enviar', async () => { const itens = $('#trI').value.split('\n').map(x => x.split(/[;\t]/).map(s => s.trim())).filter(x => x[0]).map(([codigo, q]) => ({codigo, qtd:Number(String(q).replace(',', '.'))}));
   const r = await api('POST', '/api/transferencias', {origem:Number($('#trO').value), destino:Number($('#trD').value), itens, obs:$('#trObs').value}); fechar(); aviso('Transferência ' + r.numero + ' enviada.'); R.transferencias(); }, 'pri']]);
 for (const tr of $$('tr.clic')) tr.onclick = () => { const t = l[tr.dataset.i];
  janela(`Transferência ${t.numero}`, `<p>${esc(t.origem)} → <b>${esc(t.destino)}</b> · ${dataHora(t.criada)}${t.obs ? ' · ' + esc(t.obs) : ''}</p>${t.status === 'enviada' ? '<p class="dica">Confira a mercadoria e informe a quantidade que chegou de cada item. A diferença fica registrada.</p>' : ''}
   <table><thead><tr><th>Código</th><th>Produto</th><th class="n">Enviado</th><th class="n">Recebido</th></tr></thead><tbody>${t.itens.map(i => { const dv = t.divergencias.find(x => x.codigo === i.codigo); return `<tr><td>${esc(i.codigo)}</td><td>${esc(i.descricao)}</td><td class="n">${qtd(i.qtd)}</td><td class="n">${t.status === 'enviada' ? `<input type="number" step="any" min="0" data-rec="${esc(i.codigo)}" value="${i.qtd}">` : dv ? `<span class="selo erro">${qtd(dv.recebido)}</span>` : t.status.startsWith('recebida') ? qtd(i.qtd) : ''}</td></tr>`; }).join('')}</tbody></table>`,
   t.status === 'enviada' ? [['Cancelar transferência', async () => { await api('POST', `/api/transferencias/${t.id}/cancelar`); fechar(); R.transferencias(); }, 'perigo'], ['Confirmar recebimento', async () => { const r = await api('POST', `/api/transferencias/${t.id}/receber`, {itens:$$('[data-rec]').map(i => ({codigo:i.dataset.rec, qtd:Number(i.value)}))}); fechar(); aviso(r.divergencias.length ? 'Recebida com diferença registrada.' : 'Recebida.'); R.transferencias(); }, 'pri']] : [['Fechar', fechar, 'pri']]); };
};

R.envios = async () => {
 titulo('Envios às lojas', 'Preços, produtos, promoções, estoque e pré-vendas');
 const l = (await api('GET', '/api/comandos' + (E.rede ? '?rede=' + E.rede : ''))).comandos;
 tela(`<div class="caixa"><h2>Últimos envios <span class="acoes"><button class="btn peq" id="eAtu">Atualizar</button></span></h2>${tabela('env', [{r:'Quando', k:'criado', t:'dh'}, {r:'Loja', k:'loja'}, {r:'O quê', k:'descricao'}, {r:'Por', k:'por'}, {r:'Situação', v:c => `<span class="selo ${c.status === 'aplicado' ? 'ok' : c.status === 'erro' ? 'erro' : 'av'}">${{pendente:'aguardando a loja', entregue:'recebido, aplicando', aplicado:'aplicado', erro:'erro'}[c.status] || c.status}</span>`, t:'html'}, {r:'Retorno', k:'resultado'}], l, {vazio:'Nada enviado ainda.'})}</div>`);
 $('#eAtu').onclick = R.envios;
};

const CATS_AUD = {caixa:'Caixa', venda:'Vendas', mesa:'Mesa, comanda e delivery', estoque:'Estoque', cadastro:'Cadastros e preços', fiscal:'Notas fiscais', financeiro:'Financeiro', acesso:'Acesso e permissões'};
R.auditoria = async () => {
 titulo('Auditoria', 'Quem fez o quê nas lojas');
 const f = E.fAud || {categoria:'', gravidade:'', busca:''};
 const r = await rel('auditoria', f), l = r.dados;
 tela(filtrosHtml({extra:`<label>Assunto<select id="aCat"><option value="">Todos</option>${Object.entries(CATS_AUD).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></label><label>Gravidade<select id="aGr"><option value="">Todas</option><option value="alta">Só graves</option></select></label><label>Buscar<input id="aBusca" type="search" value="${esc(f.busca)}" placeholder="Ação, detalhe, usuário"></label>`}) + garantia(r.lojas) +
  `<div class="caixa"><h2>${l.length} registro(s) <span class="acoes">${bCsv('aud', 'auditoria')}<button class="btn peq" id="aImp">Imprimir</button><button class="btn peq" id="aZap">Enviar no WhatsApp</button></span></h2>${tabela('aud', [{r:'Quando', k:'em', t:'dh'}, {r:'Loja', k:'loja'}, {r:'Caixa', k:'caixa'}, {r:'Assunto', v:a => CATS_AUD[a.categoria] || a.categoria}, {r:'O quê', v:a => `${a.gravidade === 'alta' ? '<span class="selo erro">!</span> ' : ''}${esc(a.acao)}`, t:'html'}, {r:'Detalhe', k:'detalhe'}, {r:'Usuário', k:'usuario'}, {r:'Autorizado por', k:'autorizadoPor'}], l, {vazio:'Nada registrado no período.'})}</div>`);
 $('#aCat').value = f.categoria; $('#aGr').value = f.gravidade;
 const at = () => { E.fAud = {categoria:$('#aCat').value, gravidade:$('#aGr').value, busca:$('#aBusca').value.trim()}; R.auditoria(); };
 ligarFiltros(R.auditoria); $('#aCat').onchange = at; $('#aGr').onchange = at; $('#aBusca').onchange = at;
 const txt = () => `Auditoria ${dataBr(E.periodo.de)} a ${dataBr(E.periodo.ate)}\n` + l.slice(0, 60).map(a => `${dataHora(a.em)} · ${a.loja} · ${a.acao}: ${a.detalhe} (${a.usuario})`).join('\n');
 $('#aImp').onclick = () => imprimir(`<h2>Auditoria</h2><p>${dataBr(E.periodo.de)} a ${dataBr(E.periodo.ate)}</p>${$('#tela .tab')?.outerHTML || ''}<p>2Kcloud ${VERSAO} · K'INFOR ${SUPORTE.telefone}</p>`, true);
 $('#aZap').onclick = () => window.open('https://wa.me/?text=' + encodeURIComponent(txt().slice(0, 3500)), '_blank', 'noopener');
};
R.conferencia = async () => {
 titulo('Conferência com as lojas');
 const r = await rel('conferencia');
 tela(filtrosHtml() + `<p class="dica">Cada loja manda os totais de cada dia calculados no próprio caixa. Se não bater com a 2Kcloud, a loja reenvia o dia inteiro sozinha. Aqui fica o histórico.</p>
  <div class="caixa">${tabela('conf', [{r:'Dia', k:'dia', t:'d'}, {r:'Loja', k:'loja'}, {r:'Vendas na loja', k:'loja_qtd', t:'int'}, {r:'Na 2Kcloud', k:'cloud_qtd', t:'int'}, {r:'Valor na loja', k:'loja_total', t:'moeda'}, {r:'Na 2Kcloud', k:'cloud_total', t:'moeda'}, {r:'Situação', v:c => c.confere ? '<span class="selo ok">Confere</span>' : '<span class="selo erro">Reenviando</span>', t:'html'}, {r:'Conferido em', k:'em', t:'dh'}], r.dados, {vazio:'Nenhuma conferência no período.'})}</div>`);
 ligarFiltros(R.conferencia);
};

R.usuarios = async () => {
 titulo('Usuários');
 const r = await api('GET', '/api/usuarios' + (E.rede ? '?rede=' + E.rede : '')), l = r.usuarios;
 tela(`<p><button class="btn pri" id="uNovo">+ Novo usuário</button></p><div class="caixa">${tabela('us', [{r:'Nome', k:'nome'}, {r:'E-mail', k:'email'}, {r:'Perfil', v:u => u.papel === 'dono' ? '<span class="selo roxo">Dono (tudo)</span>' : `${u.permissoes.length} permissão(ões)`, t:'html'}, {r:'Lojas', v:u => u.papel === 'dono' ? 'Todas' : u.lojas.map(nomeLoja).join(', ') || 'nenhuma'}, {r:'Situação', v:u => u.ativo ? '<span class="selo ok">Ativo</span>' : '<span class="selo">Inativo</span>', t:'html'}], l, {clic:true})}</div>`);
 const form = u => `<div class="form"><label>Nome<input name="nome" value="${esc(u?.nome)}"></label><label>E-mail<input name="email" type="email" value="${esc(u?.email)}"></label><label>Perfil<select name="papel"><option value="usuario">Usuário (permissões abaixo)</option><option value="dono" ${u?.papel === 'dono' ? 'selected' : ''}>Dono (acesso a tudo)</option></select></label>${u ? `<label class="checks"><label><input type="checkbox" name="ativo" ${u.ativo ? 'checked' : ''}> Ativo</label><label><input type="checkbox" name="novaSenha"> Gerar senha nova</label></label>` : ''}</div>
  <h3>Permissões de menu</h3><div class="checks">${Object.entries(r.permissoes).map(([k, t]) => `<label><input type="checkbox" name="pm" value="${k}" ${u?.permissoes.includes(k) ? 'checked' : ''}> ${esc(t)}</label>`).join('')}</div>
  <h3>Lojas que pode ver</h3><div class="checks">${E.lojas.map(lj => `<label><input type="checkbox" name="lj" value="${lj.id}" ${u?.lojas.includes(lj.id) ? 'checked' : ''}> ${esc(lj.apelido || lj.nome)}</label>`).join('')}</div>`;
 const ler = c => ({nome:$('[name=nome]', c).value, email:$('[name=email]', c).value, papel:$('[name=papel]', c).value, ativo:$('[name=ativo]', c) ? $('[name=ativo]', c).checked : true, novaSenha:$('[name=novaSenha]', c)?.checked, permissoes:$$('[name=pm]:checked', c).map(i => i.value), lojas:$$('[name=lj]:checked', c).map(i => Number(i.value)), rede:E.rede});
 const senha = (s, email) => janela('Senha de acesso', `<p>Entregue ao usuário <b>${esc(email)}</b>. Ele entra em <b>${esc(location.origin)}</b> e pode trocar em Minha conta.</p><div class="token">${esc(s)}</div>`, [['Copiar', () => copiar(s)], ['Fechar', fechar, 'pri']]);
 $('#uNovo').onclick = () => janela('Novo usuário', form(null), [['Cancelar', fechar], ['Criar', async () => { const b = ler($('#dlgCorpo')), x = await api('POST', '/api/usuarios', b); await R.usuarios(); senha(x.senha, b.email); }, 'pri']]);
 for (const tr of $$('tr.clic')) tr.onclick = () => { const u = l[tr.dataset.i]; janela('Editar usuário', form(u), [['Cancelar', fechar], ['Salvar', async () => { const b = ler($('#dlgCorpo')), x = await api('PUT', '/api/usuarios/' + u.id, b); await R.usuarios(); if (x.senha) senha(x.senha, b.email); else { fechar(); aviso('Usuário salvo.'); } }, 'pri']]); };
};

R.conta = async () => {
 titulo('Minha conta');
 const r = document.documentElement;
 tela(`<div class="caixa"><h2>${esc(E.eu.usuario.nome)}</h2><p class="sub">${esc(E.eu.usuario.email)}</p><div class="form"><label>Senha atual<input type="password" id="sA" autocomplete="current-password"></label><label>Nova senha (8 ou mais)<input type="password" id="sN" autocomplete="new-password"></label></div><p><button class="btn" id="sOk">Trocar senha</button></p></div>
  <div class="caixa"><h2>Aparência</h2><p class="sub">As mesmas cores e organizações da retaguarda da 2kStore. Vale na hora e fica salvo neste aparelho.</p>
  <h3>Cores</h3><div class="opcoes" role="radiogroup">${TEMAS.map(t => `<button type="button" class="opcao" role="radio" aria-checked="${t.id === (lerPref('tema') || 'claro')}" data-tema="${t.id}"><span class="mini" data-mini="${t.mini.join(',')}"><i></i><i></i><i></i></span><b>${esc(t.nome)}</b><small>${esc(t.descricao)}</small></button>`).join('')}</div>
  <h3>Organização dos cartões do painel</h3><div class="opcoes" role="radiogroup">${MODELOS_TELA.map(m => `<button type="button" class="opcao" role="radio" aria-checked="${m.id === r.dataset.modelo}" data-modelo-op="${m.id}"><b>${esc(m.nome)}</b><small>${esc(m.descricao)}</small></button>`).join('')}</div>
  <h3>Cantos</h3><div class="filtros"><label>Formato de botões e cartões<select id="aCantos">${CANTOS_TELA.map(([v, n]) => `<option value="${v}" ${v === (lerPref('cantos') || 'tema') ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>
  <div class="checks"><label><input type="checkbox" id="aMasc" ${r.dataset.mascote === 'on' ? 'checked' : ''}> Mostrar o robô K'INFOR</label><label><input type="checkbox" id="aAnim" ${r.dataset.animacoes === 'on' ? 'checked' : ''}> Animações (logomarca e robô)</label></div></div>
  <div class="caixa"><h2>Modelos de documentos</h2><p class="sub">Os mesmos modelos da 2kStore (DANFE, DAMDFE, NFS-e, recibo e cupom). Valem para o que você imprime por este aparelho; a loja escolhe os dela na 2kStore.</p>
  <div class="form">${Object.entries(MODELOS_DOC).map(([k, m]) => `<label>${esc(m.nome)}<span class="linha-amostra"><select data-mdoc="${k}">${m.lista.map(([v, r]) => `<option value="${v}" ${v === docPrefs()[k] ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select><button type="button" class="btn peq" data-amostra="${k}">Ver amostra</button></span></label>`).join('')}</div>
  <div class="checks"><label><input type="checkbox" id="mdLogo" ${docPrefs().logoLoja ? 'checked' : ''}> Logo da loja nos documentos</label><label><input type="checkbox" id="mdLogoCupom" ${docPrefs().logoCupom ? 'checked' : ''}> Logo no cupom de conferência</label><label><input type="checkbox" id="mdTexto" ${docPrefs().assinatura === 'texto' ? 'checked' : ''}> Assinatura K'INFOR só em texto (economiza tinta)</label><label><input type="checkbox" id="mdQr" ${docPrefs().qrNfe ? 'checked' : ''}> QR Code com a chave na NF-e (opcional)</label></div>
  <h3>Cupom de conferência</h3><div class="form"><label>Cabeçalho da loja<select id="mdCab">${[['completo', 'Completo (nome, CNPJ, endereço, telefone)'], ['nome', 'Só o nome da loja'], ['nenhum', 'Sem os dados da loja']].map(([v, r]) => `<option value="${v}" ${(docPrefs().cupCabecalho || 'completo') === v ? 'selected' : ''}>${r}</option>`).join('')}</select></label>
   <label>Descrição dos produtos<select id="mdDesc"><option value="completa">Completa</option><option value="reduzida" ${docPrefs().cupDescricao === 'reduzida' ? 'selected' : ''}>Reduzida (primeiros 26 caracteres)</option></select></label></div>
  <div class="checks"><label><input type="checkbox" id="mdCod" ${docPrefs().cupCodigo ? 'checked' : ''}> Código interno do produto</label><label><input type="checkbox" id="mdBar" ${docPrefs().cupBarras ? 'checked' : ''}> Código de barras do produto</label><label><input type="checkbox" id="mdAgr" ${docPrefs().cupAgrupar ? 'checked' : ''}> Somar itens iguais numa linha só</label><label><input type="checkbox" id="mdPes" ${docPrefs().cupPessoas !== false ? 'checked' : ''}> Cliente, vendedor e operador</label></div></div>
  <div class="caixa"><h2>Sobre</h2><p>2Kcloud ${VERSAO} · K'INFOR SISTEMA PDV<br>${SUPORTE.telefone} · <a href="${SUPORTE.site}" target="_blank" rel="noopener">kinfor.com.br</a><br>Suporte ${SUPORTE.horario}</p><p><button class="btn perigo" id="sSair">Sair</button></p></div>`);
 $('#sOk').onclick = async () => { await api('POST', '/api/senha', {atual:$('#sA').value, nova:$('#sN').value}); aviso('Senha trocada.'); $('#sA').value = $('#sN').value = ''; };
 $('#aMasc').onchange = () => alternar('mascote'); $('#aAnim').onchange = () => alternar('animacoes');
 for (const m of $$('[data-mini]')) { const [f, ...cs] = m.dataset.mini.split(','); m.style.background = f; [...m.children].forEach((i, k) => { i.style.background = cs[k] || cs[0]; }); }
 for (const b of $$('[data-tema]')) b.onclick = () => { gravarPref('tema', b.dataset.tema); aplicarTema(); R.conta(); };
 for (const b of $$('[data-modelo-op]')) b.onclick = () => { gravarPref('modelo', b.dataset.modeloOp); aplicarTema(); R.conta(); };
 $('#aCantos').onchange = () => { gravarPref('cantos', $('#aCantos').value); aplicarTema(); };
 $('#sSair').onclick = async () => { await api('POST', '/api/sair'); location.href = '/entrar'; };
 const guardarDocs = () => gravarPref('docs', JSON.stringify({...DOC.prefs(), ...Object.fromEntries($$('[data-mdoc]').map(x => [x.dataset.mdoc, x.value])), logoLoja:$('#mdLogo').checked, logoCupom:$('#mdLogoCupom').checked, assinatura:$('#mdTexto').checked ? 'texto' : 'completa', qrNfe:$('#mdQr').checked, cupCabecalho:$('#mdCab').value, cupDescricao:$('#mdDesc').value, cupCodigo:$('#mdCod').checked, cupBarras:$('#mdBar').checked, cupAgrupar:$('#mdAgr').checked, cupPessoas:$('#mdPes').checked}));
 for (const x of [...$$('[data-mdoc]'), $('#mdLogo'), $('#mdLogoCupom'), $('#mdTexto'), $('#mdQr'), $('#mdCab'), $('#mdDesc'), $('#mdCod'), $('#mdBar'), $('#mdAgr'), $('#mdPes')]) x.onchange = guardarDocs;
 for (const b of $$('[data-amostra]')) b.onclick = () => { const k = b.dataset.amostra, lj = E.lojas.find(x => x.id === (E.lojasSel[0] || E.lojas[0]?.id)); verDocumento(k, amostrasDoc()[k], lj, k === 'cupom' || k === 'producao' ? {largura:72} : k === 'nfse' ? {cfg:{}} : {}); };
};

R.erros = async () => {
 titulo('Erros do sistema', 'Só a K\'INFOR vê');
 const l = (await api('GET', '/api/erros')).erros;
 tela(`<div class="caixa">${tabela('err', [{r:'Código', v:e => 'E' + e.id}, {r:'Último', k:'ultimo', t:'dh'}, {r:'Vezes', k:'vezes', t:'int'}, {r:'Onde', k:'origem'}, {r:'Mensagem', k:'mensagem'}, {r:'Usuário', k:'usuario'}, {r:'', v:e => e.resolvido ? '<span class="selo ok">Resolvido</span>' : '<span class="selo erro">Aberto</span>', t:'html'}], l, {clic:true, vazio:'Nenhum erro registrado.'})}</div>`);
 for (const tr of $$('tr.clic')) tr.onclick = () => { const e = l[tr.dataset.i], t = `Erro E${e.id} · ${e.origem}\n${e.mensagem}\n${e.detalhe}`; janela('Erro E' + e.id, `<div class="erro-caixa">${esc(t)}</div>`, [['Copiar', () => copiar(t)], ...(e.resolvido ? [] : [['Marcar resolvido', async () => { await api('POST', `/api/erros/${e.id}/resolvido`); fechar(); R.erros(); }]]), ['Fechar', fechar, 'pri']]); };
};

// ---------- início ----------
async function carregarLojas() { const r = await api('GET', '/api/lojas' + (E.rede ? '?rede=' + E.rede : '')); E.lojas = r.lojas; }
async function render() {
 desenharMenu();
 const [aba, sub] = location.hash.slice(1).split('/');
 const fn = R[aba || 'painel'] || R.painel;
 $('#tela').innerHTML = '<p class="vazio">Carregando…</p>';
 try { await fn(sub); } catch (e) { $('#tela').innerHTML = '<p class="vazio">Não foi possível abrir esta tela.</p>' + rodape(); mostrarErro(e); }
}
(async () => {
 preferencias();
 E.eu = await api('GET', '/api/eu');
 if (!E.periodo.de) E.periodo = {de:E.eu.hoje, ate:E.eu.hoje};
 E.rede = E.eu.redes[0]?.id || null;
 $('#quem').textContent = E.eu.usuario.nome.split(' ')[0];
 if (!E.rede) { titulo('Bem-vindo'); $('#tela').innerHTML = `<div class="caixa"><h2>Nenhuma rede cadastrada</h2>${E.eu.usuario.papel === 'kinfor' ? '<p>Crie a primeira rede (o cliente) e o usuário dono.</p><div class="form"><label>Nome da rede<input id="nR"></label><label>CNPJ<input id="nD"></label><label>Nome do dono<input id="nDono"></label><label>E-mail do dono<input id="nE" type="email"></label></div><p><button class="btn pri" id="nOk">Criar rede</button></p>' : '<p>Seu usuário ainda não está ligado a uma rede. Fale com a K\'INFOR.</p>'}</div>` + rodape();
  if ($('#nOk')) $('#nOk').onclick = async () => { try { const r = await api('POST', '/api/redes', {nome:$('#nR').value, documento:$('#nD').value, dono:$('#nDono').value, email:$('#nE').value}); janela('Rede criada', `<p>Senha do dono: </p><div class="token">${esc(r.senhaDono || '')}</div>`, [['Continuar', () => location.reload(), 'pri']]); } catch (e) { mostrarErro(e); } };
  mascote(); return; }
 await carregarLojas();
 mascote();
 render();
 // Painel aberto: atualiza sozinho a cada minuto.
 setInterval(() => { const a = location.hash.slice(1) || 'painel'; if ((a === 'painel' || a === 'lojas') && !$('#dlg').open && document.visibilityState === 'visible') carregarLojas().then(render).catch(() => {}); }, 60000);
})();
