'use strict';
// Conexão com o 2K Service: (1) rede de caixas — cada caixa grava primeiro no aparelho e sincroniza com o servidor, sem parar de vender se a rede cair;
// (2) pedidos online (iFood, 99Food, Mais Delivery); (3) suporte remoto com RustDesk. Senhas das plataformas ficam só no serviço, nunca aqui.
const SVC_CHAVE = '2kstore.servico', SVC_FILA = '2kstore.sync.fila', SVC_SEQ = '2kstore.sync.seq', SVC_BLOCO = '2kstore.sync.bloco.', SVC_SUP = '2kstore.suporte.manual';
const SVC_LOCAIS = new Set(['envios']); // tabelas que não vão para o servidor
const svcEstado = {online:false, erro:'', ultimoOk:0, falhas:0, ocupado:false, abertos:0, estacoes:[], canais:{}, semBloco:false};
let svcAplicando = false, svcTimer = null, svcFonte = null, svcSsePronto = false;
const svcLerJson = (k, p) => { try { const v = JSON.parse(localStorage.getItem(k) ?? 'null'); return v ?? p; } catch { return p; } };
function svcCfg() {
 const c = {url:'', token:'', rotulo:'', estacao:'', modo:'', beep:true, ...svcLerJson(SVC_CHAVE, {})};
 if (!c.estacao) { c.estacao = 'E' + Math.random().toString(36).slice(2, 6).toUpperCase(); svcGravarCfg(c); }
 return c;
}
const svcGravarCfg = c => { try { localStorage.setItem(SVC_CHAVE, JSON.stringify(c)); } catch (e) { logErros.gravar('servico', e.message, e.stack); } };
// Atalho criado pelo instalador da estação: index.html?svc=http://IP:3636&svctoken=... já deixa o endereço e o token gravados.
(() => { try { const q = new URLSearchParams(location.search), u = q.get('svc'), t = q.get('svctoken'); if (!u || !t) return;
 const c = {url:'', token:'', rotulo:'', estacao:'', modo:'', beep:true, ...svcLerJson(SVC_CHAVE, {})}; c.url = u.replace(/\/+$/, ''); c.token = t; if (q.get('svcrotulo')) c.rotulo = q.get('svcrotulo'); svcGravarCfg(c);
 history.replaceState(null, '', location.pathname + location.hash); } catch { /* sem localStorage */ } })();
const svcLigado = () => { const c = svcCfg(); return !!(c.url && c.token); };
const svcSincroniza = () => svcLigado() && svcCfg().modo === 'rede'; // só sincroniza depois de escolher: "primeira máquina" ou "baixar do servidor"
const svcNomeEstacao = () => { const c = svcCfg(); return c.rotulo || (typeof caixaNumero === 'function' ? 'Caixa ' + caixaNumero() : c.estacao); };

// ---------- conversa com o serviço ----------
async function svcChamar(caminho, {corpo, tempoMs = 8000} = {}) {
 const c = svcCfg();
 if (!c.url || !c.token) throw new ErroOperacao('O serviço 2K ainda não foi configurado neste computador.', 'Abra Configurações › Serviço 2K e informe o endereço e o token.');
 const ac = new AbortController(), tm = setTimeout(() => ac.abort(), tempoMs);
 try {
  const r = await fetch(c.url.replace(/\/+$/, '') + caminho, {method:corpo === undefined ? 'GET' : 'POST', headers:{'x-token':c.token, ...(corpo === undefined ? {} : {'Content-Type':'application/json'})}, body:corpo === undefined ? undefined : JSON.stringify(corpo), signal:ac.signal});
  let j = null; try { j = await r.json(); } catch {}
  if (r.status === 401) throw new ErroOperacao('O token do serviço está incorreto.', 'Copie de novo o token do arquivo dados/token.txt do servidor.');
  if (!r.ok && !j) throw new Error('O serviço respondeu HTTP ' + r.status + '.');
  return j ?? {};
 } catch (e) {
  if (e.name === 'AbortError') throw new ErroOperacao('O serviço demorou demais para responder.', 'Confira se o servidor está ligado e na mesma rede.');
  if (e instanceof TypeError) throw new ErroOperacao('Sem conexão com o serviço (' + c.url + ').', 'Confira se o 2K Service está ligado no servidor, se o endereço está certo e se o firewall liberou a porta.');
  throw e;
 } finally { clearTimeout(tm); }
}

// ---------- fila de envio (offline) ----------
const svcFila = () => { try { return armazem.ler(SVC_FILA, []) ?? []; } catch { return []; } }; // a fila pode ficar grande numa migração: o armazem leva para o IndexedDB
function svcGravarFila(l) { try { armazem.gravar(SVC_FILA, l); } catch (e) { logErros.gravar('servico', 'Fila de envio cheia: ' + e.message, e.stack); aviso('A fila de envio ao servidor está cheia. Conecte o caixa à rede.'); } }
// Importações grandes (migração): junta tudo e grava a fila uma vez só no fim (svcLoteFechar).
let svcLote = null;
const svcLoteIniciar = () => { svcLote = []; };
function svcLoteFechar() { const l = svcLote; svcLote = null; if (!l?.length) return; const f = svcFila(); for (const [op, nome, reg] of l) svcPorNaFila(f, op, nome, reg); svcGravarFila(f); svcAcordar(); }
function svcEnfileirar(op, nome, reg) {
 if (svcAplicando || SVC_LOCAIS.has(nome) || !svcSincroniza() || !reg?.id) return;
 if (svcLote) { svcLote.push([op, nome, reg]); return; }
 const f = svcFila(); svcPorNaFila(f, op, nome, reg); svcGravarFila(f); svcAcordar();
}
function svcPorNaFila(f, op, nome, reg) {
 const em = reg.atualizadoEm || new Date().toISOString();
 const item = {uid:novoId(), tabela:nome, id:reg.id, op, em};
 if (op === 'salvar') { item.reg = reg; if (nome === 'produtos' && (reg.versao || 1) === 1) item.inicial = true; if (nome === 'movEstoque' && reg.semDelta) item.semDelta = true; }
 const i = op === 'salvar' && nome !== 'movEstoque' ? f.findIndex(x => x.tabela === nome && x.id === reg.id && x.op === 'salvar') : -1; // várias gravações do mesmo registro viram uma só
 if (i >= 0) { item.inicial = item.inicial || f[i].inicial; f[i] = item; } else f.push(item);
}
ganchosTabela.push(svcEnfileirar);

