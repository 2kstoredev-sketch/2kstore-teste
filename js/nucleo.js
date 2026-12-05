'use strict';
// 2kStore · Retaguarda. Titular dos direitos: K’INFOR SISTEMA PDV. Autor: Gleison Forte.
// Núcleo: utilitários, registro de erros, armazenamento local e validações usadas por todas as telas.

const versao = '0.52.0';
// Dados provisórios da empresa e da licença. A validade passa a vir do painel de chaves.
// AMBIENTE DE TESTE (somente o repositório 2kstore-teste): validade de demonstração longa e unidade identificada como teste, para o Gleison conseguir abrir e avaliar. A lógica oficial de licenciamento não foi alterada.
const config = {empresa:'KINFOR SISTEMA DE PDV E DELIVERY', marca:'K’INFOR Sistema PDV e Delivery', telefones:'(85) 98765-3651 | Financeiro (85) 98590-9766', instagram:'@kinforsistema', site:'www.kinfor.com.br', unidade:'AMBIENTE DE TESTE', whatsapp:'5585987653651', whatsappFinanceiro:'5585985909766', licencaVence:'2027-12-31'};

const el = id => document.getElementById(id);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm = v => String(v ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const brl = c => new Intl.NumberFormat('pt-BR', {style:'currency', currency:'BRL'}).format((c || 0) / 100);
// Data com hora (ISO em UTC) vira o dia no fuso da loja; data pura (AAAA-MM-DD) fica como está.
const dataBr = iso => iso ? (String(iso).length > 10 && typeof CALC !== 'undefined' ? CALC.diaLocal(iso) || String(iso).slice(0, 10) : String(iso).slice(0, 10)).split('-').reverse().join('/') : '';
const dataHoraBr = iso => iso ? new Date(iso).toLocaleString('pt-BR', {timeZone:'America/Fortaleza'}) : '';
const hoje = () => new Intl.DateTimeFormat('sv-SE', {timeZone:'America/Fortaleza'}).format(new Date());
const somaDias = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const reais = c => ((c || 0) / 100).toFixed(2).replace('.', ',');
const fmtNum = (n, casas = 2) => Number(n || 0).toFixed(casas).replace('.', ',');
function numero(txt) {
 const t = String(txt ?? '').trim().replace(/[^\d,.\-]/g, '');
 if (!t) return 0;
 const v = parseFloat(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t);
 return Number.isFinite(v) ? v : NaN;
}
const centavos = txt => { const n = numero(txt); return Number.isFinite(n) ? Math.round(n * 100) : NaN; };
const novoId = () => crypto.randomUUID?.() ?? 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
const clonar = o => JSON.parse(JSON.stringify(o));
const permitido = (n, v, max) => Number.isFinite(n) && n >= v && n <= max;

// ---------- avisos, erros e orientações ----------
// Erros do sistema (bugs) ficam em 2kstore.erros, com tela, usuário, versão e as últimas ações, para copiar e enviar para análise.
// Enganos do usuário (campo faltando, valor inválido) ficam em 2kstore.orientacoes, para vermos onde as pessoas mais erram.
let temporizadorAviso;
const trilhaAcoes = []; // últimas ações do usuário, preenchida pelo app.js
function aviso(texto, erro = false, acao = null) {
 const a = el('aviso'); a.textContent = ''; a.append(texto);
 if (acao) { const b = document.createElement('button'); b.type = 'button'; b.className = 'aviso-acao'; b.textContent = acao.rotulo; b.onclick = () => { a.hidden = true; acao.fazer(); }; a.append(b); }
 a.className = erro ? 'erro-t' : ''; a.hidden = false;
 if (erro && !acao && !aviso.interno) { try { gravarLista(logOrientacoes.chave, [...logOrientacoes.ler(), {em:new Date().toISOString(), origem:'aviso', texto:String(texto), ...contextoAtual()}], 300); } catch {} }
 clearTimeout(temporizadorAviso); temporizadorAviso = setTimeout(() => a.hidden = true, acao ? 9000 : 4500);
}
const lerLista = chave => { try { return JSON.parse(localStorage.getItem(chave) || '[]'); } catch { return []; } };
const gravarLista = (chave, l, max) => { try { localStorage.setItem(chave, JSON.stringify(l.slice(-max))); } catch {} };
const contextoAtual = () => { let u = ''; try { u = sessaoAtual()?.usuario ?? ''; } catch {} return {tela:location.hash || '#inicio', versao, usuario:u}; };
// Erro de operação: o usuário fez algo que o sistema não aceita. Mostra o motivo e COMO corrigir; não é bug e não vai para a lista de erros.
class ErroOperacao extends Error { constructor(mensagem, como = '') { super(mensagem); this.name = 'ErroOperacao'; this.como = como; } }
const textoOperacao = e => e.message + (e.como ? ' ' + e.como : '');
// Decide se uma falha é do usuário/ambiente (orientar) ou do código (bug: guardar e deixar copiar).
function ehOperacional(e) {
 if (e instanceof ErroOperacao) return true;
 if (!e || typeof e !== 'object') return false;
 if (e.name !== 'Error') return false; // TypeError, ReferenceError, RangeError, SyntaxError... são bugs
 return !/undefined|null|is not (a function|defined|iterable)|cannot (read|set|destructure)|\[object|NaN|stack|JSON/i.test(String(e.message));
}
const moduloDoStack = st => { const m = [...String(st || '').matchAll(/js\/([\w-]+)\.js|servico-2k\/([\w\/-]+)\.js/g)]; return m.length ? (m[0][1] || m[0][2]) : ''; };
function tratarErro(origem, err) {
 const e = err instanceof Error ? err : new Error(String(err?.message ?? err));
 if (ehOperacional(e)) { orientar(origem, textoOperacao(e)); return null; }
 return logErros.gravar(origem, e.message, e.stack || '');
}
const logErros = {
 chave: '2kstore.erros',
 ler() { return lerLista(this.chave); },
 gravar(origem, mensagem, detalhe = '') {
  const id = 'E' + Date.now().toString(36).slice(-5).toUpperCase();
  const reg = {id, em:new Date().toISOString(), origem, mensagem:String(mensagem), detalhe:String(detalhe), modulo:moduloDoStack(detalhe), ...contextoAtual(), navegador:navigator.userAgent, janela:innerWidth + 'x' + innerHeight, acoes:trilhaAcoes.slice(-8)};
  gravarLista(this.chave, [...this.ler(), reg], 200);
  aviso(`Algo deu errado no sistema (código ${id}). Clique em Copiar erro e envie ao suporte.`, true, {rotulo:'Copiar erro', fazer:() => copiarErroRegistro(reg)});
  return reg;
 },
 limpar() { localStorage.removeItem(this.chave); }
};
// Orientação ao usuário: mostra o motivo do erro dele e guarda para estatística. lista = frases curtas e claras.
const logOrientacoes = {
 chave: '2kstore.orientacoes',
 ler() { return lerLista(this.chave); },
 limpar() { localStorage.removeItem(this.chave); }
};
function orientar(origem, lista, mostrar = true) {
 const l = (Array.isArray(lista) ? lista : [lista]).filter(Boolean);
 if (!l.length) return;
 gravarLista(logOrientacoes.chave, [...logOrientacoes.ler(), ...l.map(texto => ({em:new Date().toISOString(), origem, texto:String(texto), ...contextoAtual()}))], 300);
 if (mostrar) { aviso.interno = true; aviso(l.length === 1 ? l[0] : `${l[0]} (e mais ${l.length - 1})`, true); aviso.interno = false; }
}
addEventListener('error', e => { if (e.error) tratarErro('janela', e.error); else if (e.message && !/ResizeObserver/.test(e.message)) logErros.gravar('janela', e.message, e.filename + ':' + e.lineno); });
addEventListener('unhandledrejection', e => tratarErro('promessa', e.reason));
// Executa uma ação e registra qualquer falha, sem derrubar a tela.
async function seguro(origem, fn) {
 try { return await fn(); } catch (err) { tratarErro(origem, err); }
}

// ---------- janelas (dialog) ----------
const pilhaDialogos = [];
function abrirDialogo(d) {
 d.showModal();
 pilhaDialogos.push(d);
 d.addEventListener('close', () => { const i = pilhaDialogos.indexOf(d); if (i >= 0) pilhaDialogos.splice(i, 1); }, {once:true});
}
document.body.insertAdjacentHTML('beforeend', `<dialog id="dlgConfirma" class="pequeno"><form method="dialog"><h2 id="confirmaTitulo">Confirmar</h2><p id="confirmaTexto"></p>
 <div class="rodape-dlg"><button value="cancelar" id="confirmaCancelar">Cancelar</button><button class="primario" value="ok" id="confirmaOk">Confirmar</button></div></form></dialog>`);
function confirmar(texto, {titulo = 'Confirmar', ok = 'Confirmar', perigo = false} = {}) {
 return new Promise(resolve => {
  const d = el('dlgConfirma');
  el('confirmaTitulo').textContent = titulo; el('confirmaTexto').textContent = texto; el('confirmaOk').textContent = ok;
  d.returnValue = '';
  d.addEventListener('close', () => resolve(d.returnValue === 'ok'), {once:true});
  abrirDialogo(d);
  (perigo ? el('confirmaCancelar') : el('confirmaOk')).focus();
 });
}

// ---------- armazenamento local ----------
// Dados pequenos (configurações, preferências) ficam no localStorage. Tabelas grandes (produtos, clientes, vendas,
// títulos...) passam sozinhas para o IndexedDB do navegador, que comporta centenas de MB: o localStorage tem só ~5 MB
// e não aguenta uma loja com milhares de produtos e clientes. A leitura continua síncrona: tudo o que está no IndexedDB
// é carregado para a memória antes de o sistema abrir (armazem.iniciar, no index.html).
const armazem = {
 LIMITE:48 * 1024, // acima disso (em caracteres) a chave vai para o IndexedDB
 _mem:new Map(), _db:null, _pendentes:0, _falhou:'',
 _texto(chave) { return this._mem.has(chave) ? this._mem.get(chave) : localStorage.getItem(chave); },
 ler(chave, padrao) {
  const bruto = this._texto(chave);
  if (bruto === null || bruto === undefined) return padrao;
  try { return JSON.parse(bruto); }
  catch { throw new Error(`Os dados de “${chave}” estão ilegíveis neste aparelho. Restaure um backup antes de gravar novos dados.`); }
 },
 gravar(chave, valor) { this.gravarTexto(chave, JSON.stringify(valor)); },
 gravarTexto(chave, txt) {
  const grande = this._db && txt.length > this.LIMITE;
  if (!grande) {
   try { localStorage.setItem(chave, txt); }
   catch { if (!this._db) throw new Error('Não foi possível gravar: o armazenamento do navegador está cheio ou bloqueado.'); return this._paraBanco(chave, txt); }
   if (this._mem.has(chave)) { this._mem.delete(chave); this._idb('delete', chave); }
   return;
  }
  this._paraBanco(chave, txt);
 },
 _paraBanco(chave, txt) { this._mem.set(chave, txt); try { localStorage.removeItem(chave); } catch {} this._idb('put', chave, txt); },
 _idb(op, chave, txt) {
  try {
   const tx = this._db.transaction('kv', 'readwrite'); this._pendentes++;
   op === 'put' ? tx.objectStore('kv').put(txt, chave) : tx.objectStore('kv').delete(chave);
   tx.oncomplete = () => { this._pendentes--; };
   tx.onerror = tx.onabort = () => { this._pendentes--; this._falhou = String(tx.error?.message || 'falha'); try { logErros.gravar('armazenamento', 'Falha ao gravar no IndexedDB: ' + this._falhou); } catch {} };
  } catch (e) { this._falhou = e.message; }
 },
 existe(chave) { return this._mem.has(chave) || localStorage.getItem(chave) !== null; },
 remover(chave) { try { localStorage.removeItem(chave); } catch {} if (this._mem.delete(chave)) this._idb('delete', chave); },
 // Todas as chaves guardadas (localStorage + IndexedDB): backup, restauração e envio ao servidor usam isto.
 chaves() { const l = new Set(this._mem.keys()); for (let i = 0; i < localStorage.length; i++) l.add(localStorage.key(i)); return [...l]; },
 lerTexto(chave) { return this._texto(chave); },
 tamanho() { let mem = 0, loc = 0; for (const v of this._mem.values()) mem += v.length; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); loc += k.length + (localStorage.getItem(k) || '').length; } return {indexedDb:mem * 2, localStorage:loc * 2}; },
 // Abre o IndexedDB, carrega tudo para a memória e depois carrega os módulos do sistema, na ordem.
 async iniciar(scripts = []) {
  try {
   this._db = await new Promise((ok, falha) => { const r = indexedDB.open('2kstore-dados', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => falha(r.error); });
   await new Promise((ok, falha) => {
    const st = this._db.transaction('kv').objectStore('kv'), cur = st.openCursor();
    cur.onsuccess = () => { const c = cur.result; if (!c) return ok(); if (localStorage.getItem(c.key) === null) this._mem.set(c.key, c.value); c.continue(); };
    cur.onerror = () => falha(cur.error);
   });
   // o que estava grande no localStorage (versões anteriores) passa para o IndexedDB, liberando espaço
   for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i), v = localStorage.getItem(k); if (k.startsWith('2kstore.') && v && v.length > this.LIMITE) this._paraBanco(k, v); }
  } catch (e) { this._db = null; this._falhou = 'IndexedDB indisponível: ' + (e?.message || e); }
  for (const src of scripts) await new Promise(ok => { const sc = document.createElement('script'); sc.src = src; sc.onload = sc.onerror = ok; document.body.append(sc); });
  globalThis.armazemPronto = true; document.dispatchEvent(new Event('2kstore-pronto'));
 }
};
// Quem quiser saber de toda gravação (ex.: a sincronização entre caixas) registra aqui: (operacao, tabela, registro).
const ganchosTabela = [];
// Ganchos recebem (op, tabela, registro novo, registro antes da mudança): a auditoria compara os dois.
const avisarGanchos = (op, nome, reg, antes = null) => { for (const g of ganchosTabela) { try { g(op, nome, reg, antes); } catch (e) { try { logErros.gravar('gancho', e.message, e.stack); } catch {} } } };
function tabela(nome) {
 const chave = '2kstore.' + nome;
 return {
  chave,
  todos() { const l = armazem.ler(chave, []); if (!Array.isArray(l)) throw new Error(`Os dados de “${nome}” estão em formato inesperado.`); return l; },
  porId(id) { return this.todos().find(x => x.id === id); },
  salvar(obj) {
   const lista = this.todos(), agora = new Date().toISOString(), i = lista.findIndex(x => x.id === obj.id);
   let r;
   const antes = i >= 0 ? lista[i] : null;
   if (i >= 0) { r = {...lista[i], ...obj, atualizadoEm:agora, versao:(lista[i].versao || 1) + 1}; lista[i] = r; }
   else { r = {...obj, id:obj.id || novoId(), criadoEm:agora, atualizadoEm:agora, versao:1}; lista.push(r); }
   armazem.gravar(chave, lista);
   avisarGanchos('salvar', nome, r, antes);
   return r;
  },
  remover(id) { const l = this.todos(), antes = l.find(x => x.id === id) ?? null; armazem.gravar(chave, l.filter(x => x.id !== id)); avisarGanchos('remover', nome, {id}, antes); },
  substituir(lista) { armazem.gravar(chave, lista); }
 };
}

