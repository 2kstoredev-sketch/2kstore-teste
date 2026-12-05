'use strict';
// Assistente K'Zinho — ajudante animado e falante da K'INFOR (padrão da casa).
// Piloto: tela de login da 2kStore (retaguarda). O K'Zinho aparece com um
// convite ("Toque aqui que eu te ajudo!"), dá dicas contextuais num balão,
// fala (speechSynthesis, pt-BR) só depois da primeira interação, faz emotes
// expressivos — estilo "winks" do MSN, modernos: transformações CSS/JS sobre
// o mascote oficial, sem vídeo embutido — e oferece "Chamar o suporte", que
// tenta a dica correspondente antes de abrir o WhatsApp da K'INFOR com a
// mensagem já preenchida (sistema/versão, tela, usuário/código — nunca a senha).
// Se o convite for ignorado, ele fica quieto no canto, sem insistir.
// No erro de login, além de copiar/enviar o texto, oferece GERAR UM PRINT
// do erro: imagem montada na hora (canvas, neste aparelho), com prévia
// antes de baixar — nunca enviada automaticamente. Todo pacote de erro
// passa por kzLimpar(), que apaga padrões sensíveis (senha, CPF, CNPJ,
// cartão, token, e-mail); a senha digitada NUNCA é lida.
// Desempenho: animações só com transform/opacity; com a aba oculta tudo
// pausa (timers parados + CSS em pause); desligar a AJUDA para o
// assistente por completo (sem timers nem observadores rodando).
// MINIMIZAR (botão próprio): ele encolhe para um selo discreto ("ajuda
// aqui"), para animação/voz/timers, mas CONTINUA visível — um toque nele
// ou no selo restaura tudo. É pausa visível e reversível, diferente de
// desativar a ajuda (que some com ele). O estado minimizado PERSISTE no
// aparelho ('2kstore.kzinho.minimizado'), junto dos três controles.
// Três controles independentes, salvos neste aparelho:
//   ajuda    -> localStorage '2kstore.kzinho.ajuda'    (desligada: ele some)
//   voz      -> localStorage '2kstore.kzinho.voz'      (desligada: só o balão)
//   animação -> localStorage '2kstore.kzinho.animacao' (desligada: ele fica parado)
// A animação do assistente também respeita o ajuste global do sistema
// (data-animacoes="off") e o "prefers-reduced-motion" na primeira vez.

const kzChaves = {ajuda:'2kstore.kzinho.ajuda', voz:'2kstore.kzinho.voz', animacao:'2kstore.kzinho.animacao', minimizado:'2kstore.kzinho.minimizado'};
const kzLerPref = (chave, padrao) => { try { return localStorage.getItem(chave) || padrao; } catch { return padrao; } };
const kzGravarPref = (chave, valor) => { try { localStorage.setItem(chave, valor); } catch {} };
const kzAnimPadrao = () => (document.documentElement.dataset.animacoes === 'off' || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) ? 'off' : 'on';
const kzPrefs = {
 ajuda: kzLerPref(kzChaves.ajuda, 'on'),
 voz: kzLerPref(kzChaves.voz, 'on'),
 animacao: kzLerPref(kzChaves.animacao, null) || kzAnimPadrao()
};
const kzAnimLigada = () => kzPrefs.animacao === 'on' && document.documentElement.dataset.animacoes !== 'off';

