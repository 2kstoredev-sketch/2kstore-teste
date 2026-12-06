// 2KPDV: tela de bloqueio (proteção de tela), sangria com comprovante e limite (avisar ou bloquear), retorno de troco,
// fundo de caixa (obrigatório ou não, soma ou não no saldo) e o relatório de sangrias da retaguarda.

// ---------- tela de bloqueio ----------
const bloqueioCfg = () => { const c = cfgLer('pdv'); return {ativo:c.bloqueio !== false, min:Math.max(0, Number(c.bloqueioMin) || 0), msgs:String(c.bloqueioMsg || '').split('\n').map(x => x.trim()).filter(Boolean), gerente:c.bloqueioGerente !== false}; };
let ultimaAtividadePdv = Date.now(), slideBloqueio = 0;
const MSGS_BLOQUEIO_PADRAO = ['Obrigado pela preferência!', 'Pague com Pix, cartão ou dinheiro.', 'Peça a sua nota fiscal.'];
function slidesBloqueio() {
 const c = bloqueioCfg(), l = DOC.loja() || {}, s = c.msgs.length ? [...c.msgs] : [...MSGS_BLOQUEIO_PADRAO];
 // Ofertas: produtos com preço promocional vigente (quando houver)
 for (const p of todosProdutos().filter(p => p.ativo && p.precoPromocional > 0 && p.precoPromocional < p.precoVarejo).slice(0, 6)) s.push(`OFERTA: ${p.descricao} de ${brl(p.precoVarejo)} por ${brl(p.precoPromocional)}`);
 if (l.instagram) s.push(`Siga a gente no Instagram: ${l.instagram}`);
 return s;
}
function operadorDoCaixaPdv() {
 const u = tabela('usuarios'), c = pdv.caixa;
 return (c?.operadorId && u.porId(c.operadorId)) || u.todos().find(x => c?.operador && (norm(x.nome) === norm(c.operador) || norm(x.usuario) === norm(c.operador))) || sessaoAtual();
}
function bloquearPdv(auto = false) {
 if (!pdv.aberto || pdv.bloqueado) return;
 if (!bloqueioCfg().ativo) { msgPdv('A tela de bloqueio está desligada (Configurações do PDV › Bloqueio e sangria).', true); return; }
 pdv.bloqueado = true;
 const l = DOC.loja() || {}, op = operadorDoCaixaPdv(), ov = document.createElement('div');
 ov.id = 'pdvBloqueio'; ov.className = 'pdv-bloqueio'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Caixa bloqueado');
 ov.innerHTML = `<div class="bq-topo">${l.logo ? `<img src="${esc(l.logo)}" alt="">` : ''}<b>${esc(l.fantasia || l.nome || l.razao || 'Caixa')}</b></div>
  <div class="bq-hora" id="bqHora"></div><div class="bq-data" id="bqData"></div>
  <div class="bq-slide" id="bqSlide" aria-live="polite"></div>
  <div class="bq-aviso">🔒 CAIXA ${esc(caixaNumero())} BLOQUEADO${auto ? ' (sem uso por alguns minutos)' : ''}<br><small>O operador ${esc(op?.nome || pdv.caixa?.operador || '')} saiu do caixa. Ninguém pode mexer até ele voltar.</small></div>
  <form class="bq-form" id="bqForm" hidden autocomplete="off"><label>Senha de ${esc(op?.nome || 'operador')}<input type="password" id="bqSenha" autocomplete="off"></label><button type="submit" class="botao primario">Desbloquear</button>${bloqueioCfg().gerente ? '<button type="button" class="botao" id="bqGer">Gerente</button>' : ''}<button type="button" class="botao" id="bqVolta">Voltar</button><p class="erro" id="bqErro"></p></form>
  <div class="bq-dica" id="bqDica">Para desbloquear, aperte <kbd>ENTER</kbd> ou toque na tela e digite a senha do operador.</div>
  <div class="bq-rodape">${assinaturaKinfor('', true)}</div>`;
 document.body.appendChild(ov);
 const slides = slidesBloqueio(), form = ov.querySelector('#bqForm'), dica = ov.querySelector('#bqDica'), senha = ov.querySelector('#bqSenha'), erro = ov.querySelector('#bqErro');
 const tic = () => { const d = new Date(); ov.querySelector('#bqHora').textContent = d.toLocaleTimeString('pt-BR', {hour:'2-digit', minute:'2-digit'}); ov.querySelector('#bqData').textContent = d.toLocaleDateString('pt-BR', {weekday:'long', day:'numeric', month:'long'}); };
 const passa = () => { const s = ov.querySelector('#bqSlide'); s.textContent = slides[slideBloqueio++ % slides.length]; s.classList.remove('entra'); void s.offsetWidth; s.classList.add('entra'); };
 tic(); passa(); pdv.bqTimer = setInterval(tic, 15000); pdv.bqSlide = setInterval(passa, 6000);
 const pedir = () => { form.hidden = false; dica.hidden = true; erro.textContent = ''; senha.value = ''; senha.focus(); };
 const voltar = () => { form.hidden = true; dica.hidden = false; ov.focus(); };
 ov.tabIndex = -1; ov.focus();
 ov.addEventListener('keydown', e => { e.stopPropagation(); if (form.hidden && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); pedir(); } else if (e.key === 'Escape') { e.preventDefault(); voltar(); } }, true);
 ov.addEventListener('click', e => { if (form.hidden) pedir(); });
 ov.querySelector('#bqVolta').onclick = e => { e.stopPropagation(); voltar(); };
 form.onsubmit = e => { e.preventDefault(); seguro('desbloquear', async () => {
  const u = operadorDoCaixaPdv(), s = senha.value;
  // Destrava com a senha do próprio operador — ou com a senha do dia, que é o acesso do suporte K'infor.
  const ok = !!u && !!s && ((u.hash && await conferirSenha(u, s)) || await senhaDoDia(s).catch(() => false));
  if (!ok) { erro.textContent = 'Senha incorreta.'; senha.value = ''; senha.focus(); auditar('caixa', 'Senha errada no desbloqueio do caixa', `Caixa ${caixaNumero()}`, {gravidade:'media'}); return; }
  desbloquearPdv(u.nome);
 }); };
 const ger = ov.querySelector('#bqGer'); if (ger) ger.onclick = e => { e.stopPropagation(); seguro('desbloquear', async () => { ov.hidden = true; const a = await liberar('pdv', 'Desbloquear o caixa', `Caixa ${caixaNumero()}`); ov.hidden = false; if (a) desbloquearPdv(a, true); else pedir(); }); };
 auditar('caixa', auto ? 'Caixa bloqueado sozinho (sem uso)' : 'Caixa bloqueado', `Caixa ${caixaNumero()}`, {gravidade:'baixa'});
}
function desbloquearPdv(quem, gerente = false) {
 clearInterval(pdv.bqTimer); clearInterval(pdv.bqSlide); document.getElementById('pdvBloqueio')?.remove(); pdv.bloqueado = false; ultimaAtividadePdv = Date.now();
 auditar('caixa', gerente ? 'Caixa desbloqueado pelo gerente' : 'Caixa desbloqueado', `Caixa ${caixaNumero()} · ${quem}`, {gravidade:gerente ? 'media' : 'baixa'});
 msgPdv('Caixa desbloqueado.'); el('pdvCodigo')?.focus();
}
for (const ev of ['keydown', 'pointerdown', 'pointermove', 'wheel']) document.addEventListener(ev, () => { if (!pdv.bloqueado) ultimaAtividadePdv = Date.now(); }, {capture:true, passive:true});
setInterval(() => { const c = bloqueioCfg(); if (c.ativo && c.min > 0 && pdv.aberto && !pdv.bloqueado && !document.querySelector('dialog[open]') && Date.now() - ultimaAtividadePdv > c.min * 60000) bloquearPdv(true); }, 10000);
document.head.insertAdjacentHTML('beforeend', `<style>
.pdv-bloqueio{position:fixed;inset:0;z-index:99990;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;color:#fff;text-align:center;outline:none;cursor:pointer;
 background:radial-gradient(circle at 20% 20%,#5b2a9b 0,transparent 45%),radial-gradient(circle at 80% 80%,#0d6e6e 0,transparent 45%),#1b0b2e;animation:bqFundo 18s ease-in-out infinite alternate}
@keyframes bqFundo{to{background-position:30px 20px,-30px -20px,0 0;filter:hue-rotate(25deg)}}
.pdv-bloqueio .bq-topo{display:flex;align-items:center;gap:12px;font-size:28px;letter-spacing:.04em}.pdv-bloqueio .bq-topo img{max-height:70px;max-width:180px;object-fit:contain}
.pdv-bloqueio .bq-hora{font:800 110px/1 system-ui,sans-serif;letter-spacing:.02em}.pdv-bloqueio .bq-data{font-size:20px;opacity:.8;text-transform:capitalize}
.pdv-bloqueio .bq-slide{min-height:70px;max-width:80vw;font-size:30px;font-weight:700;color:#ffd84d;margin:14px 0}.pdv-bloqueio .bq-slide.entra{animation:bqEntra .8s ease}
@keyframes bqEntra{from{opacity:0;transform:translateY(16px)}}
.pdv-bloqueio .bq-aviso{background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.25);border-radius:14px;padding:12px 22px;font-size:22px;font-weight:800}.pdv-bloqueio .bq-aviso small{font-weight:400;font-size:15px;opacity:.85}
.pdv-bloqueio .bq-dica{font-size:17px;opacity:.9}.pdv-bloqueio kbd{background:#fff;color:#1b0b2e;border-radius:5px;padding:1px 8px;font-weight:800}
.pdv-bloqueio .bq-form{display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap;justify-content:center;background:rgba(0,0,0,.35);padding:14px 18px;border-radius:14px;cursor:default}.pdv-bloqueio .bq-form label{display:flex;flex-direction:column;text-align:left;font-size:14px}
.pdv-bloqueio .bq-form input{font-size:22px;padding:6px 10px;width:220px}.pdv-bloqueio .bq-form .erro{width:100%;color:#ff9c9c;margin:0}
.pdv-bloqueio .bq-rodape{position:absolute;bottom:10px;opacity:.7;font-size:11px}
@media (prefers-reduced-motion:reduce){.pdv-bloqueio,.pdv-bloqueio .bq-slide.entra{animation:none}}</style>`);