// Imagens da galeria ficam no IndexedDB, que comporta bem mais que o localStorage.
const bancoImagens = {
 _db:null,
 abrir() {
  return this._db ??= new Promise((ok, falha) => {
   if (!globalThis.indexedDB) return falha(new Error('Este navegador não oferece armazenamento para imagens.'));
   const r = indexedDB.open('2kstore', 1);
   r.onupgradeneeded = () => { const s = r.result.createObjectStore('galeria', {keyPath:'id'}); s.createIndex('produtoId', 'produtoId'); };
   r.onsuccess = () => ok(r.result);
   r.onerror = () => falha(r.error);
  });
 },
 async _tx(modo, fn) {
  const db = await this.abrir();
  return new Promise((ok, falha) => {
   const t = db.transaction('galeria', modo), saida = fn(t.objectStore('galeria'));
   t.oncomplete = () => ok(saida?.result);
   t.onerror = () => falha(t.error);
   t.onabort = () => falha(t.error);
  });
 },
 porProduto(id) { return this._tx('readonly', s => s.index('produtoId').getAll(id)); },
 gravar(img) { return this._tx('readwrite', s => s.put(img)); },
 apagar(id) { return this._tx('readwrite', s => s.delete(id)); },
 async apagarDoProduto(produtoId) { for (const i of await this.porProduto(produtoId)) await this.apagar(i.id); }
};