const kzDicas = [
 {t:'Oi! Eu sou o K’Zinho, seu ajudante! Toque em mim que eu te mostro os caminhos.', emote:'aceno'},
 {t:'O código 0 é o administrador — usuário master.', emote:'apontar', alvo:'#lCodigo'},
 {t:'O usuário 0 entra com a senha do dia. Se ele tiver uma senha própria, ela também vale!', emote:'apontar', alvo:'#lSenha'},
 {t:'O gerente (código 1) nasce sem senha: quem define é o administrador, em Configurações › Usuários.', emote:'pensar'},
 {t:'Digitou o código, eu já preencho o usuário para você. E vale o contrário também!', emote:'rir'},
 {t:'Errou a senha algumas vezes? O sistema faz uma pausinha de 1 minuto. Respira fundo e tenta de novo.', emote:'pensar'},
 {t:'Travou em alguma coisa? Toque em “Chamar o suporte” aqui embaixo que eu já levo a mensagem prontinha para a K’Infor.', emote:'comemorar'}
];
const kzProblemas = [
 {id:'entrar', rotulo:'Não consigo entrar', dica:'Confere comigo: o código 0 é o master, o usuário 0 entra com a senha do dia — e veja se o Caps Lock está ligado, porque a senha diferencia maiúsculas de minúsculas!'},
 {id:'senha', rotulo:'Esqueci a senha', dica:'Quem redefine a senha é o administrador (usuário 0): ele entra com a senha do dia e ajusta a sua em Configurações › Usuários.'},
 {id:'travando', rotulo:'Sistema travando', dica:'Fecha e abre a 2kStore de novo. Se o computador estiver lento, desligue a animação de abertura e a minha animação aqui embaixo, que já ajuda.'},
 {id:'outro', rotulo:'Outro problema', dica:''}
];

let kzIdx = 0, kzModo = 'convite', kzRodando = false, kzInteragiu = false;
let kzTimerDica = null, kzTimerEmote = null, kzTimerBalao = null, kzTimerEmoteCls = null, kzDestaqueEl = null, kzTimerErro = null;
let kzUltimoErro = '', kzProblemaAtual = '';
let kzObsErro = null, kzErroAlvo = null, kzErroUltimoTexto = '';
let kzMinimizado = kzLerPref(kzChaves.minimizado, 'off') === 'on';

const kzEl = id => document.getElementById(id);

// ---------- voz ----------
function kzVozBR() {
 if (!('speechSynthesis' in window)) return null;
 let vs = [];
 try { vs = speechSynthesis.getVoices() || []; } catch { return null; }
 return vs.find(v => /pt[-_]BR/i.test(v.lang)) || vs.find(v => /^pt/i.test(v.lang)) || null;
}
function kzPararFala() { if ('speechSynthesis' in window) { try { speechSynthesis.cancel(); } catch {} } }
function kzFalar(texto) {
 if (kzPrefs.voz !== 'on' || kzPrefs.ajuda !== 'on' || !kzInteragiu || !('speechSynthesis' in window)) return;
 try {
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(texto);
  u.lang = 'pt-BR';
  const v = kzVozBR(); if (v) u.voice = v;
  u.rate = 1.03;
  speechSynthesis.speak(u);
 } catch {}
}
// A voz só destrava depois da primeira interação (regra dos navegadores).
['pointerdown', 'keydown'].forEach(ev => document.addEventListener(ev, () => { kzInteragiu = true; }, {once:true, capture:true}));

// ---------- emotes ----------
const kzMapa = {pulo:'kz-pulo', giro:'kz-giro', aceno:'kz-aceno', rir:'kz-rir', pensar:'kz-pensar', apontar:'kz-apontar', convite:'kz-convite', comemorar:'kz-pulo'};
const kzDur = {'kz-pulo':1000, 'kz-giro':1000, 'kz-aceno':900, 'kz-rir':1100, 'kz-pensar':1700, 'kz-apontar':1100, 'kz-convite':0};
function kzLimparEmote() {
 const bot = kzEl('kzBot');
 if (bot) for (const c of Object.values(kzMapa)) bot.classList.remove(c);
 clearTimeout(kzTimerEmoteCls);
}
function kzEmote(nome) {
 const bot = kzEl('kzBot');
 if (!bot || kzPrefs.ajuda !== 'on' || kzMinimizado) return;
 if (!kzAnimLigada() && nome !== 'convite') return;
 const cls = kzMapa[nome]; if (!cls) return;
 kzLimparEmote();
 void bot.offsetWidth;
 bot.classList.add(cls);
 if (nome === 'comemorar') kzParticulas();
 const d = kzDur[cls];
 if (d) kzTimerEmoteCls = setTimeout(() => bot.classList.remove(cls), d);
}
function kzParticulas() {
 const camada = document.querySelector('#kzinho .kz-particulas');
 if (!camada || !kzAnimLigada()) return;
 const simbolos = ['♥', '★', '✦'], cores = ['#ff3ea5', '#ffd200', '#1fcf7a', '#b13cff'];
 for (let i = 0; i < 7; i++) {
  const s = document.createElement('i');
  s.textContent = simbolos[i % simbolos.length];
  s.style.setProperty('--dx', `${Math.round(Math.random() * 90 - 45)}px`);
  s.style.left = `${18 + Math.random() * 64}%`;
  s.style.color = cores[i % cores.length];
  s.style.fontSize = `${13 + Math.round(Math.random() * 10)}px`;
  camada.appendChild(s);
  setTimeout(() => s.remove(), 1250);
 }
}