async function svcEnviar() {
 for (;;) {
  const f = svcFila(); if (!f.length) return;
  const lote = f.slice(0, 200), r = await svcChamar('/sync/enviar', {corpo:{estacao:svcCfg().estacao, lote}, tempoMs:15000});
  if (!r.ok) throw new Error(r.erro || 'O servidor recusou o envio.');
  const feitos = new Set(lote.map(x => x.uid)); svcGravarFila(svcFila().filter(x => !feitos.has(x.uid)));
 }
}
// ---------- receber mudanças ----------
const svcTabelaChave = n => '2kstore.' + n;
function svcAplicarMudanca(ch, pendentes) {
 const chave = svcTabelaChave(ch.tabela), lista = armazem.ler(chave, []), i = lista.findIndex(x => x.id === ch.id);
 if (!Array.isArray(lista)) return;
 if (pendentes.has(ch.tabela + '|' + ch.id)) return; // há mudança nossa ainda não enviada para este registro: a nossa prevalece
 if (ch.op === 'remover') { if (i >= 0) { lista.splice(i, 1); armazem.gravar(chave, lista); } return; }
 const loc = lista[i], reg = ch.reg;
 if (loc && (loc.atualizadoEm || '') > (reg.atualizadoEm || '')) return;
 const novo = {...(loc || {}), ...reg};
 if (ch.tabela === 'produtos') novo.estoque = loc ? loc.estoque : (reg.estoque ?? 0); // saldo só muda por movimento
 if (i >= 0) lista[i] = novo; else lista.push(novo);
 if (ch.tabela === 'movEstoque' && !loc && !reg.semDelta && Number.isFinite(Number(reg.qtd))) { // baixa feita em outro caixa
  const pl = armazem.ler(svcTabelaChave('produtos'), []), pi = pl.findIndex(x => x.id === reg.produtoId);
  if (pi >= 0) { pl[pi] = {...pl[pi], estoque:Math.round((Number(pl[pi].estoque) + Number(reg.qtd)) * 1000) / 1000}; armazem.gravar(svcTabelaChave('produtos'), pl); }
 }
 armazem.gravar(chave, lista);
}
async function svcBaixar() {
 let apos = Number(localStorage.getItem(SVC_SEQ)); if (!Number.isFinite(apos) || localStorage.getItem(SVC_SEQ) === null) return;
 const tocadas = new Set();
 for (;;) {
  const r = await svcChamar(`/sync/baixar?apos=${apos}&estacao=${encodeURIComponent(svcCfg().estacao)}`, {tempoMs:15000});
  if (r.reiniciar) { svcEstado.erro = 'Este caixa ficou muito tempo desligado. Baixe os dados do servidor (Configurações > Serviço 2K).'; return; }
  if (!r.ok) throw new Error(r.erro || 'Falha ao baixar mudanças.');
  const pend = new Set(svcFila().map(x => x.tabela + '|' + x.id));
  svcAplicando = true;
  try { for (const ch of r.mudancas) { svcAplicarMudanca(ch, pend); tocadas.add(ch.tabela); } } finally { svcAplicando = false; }
  apos = r.seq; localStorage.setItem(SVC_SEQ, String(apos));
  if (!r.mais) break;
 }
 if (tocadas.size) window.dispatchEvent(new CustomEvent('2k-sync', {detail:[...tocadas]}));
}
const svcTabelasLocais = () => armazem.chaves().filter(k => /^2kstore\.[A-Za-z0-9_]+$/.test(k)).filter(k => { try { return Array.isArray(armazem.ler(k)); } catch { return false; } }).map(k => k.slice(8)).filter(n => !SVC_LOCAIS.has(n));
// Primeira máquina: manda tudo que há aqui para o servidor (uma vez só).
async function svcSemear() {
 const c = svcCfg(), fila = [], agora = new Date().toISOString(); let maxVenda = 0;
 for (const n of svcTabelasLocais()) for (const r of armazem.ler(svcTabelaChave(n), [])) {
  if (!r?.id) continue;
  const it = {uid:novoId(), tabela:n, id:r.id, op:'salvar', reg:r, em:r.atualizadoEm || agora};
  if (n === 'produtos') it.inicial = true; if (n === 'movEstoque') it.semDelta = true; // o saldo do produto já contém essas movimentações
  if (n === 'vendas') maxVenda = Math.max(maxVenda, Number(r.numero) || 0);
  fila.push(it);
 }
 svcGravarFila([...fila, ...svcFila()]); c.modo = 'rede'; svcGravarCfg(c);
 if (maxVenda) await svcChamar('/sequencia/piso', {corpo:{nome:'venda', minimo:maxVenda}});
 await svcEnviar();
 const st = await svcChamar('/sync/estado'); localStorage.setItem(SVC_SEQ, String(st.seq || 0));
 await svcGarantirBloco('venda');
 return fila.length;
}
// Caixa novo (ou refeito): troca os dados daqui pelos do servidor.
async function svcBaixarTudo() {
 const c = svcCfg(), snap = await svcChamar('/sync/snapshot', {corpo:{}, tempoMs:20000});
 if (!snap.ok) throw new Error(snap.erro || 'O servidor não preparou a cópia.');
 const novas = {};
 for (const [t, total] of Object.entries(snap.tabelas)) { let de = 0, tudo = []; for (;;) { const r = await svcChamar(`/sync/snapshot?id=${snap.id}&tabela=${t}&de=${de}`, {tempoMs:20000}); if (!r.ok) throw new Error(r.erro || 'Falha ao baixar ' + t); tudo = tudo.concat(r.registros); if (r.proximo < 0) break; de = r.proximo; } novas[t] = tudo; }
 svcAplicando = true;
 try { for (const n of svcTabelasLocais()) if (!(n in novas)) armazem.gravar(svcTabelaChave(n), []); for (const [t, l] of Object.entries(novas)) armazem.gravar(svcTabelaChave(t), l); } finally { svcAplicando = false; }
 svcGravarFila([]); localStorage.setItem(SVC_SEQ, String(snap.seq)); c.modo = 'rede'; svcGravarCfg(c);
 await svcGarantirBloco('venda');
 return Object.values(novas).reduce((s, l) => s + l.length, 0);
}
// ---------- numeração por bloco ----------
// O servidor reserva faixas de números para cada caixa; assim dois caixas nunca repetem um número, mesmo sem rede.
const svcBlocos = nome => svcLerJson(SVC_BLOCO + nome, []).filter(b => b.prox <= b.ate);
const svcSobra = nome => svcBlocos(nome).reduce((s, b) => s + b.ate - b.prox + 1, 0);
function svcProximoNumero(nome) {
 if (!svcSincroniza()) return null;
 const l = svcBlocos(nome);
 if (!l.length) { svcEstado.semBloco = true; return svcNumeroEmergencia(nome); } // blocos acabaram e a rede está fora: usa uma faixa só desta estação, que nunca repete
 const n = l[0].prox++; localStorage.setItem(SVC_BLOCO + nome, JSON.stringify(l));
 if (svcSobra(nome) < 30) svcAcordar();
 return n;
}
function svcNumeroEmergencia(nome) {
 const est = svcCfg().estacao; let h = 0; for (const ch of est) h = (h * 31 + ch.charCodeAt(0)) % 9000;
 const k = SVC_BLOCO + nome + '.emergencia', n = (Number(localStorage.getItem(k)) || 0) + 1; localStorage.setItem(k, String(n));
 return 100000000 + h * 10000 + n;
}
async function svcGarantirBloco(nome) {
 if (svcSobra(nome) >= 30) return;
 const r = await svcChamar('/sequencia', {corpo:{nome, bloco:200, estacao:svcCfg().estacao}});
 if (!r.ok) throw new Error(r.erro || 'Sem bloco de números.');
 localStorage.setItem(SVC_BLOCO + nome, JSON.stringify([...svcBlocos(nome), {prox:r.de, ate:r.ate}])); svcEstado.semBloco = false;
}
// ---------- ciclo principal ----------
const svcAcordar = () => { if (svcTimer && !svcEstado.ocupado) { clearTimeout(svcTimer); svcTimer = setTimeout(svcCiclo, 150); } };
async function svcCiclo() {
 clearTimeout(svcTimer); if (svcEstado.ocupado) return; svcEstado.ocupado = true;
 let ok = false;
 try {
  if (svcLigado()) {
   const c = svcCfg(), st = await svcChamar('/status');
   if (!st.ok) throw new Error(st.erro || 'O serviço não respondeu direito.');
   svcEstado.canais = st.conectores || {}; svcEstado.abertos = st.abertos || 0;
   if (svcSincroniza()) {
    await svcChamar('/estacoes/ping', {corpo:{estacao:c.estacao, rotulo:svcNomeEstacao(), versao, caixa:typeof caixaNumero === 'function' ? caixaNumero() : '', pendentes:svcFila().length}});
    await svcEnviar(); await svcBaixar(); await svcGarantirBloco('venda');
    const e = await svcChamar('/estacoes'); svcEstado.estacoes = e.estacoes || [];
   }
   svcEstado.online = true; svcEstado.erro = svcEstado.erro.startsWith('Este caixa ficou') ? svcEstado.erro : ''; svcEstado.ultimoOk = Date.now(); svcEstado.falhas = 0; ok = true;
   svcFonteLigar();
  } else svcEstado.online = false;
 } catch (e) { svcEstado.online = false; svcEstado.erro = e.message; svcEstado.falhas++; }
 svcEstado.ocupado = false; svcBadge();
 const espera = ok ? 4000 : Math.min(30000, 2000 * 2 ** Math.min(svcEstado.falhas, 4)) + Math.random() * 1500; // espera cresce e varia, para 20 caixas não baterem juntos no servidor
 svcTimer = setTimeout(svcCiclo, svcLigado() ? espera : 15000);
}
// avisos em tempo real (novo pedido, mudança de outro caixa)
function svcFonteLigar() {
 if (svcFonte || !globalThis.EventSource) return;
 const c = svcCfg();
 try {
  svcFonte = new EventSource(c.url.replace(/\/+$/, '') + '/eventos?token=' + encodeURIComponent(c.token));
  svcFonte.onmessage = m => { let e; try { e = JSON.parse(m.data); } catch { return; }
   if (e.tipo === 'sync' && e.de !== svcCfg().estacao) svcAcordar();
   if (e.tipo === 'pedido:novo') { svcAcordar(); svcNovoPedido(e.pedido); }
   if (e.tipo === 'msg' && e.topico === 'producao.pronto' && /^(Delivery|Retirada)/.test(e.dados?.origem || '')) svcProntoNoCaixa(e.dados);
   if (e.tipo === 'pedido:status' || e.tipo === 'pedido:atualizado') { svcAcordar(); if (el('dlgPedidos')?.open) svcDesenharPedidos(); } };
 } catch {}
}
function svcProntoNoCaixa(d) {
 aviso(`Pronto para entregar: ${d.origem} (${d.setor})`);
 if (svcCfg().beep) try { const a = new AudioContext(), o = a.createOscillator(), g = a.createGain(); o.connect(g); g.connect(a.destination); o.frequency.value = 660; g.gain.value = 0.08; o.start(); o.frequency.setValueAtTime(990, a.currentTime + 0.15); o.stop(a.currentTime + 0.35); } catch {}
}
function svcNovoPedido(p) {
 aviso(`Novo pedido ${rotuloCanal(p.canal)} #${p.numero} · ${brl(p.total)}`);
 if (svcCfg().beep) try { const a = new AudioContext(), o = a.createOscillator(), g = a.createGain(); o.connect(g); g.connect(a.destination); o.frequency.value = 880; g.gain.value = 0.08; o.start(); o.stop(a.currentTime + 0.25); } catch {}
 if (el('dlgPedidos')?.open) svcDesenharPedidos();
}
const rotuloCanal = c => ({ifood:'iFood', ninenine:'99Food', maisdelivery:'Mais Delivery', '2kclick':'2Kclick'}[c] || c);