// ---------- dinheiro na gaveta e limite de sangria ----------
// Gaveta física: fundo + vendas em dinheiro + reforços − sangrias − devoluções em dinheiro (o fundo está na gaveta mesmo quando não soma no saldo).
function gavetaPdv(c = pdv.caixa) {
 if (!c) return 0; const din = formaDinheiroPdv(), calc = formasDoCaixaPdv(c).find(f => f.forma === din)?.calculado ?? 0;
 return calc + (c.fundoSoma === false ? (c.abertura || 0) : 0);
}
const sangriaCfg = () => { const c = cfgLer('pdv'); return {ver:c.sangriaVerSaldo !== false, limite:Math.round((Number(c.sangriaLimite) || 0) * 100), acao:c.sangriaAcao || 'avisar', vias:Number(c.sangriaVias) || 1, motivos:String(c.sangriaMotivos || 'Guardar no cofre, Depósito no banco, Pagamento a fornecedor, Compra para a loja, Troco para outro caixa').split(',').map(x => x.trim()).filter(Boolean)}; };
// Bloqueio: não deixa começar venda nova enquanto a gaveta estiver no limite (chamado ao lançar o primeiro item).
function conferirLimiteSangriaPdv() {
 const s = sangriaCfg(); if (!(s.limite > 0) || s.acao !== 'bloquear' || !pdv.caixa || ativosPdv().length) return;
 const g = gavetaPdv(); if (g >= s.limite) throw new ErroOperacao(`O dinheiro do caixa chegou a ${s.ver ? brl(g) : 'o limite'} (limite ${brl(s.limite)}). Faça a sangria antes de continuar vendendo.`, 'F12 › 14 · Sangria (ou tecla S).');
}
// Depois de cada venda: avisa uma vez por faixa atingida (R$ 1.000, R$ 2.000...) e manda o aviso ao dono pela auditoria.
async function avisoLimiteSangriaPdv() {
 const s = sangriaCfg(), c = pdv.caixa; if (!(s.limite > 0) || !c) return;
 const g = gavetaPdv(c), faixa = Math.floor(g / s.limite); if (faixa < 1 || faixa <= (c.avisoSangria || 0)) return;
 pdv.caixa = tabela('caixas').salvar({id:c.id, avisoSangria:faixa});
 auditar('caixa', 'Limite de sangria atingido', `Caixa ${c.caixa}: ${brl(g)} em dinheiro (limite ${brl(s.limite)})`, {gravidade:'alta'});
 await alertaPdv('Hora da sangria', `O dinheiro do caixa ${s.ver ? `chegou a ${brl(g)}` : 'chegou ao limite'} (limite ${brl(s.limite)}).\n${s.acao === 'bloquear' ? 'A próxima venda só começa depois da sangria.' : 'Faça a sangria assim que puder.'}\n\nF12 › 14 · Sangria`);
}