// ---------- validações ----------
// Dígito verificador de GTIN/EAN (8, 12, 13 ou 14 dígitos).
function gtinValido(c) {
 if (!/^(\d{8}|\d{12,14})$/.test(c)) return false;
 const d = [...c].map(Number), dv = d.pop();
 const soma = d.reverse().reduce((s, n, i) => s + n * (i % 2 === 0 ? 3 : 1), 0);
 return (10 - soma % 10) % 10 === dv;
}
function digitoGtin(base) {
 const soma = [...base].map(Number).reverse().reduce((s, n, i) => s + n * (i % 2 === 0 ? 3 : 1), 0);
 return (10 - soma % 10) % 10;
}
// Chave de acesso da NF-e: 44 dígitos, dígito verificador por módulo 11.
function chaveNfeValida(c) {
 if (!/^\d{44}$/.test(c)) return false;
 let peso = 2, soma = 0;
 for (let i = 42; i >= 0; i--) { soma += Number(c[i]) * peso; peso = peso === 9 ? 2 : peso + 1; }
 const r = soma % 11, dv = r < 2 ? 0 : 11 - r;
 return dv === Number(c[43]);
}
const soDigitos = v => String(v ?? '').replace(/\D/g, '');
// Planilhas interpretam =, +, -, @ no início como fórmula: o prefixo evita execução ao abrir o CSV.
const celulaCsv = v => { let t = String(v ?? ''); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; };
function baixarArquivo(texto, nome, tipo = 'text/csv;charset=utf-8') {
 const url = URL.createObjectURL(new Blob(['﻿' + texto], {type:tipo}));
 const a = document.createElement('a'); a.href = url; a.download = nome; document.body.append(a); a.click(); a.remove();
 setTimeout(() => URL.revokeObjectURL(url), 4000);
}