// ---------- indicador ----------
document.body.insertAdjacentHTML('beforeend', '<button type="button" id="svcBadge" class="svc-badge" hidden></button>');
document.head.insertAdjacentHTML('beforeend', `<style>.svc-badge{position:fixed;left:10px;bottom:10px;z-index:99999;border:1px solid rgba(255,255,255,.25);border-radius:999px;padding:4px 11px 4px 9px;font:600 12px system-ui,sans-serif;color:#fff;background:#2b3340;cursor:pointer;opacity:.92}
body.pdv-ativo .svc-badge{bottom:auto;top:6px;left:auto;right:8px;opacity:.85}
.svc-badge::before{content:"";display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:6px;background:#9aa;vertical-align:-1px}
.svc-badge.on::before{background:#3ddc84}.svc-badge.off::before{background:#ff5252}.svc-badge.fila::before{background:#ffb300}
.svc-sec{border:1px solid var(--borda,#d0d5dd);border-radius:8px;padding:8px 12px;margin:8px 0}.svc-sec>summary{font-weight:600;cursor:pointer}
.svc-ped{border:1px solid var(--borda,#d0d5dd);border-radius:8px;padding:8px 10px;margin:8px 0}.svc-ped.alerta{border-color:#e53935}.svc-ped h4{margin:0 0 4px;display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.svc-tag{font-size:11px;padding:1px 7px;border-radius:999px;background:#e8eaf0;color:#222}.svc-ped ul{margin:4px 0;padding-left:18px}.svc-acoes{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}
.svc-id{font:700 34px/1.1 ui-monospace,monospace;letter-spacing:2px;text-align:center;padding:10px;margin:6px 0;border-radius:8px;background:rgba(127,127,127,.12);user-select:all}</style>`);
function svcBadge() {
 const b = el('svcBadge'); if (!b) return;
 if (!svcLigado()) { b.hidden = true; return; }
 const pend = svcFila().length, sinc = svcSincroniza();
 b.hidden = false;
 b.className = 'svc-badge ' + (!svcEstado.online ? 'off' : pend ? 'fila' : 'on');
 const ped = svcEstado.abertos ? ` · ${svcEstado.abertos} pedido${svcEstado.abertos > 1 ? 's' : ''}` : '';
 b.textContent = !svcEstado.online ? `Serviço sem conexão${pend ? ' · ' + pend + ' a enviar' : ''}` : pend ? `Enviando ${pend}…` : `Serviço 2K${sinc ? ' · rede' : ''}${ped}`;
 b.title = (svcEstado.erro || (svcEstado.online ? 'Conectado ao serviço.' : '')) + (svcEstado.semBloco ? ' Sem números reservados: usando numeração local.' : '') + ' Clique para abrir.';
}
el('svcBadge').onclick = () => abrirServico2k();
window.addEventListener('online', svcAcordar);