// ---------- balão e dicas ----------
function kzMostrarBalao(html, manter = false) {
 const balao = kzEl('kzBalao');
 if (!balao || kzPrefs.ajuda !== 'on' || kzMinimizado) return;
 balao.innerHTML = html;
 balao.hidden = false;
 clearTimeout(kzTimerBalao);
 if (!manter) kzTimerBalao = setTimeout(() => { balao.hidden = true; }, 9000);
}
function kzDestaque(seletor) {
 if (kzDestaqueEl) { kzDestaqueEl.classList.remove('kz-destaque'); kzDestaqueEl = null; }
 if (!seletor) return;
 const alvo = document.querySelector(seletor);
 if (alvo) {
  alvo.classList.add('kz-destaque');
  kzDestaqueEl = alvo;
  setTimeout(() => { alvo.classList.remove('kz-destaque'); if (kzDestaqueEl === alvo) kzDestaqueEl = null; }, 3600);
 }
}
function kzMostrarDica(i, falar = false) {
 const d = kzDicas[i % kzDicas.length];
 kzModo = 'dicas';
 kzMostrarBalao(d.t);
 if (d.emote) kzEmote(d.emote);
 kzDestaque(d.alvo);
 if (falar) kzFalar(d.t);
}
function kzProxima(falar = false) { kzIdx = (kzIdx + 1) % kzDicas.length; kzMostrarDica(kzIdx, falar); }
/* Convite inicial: chamativo, mas sem insistir — ignorado, ele fica quieto. */
function kzConvite() {
 if (kzPrefs.ajuda !== 'on' || !kzEl('kzBalao') || kzMinimizado) return;
 kzModo = 'convite';
 kzMostrarBalao('Toque aqui que eu te ajudo!', true);
 kzEmote('convite');
 clearTimeout(kzTimerBalao);
 kzTimerBalao = setTimeout(() => { if (kzModo === 'convite') { const b = kzEl('kzBalao'); if (b) b.hidden = true; kzLimparEmote(); } }, 14000);
}
function kzComecar() {
 if (kzRodando) return;
 kzRodando = true;
 kzInteragiu = true;
 kzLimparEmote();
 kzMostrarDica(0, true);
}

// ---------- Chamar o suporte ----------
/* Segurança do pacote de erro/print: apaga padrões sensíveis de qualquer
   texto antes de montar (a senha digitada nunca é lida nem incluída). */