// ---------- sangria e retorno de troco ----------
async function sangriaNovaPdv() {
 if (!pdv.caixa) { msgPdv('Abra o caixa primeiro.', true); return; }
 const s = sangriaCfg(), g = gavetaPdv();
 const v = await janelaPdv({titulo:'Sangria', ok:'Confirmar', aviso:s.ver ? `Dinheiro no caixa agora: ${brl(g)}${s.limite > 0 ? ` · limite ${brl(s.limite)}` : ''}` : 'Retirada de dinheiro do caixa.',
  corpo:`<label>Motivo<input name="m" list="sgMot" maxlength="80" autocomplete="off" autofocus><datalist id="sgMot">${s.motivos.map(m => `<option value="${esc(m)}">`).join('')}</datalist></label>
   <div style="text-align:center"><div class="mudo">Valor retirado</div><input name="v" inputmode="decimal" style="text-align:center;font-size:30px;font-weight:800;width:60%" placeholder="R$ 0,00" autocomplete="off"></div>
   ${s.ver && g > 0 ? `<div class="linha" style="justify-content:center"><button type="button" class="botao" id="sgTudo">Deixar só o fundo (${brl(Math.max(0, g - (pdv.caixa.abertura || 0)))})</button></div>` : ''}`,
  aoAbrir:d => { const b = d.querySelector('#sgTudo'); if (b) b.onclick = () => { d.querySelector('[name=v]').value = reais(Math.max(0, g - (pdv.caixa.abertura || 0))); }; },
  validar(x) { if (!String(x.m || '').trim()) return 'Informe o motivo (para que é a sangria).'; const n = centavos(x.v); if (!(n > 0)) return 'Informe o valor.'; return n > g ? (s.ver ? `Há só ${brl(g)} em dinheiro neste caixa.` : 'O valor é maior que o dinheiro do caixa.') : ''; }});
 if (!v) return;
 const n = centavos(v.v), aut = await liberar('pdv', 'Fazer sangria', brl(n)); if (!aut) return;
 const mov = tabela('caixaMov').salvar({caixaId:pdv.caixa.id, data:new Date().toISOString(), tipo:'sangria', forma:formaDinheiroPdv(), valor:n, motivo:v.m.trim(), usuario:nomeUsuario(), autorizadoPor:aut, caixa:pdv.caixa.caixa});
 pdv.caixa = recalcularCaixaPdv(pdv.caixa); if (gavetaPdv() < s.limite) pdv.caixa = tabela('caixas').salvar({id:pdv.caixa.id, avisoSangria:Math.floor(gavetaPdv() / (s.limite || 1))});
 auditar('caixa', 'Sangria', `Caixa ${pdv.caixa.caixa}: ${brl(n)} · ${mov.motivo}`, {tabela:'caixaMov', registro:mov.id, autorizadoPor:aut, gravidade:'media'});
 await imprimirComprovantePdv(comprovanteMovHtml(mov), 'Sangria', s.vias);
 msgPdv(`Sangria de ${brl(n)} registrada.`);
}
async function retornoTrocoPdv() {
 if (!pdv.caixa) { msgPdv('Abra o caixa primeiro.', true); return; }
 const movs = movsCaixaPdv(pdv.caixa), volta = sg => somar(movs.filter(m => m.retornoDe === sg.id), m => m.valor);
 const l = movs.filter(m => m.tipo === 'sangria' && volta(m) < m.valor).reverse();
 if (!l.length) { msgPdv('Não há sangria deste caixa para devolver troco.', true); return; }
 const v = await janelaPdv({titulo:'Retorno de troco da sangria', ok:'Confirmar', aviso:'O troco que sobrou da compra volta para o caixa como reforço, ligado à sangria.',
  corpo:`<label>Sangria<select name="s">${l.map(m => `<option value="${esc(m.id)}">${horaMov(m)} · ${esc(m.motivo || '')} · ${brl(m.valor)}${volta(m) ? ` (já voltou ${brl(volta(m))})` : ''}</option>`).join('')}</select></label><label>Valor que voltou<input name="v" inputmode="decimal" autocomplete="off" autofocus></label><label>Observação<input name="m" maxlength="80" autocomplete="off" placeholder="Ex.: troco da compra de material de limpeza"></label>`,
  validar:x => { const sg = l.find(m => m.id === x.s), n = centavos(x.v); return !(n > 0) ? 'Informe o valor.' : n > sg.valor - volta(sg) ? `O retorno passa do valor da sangria (máximo ${brl(sg.valor - volta(sg))}).` : ''; }});
 if (!v) return;
 const sg = l.find(m => m.id === v.s), n = centavos(v.v), aut = await liberar('pdv', 'Retorno de troco', brl(n)); if (!aut) return;
 const mov = tabela('caixaMov').salvar({caixaId:pdv.caixa.id, data:new Date().toISOString(), tipo:'reforco', subtipo:'retorno', retornoDe:sg.id, forma:formaDinheiroPdv(), valor:n, motivo:`Retorno de troco da sangria das ${horaMov(sg)} (${sg.motivo || ''})${v.m.trim() ? ' · ' + v.m.trim() : ''}`, usuario:nomeUsuario(), autorizadoPor:aut, caixa:pdv.caixa.caixa});
 pdv.caixa = recalcularCaixaPdv(pdv.caixa);
 auditar('caixa', 'Retorno de troco da sangria', `Caixa ${pdv.caixa.caixa}: ${brl(n)} de ${brl(sg.valor)}`, {tabela:'caixaMov', registro:mov.id, autorizadoPor:aut});
 await imprimirComprovantePdv(comprovanteMovHtml(mov), 'Retorno de troco', sangriaCfg().vias);
 msgPdv(`Retorno de ${brl(n)} registrado.`);
}
function comprovanteMovHtml(m) {
 const t = m.tipo === 'sangria' ? 'SANGRIA' : m.subtipo === 'retorno' ? 'RETORNO DE TROCO' : 'REFORÇO DE CAIXA';
 return comprovanteHtml({titulo:t, subtitulo:`Caixa ${m.caixa || caixaNumero()} · ${dataHoraBr(m.data)}`,
  corpo:`${linCp('<b>VALOR</b>', `<b>${brl(m.valor)}</b>`, 'total')}<div>(${esc(CALC.extenso(m.valor))})</div>${linCp('Forma', esc(m.forma))}<div>Motivo: ${esc(m.motivo || '')}</div>${m.autorizadoPor && m.autorizadoPor !== m.usuario ? `<div>Autorizado por: ${esc(m.autorizadoPor)}</div>` : ''}`,
  rodape:`<br><br><div class="c">______________________________<br>${esc(m.usuario || '')} (operador)</div><br><br><div class="c">______________________________<br>${m.tipo === 'sangria' ? 'Quem recebeu o dinheiro' : 'Quem entregou o dinheiro'}</div>`});
}
if (typeof FUNCOES_PDV !== 'undefined') FUNCOES_PDV.push([63, 'BLOQUEAR CAIXA (PROTEÇÃO DE TELA)', () => bloquearPdv()], [64, 'RETORNO DE TROCO (SANGRIA)', () => retornoTrocoPdv()]);