// ---------- tela: Serviço 2K ----------
document.body.insertAdjacentHTML('beforeend', `<dialog id="dlgServico" class="medio"><form id="formServico" novalidate autocomplete="off"><h2>Serviço 2K</h2><div id="svcCorpo"></div><p class="erro" id="svcErro" role="alert"></p>
<div class="rodape-dlg"><button type="button" id="svcFechar">Fechar <kbd>Esc</kbd></button><button class="primario" type="submit">Salvar <kbd>F10</kbd></button></div></form></dialog>`);
const svcCampo = (id, rot, v = '', tipo = 'text', extra = '') => `<label>${rot}<input id="${id}" type="${tipo}" value="${esc(v)}" ${extra}></label>`;
async function svcCarregarConfig() { try { const r = await svcChamar('/config'); return r.ok ? r.config : null; } catch { return null; } }
// Links do KDS por setor (abrir na TV/tablet da cozinha) e teste da impressora de cada setor.
async function svcKdsLinks(c) {
 const alvo = el('svcKds'); if (!alvo) return;
 try {
  const r = await svcChamar('/producao/setores'), base = c.url.replace(/\/+$/, '') + '/kds?token=' + encodeURIComponent(c.token), setores = r.setores || [];
  const link = (s, nome) => { const u = base + (s ? '&setor=' + encodeURIComponent(s) : ''); return `<div class="svc-tag" style="display:flex;gap:6px;align-items:center;margin:4px 0"><b>${esc(nome)}</b> <a href="${esc(u)}" target="_blank" rel="noopener">abrir KDS</a> <button type="button" data-copiar="${esc(u)}">Copiar link</button>${s ? ` <button type="button" data-testimp="${esc(s)}">Testar impressora</button> <small class="muted" data-res="${esc(s)}"></small>` : ''}</div>`; };
  alvo.innerHTML = (setores.length ? setores.map(s => link(s.id, s.nome + (s.impressora ? ' · ' + s.impressora : ' · só KDS'))).join('') : '<p class="muted">Nenhum setor de produção no servidor ainda (cadastre e deixe a rede de caixas enviar).</p>') + link('', 'Todos os setores')
   + '<p class="muted">No celular/tablet, troque 127.0.0.1 pelo IP do servidor.</p>';
  for (const b of alvo.querySelectorAll('[data-copiar]')) b.onclick = () => { copiarTexto(b.dataset.copiar, 'Link do KDS copiado.'); };
  for (const b of alvo.querySelectorAll('[data-testimp]')) b.onclick = async () => { const res = alvo.querySelector(`[data-res="${CSS.escape(b.dataset.testimp)}"]`); res.textContent = 'Enviando…'; try { const x = await svcChamar('/producao/testar', {corpo:{setor:b.dataset.testimp}, tempoMs:30000}); res.textContent = x.ok ? '✔ ' + x.mensagem : '✖ ' + x.erro; } catch (e) { res.textContent = '✖ ' + e.message; } };
 } catch (e) { alvo.innerHTML = `<p class="muted">Não consegui ler os setores do serviço: ${esc(e.message)}</p>`; }
}
async function abrirServico2k() {
 if (!pode('configuracoes')) return aviso('Você não tem permissão para abrir as configurações.');
 const c = svcCfg(), srv = await svcCarregarConfig(), K = srv?.conectores, R = srv?.rustdesk;
 const sec = (id, tit, corpo, aberto) => `<details class="svc-sec" ${aberto ? 'open' : ''}><summary>${tit}</summary><div class="campos" style="margin-top:8px">${corpo}</div></details>`;
 const canal = (id, tit, campos) => !K ? '' : sec(id, tit + (svcEstado.canais[id] ? (svcEstado.canais[id].erro ? ' — ⚠ ' + esc(svcEstado.canais[id].erro) : svcEstado.canais[id].ativo ? ' — ativo' : '') : ''), `<label class="larga"><span><input type="checkbox" id="k_${id}_ativo" ${K[id].ativo ? 'checked' : ''}> Ativar este canal</span></label>${campos}<div class="larga"><button type="button" data-testar="${id}">Testar conexão</button> <small class="muted" id="t_${id}"></small></div>`);
 el('svcCorpo').innerHTML = `<p class="muted">O 2K Service é o programa que roda no servidor e liga os caixas, os pedidos online e o suporte. Pegue o token no arquivo <b>dados/token.txt</b> da pasta do serviço.</p>
 ${sec('s1', 'Conexão com o serviço' + (svcEstado.online ? ' — conectado' : ' — sem conexão'), `${svcCampo('svcUrl', 'Endereço do serviço', c.url || 'http://127.0.0.1:3636', 'text', 'maxlength="120" placeholder="http://IP-DO-SERVIDOR:3636"')}${svcCampo('svcToken', 'Token', c.token, 'password', 'maxlength="64"')}${svcCampo('svcRotulo', 'Nome desta estação', c.rotulo, 'text', 'maxlength="30" placeholder="Ex.: Caixa 03"')}<label><span><input type="checkbox" id="svcBeep" ${c.beep ? 'checked' : ''}> Tocar aviso de novo pedido</span></label>`, true)}
 ${sec('s2', 'Rede de caixas' + (c.modo === 'rede' ? ' — sincronizando' : ' — desligada'), `<p class="larga muted">Com a rede ligada, cada caixa grava no próprio aparelho e envia ao servidor; se a rede cair, continua vendendo e envia depois, sem duplicar. Estação: <b>${esc(c.estacao)}</b> · a enviar: <b>${svcFila().length}</b>.</p>
  <div class="larga"><button type="button" id="svcSemear">Esta é a primeira máquina: enviar meus dados ao servidor</button></div><div class="larga"><button type="button" id="svcBaixarTudo">Baixar os dados do servidor (substitui os daqui)</button></div>
  <div class="larga"><b>Caixas conectados:</b> ${svcEstado.estacoes.length ? svcEstado.estacoes.map(e => `<span class="svc-tag">${e.online ? '●' : '○'} ${esc(e.rotulo)}${e.pendentes ? ' (' + e.pendentes + ' a enviar)' : ''}</span>`).join(' ') : '<span class="muted">nenhum ainda</span>'}</div>`)}
 ${!K ? '' : sec('kds', 'Produção por setor e KDS (cozinha, bar, chapa)', `<p class="larga muted">Com a rede de caixas ligada, todo item de mesa, comanda e delivery cujo produto tem <b>setor de produção</b> sai na impressora do setor e aparece no KDS. Setores em Produtos › Setores de produção (campo impressora = nome do cadastro de Impressoras; vazio = só KDS). Impressora de rede: tipo <i>Rede (IP)</i> e destino <i>192.168.0.50:9100</i>; USB: compartilhe no Windows e use o nome do compartilhamento.</p>
  <div class="larga" id="svcKds"><span class="muted">Carregando setores…</span></div>`)}
 ${canal('ifood', 'iFood', `${svcCampo('k_ifood_cid', 'Client ID', K?.ifood.clientId)}${svcCampo('k_ifood_sec', 'Client Secret', K?.ifood.clientSecret, 'password')}${svcCampo('k_ifood_mer', 'ID da loja (merchant)', K?.ifood.merchantId)}`)}
 ${canal('ninenine', '99Food (Open Delivery)', `${svcCampo('k_ninenine_url', 'Endereço da API', K?.ninenine.baseUrl)}${svcCampo('k_ninenine_cid', 'Client ID', K?.ninenine.clientId)}${svcCampo('k_ninenine_sec', 'Client Secret', K?.ninenine.clientSecret, 'password')}${svcCampo('k_ninenine_mer', 'ID da loja', K?.ninenine.merchantId)}`)}
 ${canal('maisdelivery', 'Mais Delivery', `${svcCampo('k_maisdelivery_url', 'Endereço da API', K?.maisdelivery.baseUrl)}${svcCampo('k_maisdelivery_ped', 'Caminho para buscar pedidos', K?.maisdelivery.caminhoPedidos, 'text', 'placeholder="/pedidos"')}${svcCampo('k_maisdelivery_sta', 'Caminho para enviar status', K?.maisdelivery.caminhoStatus, 'text', 'placeholder="/pedidos/{id}/status"')}${svcCampo('k_maisdelivery_tok', 'Token', K?.maisdelivery.token, 'password')}<p class="larga muted">Também recebe pedidos por webhook em <code>POST /webhook/maisdelivery</code>.</p>`)}
 ${canal('2kclick', '2Kclick (cardápio digital K’INFOR)', `${svcCampo('k_2kclick_url', 'Endereço do 2Kclick', K?.['2kclick'].baseUrl, 'text', 'placeholder="https://pedidos.kinfor.com.br"')}${svcCampo('k_2kclick_chave', 'Chave da API (2Kclick › Painel › Integrações)', K?.['2kclick'].chave, 'password', 'placeholder="kc_..."')}${svcCampo('k_2kclick_int', 'Buscar pedidos a cada (segundos)', K?.['2kclick'].intervaloS ?? 10, 'number', 'min="3" max="120"')}
  <label class="larga"><span><input type="checkbox" id="k_2kclick_preco" ${K?.['2kclick'].enviarPreco ? 'checked' : ''}> Mandar o preço dos produtos daqui para o cardápio do 2Kclick (oferta vigente vale)</span></label>
  <label class="larga"><span><input type="checkbox" id="k_2kclick_disp" ${K?.['2kclick'].enviarDisponibilidade ? 'checked' : ''}> Mandar a disponibilidade (produto inativo ou fora do delivery some do cardápio)</span></label>
  <label class="larga"><span><input type="checkbox" id="k_2kclick_estoque" ${K?.['2kclick'].estoqueZeradoIndisponivel ? 'checked' : ''}> Estoque zerado deixa o item indisponível no 2Kclick (só para quem controla estoque)</span></label>
  <p class="larga muted">Pedidos do 2Kclick chegam aqui, vão para a produção e o KDS pelo código do produto, e cada mudança de status volta ao 2Kclick (o cliente recebe no WhatsApp). Preço e disponibilidade saem da base do servidor (rede de caixas ligada). O item do cardápio é ligado ao produto daqui pelo código.</p>
  <div class="larga"><button type="button" id="svc2kVinculo">Vincular cardápio do 2Kclick aos produtos</button> <button type="button" id="svc2kSinc">Mandar preços e disponibilidade agora</button> <small class="muted" id="svc2kRes"></small></div>`)}
 ${!K ? '' : sec('cloud', '2Kcloud (matriz e filiais)' + (srv.cloud?.ativo ? ' — ligada' : ''), `<p class="larga muted">Liga esta loja à 2Kcloud: vendas, caixas, notas e estoque sobem sozinhos (precisa da rede de caixas ligada) e a matriz manda preços, produtos, promoções, transferências e pré-vendas. Sem internet, a loja continua vendendo e envia depois. Todo dia a loja confere os totais com a Cloud.</p>
  <label class="larga"><span><input type="checkbox" id="k_cl_ativo" ${srv.cloud?.ativo ? 'checked' : ''}> Ligar esta loja à 2Kcloud</span></label>
  ${svcCampo('k_cl_url', 'Endereço da 2Kcloud', srv.cloud?.url, 'text', 'placeholder="https://cloud.kinfor.com.br"')}${svcCampo('k_cl_tok', 'Token da loja (2Kcloud › Lojas)', srv.cloud?.token, 'password', 'placeholder="2ks_..."')}
  <div class="larga"><button type="button" id="svcClTestar">Salvar e testar</button> <button type="button" id="svcClAgora">Enviar agora</button> <small class="muted" id="svcClRes"></small></div>`)}
 ${!K ? '' : sec('gtin', 'Código de barras: foto, NCM e marca do produto' + (srv.gtin?.token ? ' — ligado' : ''), `<p class="larga muted">No cadastro de produto e na entrada de nota (XML ou Distribuição de NF-e), o código de barras traz descrição, foto, NCM e marca. Sem token, a busca usa o Open Food Facts (gratuito, sem NCM, mais forte em alimentos e bebidas). Com o token do Cosmos (cosmos.bluesoft.com.br, plano gratuito com limite diário), a busca fica bem mais completa e traz o NCM. Crie a conta, copie o token e cole aqui.</p>
  ${svcCampo('k_gtin_tok', 'Token do Cosmos', srv.gtin?.token, 'password')}<div class="larga"><input id="k_gtin_teste" placeholder="Código de barras para testar" inputmode="numeric" maxlength="14"> <button type="button" id="svcGtinTestar">Salvar e testar</button> <small class="muted" id="svcGtinRes"></small></div>`)}
 ${!K ? '' : sec('pix', 'Pix com confirmação automática pelo banco' + (srv.pix?.provedor && srv.pix?.token ? ' — ligado' : ''), `<p class="larga muted">Com o banco ligado, o caixa mostra o QR Code do Pix e a venda finaliza sozinha quando o pagamento cai (sem precisar conferir no celular). Sem banco ligado, o QR Code com o valor sai da chave cadastrada na forma de pagamento e o operador confirma com Enter. O token fica só neste computador (2K Service).</p>
  <label>Banco / provedor<select id="k_pix_prov"><option value="">Nenhum (QR com a chave e confirmação manual)</option><option value="mercadopago" ${srv.pix?.provedor === 'mercadopago' ? 'selected' : ''}>Mercado Pago</option></select></label>
  ${svcCampo('k_pix_tok', 'Access token (Mercado Pago › Suas integrações › Credenciais de produção)', srv.pix?.token, 'password')}${svcCampo('k_pix_mail', 'E-mail da loja (pagador padrão exigido pelo banco)', srv.pix?.email, 'email')}${svcCampo('k_pix_min', 'Validade do QR Code (minutos)', srv.pix?.minutos ?? 15, 'number', 'min="1" max="60"')}
  <p class="larga muted">PagBank, Stone, Inter, Sicredi e outros entram aqui do mesmo jeito: me diga qual banco o cliente usa.</p>`)}
 ${!K ? '' : (() => { const A = srv.avisos ?? {}, ck = (id, on, txt) => `<label class="larga"><span><input type="checkbox" id="${id}" ${on ? 'checked' : ''}> ${txt}</span></label>`;
  return sec('avisos', 'Avisos ao dono e ao gerente (WhatsApp, Telegram, e-mail)' + (A.ativo ? ' — ligados' : ''), `<p class="larga muted">Tudo o que a auditoria registra pode avisar o dono na hora ou em resumo: desconto, item ou venda cancelada, alteração de venda, sangria, diferença no fechamento, reabertura de caixa, venda a prazo, preço alterado, ajuste de estoque, nota cancelada, liberação do gerente. Funciona com a rede de caixas ligada (o serviço é quem envia).</p>
  ${ck('av_ativo', A.ativo, 'Ligar os avisos')}${svcCampo('av_loja', 'Nome da loja nos avisos', A.loja, 'text', 'maxlength="40"')}${svcCampo('av_resumo', 'Resumo a cada (minutos; 0 = na hora)', A.resumoMin ?? 0, 'number', 'min="0" max="1440"')}
  <div class="larga"><b>Assuntos:</b> ${Object.entries(CATEGORIAS_AUDITORIA).map(([k, t]) => `<label style="display:inline-flex;gap:4px;margin-right:12px"><input type="checkbox" data-avcat="${k}" ${(A.categorias ?? []).includes(k) ? 'checked' : ''}> ${t}</label>`).join('')}</div>
  ${ck('av_graves', A.soGraves, 'Só os graves (cancelamento, alteração, diferença no caixa, reabertura, senha recusada)')}
  ${ck('av_tg', A.telegram?.ativo, '<b>Telegram</b> (grátis): crie um robô com o @BotFather e mande uma mensagem para ele')}${svcCampo('av_tg_tok', 'Token do robô', A.telegram?.token, 'password')}${svcCampo('av_tg_chats', 'Chat ID (vários separados por vírgula)', A.telegram?.chats)}
  ${ck('av_wa', A.whatsapp?.ativo, '<b>WhatsApp</b> (API oficial da Meta)')}${svcCampo('av_wa_tok', 'Token de acesso', A.whatsapp?.token, 'password')}${svcCampo('av_wa_tel', 'ID do número (Phone number ID)', A.whatsapp?.telefoneId)}${svcCampo('av_wa_nums', 'Números que recebem (com DDI: 5585...)', A.whatsapp?.numeros)}${svcCampo('av_wa_mod', 'Modelo aprovado (ex.: aviso_2kstore; vazio = só dentro de 24 h)', A.whatsapp?.modelo)}
  ${ck('av_em', A.email?.ativo, '<b>E-mail</b>')}<label>Provedor<select id="av_em_prov"><option value="brevo" ${A.email?.provedor !== 'resend' ? 'selected' : ''}>Brevo</option><option value="resend" ${A.email?.provedor === 'resend' ? 'selected' : ''}>Resend</option></select></label>${svcCampo('av_em_chave', 'Chave da API', A.email?.chave, 'password')}${svcCampo('av_em_de', 'Remetente (e-mail verificado)', A.email?.de)}${svcCampo('av_em_para', 'Quem recebe (vírgula para vários)', A.email?.para)}
  <div class="larga"><button type="button" id="svcAvTestar">Salvar e mandar um aviso de teste</button> <small class="muted" id="svcAvRes"></small></div>`); })()}
 ${!K ? '<p class="muted">Conecte-se ao serviço para configurar os canais de pedidos e o suporte remoto.</p>' : sec('rd', 'Suporte remoto (RustDesk)', `${svcCampo('k_rd_cfg', 'Configuração do servidor RustDesk da K’INFOR', R?.configString, 'password', 'placeholder="cole aqui o texto de configuração do seu servidor"')}${svcCampo('k_rd_exe', 'Caminho do RustDesk (deixe vazio para achar sozinho)', R?.exe)}${svcCampo('k_rd_pwd', 'Senha fixa deste cliente (vazio = gerar uma)', R?.senhaFixa, 'password')}`)}`;
 el('svcErro').textContent = '';
 for (const b of el('svcCorpo').querySelectorAll('[data-testar]')) b.onclick = async () => { const id = b.dataset.testar, t = el('t_' + id); t.textContent = 'Salvando e testando…'; try { await svcSalvarCanais(K); const r = await svcChamar(`/conectores/${id}/testar`, {corpo:{}, tempoMs:30000}); t.textContent = r.ok ? '✔ ' + r.mensagem : '✖ ' + r.erro; } catch (e) { t.textContent = '✖ ' + e.message; } };
 if (el('svcSemear')) el('svcSemear').onclick = async () => {
  if (!await confirmar('Enviar os dados DESTA máquina ao servidor? Faça isso uma única vez, na máquina principal. As outras máquinas depois baixam do servidor.', 'Enviar dados')) return;
  try { svcSalvarConexao(); const n = await svcSemear(); aviso(`${n} registros enviados ao servidor.`); abrirServico2k(); } catch (e) { el('svcErro').textContent = e.message; logErros.gravar('servico', e.message, e.stack); } };
 if (el('svcBaixarTudo')) el('svcBaixarTudo').onclick = async () => {
  if (!await confirmar('Isto SUBSTITUI todos os cadastros e vendas desta máquina pelos do servidor. Vendas daqui que ainda não foram enviadas serão perdidas. Continuar?', 'Baixar do servidor')) return;
  try { svcSalvarConexao(); const n = await svcBaixarTudo(); aviso(`${n} registros baixados do servidor.`); abrirServico2k(); } catch (e) { el('svcErro').textContent = e.message; logErros.gravar('servico', e.message, e.stack); } };
 if (el('svcKds')) svcKdsLinks(c);
 if (el('svcGtinTestar')) el('svcGtinTestar').onclick = async () => { const t = el('svcGtinRes'); t.textContent = 'Consultando…'; try { await svcSalvarCanais(K); const r = await svcChamar('/gtin/' + (soDigitos(el('k_gtin_teste').value) || '7891000100103'), {tempoMs:20000}); t.textContent = r.ok ? `✔ ${r.descricao} · NCM ${r.ncm || '—'}${r.imagem ? ' · com foto' : ''}` : '✖ ' + r.erro; } catch (e) { t.textContent = '✖ ' + e.message; } };
 if (el('svcAvTestar')) el('svcAvTestar').onclick = async () => { const t = el('svcAvRes'); t.textContent = 'Salvando e enviando…'; try { await svcSalvarCanais(K); const r = await svcChamar('/avisos/testar', {corpo:{}, tempoMs:30000}); t.textContent = r.ok ? '✔ ' + r.mensagem : '✖ ' + r.erro; } catch (e) { t.textContent = '✖ ' + e.message; } };
 if (el('svcClTestar')) el('svcClTestar').onclick = async () => { const t = el('svcClRes'); t.textContent = 'Salvando e testando…'; try { await svcSalvarCanais(K); const r = await svcChamar('/cloud/testar', {corpo:{}, tempoMs:30000}); t.textContent = r.ok ? '✔ ' + r.mensagem : '✖ ' + r.erro; } catch (e) { t.textContent = '✖ ' + e.message; } };
 if (el('svcClAgora')) el('svcClAgora').onclick = async () => { const t = el('svcClRes'); t.textContent = 'Enviando…'; try { const r = await svcChamar('/cloud/agora', {corpo:{}, tempoMs:120000}); t.textContent = r.ok ? `✔ enviado (${r.enviadas} mudança(s) desde que o serviço ligou)` : '✖ ' + r.erro; } catch (e) { t.textContent = '✖ ' + e.message; } };
 if (el('svc2kVinculo')) el('svc2kVinculo').onclick = async () => { try { await svcSalvarCanais(K); abrirVinculo2k(); } catch (e) { el('svcErro').textContent = e.message; } };
 if (el('svc2kSinc')) el('svc2kSinc').onclick = async () => { const t = el('svc2kRes'); t.textContent = 'Enviando…'; try { await svcSalvarCanais(K); const r = await svcChamar('/conectores/2kclick/sincronizar', {corpo:{}, tempoMs:60000}); t.textContent = r.ok ? `✔ ${r.enviados} item(ns) atualizados no 2Kclick` : '✖ ' + r.erro; } catch (e) { t.textContent = '✖ ' + e.message; } };
 if (!el('dlgServico').open) abrirDialogo(el('dlgServico'));
 svcAcordar();
}
function svcSalvarConexao() { const c = svcCfg(); c.url = el('svcUrl').value.trim().replace(/\/+$/, ''); c.token = el('svcToken').value.trim(); c.rotulo = el('svcRotulo').value.trim(); c.beep = el('svcBeep').checked; svcGravarCfg(c); }
async function svcSalvarCanais(K) {
 svcSalvarConexao(); if (!K) return;
 const v = id => el(id)?.value ?? '', ck = id => !!el(id)?.checked;
 const corpo = {conectores:{ifood:{ativo:ck('k_ifood_ativo'), clientId:v('k_ifood_cid').trim(), clientSecret:v('k_ifood_sec'), merchantId:v('k_ifood_mer').trim()},
  ninenine:{ativo:ck('k_ninenine_ativo'), baseUrl:v('k_ninenine_url').trim(), clientId:v('k_ninenine_cid').trim(), clientSecret:v('k_ninenine_sec'), merchantId:v('k_ninenine_mer').trim()},
  maisdelivery:{ativo:ck('k_maisdelivery_ativo'), baseUrl:v('k_maisdelivery_url').trim(), caminhoPedidos:v('k_maisdelivery_ped').trim(), caminhoStatus:v('k_maisdelivery_sta').trim(), token:v('k_maisdelivery_tok')},
  '2kclick':{ativo:ck('k_2kclick_ativo'), baseUrl:v('k_2kclick_url').trim().replace(/\/+$/, ''), chave:v('k_2kclick_chave').trim(), intervaloS:Math.max(3, Number(v('k_2kclick_int')) || 10),
   enviarPreco:ck('k_2kclick_preco'), enviarDisponibilidade:ck('k_2kclick_disp'), estoqueZeradoIndisponivel:ck('k_2kclick_estoque')}}, rustdesk:{configString:v('k_rd_cfg'), exe:v('k_rd_exe').trim(), senhaFixa:v('k_rd_pwd')},
  ...(el('k_cl_url') ? {cloud:{ativo:ck('k_cl_ativo'), url:v('k_cl_url').trim().replace(/\/+$/, ''), token:v('k_cl_tok').trim()}} : {}),
  ...(el('k_gtin_tok') ? {gtin:{token:v('k_gtin_tok').trim()}} : {}),
  ...(el('k_pix_prov') ? {pix:{provedor:v('k_pix_prov'), token:v('k_pix_tok').trim(), email:v('k_pix_mail').trim(), minutos:Math.min(60, Math.max(1, Number(v('k_pix_min')) || 15))}} : {}),
  ...(el('av_ativo') ? {avisos:{ativo:ck('av_ativo'), loja:v('av_loja').trim(), resumoMin:Math.max(0, Number(v('av_resumo')) || 0), soGraves:ck('av_graves'), categorias:[...document.querySelectorAll('[data-avcat]:checked')].map(x => x.dataset.avcat),
   telegram:{ativo:ck('av_tg'), token:v('av_tg_tok').trim(), chats:v('av_tg_chats').trim()}, whatsapp:{ativo:ck('av_wa'), token:v('av_wa_tok').trim(), telefoneId:v('av_wa_tel').trim(), numeros:v('av_wa_nums').trim(), modelo:v('av_wa_mod').trim()},
   email:{ativo:ck('av_em'), provedor:v('av_em_prov'), chave:v('av_em_chave').trim(), de:v('av_em_de').trim(), para:v('av_em_para').trim()}}} : {})};
 const r = await svcChamar('/config', {corpo}); if (!r.ok) throw new Error(r.erro || 'O serviço não salvou a configuração.');
}
el('svcFechar').onclick = () => el('dlgServico').close();
el('formServico').onsubmit = async e => { e.preventDefault(); try { await svcSalvarCanais(await svcCarregarConfig()); aviso('Configuração do serviço salva.'); el('dlgServico').close(); svcAcordar(); svcBadge(); } catch (err) { el('svcErro').textContent = err.message; logErros.gravar('servico', err.message, err.stack); } };

