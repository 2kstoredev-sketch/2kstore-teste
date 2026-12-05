'use strict';
// Aplicação: módulos do Início, rotas, aparência (layouts, animações, mascote), rodapé, atalhos de teclado e Configurações.

const modulos = [
 {id:'pdv', nome:'2KPDV (abrir caixa)', icone:ic.vendas},
 {id:'produtos', nome:'Produtos', icone:ic.cubo},
 {id:'producao', nome:'Produção', icone:ic.fracionar},
 {id:'pessoas', nome:'Pessoas', icone:ic.pessoas},
 {id:'agenda', nome:'Agenda', icone:ic.relogio},
 {id:'vendas', nome:'Vendas', icone:ic.vendas},
 {id:'os', nome:'Ordem de serviço', icone:ic.listagem},
 {id:'entrega', nome:'Entrega', icone:ic.estoque},
 {id:'ajuda', nome:'Ajuda e treinamento', icone:ic.listagem},
 {id:'financeiro', nome:'Financeiro', icone:ic.financeiro},
 {id:'estoque', nome:'Estoque', icone:ic.estoque},
 {id:'notas-fiscais', nome:'Notas fiscais', icone:ic.notas},
 {id:'relatorios', nome:'Relatórios', icone:ic.listagem},
 {id:'configuracoes', nome:'Configurações', icone:ic.config}
];

// Ganchos que cada tela define ao abrir (e que são zerados ao trocar de tela).
let filtro = () => {}, atalhoNovo = null, atalhoBusca = null, teclasTela = null;
const tela = el('tela');

// partes: [[nome, href?], ...]. O último item é a tela atual; os anteriores viram links.
function cabecalho(icone, partes) {
 if (typeof partes === 'string') partes = [[partes]];
 const trilha = partes.map(([nome, href]) => href ? `<a class="mig" href="${esc(href)}">${esc(nome)}</a>` : `<span>${esc(nome)}</span>`);
 return `<h1 class="titulo">${icone}<a class="mig" href="#inicio">Início</a>${trilha.map(t => `<span class="sep">/</span>${t}`).join('')}</h1>`;
}
function definirBusca(placeholder, aoDigitar) { el('busca').placeholder = placeholder; el('busca').value = ''; filtro = aoDigitar; }

// Cada bloco usa a cor da sua posição na paleta (--c1..--c7). Ao passar o mouse, percorre as cores seguintes.
function estiloBloco(i) {
 const c = k => `var(--c${(k % 7) + 1})`;
 return `--cor:${c(i)};--cor-h:${c(i + 1)};` + Array.from({length:7}, (_, k) => `--s${k + 1}:${c(i + k)}`).join(';');
}

// ---------- Início ----------
let falaTemporizador;
function telaInicio() {
 const primeiro = (sessaoAtual()?.nome ?? '').split(' ')[0];
 tela.innerHTML = `<h1 class="titulo nao-mosaico">${ic.casa}<span>Início</span></h1><div class="marca-inicio so-mosaico"><span>${marcaNome()}</span><h1>Início</h1></div>
 <div class="grade" id="grade">${modulosVisiveis().map((m, i) => `<a class="cartao" href="#${m.id}" style="${estiloBloco(i)}" data-n="${esc(norm(m.nome))}"><span class="cartao-nome">${esc(m.nome)}</span>${m.icone}</a>`).join('')}
 <div class="mascote" id="mascote" aria-hidden="true"><span class="sombra"></span><span class="fala" id="fala" hidden></span><img src="assets/mascote.png" alt="" width="223" height="190" draggable="false"></div></div>
 <p class="vazio" id="vazio" hidden>Nenhum módulo com esse nome. Tente outra palavra.</p>`;
 definirBusca('Procurando algo?', t => {
  let achou = 0;
  for (const c of tela.querySelectorAll('.cartao')) { const ok = c.dataset.n.includes(norm(t.trim())); c.hidden = !ok; achou += ok; }
  el('vazio').hidden = achou > 0;
  el('mascote').hidden = t.trim() !== '';
 });
 el('mascote').onclick = () => {
  const m = el('mascote'), f = el('fala');
  f.textContent = `Olá${primeiro ? ', ' + primeiro : ''}! Escolha um módulo para começar.`; f.hidden = false;
  m.classList.remove('pulando'); void m.offsetWidth; m.classList.add('pulando');
  clearTimeout(falaTemporizador); falaTemporizador = setTimeout(() => { f.hidden = true; m.classList.remove('pulando'); }, 3500);
 };
}
function telaEmConstrucao(m) {
 tela.innerHTML = cabecalho(m.icone, [[m.nome]]) + '<p class="vazio">Este módulo será construído nas próximas etapas. Volte ao Início para abrir outro.</p>';
 definirBusca('Procurando algo?', () => {});
}