function kzLimpar(txt) {
 if (!txt) return '';
 return String(txt)
  .replace(/(senha|password|passwd|pwd)(\s*[:=]\s*)\S+/gi, '$1$2•••')
  .replace(/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, 'CPF •••')
  .replace(/\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/g, 'CNPJ •••')
  .replace(/\b\d{13,19}\b/g, '••••')
  .replace(/(token|chave de acesso|api[-_ ]?key)(\s*[:=]\s*)\S+/gi, '$1$2•••')
  .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, 'e-mail •••');
}
function kzContexto(problema, erro) {
 const cod = (kzEl('lCodigo')?.value || '').trim(), usu = (kzEl('lUsuario')?.value || '').trim();
 const quem = [cod && `código ${cod}`, usu].filter(Boolean).join(' / ') || '(não informado)';
 const versaoTxt = typeof versao !== 'undefined' ? versao : '';
 const linhas = ['Olá, suporte K’Infor! Preciso de ajuda.',
  `• Sistema: 2kStore — Retaguarda${versaoTxt ? ' — versão ' + versaoTxt : ''}`,
  '• Tela: Acesso ao sistema (login)',
  `• Usuário/código digitado: ${quem}`,
  `• Problema: ${kzLimpar(problema)}`];
 if (erro) linhas.push(`• Mensagem de erro: ${kzLimpar(erro)}`);
 return linhas.join('\n');
}
function kzMensagemSuporte(problema, erro) {
 return 'https://wa.me/5585987653651?text=' + encodeURIComponent(kzContexto(problema, erro));
}
function kzAbrirSuporte() {
 if (kzPrefs.ajuda !== 'on') { kzPrefs.ajuda = 'on'; kzGravarPref(kzChaves.ajuda, 'on'); kzAplicarPrefs(); }
 kzRodando = true;
 kzModo = 'suporte';
 const botoes = kzProblemas.map(p => `<button type="button" data-kz-prob="${p.id}">${p.rotulo}</button>`).join('');
 kzMostrarBalao(`Poxa, vamos resolver! O que está acontecendo?<span class="kz-opcoes">${botoes}</span>`, true);
 kzEmote('pensar');
 kzLigarOpcoes();
}
function kzLigarOpcoes() {
 const balao = kzEl('kzBalao'); if (!balao) return;
 for (const b of balao.querySelectorAll('[data-kz-prob]')) b.onclick = () => kzEscolheuProblema(b.dataset.kzProb);
 const w = balao.querySelector('[data-kz-whats]'); if (w) w.onclick = () => window.open(w.getAttribute('data-kz-whats'), '_blank');
 const copiar = balao.querySelector('[data-kz-copiar]'); if (copiar) copiar.onclick = () => kzCopiar(kzContexto(kzProblemaAtual, kzUltimoErro));
 const pr = balao.querySelector('[data-kz-print]'); if (pr) pr.onclick = () => kzGerarPrint();
 const ok = balao.querySelector('[data-kz-ok]'); if (ok) ok.onclick = () => { kzMostrarDica(kzIdx); kzEmote('comemorar'); };
}
function kzEscolheuProblema(id) {
 const p = kzProblemas.find(x => x.id === id); if (!p) return;
 kzProblemaAtual = p.rotulo;
 const link = kzMensagemSuporte(p.rotulo, kzUltimoErro);
 const html = `${p.dica ? p.dica + '<br><br>' : ''}Se ainda precisar, eu já deixo a mensagem prontinha para o suporte (sem a sua senha, fique tranquilo):<span class="kz-opcoes"><button type="button" data-kz-whats="${link}">Chamar no WhatsApp</button>${kzUltimoErro ? '<button type="button" class="kz-sec" data-kz-copiar="1">Copiar o erro</button><button type="button" class="kz-sec" data-kz-print="1">Gerar print</button>' : ''}<button type="button" class="kz-sec" data-kz-ok="1">Já resolvi, obrigado!</button></span>`;
 kzMostrarBalao(html, true);
 if (p.dica) kzFalar(p.dica);
 kzEmote('apontar');
 kzLigarOpcoes();
}