// ---------- tela: vínculo do cardápio 2Kclick com os produtos ----------
document.body.insertAdjacentHTML('beforeend', `<dialog id="dlgVinc2k" class="grande"><form method="dialog" novalidate><h2>Vincular cardápio do 2Kclick</h2>
<p class="muted">Cada item do cardápio do 2Kclick é ligado a um produto daqui pelo código. Com o vínculo, o pedido do 2Kclick sai na impressora do setor certo e no KDS, baixa o estoque certo, e o preço e a disponibilidade daqui vão para o 2Kclick.</p>
<div id="v2kInfo" class="muted"></div><div id="v2kLista" style="max-height:60vh;overflow:auto"></div><datalist id="v2kProdutos"></datalist><p class="erro" id="v2kErro" role="alert"></p>
<div class="rodape-dlg"><button type="button" id="v2kFechar">Fechar <kbd>Esc</kbd></button><button type="button" id="v2kSugestoes">Usar todas as sugestões pelo nome</button><button type="button" class="primario" id="v2kSalvar">Salvar vínculos <kbd>F10</kbd></button></div></form></dialog>`);
let v2kItens = [];
async function abrirVinculo2k() {
 el('v2kErro').textContent = ''; el('v2kInfo').textContent = 'Lendo o cardápio do 2Kclick…'; el('v2kLista').innerHTML = '';
 if (!el('dlgVinc2k').open) abrirDialogo(el('dlgVinc2k'));
 const r = await svcChamar('/conectores/2kclick/vinculos', {tempoMs:30000}).catch(e => ({ok:false, erro:e.message}));
 if (!r.ok) { el('v2kInfo').textContent = ''; el('v2kErro').textContent = r.erro; return; }
 v2kItens = r.itens;
 const prods = todosProdutos().filter(p => p.ativo !== false && p.codigo);
 el('v2kProdutos').innerHTML = prods.map(p => `<option value="${esc(p.codigo)} — ${esc(p.descricao)}">`).join('');
 const vinc = v2kItens.filter(i => i.vinculado).length;
 el('v2kInfo').innerHTML = `<b>${vinc}</b> de <b>${v2kItens.length}</b> itens vinculados. ${v2kItens.filter(i => !i.vinculado && i.sugestao).length} com sugestão pelo nome.`;
 el('v2kLista').innerHTML = `<table class="sl-tab" style="width:100%"><thead><tr><th>Item no 2Kclick</th><th>Preço lá</th><th>Produto daqui (código — descrição)</th><th></th></tr></thead><tbody>${v2kItens.map((i, n) => `<tr>
  <td><b>${esc(i.nome)}</b><br><small class="muted">${esc(i.categoria)}${i.tamanhos ? ' · ' + i.tamanhos + ' tamanhos (preço fica no 2Kclick)' : ''}</small></td><td>${i.tamanhos ? '—' : brl(i.precoCardapio)}</td>
  <td><input data-v2k="${n}" list="v2kProdutos" style="width:100%" value="${esc(i.produto ? i.produto.codigo + ' — ' + i.produto.descricao : i.codigo ? i.codigo + ' — (código sem produto aqui)' : '')}" placeholder="${esc(i.sugestao ? 'Sugestão: ' + i.sugestao.codigo + ' — ' + i.sugestao.descricao : 'digite o código ou o nome')}"></td>
  <td>${i.vinculado ? '<span class="svc-tag">✔ vinculado</span>' : i.sugestao ? '<span class="svc-tag">sugestão</span>' : '<span class="svc-tag">sem vínculo</span>'}</td></tr>`).join('')}</tbody></table>`;
}
el('v2kFechar').onclick = () => el('dlgVinc2k').close();
el('v2kSugestoes').onclick = () => { for (const i of el('v2kLista').querySelectorAll('[data-v2k]')) { const it = v2kItens[+i.dataset.v2k]; if (!it.vinculado && it.sugestao && !i.value) i.value = it.sugestao.codigo + ' — ' + it.sugestao.descricao; } aviso('Sugestões preenchidas. Confira e salve.'); };
el('dlgVinc2k').onF10 = () => el('v2kSalvar').click();
el('v2kSalvar').onclick = async () => {
 const codigos = new Set(todosProdutos().map(p => String(p.codigo))), mudar = [];
 for (const i of el('v2kLista').querySelectorAll('[data-v2k]')) {
  const it = v2kItens[+i.dataset.v2k], cod = i.value.split(' — ')[0].trim();
  if (cod === (it.codigo || '')) continue;
  if (cod && !codigos.has(cod)) { el('v2kErro').textContent = `O código ${cod} (item ${it.nome}) não existe nos produtos daqui. Escolha na lista.`; i.focus(); return; }
  mudar.push({itemId:it.itemId, codigo:cod});
 }
 if (!mudar.length) return aviso('Nenhum vínculo mudou.');
 try { const r = await svcChamar('/conectores/2kclick/vincular', {corpo:{itens:mudar}, tempoMs:30000}); if (!r.ok) throw new Error(r.erro); aviso(`${r.vinculados} vínculo(s) salvos no 2Kclick.`); abrirVinculo2k(); }
 catch (e) { el('v2kErro').textContent = e.message; logErros.gravar('vinculo-2kclick', e.message, e.stack); }
};