// ---------- retaguarda: relatório de sangrias ----------
function telaSangrias() {
 const q = id => el(id)?.value, de = q('sgDe') || CALC.diaLocal(new Date(Date.now() - 7 * 864e5).toISOString()), ate = q('sgAte') || hoje(), cx = q('sgCx') || '', op = q('sgOp') || '', tp = q('sgTp') || '';
 const todos = tabela('caixaMov').todos().filter(m => ['sangria', 'reforco'].includes(m.tipo)), caixas = tabela('caixas');
 const cxDe = m => m.caixa || caixas.porId(m.caixaId)?.caixa || '', l = todos.filter(m => CALC.diaLocal(m.data) >= de && CALC.diaLocal(m.data) <= ate && (!cx || String(cxDe(m)) === cx) && (!op || m.usuario === op) && (!tp || (tp === 'retorno' ? m.subtipo === 'retorno' : m.tipo === tp && m.subtipo !== 'retorno'))).sort((a, b) => b.data.localeCompare(a.data));
 const rot = m => m.tipo === 'sangria' ? 'Sangria' : m.subtipo === 'retorno' ? 'Retorno de troco' : 'Reforço';
 const sg = l.filter(m => m.tipo === 'sangria'), rt = l.filter(m => m.subtipo === 'retorno'), porMotivo = {};
 for (const m of sg) { const k = m.motivo || '(sem motivo)'; (porMotivo[k] ??= {q:0, t:0}); porMotivo[k].q++; porMotivo[k].t += m.valor; }
 const opcs = (arr, sel) => [...new Set(arr)].filter(Boolean).sort().map(x => `<option ${String(x) === sel ? 'selected' : ''}>${esc(x)}</option>`).join('');
 const rel = () => ({titulo:'Relatório de sangrias', arquivo:'sangrias', subtitulo:`${dataBr(de)} a ${dataBr(ate)}${cx ? ' · caixa ' + cx : ''}${op ? ' · ' + op : ''}`, colunas:[{t:'Data'}, {t:'Caixa'}, {t:'Tipo'}, {t:'Operador'}, {t:'Autorizou'}, {t:'Motivo'}, {t:'Valor', tipo:'moeda'}],
  linhas:l.map(m => [dataHoraBr(m.data), cxDe(m), rot(m), m.usuario || '', m.autorizadoPor || '', m.motivo || '', m.valor]),
  resumo:[['Sangrias', `${sg.length} · ${brl(somar(sg, m => m.valor))}`], ['Retornos de troco', `${rt.length} · ${brl(somar(rt, m => m.valor))}`], ['Sangria líquida', brl(somar(sg, m => m.valor) - somar(rt, m => m.valor))]],
  graficos:Object.keys(porMotivo).length ? [{tipo:'pizza', titulo:'Sangrias por motivo', rotulos:Object.keys(porMotivo), valores:Object.values(porMotivo).map(x => x.t), moeda:true}] : []});
 tela.innerHTML = cabecalho(ic.financeiro || ic.vendas, [['Vendas', '#vendas'], ['Sangrias']]) + `
 <p class="muted">Sangrias, reforços e retornos de troco feitos nos caixas, com quem fez, quem autorizou e o motivo.</p>
 <div class="bloco"><div class="campos"><label>De<input type="date" id="sgDe" value="${de}"></label><label>Até<input type="date" id="sgAte" value="${ate}"></label>
  <label>Caixa<select id="sgCx"><option value="">Todos</option>${opcs(todos.map(cxDe), cx)}</select></label><label>Operador<select id="sgOp"><option value="">Todos</option>${opcs(todos.map(m => m.usuario), op)}</select></label>
  <label>Tipo<select id="sgTp"><option value="">Todos</option>${[['sangria', 'Sangria'], ['retorno', 'Retorno de troco'], ['reforco', 'Reforço']].map(([k, t]) => `<option value="${k}" ${tp === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>
  <div class="acoes"><button class="botao" id="sgPdf" type="button">PDF</button> <button class="botao" id="sgXlsx" type="button">Planilha</button></div></div>
 <div class="bloco"><h3>Totais</h3><div class="tabela-area"><table><tbody><tr><td>Sangrias</td><td class="num">${sg.length}</td><td class="num">${brl(somar(sg, m => m.valor))}</td></tr><tr><td>Retornos de troco</td><td class="num">${rt.length}</td><td class="num">${brl(somar(rt, m => m.valor))}</td></tr><tr><td><b>Sangria líquida</b></td><td></td><td class="num"><b>${brl(somar(sg, m => m.valor) - somar(rt, m => m.valor))}</b></td></tr>
  ${Object.entries(porMotivo).map(([k, x]) => `<tr><td>&nbsp;&nbsp;${esc(k)}</td><td class="num">${x.q}</td><td class="num">${brl(x.t)}</td></tr>`).join('')}</tbody></table></div></div>
 <div class="bloco"><h3>Movimentos (${l.length})</h3>${l.length ? `<div class="tabela-area"><table><thead><tr><th>Data</th><th>Caixa</th><th>Tipo</th><th>Operador</th><th>Autorizou</th><th>Motivo</th><th class="num">Valor</th><th></th></tr></thead><tbody>${l.map(m => `<tr><td>${dataHoraBr(m.data)}</td><td>${esc(cxDe(m))}</td><td>${rot(m)}</td><td>${esc(m.usuario || '')}</td><td>${esc(m.autorizadoPor || '')}</td><td>${esc(m.motivo || '')}</td><td class="num">${brl(m.valor)}</td><td><button class="botao" type="button" data-cp="${esc(m.id)}">Comprovante</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Nada no período.</p>'}</div>`;
 for (const id of ['sgDe', 'sgAte', 'sgCx', 'sgOp', 'sgTp']) el(id).onchange = () => telaSangrias();
 el('sgPdf').onclick = () => window.open(URL.createObjectURL(relatorioPdf(rel())));
 el('sgXlsx').onclick = () => baixarBlob(relatorioXlsx(rel()), 'sangrias.xlsx');
 for (const b of tela.querySelectorAll('[data-cp]')) b.onclick = () => { const m = tabela('caixaMov').porId(b.dataset.cp); imprimirComprovantePdv(comprovanteMovHtml(m), 'Comprovante'); };
}
rota('vendas/sangrias', {nome:'Sangrias', icone:'financeiro', tipo:'custom', pai:'vendas', tela:telaSangrias});
