'use strict';
// Abertura do sistema (carregamento), login, sessão e cadastro de usuários.
// Atenção: esta validação roda no próprio navegador. Quando a retaguarda passar a falar com o serviço
// local e com a nuvem, a conferência da senha e o bloqueio por tentativas passam a ser feitos no servidor.

const tabUsuarios = tabela('usuarios');
const perfis = [['admin', 'Administrador'], ['gerente', 'Gerente'], ['operador', 'Operador']];
const chaveSessao = '2kstore.sessao', chaveBloqueio = '2kstore.bloqueio';
const MAX_TENTATIVAS = 5, SEGUNDOS_BLOQUEIO = 60;

// ---------- sessão e permissões ----------
function sessaoAtual() {
 try { const id = sessionStorage.getItem(chaveSessao); if (id === USUARIO_SUPORTE_ID) return usuarioSuporte(); const u = id && tabUsuarios.porId(id); return u && u.ativo !== false ? (u.codigo === 0 ? {...u, perfil:'admin'} : u) : null; } catch { return null; }
}
function pode(acao) {
 const p = sessaoAtual()?.perfil;
 if (acao === 'excluir') return p === 'admin' || p === 'gerente';
 if (acao === 'configuracoes' || acao === 'usuarios') return p === 'admin';
 return !!p;
}