// ---------- erro de login: copiar ou enviar (sempre por escolha do usuário) ----------
function kzCopiar(texto) {
 const feito = () => { kzMostrarBalao('Erro copiado! Agora é só colar onde você quiser.'); kzEmote('comemorar'); };
 const falhou = () => { kzMostrarBalao('Não consegui copiar automaticamente neste navegador — mas o botão “Enviar ao suporte” já leva o erro na mensagem.'); };
 if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(texto).then(feito, falhou); return; }
 try {
  const ta = document.createElement('textarea');
  ta.value = texto; ta.style.position = 'fixed'; ta.style.opacity = '0';
  document.body.appendChild(ta); ta.select();
  const ok = document.execCommand('copy');
  ta.remove();
  ok ? feito() : falhou();
 } catch { falhou(); }
}
function kzOferecerErro(msg) {
 kzUltimoErro = msg;
 if (kzPrefs.ajuda !== 'on' || kzModo === 'suporte' || kzMinimizado) return;
 const html = `Ops, deu um erro: “${msg}”<br>Quer que eu te ajude com ele?<span class="kz-opcoes"><button type="button" data-kz-copiar-erro="1">Copiar o erro</button><button type="button" data-kz-enviar-erro="1">Enviar ao suporte</button><button type="button" data-kz-print-erro="1">Gerar print do erro</button><button type="button" class="kz-sec" data-kz-depois="1">Agora não</button></span>`;
 kzMostrarBalao(html, true);
 kzEmote('pensar');
 const balao = kzEl('kzBalao'); if (!balao) return;
 const copiar = balao.querySelector('[data-kz-copiar-erro]'); if (copiar) copiar.onclick = () => kzCopiar(kzContexto('Erro no login', msg));
 const enviar = balao.querySelector('[data-kz-enviar-erro]'); if (enviar) enviar.onclick = () => window.open(kzMensagemSuporte('Erro no login', msg), '_blank');
 const printBtn = balao.querySelector('[data-kz-print-erro]'); if (printBtn) printBtn.onclick = () => kzGerarPrint();
 const depois = balao.querySelector('[data-kz-depois]'); if (depois) depois.onclick = () => kzMostrarDica(kzIdx);
}

// ---------- print do erro: imagem montada na hora, neste aparelho ----------
// Equivalente leve à captura de tela: em vez de uma biblioteca pesada de
// screenshot do DOM, o K'Zinho desenha num canvas o "cartão do erro"
// (sistema/versão, tela, data/hora, usuário/código, problema e a mensagem
// já limpa por kzLimpar). O usuário VÊ a prévia no balão antes de baixar;
// nada é enviado automaticamente — ele baixa e anexa no WhatsApp.
function kzQuebrar(g, txt, max) {
 const palavras = String(txt).split(/\s+/), linhas = [];
 let atual = '';
 for (const p of palavras) {
  const t = atual ? atual + ' ' + p : p;
  if (g.measureText(t).width > max && atual) { linhas.push(atual); atual = p; } else atual = t;
 }
 if (atual) linhas.push(atual);
 return linhas.length ? linhas : [''];
}
function kzGerarPrint() {
 try {
  const cod = (kzEl('lCodigo')?.value || '').trim(), usu = (kzEl('lUsuario')?.value || '').trim();
  const quem = [cod && `código ${cod}`, usu].filter(Boolean).join(' / ') || '(não informado)';
  const versaoTxt = typeof versao !== 'undefined' ? versao : '';
  const cv = document.createElement('canvas');
  const g = cv.getContext && cv.getContext('2d');
  if (!g) throw new Error('sem canvas');
  g.font = '17px system-ui, sans-serif';
  const erroLinhas = kzQuebrar(g, kzLimpar(kzUltimoErro || '(sem mensagem)'), 780);
  cv.width = 880; cv.height = 330 + erroLinhas.length * 24;
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, cv.width, cv.height);
  g.fillStyle = '#603bd1'; g.fillRect(0, 0, cv.width, 86);
  g.fillStyle = '#ffffff'; g.font = 'bold 28px system-ui, sans-serif'; g.fillText('K’INFOR — Suporte', 28, 38);
  g.font = '19px system-ui, sans-serif'; g.fillText('Print do erro — gerado pelo Assistente K’Zinho', 28, 68);
  g.fillStyle = '#241843'; g.font = '17px system-ui, sans-serif';
  let y = 126;
  const linhas = [`Sistema: 2kStore — Retaguarda${versaoTxt ? ' — versão ' + versaoTxt : ''}`, 'Tela: Acesso ao sistema (login)', `Data e hora: ${new Date().toLocaleString('pt-BR')}`, `Usuário/código digitado: ${quem}`, `Problema: ${kzProblemaAtual || 'Erro no login'}`];
  for (const l of linhas) { g.fillText(l, 28, y); y += 26; }
  y += 6; g.font = 'bold 17px system-ui, sans-serif'; g.fillText('Mensagem de erro:', 28, y); y += 26; g.font = '17px system-ui, sans-serif';
  for (const l of erroLinhas) { g.fillText(l, 28, y); y += 24; }
  y += 14; g.fillStyle = '#635f76'; g.font = '14px system-ui, sans-serif';
  g.fillText('A senha nunca entra neste print. Confira a imagem antes de enviar — ela fica só no seu aparelho.', 28, y);
  const url = cv.toDataURL('image/png');
  kzMostrarBalao(`Aqui está o print do erro — confira a imagem antes de baixar. Ele é gerado aqui no seu aparelho e NÃO é enviado sozinho: você baixa e anexa na conversa do WhatsApp com o suporte, se quiser.<img class="kz-print-img" alt="Print do erro de login" src="${url}"><span class="kz-opcoes"><button type="button" data-kz-baixar-print="1">Baixar o print</button><button type="button" class="kz-sec" data-kz-voltar-erro="1">Voltar</button></span>`, true);
  const balao = kzEl('kzBalao'); if (!balao) return;
  const b = balao.querySelector('[data-kz-baixar-print]');
  if (b) b.onclick = () => { try { const a = document.createElement('a'); a.href = url; a.download = 'erro-login-2kstore.png'; document.body.appendChild(a); a.click(); a.remove(); } catch {} kzMostrarBalao('Print baixado! Agora é só anexar na conversa do WhatsApp com o suporte.'); };
  const v = balao.querySelector('[data-kz-voltar-erro]');
  if (v) v.onclick = () => { if (kzUltimoErro) kzOferecerErro(kzUltimoErro); };
 } catch {
  kzMostrarBalao('Neste navegador eu não consegui gerar o print — mas o botão “Copiar o erro” leva o texto completo do erro, sem a sua senha.');
 }
}