// Sugestões enquanto digita: mostra até 8 resultados da função "fonte" e devolve o escolhido.
function sugestoes(input, fonte, escolher) {
 const pai = input.parentElement; pai.classList.add('ta');
 const caixa = document.createElement('div'); caixa.className = 'sugestoes'; caixa.hidden = true; pai.append(caixa);
 let itens = [], ativo = -1;
 const desenhar = () => { caixa.innerHTML = itens.map((it, i) => `<button type="button" data-i="${i}" class="${i === ativo ? 'ativo' : ''}">${esc(it.rotulo)}</button>`).join(''); caixa.hidden = !itens.length; };
 const abrir = () => { itens = fonte(input.value).slice(0, 8); ativo = -1; desenhar(); };
 input.addEventListener('input', abrir);
 input.addEventListener('focus', abrir);
 input.addEventListener('blur', () => setTimeout(() => caixa.hidden = true, 150));
 input.addEventListener('keydown', e => {
  if (caixa.hidden) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); ativo = (ativo + (e.key === 'ArrowDown' ? 1 : -1) + itens.length) % itens.length; desenhar(); }
  else if (e.key === 'Enter' && ativo >= 0) { e.preventDefault(); e.stopPropagation(); escolher(itens[ativo]); caixa.hidden = true; }
  else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); caixa.hidden = true; }
 }, true);
 caixa.addEventListener('mousedown', e => { const b = e.target.closest('button'); if (b) { e.preventDefault(); escolher(itens[b.dataset.i]); caixa.hidden = true; } });
}
// Enter avança para o próximo campo da janela; no último campo não faz nada.
function enterAvanca(raiz) {
 raiz.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || e.defaultPrevented || !e.target.matches('input:not([type=checkbox]):not([type=file]),select')) return;
  const campos = [...raiz.querySelectorAll('input:not([type=file]):not([type=hidden]),select,textarea')].filter(x => !x.disabled && !x.readOnly && x.offsetParent !== null);
  const i = campos.indexOf(e.target);
  if (i >= 0 && i < campos.length - 1) { e.preventDefault(); campos[i + 1].focus(); campos[i + 1].select?.(); }
 });
}