// ---------- tela: Pedidos online ----------
document.body.insertAdjacentHTML('beforeend', `<dialog id="dlgPedidos" class="grande"><form method="dialog" novalidate><h2>Pedidos online</h2><p class="muted" id="pedInfo"></p><div id="pedLista"></div>
<div class="rodape-dlg"><button type="button" id="pedFechar">Fechar <kbd>Esc</kbd></button></div></form></dialog>`);
const svcProximaAcao = {novo:[['confirmar', 'Aceitar', true], ['cancelar', 'Recusar']], confirmado:[['preparar', 'Iniciar preparo', true], ['cancelar', 'Cancelar']], preparo:[['pronto', 'Marcar pronto', true], ['cancelar', 'Cancelar']], pronto:[['despachar', 'Saiu para entrega', true], ['cancelar', 'Cancelar']], despachado:[['cancelar', 'Cancelar']]};
let svcPedidos = [];
async function svcDesenharPedidos() {
 try { const r = await svcChamar('/pedidos'); svcPedidos = r.pedidos || []; el('pedInfo').textContent = svcPedidos.length ? 'Atualiza sozinho quando chega pedido ou muda o status.' : 'Nenhum pedido recebido ainda.'; } catch (e) { el('pedInfo').textContent = e.message; }
 const abertos = svcPedidos.filter(p => !['concluido', 'cancelado'].includes(p.status)), fechados = svcPedidos.filter(p => ['concluido', 'cancelado'].includes(p.status)).slice(0, 15);
 const acoes = p => p.canal !== '2kclick' ? (svcProximaAcao[p.status] || []) : ({
  novo:[['confirmar', 'Aceitar', true], ['cancelar', 'Recusar']],
  confirmado:[['preparar', 'Iniciar preparo', true], ['cancelar', 'Cancelar']],
  preparo:p.tipo === 'retirada' ? [['pronto', 'Pronto para retirar', true], ['cancelar', 'Cancelar']] : [['despachar', 'Saiu para entrega', true], ['pronto', 'Marcar pronto'], ['cancelar', 'Cancelar']],
  pronto:p.tipo === 'retirada' ? [['concluir', 'Entregue ao cliente', true]] : [['despachar', 'Saiu para entrega', true]],
  despachado:[['concluir', 'Entregue', true]]}[p.status] || []);
 const card = p => `<div class="svc-ped ${p.alerta ? 'alerta' : ''}"><h4><span>#${esc(p.numero)}</span><span class="svc-tag">${esc(rotuloCanal(p.canal))}</span><span class="svc-tag">${esc(p.tipo)}</span><span class="svc-tag">${esc(p.status)}</span><span style="margin-left:auto">${brl(p.total)}</span></h4>
  <div>${esc(p.cliente.nome)} ${esc(p.cliente.fone)}${p.agendadoPara ? ' · agendado ' + esc(p.agendadoPara) : ''}</div>${p.tipo === 'entrega' ? `<div class="muted">${esc(p.endereco.texto || [p.endereco.rua, p.endereco.numero, p.endereco.bairro, p.endereco.cidade].filter(Boolean).join(', '))}${p.endereco.complemento ? ' · ' + esc(p.endereco.complemento) : ''}${p.endereco.referencia ? ' · ref.: ' + esc(p.endereco.referencia) : ''}</div>` : ''}
  <ul>${p.itens.map(i => `<li>${i.qtd}x ${esc(i.nome)} — ${brl(i.total)}${i.obs ? ' <i>(' + esc(i.obs) + ')</i>' : ''}${i.opcoes?.length ? '<br><small>' + esc(i.opcoes.join(', ')) + '</small>' : ''}</li>`).join('')}</ul>
  <div class="muted">${p.pagamentos.map(g => `${esc(g.forma)} ${brl(g.valor)}${g.online ? ' (pago online)' : ' (receber na entrega)'}${g.troco ? ' troco p/ ' + brl(g.troco) : ''}`).join(' · ')}${p.taxaEntrega ? ' · taxa ' + brl(p.taxaEntrega) : ''}</div>${p.alerta ? `<div class="erro">⚠ ${esc(p.alerta)}</div>` : ''}
  <div class="svc-acoes">${acoes(p).map(([a, t, pri]) => `<button type="button" data-acao="${a}" data-id="${esc(p.id)}" ${pri ? 'class="primario"' : ''}>${t}</button>`).join('')}<button type="button" data-imprimir="${esc(p.id)}">Imprimir comanda</button></div></div>`;
 el('pedLista').innerHTML = (abertos.map(card).join('') || '<p class="vazio">Nenhum pedido em andamento.</p>') + (fechados.length ? '<h3>Encerrados</h3>' + fechados.map(p => `<div class="svc-ped"><h4><span>#${esc(p.numero)}</span><span class="svc-tag">${esc(rotuloCanal(p.canal))}</span><span class="svc-tag">${esc(p.status)}</span><span style="margin-left:auto">${brl(p.total)}</span></h4>${esc(p.cliente.nome)}</div>`).join('') : '');
 for (const b of el('pedLista').querySelectorAll('[data-acao]')) b.onclick = async () => {
  let motivo = ''; if (b.dataset.acao === 'cancelar') { motivo = prompt('Motivo do cancelamento:', 'Estabelecimento sem condições de atender'); if (motivo === null) return; }
  b.disabled = true; try { const r = await svcChamar(`/pedidos/${encodeURIComponent(b.dataset.id)}/acao`, {corpo:{acao:b.dataset.acao, motivo}, tempoMs:20000}); if (!r.ok) aviso(r.erro || 'A plataforma recusou.'); } catch (e) { aviso(e.message); } svcDesenharPedidos(); svcAcordar(); };
 for (const b of el('pedLista').querySelectorAll('[data-imprimir]')) b.onclick = () => svcImprimirComanda(svcPedidos.find(p => p.id === b.dataset.imprimir));
}
function svcImprimirComanda(p) {
 if (!p) return;
 const corpo = `<h2 style="margin:0">${esc(rotuloCanal(p.canal))} #${esc(p.numero)}</h2><p>${esc(p.tipo.toUpperCase())} · ${dataHoraBr(p.criadoEm)}</p><p><b>${esc(p.cliente.nome)}</b> ${esc(p.cliente.fone)}</p>${p.tipo === 'entrega' ? `<p>${esc(p.endereco.texto || [p.endereco.rua, p.endereco.numero, p.endereco.bairro].filter(Boolean).join(', '))} ${esc(p.endereco.complemento)}<br>${esc(p.endereco.referencia)}</p>` : ''}<hr>${p.itens.map(i => `<p><b>${i.qtd}x ${esc(i.nome)}</b>${i.opcoes?.length ? '<br>' + esc(i.opcoes.join(', ')) : ''}${i.obs ? '<br><i>' + esc(i.obs) + '</i>' : ''}</p>`).join('')}<hr><p>Total ${brl(p.total)} · ${p.pagamentos.map(g => esc(g.forma) + (g.online ? ' (pago)' : ' (cobrar)')).join(', ')}</p>${p.obs ? '<p>' + esc(p.obs) + '</p>' : ''}`;
 imprimirHtml(corpo, 'Comanda ' + p.numero, 'body{font:14px monospace;max-width:300px}', 'comanda');
}
async function abrirPedidosOnline() {
 if (!svcLigado()) { aviso('Configure o Serviço 2K para receber pedidos online.'); return abrirServico2k(); }
 await svcDesenharPedidos(); if (!el('dlgPedidos').open) abrirDialogo(el('dlgPedidos'));
}
el('pedFechar').onclick = () => el('dlgPedidos').close();