// ---------- timers e observador com freio de desempenho ----------
// Com a aba oculta, TUDO pausa (timers parados + CSS em pause via
// .kz-oculto). Desligar a AJUDA para o assistente por completo:
// kzPararTimers() + observador desconectado — nada fica rodando.
function kzObservarErro() {
 if (kzObsErro) { kzObsErro.disconnect(); kzObsErro = null; }
 if (!kzErroAlvo || kzPrefs.ajuda !== 'on') return;
 kzObsErro = new MutationObserver(() => {
  const txt = (kzErroAlvo.textContent || '').trim();
  if (!txt || txt === kzErroUltimoTexto || /Aguarde \d+ segundo/.test(txt)) return;
  kzErroUltimoTexto = txt;
  clearTimeout(kzTimerErro);
  kzTimerErro = setTimeout(() => kzOferecerErro(txt), 700);
 });
 kzObsErro.observe(kzErroAlvo, {childList:true, characterData:true, subtree:true});
}
function kzTickDica() { if (kzRodando && kzModo === 'dicas' && kzPrefs.ajuda === 'on' && !document.hidden && kzEl('formLogin')) kzProxima(false); }
function kzTickEmote() {
 if (!kzRodando || kzModo !== 'dicas' || kzPrefs.ajuda !== 'on' || !kzAnimLigada() || document.hidden || !kzEl('formLogin')) return;
 if (Math.random() < 0.55) return;
 const es = ['rir', 'pensar', 'aceno', 'giro'], e = es[Math.floor(Math.random() * es.length)];
 if (e === 'pensar') {
  const balao = kzEl('kzBalao');
  if (balao && !balao.hidden) { const atual = balao.innerHTML; balao.textContent = 'Hmm… deixa eu pensar numa dica boa…'; setTimeout(() => { if (kzModo === 'dicas' && balao.isConnected) balao.innerHTML = atual; }, 1800); }
 }
 kzEmote(e);
}
function kzIniciarTimers() {
 if (kzTimerDica || kzTimerEmote) return;
 if (kzPrefs.ajuda !== 'on' || document.hidden || kzMinimizado || !kzEl('kzinho')) return;
 /* rotação de dicas: só o texto; a voz é no toque */
 kzTimerDica = setInterval(kzTickDica, 11000);
 /* emotes espontâneos enquanto a ajuda está ativa */
 kzTimerEmote = setInterval(kzTickEmote, 7000);
}
function kzPararTimers() {
 clearInterval(kzTimerDica); clearInterval(kzTimerEmote);
 kzTimerDica = kzTimerEmote = null;
 clearTimeout(kzTimerBalao); clearTimeout(kzTimerErro);
}
document.addEventListener('visibilitychange', () => {
 const caixa = kzEl('kzinho');
 if (document.hidden) { kzPararTimers(); if (caixa) caixa.classList.add('kz-oculto'); }
 else { if (caixa) caixa.classList.remove('kz-oculto'); kzIniciarTimers(); }
});