// ---------- senha ----------
const paraHex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
function sha256Js(txt) { // alternativa para navegadores sem crypto.subtle
 const K = []; for (let i = 2, n = 0; n < 64; i++) { let p = true; for (let d = 2; d * d <= i; d++) if (i % d === 0) { p = false; break; } if (p) { K[n++] = (Math.cbrt(i) % 1 * 4294967296) | 0; } }
 let H = [2, 3, 5, 7, 11, 13, 17, 19].map(i => (Math.sqrt(i) % 1 * 4294967296) | 0);
 const b = [...new TextEncoder().encode(txt)], l = b.length * 8; b.push(0x80); while (b.length % 64 !== 56) b.push(0);
 for (let i = 7; i >= 0; i--) b.push(i > 3 ? 0 : (l >>> (i * 8)) & 255);
 for (let o = 0; o < b.length; o += 64) {
  const w = []; for (let i = 0; i < 16; i++) w[i] = (b[o + i * 4] << 24) | (b[o + i * 4 + 1] << 16) | (b[o + i * 4 + 2] << 8) | b[o + i * 4 + 3];
  for (let i = 16; i < 64; i++) { const a = w[i - 15], c = w[i - 2]; w[i] = (w[i - 16] + (((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3)) + w[i - 7] + (((c >>> 17) | (c << 15)) ^ ((c >>> 19) | (c << 13)) ^ (c >>> 10))) | 0; }
  let [a, bb, c, d, e, f, g, h] = H;
  for (let i = 0; i < 64; i++) {
   const t1 = (h + (((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7))) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
   const t2 = ((((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10))) + ((a & bb) ^ (a & c) ^ (bb & c))) | 0;
   h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = bb; bb = a; a = (t1 + t2) | 0;
  }
  H = [H[0] + a, H[1] + bb, H[2] + c, H[3] + d, H[4] + e, H[5] + f, H[6] + g, H[7] + h].map(x => x | 0);
 }
 return H.map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
}
async function hashSenha(senha, salt, alg) {
 if (alg === 'pbkdf2' && crypto?.subtle) {
  const chave = await crypto.subtle.importKey('raw', new TextEncoder().encode(senha), 'PBKDF2', false, ['deriveBits']);
  return paraHex(await crypto.subtle.deriveBits({name:'PBKDF2', salt:new TextEncoder().encode(salt), iterations:150000, hash:'SHA-256'}, chave, 256));
 }
 let h = salt + senha; for (let i = 0; i < 3000; i++) h = sha256Js(h + salt); return h;
}
const algoritmoAtual = () => (globalThis.crypto?.subtle ? 'pbkdf2' : 'sha256js');
async function montarSenha(senha) {
 const salt = paraHex(crypto.getRandomValues(new Uint8Array(16))), alg = algoritmoAtual();
 return {salt, alg, hash:await hashSenha(senha, salt, alg)};
}
const comparar = (a, b) => { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; };
async function conferirSenha(u, senha) { return comparar(await hashSenha(senha, u.salt, u.alg), u.hash); }
function erroSenha(s) {
 if (s.length < 6) return 'A senha precisa ter pelo menos 6 caracteres.';
 if (s.length > 64) return 'A senha pode ter no máximo 64 caracteres.';
 if (/^(.)\1+$/.test(s) || ['123456', '1234567', '12345678', 'senha', '111111', 'password'].includes(s.toLowerCase())) return 'Escolha uma senha menos óbvia.';
 return '';
}

// ---------- senha do dia (acesso do suporte) ----------
// A senha do dia é DDMM (dia e mês de hoje) + a parte secreta conhecida só pela K'infor.
// O sistema guarda apenas o resumo (SHA-256) dessa parte, nunca a senha.
// Quem entra com ela é o usuário zero de suporte (logo abaixo) — o usuário 0 da loja é o
// administrador do cliente e entra com a senha própria dele, como qualquer outro usuário.
async function senhaDoDia(senha) {
 const dia = hoje();
 if (senha.slice(0, 4) !== dia.slice(8, 10) + dia.slice(5, 7)) return false;
 if (!globalThis.crypto?.subtle) throw new Error('Abra o sistema em um navegador com suporte à Web Crypto (Chrome ou Edge atualizados).');
 const resumo = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(senha.slice(4)));
 return paraHex(resumo) === 'cff1206d3d322168b4a60425ec14f63adb2a3d9571ad8b1e54eebf35e3932bab';
}
// ---------- usuário zero de suporte (P20 da Política Padrão) ----------
// Acesso permanente da equipe K'infor, SEPARADO do administrador da loja: não é um cadastro —
// não fica na tabela de usuários. Por isso ele não aparece na gestão de usuários, não entra no
// backup e o cliente não consegue criar, alterar nem excluir. Só entra com a senha do dia.
const USUARIO_SUPORTE_ID = 'u-suporte', USUARIO_SUPORTE_LOGIN = 'suporte.kinfor';
const usuarioSuporte = () => ({id:USUARIO_SUPORTE_ID, usuario:USUARIO_SUPORTE_LOGIN, nome:'Suporte K’INFOR', perfil:'admin', ativo:true, suporte:true});

// Dois usuários já vêm definidos: 0 (administrador da loja) e 1 (gerente, sem senha até o 0 definir).
function semearUsuarios() {
 const t = tabUsuarios.todos();
 if (!t.some(u => u.codigo === 0)) tabUsuarios.salvar({id:'u-0', codigo:0, usuario:'master', nome:'Administrador K’INFOR', perfil:'admin', ativo:true, fixo:true});
 if (!t.some(u => u.codigo === 1)) tabUsuarios.salvar({id:'u-1', codigo:1, usuario:'gerente', nome:'Gerente', perfil:'gerente', ativo:true});
}

// ---------- bloqueio por tentativas ----------
function lerBloqueio() { try { return JSON.parse(localStorage.getItem(chaveBloqueio) || '{}'); } catch { return {}; } }
function gravarBloqueio(o) { try { localStorage.setItem(chaveBloqueio, JSON.stringify(o)); } catch {} }
function segundosBloqueado() { const b = lerBloqueio(); return b.ate && b.ate > Date.now() ? Math.ceil((b.ate - Date.now()) / 1000) : 0; }
function falhou() { const b = lerBloqueio(); const n = (b.ate && b.ate <= Date.now() ? 0 : b.n || 0) + 1; gravarBloqueio(n >= MAX_TENTATIVAS ? {n:0, ate:Date.now() + SEGUNDOS_BLOQUEIO * 1000} : {n}); }
const zerarBloqueio = () => gravarBloqueio({});

// ---------- tela de acesso ----------
const olhoSvg = (aberto) => aberto ? ic.olho : ic.olhoOff;
const painelDecor = `<div class="acesso-direita" aria-hidden="true"><img src="assets/mascote.png" alt="" width="223" height="190" draggable="false">
 <h2>${marcaNome()}</h2><p>Gestão para restaurantes, lanchonetes e delivery.</p>
 <ul><li>Retaguarda no computador e na web</li><li>PDV, mesas, comandas e KDS</li><li>Delivery e cardápio digital</li><li>Estoque, financeiro e notas fiscais</li></ul></div>`;
const cabecaMarca = `<div class="acesso-marca"><strong>${marcaNome()}</strong><span>Retaguarda · versão ${esc(versao)}</span></div>`;
const rodapeAcesso = `<div class="acesso-rodape">${esc(config.empresa)}<br>${esc(config.telefones)} · ${esc(config.site)}<br>2kStore versão ${esc(versao)}<br>© 2026 K'INFOR · Todos os direitos reservados</div>`;

// Fundo com losangos coloridos que sobem devagar. Só aparece com a animação de abertura ligada (veja Configurações).
const fundoMosaico = `<div class="fundo-mosaico" aria-hidden="true">${['#2f7bff','#1fcf7a','#ffd200','#ff7a18','#ff3ea5','#b13cff','#19b5fe','#ff3d3d'].map((c, n) => `<i style="--c:${c};--x:${8 + n * 12}%;--d:${(n * 1.3 % 5).toFixed(1)}s;--t:${9 + n % 4 * 2}s;--s:${26 + n % 3 * 14}px"></i>`).join('')}</div>`;
const aberturaLigada = () => document.documentElement.dataset.abertura !== 'off' && document.documentElement.dataset.animacoes !== 'off';
function mostrarSplash() {
 const caixa = el('acesso');
 caixa.innerHTML = `${fundoMosaico}<div class="acesso-splash"><img src="assets/mascote.png" alt="" width="223" height="190" draggable="false"><h1>${marcaNome()}</h1><p id="splashPasso" role="status">Iniciando…</p><div class="progresso" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i id="splashBarra"></i></div></div>`;
 return new Promise(resolve => {
  const rapido = !aberturaLigada();
  const passos = [
   ['Verificando a licença…', () => { const d = Math.round((Date.parse(config.licencaVence) - Date.parse(hoje())) / 864e5); if (d < 0) throw new Error('A licença venceu em ' + dataBr(config.licencaVence) + '. Fale com o suporte.'); }],
   ['Abrindo o banco de dados local…', () => { localStorage.setItem('2kstore.teste', '1'); localStorage.removeItem('2kstore.teste'); }],
   ['Carregando os cadastros…', () => { semear(); semearUsuarios(); }],
   ['Preparando a tela…', () => {}]
  ];
  let i = 0;
  const proximo = () => {
   const barra = el('splashBarra'); if (!barra) return resolve();
   if (i >= passos.length) { barra.style.width = '100%'; setTimeout(resolve, rapido ? 0 : 250); return; }
   const [txt, fn] = passos[i];
   el('splashPasso').textContent = txt;
   try { fn(); } catch (err) {
    logErros.gravar('abertura', err.message, err.stack);
    el('splashPasso').textContent = err.message.includes('licença') ? err.message : 'Não foi possível abrir o armazenamento local. Verifique o navegador.';
    el('splashPasso').classList.add('erro'); return;
   }
   i++; const pct = Math.round(i / passos.length * 100); barra.style.width = pct + '%'; barra.parentElement.setAttribute('aria-valuenow', pct);
   setTimeout(proximo, rapido ? 0 : 520);
  };
  proximo();
 });
}

function definirAbertura(ligada) {
 const v = ligada ? 'on' : 'off';
 document.documentElement.dataset.abertura = v;
 try { localStorage.setItem('2kstore.abertura', v); } catch (err) { logErros.gravar('preferencias', err.message, err.stack); }
}
function mostrarLogin() {
 const caixa = el('acesso');
 caixa.innerHTML = `${fundoMosaico}<div class="acesso-cartao"><div class="acesso-esquerda">${cabecaMarca}
  <form id="formLogin" novalidate autocomplete="off"><h1>Acesso ao sistema</h1>
   <label>Código<input id="lCodigo" inputmode="numeric" maxlength="6" autocomplete="off"></label>
   <label>Usuário<input id="lUsuario" maxlength="30" autocomplete="username" autocapitalize="off"></label>
   <label>Senha<span class="com-mais"><input id="lSenha" type="password" maxlength="64" autocomplete="current-password"><button type="button" class="btn-mais" id="lOlho" aria-label="Mostrar a senha" title="Mostrar a senha">${ic.olhoOff}</button></span></label>
   <p class="erro" id="lErro" role="alert"></p>
   <button class="primario grande" type="submit" id="lEntrar">Entrar</button></form>${rodapeAcesso}<label class="opcao-abertura"><input type="checkbox" id="lAbertura" ${aberturaLigada() ? 'checked' : ''}><span>Animação de abertura<small>Desligue se o computador estiver lento.</small></span></label></div>${painelDecor}</div>`;
 const cod = el('lCodigo'), usu = el('lUsuario'), sen = el('lSenha'), erro = el('lErro');
 const ativos = () => tabUsuarios.todos().filter(u => u.ativo !== false);
 cod.oninput = () => { cod.value = soDigitos(cod.value); const u = ativos().find(x => String(x.codigo) === cod.value); usu.value = u ? u.usuario : ''; };
 usu.oninput = () => { const u = ativos().find(x => norm(x.usuario) === norm(usu.value.trim())); cod.value = u ? String(u.codigo) : ''; };
 el('lAbertura').onchange = () => definirAbertura(el('lAbertura').checked);
 el('lOlho').onclick = () => { const ver = sen.type === 'password'; sen.type = ver ? 'text' : 'password'; el('lOlho').innerHTML = ver ? ic.olho : ic.olhoOff; el('lOlho').setAttribute('aria-label', ver ? 'Ocultar a senha' : 'Mostrar a senha'); sen.focus(); };
 let tempo = 0;
 const atualizarBloqueio = () => {
  clearInterval(tempo); const s = segundosBloqueado();
  el('lEntrar').disabled = s > 0;
  if (s > 0) { erro.textContent = `Muitas tentativas. Aguarde ${s} segundo(s) para tentar de novo.`; tempo = setInterval(() => { if (!el('lErro')) return clearInterval(tempo); const r = segundosBloqueado(); if (r <= 0) { clearInterval(tempo); erro.textContent = ''; el('lEntrar').disabled = false; } else erro.textContent = `Muitas tentativas. Aguarde ${r} segundo(s) para tentar de novo.`; }, 1000); }
 };
 el('formLogin').onsubmit = e => {
  e.preventDefault();
  seguro('login', async () => {
   if (segundosBloqueado() > 0) return atualizarBloqueio();
   erro.textContent = '';
   const nome = usu.value.trim(), senha = sen.value;
   if (!nome) { erro.textContent = 'Informe o usuário (ou o código).'; usu.focus(); return; }
   if (!senha) { erro.textContent = 'Informe a senha.'; sen.focus(); return; }
   const ehSuporte = norm(nome) === USUARIO_SUPORTE_LOGIN;
   const u = ehSuporte ? usuarioSuporte() : ativos().find(x => norm(x.usuario) === norm(nome));
   // Mesmo sem usuário, a conta de espera de tempo é parecida para não revelar se o usuário existe.
   const doDia = ehSuporte && await senhaDoDia(senha);
   const ok = u ? (doDia || (!!u.hash && await conferirSenha(u, senha))) : (await hashSenha(senha, 'x', algoritmoAtual()), false);
   if (!ok && u && !u.hash && !ehSuporte) { erro.textContent = 'Este usuário ainda não tem senha. Um administrador define em Configurações › Usuários — ou chame o suporte da K’INFOR.'; orientar('login', erro.textContent, false); sen.value = ''; return; }
   if (!ok) { falhou(); const m = 'Usuário ou senha incorretos.'; orientar('login', m, false); sen.value = ''; erro.textContent = segundosBloqueado() > 0 ? '' : m; atualizarBloqueio(); sen.focus(); return; }
   zerarBloqueio();
   try { sessionStorage.setItem(chaveSessao, u.id); } catch { throw new Error('O navegador não permitiu guardar a sessão.'); }
   if (!ehSuporte) { u.ultimoAcesso = new Date().toISOString(); tabUsuarios.salvar(u); }
   entrarNoSistema();
  });
 };
 atualizarBloqueio();
 cod.value = '0'; cod.oninput(); sen.focus();
 enterAvanca(caixa);
}

function entrarNoSistema() {
 document.body.classList.remove('sem-sessao');
 el('acesso').innerHTML = ''; el('acesso').hidden = true;
 try { metricasRecalcular(); } catch {} // retrato da instalação em dia a cada abertura de sessão (js/metricas.js)
 iniciarApp();
}
async function sair(pedir = true) {
 if (pedir && !(await confirmar('Encerrar a sessão de ' + (sessaoAtual()?.nome ?? 'usuário') + '?', {titulo:'Sair do sistema', ok:'Sair'}))) return;
 try { sessionStorage.removeItem(chaveSessao); } catch {}
 for (const d of [...pilhaDialogos]) d.close();
 location.hash = ''; location.reload();
}
async function iniciarAcesso() {
 document.body.classList.add('sem-sessao'); el('acesso').hidden = false;
 if (sessaoAtual()) { await mostrarSplash(); entrarNoSistema(); return; }
 await mostrarSplash();
 if (!el('splashPasso')?.classList.contains('erro')) mostrarLogin();
}

// ---------- usuários (Configurações) ----------
const perfilRotulo = p => (perfis.find(x => x[0] === p) ?? [, p])[1];
document.body.insertAdjacentHTML('beforeend', `<dialog id="dlgUsuario" class="medio"><form id="formUsuario" novalidate autocomplete="off"><h2 id="uTitulo">Novo usuário</h2>
 <div class="campos"><label>Código<input id="uCodigo" readonly></label><label>Perfil<select id="uPerfil">${perfis.map(([v, r]) => `<option value="${v}">${r}</option>`).join('')}</select></label><label>Cargo (permissões do PDV e da mesa)<select id="uCargo"></select></label>
 <label class="larga">Nome completo<input id="uNome" maxlength="60"></label><label>Usuário<input id="uUsuario" maxlength="30" autocapitalize="off"></label>
 <label class="chave"><input type="checkbox" id="uAtivo" checked><span class="trilho"></span><span>Ativo</span></label>
 <label id="uSenhaLabel">Senha<input id="uSenha" type="password" maxlength="64" autocomplete="new-password"></label><label id="uSenha2Label">Repita a senha<input id="uSenha2" type="password" maxlength="64" autocomplete="new-password"></label></div>
 <p class="muted" id="uDica"></p><p class="erro" id="uErro" role="alert"></p>
 <div class="rodape-dlg"><button type="button" id="uCancelar">Cancelar <kbd>Esc</kbd></button><button class="primario" type="submit">Salvar <kbd>F10</kbd></button></div></form></dialog>`);
let usuarioEdicao = null;
function abrirUsuario(u) {
 if (u?.suporte) return; // o usuário zero de suporte não é cadastro: não se abre para edição
 usuarioEdicao = u;
 el('uTitulo').textContent = u ? 'Alterar usuário' : 'Novo usuário';
 el('uCodigo').value = u ? u.codigo : String(tabUsuarios.todos().reduce((m, x) => Math.max(m, x.codigo), 0) + 1);
 el('uPerfil').value = u?.perfil ?? 'operador';
 el('uCargo').innerHTML = '<option value="">Pelo perfil (Gerente ou Operador)</option>' + (() => { try { return tabela('cargos').todos().map(c => `<option ${u?.cargo === c.nome ? 'selected' : ''}>${esc(c.nome)}</option>`).join(''); } catch { return ''; } })(); el('uNome').value = u?.nome ?? ''; el('uUsuario').value = u?.usuario ?? ''; el('uAtivo').checked = u ? u.ativo !== false : true;
 el('uSenha').value = ''; el('uSenha2').value = ''; el('uErro').textContent = '';
 el('uDica').textContent = u && u.hash ? 'Deixe a senha em branco para manter a atual.' : 'Defina a senha deste usuário para ele poder entrar (mínimo de 6 caracteres).';
 abrirDialogo(el('dlgUsuario')); el('uNome').focus();
}
el('uCancelar').onclick = () => el('dlgUsuario').close();
el('dlgUsuario').onF10 = () => el('formUsuario').requestSubmit();
el('formUsuario').onsubmit = e => {
 e.preventDefault();
 seguro('usuarios', async () => {
  const erro = m => { el('uErro').textContent = m; orientar('usuarios', m, false); return null; };
  const nome = el('uNome').value.trim().replace(/\s+/g, ' '), usuario = el('uUsuario').value.trim(), s1 = el('uSenha').value, s2 = el('uSenha2').value, ativo = el('uAtivo').checked, perfil = el('uPerfil').value;
  const todos = tabUsuarios.todos();
  if (nome.length < 3) return erro('Informe o nome completo.');
  if (!/^[A-Za-z0-9._-]{3,30}$/.test(usuario)) return erro('O usuário tem de 3 a 30 letras, números, ponto, hífen ou sublinhado (sem espaço nem acento).');
  if (norm(usuario) === USUARIO_SUPORTE_LOGIN) return erro('Este nome de usuário é reservado ao suporte da K’INFOR.');
  if (todos.some(x => x.id !== usuarioEdicao?.id && norm(x.usuario) === norm(usuario))) return erro('Já existe um usuário com este nome.');
  if (!usuarioEdicao || s1 || s2 || (!usuarioEdicao.hash && ativo)) { const m = erroSenha(s1); if (m) return erro(m); if (s1 !== s2) return erro('As duas senhas não são iguais.'); }
  const outrosAdmins = todos.filter(x => x.id !== usuarioEdicao?.id && x.perfil === 'admin' && x.ativo !== false).length;
  if (usuarioEdicao && !outrosAdmins && (perfil !== 'admin' || !ativo)) return erro('O sistema precisa de pelo menos um administrador ativo.');
  const reg = {...(usuarioEdicao ?? {id:novoId()}), codigo:Number(el('uCodigo').value), usuario, nome, perfil, ativo, cargo:el('uCargo').value};
  if (s1) Object.assign(reg, await montarSenha(s1));
  tabUsuarios.salvar(reg); el('dlgUsuario').close(); aviso('Usuário salvo.'); if (location.hash === '#configuracoes') telaConfiguracoes();
 });
};
function usuariosHtml() {
 if (!pode('usuarios')) return '';
 const l = [...tabUsuarios.todos()].sort((a, b) => a.codigo - b.codigo), eu = sessaoAtual();
 return `<h2>Usuários</h2><p class="muted">Quem pode entrar no sistema. Administrador vê tudo; gerente pode excluir cadastros; operador só cadastra e consulta.</p>
 <div class="acoes" style="margin-bottom:12px"><button class="btn-barra primario" id="uNovo" type="button">${bi.novo}<span>Novo usuário</span></button></div>
 <div class="tabela-area"><table><thead><tr><th>Cód.</th><th>Nome</th><th>Usuário</th><th>Perfil</th><th>Situação</th><th>Último acesso</th><th></th></tr></thead><tbody>${l.map(u => `<tr><td>${u.codigo}</td><td>${esc(u.nome)}</td><td>${esc(u.usuario)}</td><td>${esc(perfilRotulo(u.perfil))}</td><td>${!u.hash ? 'Sem senha' : u.ativo !== false ? 'Ativo' : 'Inativo'}</td><td>${esc(dataHoraBr(u.ultimoAcesso))}</td><td class="acoes"><button type="button" class="lnk-acao" data-usuario="${esc(u.id)}" aria-label="Alterar ${esc(u.nome)}" title="Alterar">${bi.alterar}</button></td></tr>`).join('')}</tbody></table></div>
 <p class="muted">Você está como ${esc(eu?.nome ?? '')}.</p>`;
}
function ligarUsuarios() {
 el('uNovo') && (el('uNovo').onclick = () => abrirUsuario(null));
 for (const b of tela.querySelectorAll('[data-usuario]')) b.onclick = () => abrirUsuario(tabUsuarios.porId(b.dataset.usuario));
}