// ---------- tela: Suporte remoto ----------
document.body.insertAdjacentHTML('beforeend', `<dialog id="dlgSuporte" class="medio"><form method="dialog" novalidate autocomplete="off"><h2>Suporte remoto</h2><div id="supCorpo"></div>
<div class="rodape-dlg"><button type="button" id="supFechar">Fechar <kbd>Esc</kbd></button></div></form></dialog>`);
async function suporteRemoto() {
 const corpo = el('supCorpo'); corpo.innerHTML = '<p class="muted">Preparando o acesso remoto…</p>'; if (!el('dlgSuporte').open) abrirDialogo(el('dlgSuporte'));
 let r = null, falha = '';
 if (svcLigado()) { try { r = await svcChamar('/suporte/preparar', {corpo:{}, tempoMs:30000}); if (!r.ok && !r.id) falha = r.erro || 'Não consegui ler o ID do RustDesk.'; } catch (e) { falha = e.message; } } else falha = 'O Serviço 2K não está configurado nesta máquina.';
 const manual = svcLerJson(SVC_SUP, {id:'', senha:''}), id = r?.id || manual.id, senha = r?.senha || manual.senha;
 const msg = `Suporte K’INFOR — ${config.empresa}\nRustDesk ID: ${id}\nSenha: ${senha}\nEstação: ${svcNomeEstacao()} · versão ${versao}`;
 corpo.innerHTML = id ? `<p>Informe este acesso ao técnico da K’INFOR:</p><div class="svc-id" id="supId">${esc(String(id).replace(/(\d{3})(?=\d)/g, '$1 '))}</div><p style="text-align:center">Senha: <b style="font-size:20px;user-select:all">${esc(senha)}</b></p>${falha ? `<p class="muted">Aviso: ${esc(falha)}</p>` : ''}
  <div class="svc-acoes" style="justify-content:center"><button type="button" id="supCopiar" class="primario">Copiar ID e senha</button><button type="button" id="supEnviar">Enviar ao suporte (WhatsApp)</button><button type="button" id="supAbrir">Abrir o RustDesk</button></div>`
  : `<p class="erro">${esc(falha || 'Não foi possível obter o ID.')}</p><p class="muted">Se o RustDesk já estiver aberto aqui, digite o ID e a senha que aparecem nele e o técnico poderá recebê-los:</p>
  <div class="campos">${svcCampo('supManId', 'ID do RustDesk', manual.id)}${svcCampo('supManSenha', 'Senha', manual.senha)}</div><div class="svc-acoes"><button type="button" id="supManOk" class="primario">Usar estes dados</button></div>`;
 if (el('supCopiar')) { el('supCopiar').onclick = () => copiarTexto(msg, 'ID e senha copiados.'); el('supEnviar').onclick = () => { const w = svcLerJson(chaveIntegracoes, {}).suporte?.whatsapp || config.whatsapp; el('dlgSuporte').close(); abrirEnvio({titulo:'Acesso remoto ao suporte', mensagem:msg, canal:'whatsapp'}); void w; }; el('supAbrir').onclick = async () => { try { const a = await svcChamar('/suporte/abrir', {corpo:{}}); if (!a.ok) aviso(a.erro); } catch (e) { aviso(e.message); } }; }
 if (el('supManOk')) el('supManOk').onclick = () => { try { localStorage.setItem(SVC_SUP, JSON.stringify({id:el('supManId').value.replace(/\s/g, ''), senha:el('supManSenha').value.trim()})); } catch {} suporteRemoto(); };
}
el('supFechar').onclick = () => el('dlgSuporte').close();

// ---------- entradas no sistema ----------
janela('configuracoes/servico-2k', 'Serviço 2K e integrações', 'config', 'configuracoes', () => abrirServico2k());
janela('configuracoes/suporte-remoto', 'Suporte remoto (RustDesk)', 'chave', 'configuracoes', () => suporteRemoto());
janela('vendas/pedidos-online', 'Pedidos online (iFood, 99Food…)', 'veiculo', 'vendas', () => abrirPedidosOnline());
for (const [k, c] of [['configuracoes', ['configuracoes/servico-2k', 'configuracoes/suporte-remoto']], ['vendas', ['vendas/pedidos-online']]]) for (const x of c) if (rotas[k] && !rotas[k].itens?.includes(x)) rotas[k].itens?.push(x);
if (typeof FUNCOES_PDV !== 'undefined') for (const f of [[201, 'PEDIDOS ONLINE', () => abrirPedidosOnline()], [202, 'SUPORTE REMOTO (RUSTDESK)', () => suporteRemoto()], [203, 'SERVIÇO 2K / REDE', () => abrirServico2k()]]) if (!FUNCOES_PDV.some(x => x[0] === f[0])) FUNCOES_PDV.push(f);
svcBadge(); svcTimer = setTimeout(svcCiclo, 1200);