// ---------- minimizar: pausa visível e reversível num toque ----------
// Encolhe para o selo discreto e PARA o serviço ativo (animação, voz e
// timers de dica) — mas ele continua ali. Um toque nele ou no selo
// restaura tudo. Diferente de desativar a ajuda, que some com ele.
function kzMinimizar() {
 if (kzPrefs.ajuda !== 'on' || kzMinimizado) return;
 kzMinimizado = true;
 kzGravarPref(kzChaves.minimizado, 'on');
 kzPararTimers();
 kzPararFala();
 kzLimparEmote();
 const balao = kzEl('kzBalao'); if (balao) balao.hidden = true;
 const caixa = kzEl('kzinho'); if (caixa) caixa.classList.add('kzinho-min');
 const selo = kzEl('kzMiniRotulo'); if (selo) selo.hidden = false;
 const mb = kzEl('kzMinBtn'); if (mb) mb.textContent = 'Restaurar';
}
function kzRestaurar() {
 if (!kzMinimizado) return;
 kzMinimizado = false;
 kzGravarPref(kzChaves.minimizado, 'off');
 const caixa = kzEl('kzinho'); if (caixa) caixa.classList.remove('kzinho-min');
 const selo = kzEl('kzMiniRotulo'); if (selo) selo.hidden = true;
 const mb = kzEl('kzMinBtn'); if (mb) mb.textContent = 'Minimizar';
 kzInteragiu = true;
 kzIniciarTimers();
 kzMostrarBalao('Voltei! Toque em mim que eu te ajudo!');
 kzEmote('aceno');
}