// ---------- Aparência ----------
// Paletas, organização e cantos vêm de js/temas.js (as mesmas da 2Kcloud).
const layouts = TEMAS.map(({id, nome, principal, descricao, mini}) => ({id, nome, principal, descricao, mini}));
const modelosInicio = MODELOS_TELA;
const cantosOpcoes = CANTOS_TELA;
const chaveLayout = '2kstore.layout', chaveModelo = '2kstore.modelo', chaveCantos = '2kstore.cantos', chaveAnimacoes = '2kstore.animacoes', chaveMascote = '2kstore.mascote';
const lerPref = k => { try { return localStorage.getItem(k); } catch { return null; } };
let layoutAtual = 'mosaico';
{ const g = lerPref(chaveLayout); if (layouts.some(l => l.id === g)) layoutAtual = g; }
let modeloAtual = modelosInicio.some(m => m.id === lerPref(chaveModelo)) ? lerPref(chaveModelo) : (layoutAtual.startsWith('mosaico') ? 'mosaico' : 'cartoes');
let cantosAtual = cantosOpcoes.some(c => c[0] === lerPref(chaveCantos)) ? lerPref(chaveCantos) : 'tema';
// Animações: ligadas por padrão, exceto se o Windows pedir menos movimento. O mascote aparece por padrão.
let animacoes = lerPref(chaveAnimacoes) ?? (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'off' : 'on');
let mascote = lerPref(chaveMascote) ?? 'on';
const aplicarAparenciaRetaguarda = () => { const d = document.documentElement.dataset; d.layout = layoutAtual; d.modelo = modeloAtual; if (cantosAtual === 'tema') delete d.cantos; else d.cantos = cantosAtual; };
aplicarAparenciaRetaguarda();
document.documentElement.dataset.animacoes = animacoes;
document.documentElement.dataset.mascote = mascote;
// Miniatura de cada organização, desenhada com as cores da paleta atual.
function miniModelo(id) {
 const cor = n => `var(--c${n})`, q = n => `<i style="background:${cor(n)}"></i>`;
 const f = {
  mosaico:{g:'repeat(3,1fr)', i:[1, 2, 3, 4, 5, 6], r:'0'}, cartoes:{g:'repeat(3,1fr)', i:[0, 0, 0, 0, 0, 0], r:'3px'}, compacto:{g:'repeat(6,1fr)', i:[1, 2, 3, 4, 5, 6, 7, 1, 2, 3, 4, 5], r:'2px'},
  lista:{g:'1fr', i:[1, 2, 3, 4], r:'1px'}, baloes:{g:'repeat(4,1fr)', i:[1, 2, 3, 4, 5, 6, 7, 1], r:'50%'}
 }[id];
 return `<span class="mini" style="grid-template-columns:${f.g};grid-auto-rows:1fr;background:var(--fundo)">${f.i.map(n => `<i style="background:${n ? cor(n) : 'var(--cartao)'};border-radius:${f.r};${n ? '' : 'border:1px solid var(--borda);'}"></i>`).join('')}</span>`;
}
function aparenciaHtml() {
 const opcao = (atributo, id, marcado, mini, nome, desc, extra = '') => `<button type="button" class="opcao" role="radio" aria-checked="${marcado}" data-${atributo}="${id}">${mini}<strong>${esc(nome)}${extra}</strong><small>${esc(desc)}</small></button>`;
 return `<h2>Aparência</h2><p class="muted">Escolha as cores, a organização dos botões e o formato dos cantos. Cada escolha vale na hora e fica salva neste aparelho. Combine do jeito que o cliente gostar, e troque quando enjoar.</p>
 <h3 class="sub">Cores</h3>
 <div class="opcoes" role="radiogroup" aria-label="Cores da retaguarda">${layouts.map(l => opcao('layout-opcao', l.id, l.id === layoutAtual, `<span class="mini" style="background:${l.mini[0]}">${l.mini.slice(1).map(c => `<i style="background:${c}"></i>`).join('')}</span>`, l.nome, l.descricao, l.principal ? '<em>Principal</em>' : '')).join('')}</div>
 <h3 class="sub">Organização dos botões do Início</h3>
 <div class="opcoes" role="radiogroup" aria-label="Organização dos botões">${modelosInicio.map(m => opcao('modelo-opcao', m.id, m.id === modeloAtual, miniModelo(m.id), m.nome, m.descricao)).join('')}</div>
 <h3 class="sub">Cantos</h3>
 <div class="ajustes"><label>Formato dos botões e janelas<select id="optCantos">${cantosOpcoes.map(([v, n]) => `<option value="${v}" ${v === cantosAtual ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>
 <h2>Animações e mascote</h2>
 <div class="ajustes">
  <label class="marca"><input type="checkbox" id="optAnimacoes" ${animacoes === 'on' ? 'checked' : ''}><span>Animações<small>Efeito de cores nos blocos e movimento do robô. Desligue em computadores mais fracos.</small></span></label>
  <label class="marca"><input type="checkbox" id="optAbertura" ${document.documentElement.dataset.abertura !== 'off' ? 'checked' : ''}><span>Animação de abertura<small>Movimento na tela de carregamento e de login. Desligue se o computador do cliente for lento.</small></span></label>
  <label class="marca"><input type="checkbox" id="optMascote" ${mascote === 'on' ? 'checked' : ''}><span>Mostrar o robô mascote na tela Início</span></label>
 </div>`;
}
function guardarPref(chave, valor) { try { localStorage.setItem(chave, valor); } catch (err) { logErros.gravar('preferencias', err.message, err.stack); } }
tela.addEventListener('change', e => {
 if (e.target.id === 'optAnimacoes') { animacoes = e.target.checked ? 'on' : 'off'; document.documentElement.dataset.animacoes = animacoes; guardarPref(chaveAnimacoes, animacoes); aviso(animacoes === 'on' ? 'Animações ligadas.' : 'Animações desligadas.'); }
 if (e.target.id === 'optAbertura') { definirAbertura(e.target.checked); aviso(e.target.checked ? 'Animação de abertura ligada.' : 'Animação de abertura desligada.'); }
 if (e.target.id === 'optMascote') { mascote = e.target.checked ? 'on' : 'off'; document.documentElement.dataset.mascote = mascote; guardarPref(chaveMascote, mascote); aviso(mascote === 'on' ? 'Mascote visível.' : 'Mascote oculto.'); }
 if (e.target.id === 'optCantos') { cantosAtual = e.target.value; aplicarAparenciaRetaguarda(); guardarPref(chaveCantos, cantosAtual); aviso('Cantos aplicados.'); }
});
function escolherLayout(id) {
 const l = layouts.find(x => x.id === id);
 if (!l) return;
 layoutAtual = id; aplicarAparenciaRetaguarda(); guardarPref(chaveLayout, id);
 telaConfiguracoes(); tela.querySelector(`[data-layout-opcao="${id}"]`)?.focus();
 aviso('Cores aplicadas: ' + l.nome + '.');
}
function escolherModelo(id) {
 const m = modelosInicio.find(x => x.id === id);
 if (!m) return;
 modeloAtual = id; aplicarAparenciaRetaguarda(); guardarPref(chaveModelo, id);
 telaConfiguracoes(); tela.querySelector(`[data-modelo-opcao="${id}"]`)?.focus();
 aviso('Organização aplicada: ' + m.nome + '.');
}
tela.addEventListener('click', e => { const b = e.target.closest('[data-layout-opcao]'); if (b) escolherLayout(b.dataset.layoutOpcao); const c = e.target.closest('[data-modelo-opcao]'); if (c) escolherModelo(c.dataset.modeloOpcao); });

// ---------- Configurações ----------
function telaConfiguracoes() {
 tela.innerHTML = cabecalho(ic.config, [['Configurações', '#configuracoes'], ['Aparência e sistema']]) + aparenciaHtml() + usuariosHtml() + integracoesHtml() + diagnosticoHtml();
 definirBusca('Procurando algo?', () => {});
 ligarUsuarios(); ligarIntegracoes(); ligarDiagnostico();
}

// ---------- Rodapé ----------
const iconesRede = {instagram:ic.instagram, site:ic.site, whatsapp:ic.whatsapp};
function rodape() {
 const dias = Math.round((Date.parse(config.licencaVence) - Date.parse(hoje())) / 864e5), u = sessaoAtual();
 const rede = (url, nome, icone) => `<a href="${esc(url)}" target="_blank" rel="noopener" aria-label="${nome}" title="${nome}">${icone}</a>`;
 el('rodape').innerHTML = `<button type="button" class="usuario" id="btnSair" title="Clique para sair" aria-label="Usuário ${esc(u?.nome ?? '')}. Clique para sair."><span>${esc(u?.nome.split(' ')[0] ?? '')}</span>${ic.usuario}</button>
 <div class="corpo"><div class="redes">${rede('https://www.instagram.com/' + config.instagram.replace('@', '') + '/', 'Instagram', iconesRede.instagram)}${rede('https://' + config.site, 'Site', iconesRede.site)}${rede('https://wa.me/' + config.whatsapp, 'WhatsApp', iconesRede.whatsapp)}</div>
 <div class="c">${esc(config.empresa)}<br>${esc(config.telefones)}</div>
 <div class="d"><span class="${dias <= 30 ? 'alerta' : ''}">${dias < 0 ? 'Licença vencida em: ' : 'A licença vence em: '}${dataBr(config.licencaVence)}</span><br>${esc(config.unidade)}</div></div>
 <div class="versao"><img src="assets/mascote.png" alt="" width="22" height="19"><span>${marcaNome()} · versão ${esc(versao)} · ${esc(config.marca)} · ${esc(config.site)}</span><button type="button" id="btnProblema" class="lnk-acao" title="Algo deu errado? Conte para o suporte">Relatar problema</button><button type="button" id="btnSuporte" class="lnk-acao" title="Mostra o acesso remoto para o suporte da K’INFOR">Suporte remoto</button></div>`;
 el('btnSair').onclick = () => sair();
 el('btnProblema').onclick = () => abrirProblema();
 el('btnSuporte').onclick = () => suporteRemoto();
}

// ---------- Rotas ----------
function rotaProdutos(sub) {
 if (!sub) return telaHubProdutos();
 if (sub === 'produtos') return telaListaProdutos();
 if (sub === 'componentes') return telaListaProdutos({tipo:'componente'});
 if (sub === 'listagem') return telaListagemProdutos();
 if (sub === 'em-massa') return telaEmMassa();
 const k = cadastroPorSlug(sub);
 return k ? telaCadastro(k) : telaHubProdutos();
}
function ir() {
 atalhoNovo = null; atalhoBusca = null; teclasTela = null; filtro = () => {};
 if (!sessaoAtual()) return;
 const [id = 'inicio', sub] = (location.hash.slice(1) || 'inicio').split('/'), m = modulos.find(x => x.id === id);
 try {
  if (!rotaLiberada(location.hash.slice(1))) { orientar('modulos', 'Este módulo não está liberado para este cliente. Para usar, peça a liberação ao suporte K’INFOR ou marque em Configurações › Implantação.'); location.replace('#inicio'); return; }
  if (id === 'pdv') abrirPdv();
  else if (id === 'produtos') rotaProdutos(sub);
  else if (id === 'producao') telaProducao(sub);
  else if (id === 'relatorios') rotaRelatorio(sub);
  else if (rotas[id]) rotaModulo(id, sub);
  else if (m) telaEmConstrucao(m);
  else telaInicio();
 } catch (err) { logErros.gravar('tela', err.message, err.stack); }
 document.title = '2kStore · ' + (m?.nome ?? 'Início');
 tela.scrollTop = 0; scrollTo(0, 0);
}
addEventListener('hashchange', ir);
el('busca').addEventListener('input', e => filtro(e.target.value));
el('btnNota').onclick = () => { location.hash = 'notas-fiscais'; };

// ---------- Trilha de ações (ajuda a achar a causa de um erro) ----------
function anotarAcao(t) { trilhaAcoes.push(`${new Date().toLocaleTimeString('pt-BR')} ${t}`); if (trilhaAcoes.length > 30) trilhaAcoes.shift(); }
addEventListener('hashchange', () => anotarAcao('tela ' + (location.hash || '#inicio')));
addEventListener('click', e => { const b = e.target.closest?.('button,a,[role=tab]'); if (b && !b.closest('#aviso')) anotarAcao('clicou ' + (b.id || b.textContent.trim().slice(0, 25) || b.tagName)); }, true);

// ---------- Teclado ----------
function subir() {
 const partes = (location.hash.slice(1) || 'inicio').split('/');
 if (partes.length > 1) location.hash = partes[0]; else if (partes[0] !== 'inicio') location.hash = 'inicio';
}
addEventListener('keydown', e => {
 if (document.body.classList.contains('sem-sessao')) return;
 const aberto = pilhaDialogos[pilhaDialogos.length - 1];
 if (aberto?.open) { if (e.key === 'F10') { e.preventDefault(); aberto.onF10 ? aberto.onF10() : aberto.querySelector('form')?.requestSubmit(); } return; }
 if (e.key === 'F2' && atalhoNovo) { e.preventDefault(); atalhoNovo(); }
 else if (e.key === 'F3') { e.preventDefault(); const b = atalhoBusca ? atalhoBusca() : (el('busca').focus(), el('busca').select()); }
 else if (e.key === 'Escape') {
  if (e.target === el('busca') && el('busca').value) { el('busca').value = ''; filtro(''); }
  else if (!e.target.matches('input,select,textarea')) subir();
 } else if (e.key.startsWith('Arrow') && document.activeElement?.classList.contains('cartao')) {
  const cartoes = [...tela.querySelectorAll('.cartao:not([hidden])')], i = cartoes.indexOf(document.activeElement);
  const colunas = getComputedStyle(el('grade')).gridTemplateColumns.split(' ').length;
  const passo = {ArrowRight:1, ArrowLeft:-1, ArrowDown:colunas, ArrowUp:-colunas}[e.key];
  if (passo && cartoes[i + passo]) { e.preventDefault(); cartoes[i + passo].focus(); }
 } else if (teclasTela) teclasTela(e);
});

function iniciarApp() { rodape(); if (!location.hash) location.hash = 'inicio'; else ir(); }
iniciarAcesso();

// Aviso de espaço: os dados ficam no navegador (cerca de 5 MB). Perto do limite, avisa para fazer backup e limpar antes de travar.
setTimeout(() => { try { let b = 0; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); b += (k.length + (localStorage.getItem(k) || '').length) * 2; } if (b > 3.6e6) aviso(`Armazenamento do navegador em ${Math.round(b / 5e4)}%: faça um backup (Configurações › Backup) e use o serviço 2K como base central.`, true); } catch { /* sem acesso */ } }, 6000);