// ---------- controles e montagem ----------
function kzAplicarPrefs() {
 const caixa = kzEl('kzinho');
 if (caixa) {
  caixa.hidden = kzPrefs.ajuda !== 'on';
  caixa.classList.toggle('kz-parado', !kzAnimLigada());
  caixa.classList.toggle('kzinho-min', kzMinimizado);
 }
 for (const [id, valor] of [['kzAjudaBtn', kzPrefs.ajuda], ['kzVozBtn', kzPrefs.voz], ['kzAnimBtn', kzPrefs.animacao]]) {
  const b = kzEl(id); if (!b) continue;
  b.setAttribute('aria-pressed', valor === 'on' ? 'true' : 'false');
  b.classList.toggle('off', valor !== 'on');
 }
 const vozBtn = kzEl('kzVozBtn'), animBtn = kzEl('kzAnimBtn');
 if (vozBtn) vozBtn.disabled = kzPrefs.ajuda !== 'on';
 if (animBtn) animBtn.disabled = kzPrefs.ajuda !== 'on';
 if (kzPrefs.ajuda !== 'on' || kzPrefs.voz !== 'on') kzPararFala();
 if (kzPrefs.ajuda !== 'on') { const balao = kzEl('kzBalao'); if (balao) balao.hidden = true; kzLimparEmote(); kzPararTimers(); if (kzObsErro) { kzObsErro.disconnect(); kzObsErro = null; } }
 else { kzObservarErro(); kzIniciarTimers(); }
}
function kzMontar(cartao) {
 const embrulho = document.createElement('div');
 embrulho.innerHTML = `<div class="kzinho" id="kzinho">
   <div class="kzinho-balao" id="kzBalao" role="status" hidden></div>
   <button type="button" class="kzinho-bot" id="kzBot" aria-label="K’Zinho, assistente da K’INFOR. Toque para ouvir a próxima dica."><img src="assets/mascote.png" alt="" draggable="false"><span class="kz-particulas" aria-hidden="true"></span></button>
   <button type="button" class="kzinho-mini-rotulo" id="kzMiniRotulo" hidden>K’Zinho · ajuda aqui</button>
  </div>`;
 cartao.appendChild(embrulho.firstElementChild);
 const esquerda = cartao.querySelector('.acesso-esquerda');
 if (esquerda) {
  const controles = document.createElement('div');
  controles.className = 'kzinho-controles';
  controles.innerHTML = `<span class="kzinho-titulo">Assistente K’Zinho</span>
   <button type="button" class="kz-chip" id="kzAjudaBtn" aria-pressed="true" title="Mostrar ou esconder o K’Zinho">Ajuda</button>
   <button type="button" class="kz-chip" id="kzVozBtn" aria-pressed="true" title="O K’Zinho fala as dicas em voz alta">Voz</button>
   <button type="button" class="kz-chip" id="kzAnimBtn" aria-pressed="true" title="O K’Zinho se mexe e faz emotes">Animação</button>
   <button type="button" class="kz-chip" id="kzMinBtn" title="Minimizar o K’Zinho: ele fica quietinho num cantinho, sem animação nem voz — um toque e ele volta">Minimizar</button>
   <button type="button" class="kz-chip kz-suporte" id="kzSuporteBtn" title="Pedir ajuda ao suporte da K’INFOR no WhatsApp">Chamar o suporte</button>`;
  esquerda.appendChild(controles);
 }
 kzEl('kzBot').onclick = () => {
  if (kzPrefs.ajuda !== 'on') return;
  if (kzMinimizado) { kzRestaurar(); return; }
  if (!kzRodando) { kzComecar(); return; }
  if (kzModo === 'suporte') { kzMostrarDica(kzIdx); return; }
  kzProxima(true);
 };
 kzEl('kzAjudaBtn').onclick = () => { kzPrefs.ajuda = kzPrefs.ajuda === 'on' ? 'off' : 'on'; kzGravarPref(kzChaves.ajuda, kzPrefs.ajuda); kzAplicarPrefs(); if (kzPrefs.ajuda === 'on') kzConvite(); else kzRodando = false; };
 kzEl('kzVozBtn').onclick = () => { kzPrefs.voz = kzPrefs.voz === 'on' ? 'off' : 'on'; kzGravarPref(kzChaves.voz, kzPrefs.voz); kzAplicarPrefs(); };
 kzEl('kzAnimBtn').onclick = () => { kzPrefs.animacao = kzPrefs.animacao === 'on' ? 'off' : 'on'; kzGravarPref(kzChaves.animacao, kzPrefs.animacao); kzAplicarPrefs(); if (kzPrefs.animacao !== 'on') kzLimparEmote(); };
 kzEl('kzSuporteBtn').onclick = () => kzAbrirSuporte();
 kzEl('kzMinBtn').onclick = () => { if (kzMinimizado) kzRestaurar(); else kzMinimizar(); };
 kzEl('kzMiniRotulo').onclick = () => kzRestaurar();
 if (kzMinimizado) { const selo = kzEl('kzMiniRotulo'); if (selo) selo.hidden = false; kzEl('kzMinBtn').textContent = 'Restaurar'; }
 kzAplicarPrefs();
 kzConvite();
 /* vigia a mensagem de erro do login para oferecer copiar/enviar/print */
 kzErroAlvo = kzEl('lErro');
 kzObservarErro();
 kzIniciarTimers();
}
function kzDesmontar() {
 kzRodando = false;
 kzModo = 'convite';
 kzUltimoErro = ''; kzProblemaAtual = ''; kzErroUltimoTexto = '';
 kzPararTimers();
 if (kzObsErro) { kzObsErro.disconnect(); kzObsErro = null; }
 kzErroAlvo = null;
 kzPararFala();
}
/* Monta o assistente sempre que a tela de login aparece; desmonta quando ela sai. */
new MutationObserver(() => {
 const form = kzEl('formLogin');
 if (form && !kzEl('kzinho')) { const cartao = form.closest('.acesso-cartao'); if (cartao) kzMontar(cartao); }
 else if (!form && kzRodando) kzDesmontar();
}).observe(kzEl('acesso'), {childList:true, subtree:true});
