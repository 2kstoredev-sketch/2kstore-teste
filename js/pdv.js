'use strict';
// PDV 2kStore: venda no balcão em tela cheia (rota #pdv). Usa os mesmos cadastros, estoque, financeiro e emissão fiscal da retaguarda.
// Atalhos mantidos do sistema atual: F1 consultar preço, F2 pesquisar, F3 cancelar item, F4 cliente CPF/CNPJ, F6 finalizar sem nota,
// F7 finalizar com NFC-e, F8 cancelar venda, F9 salvar venda, F10 entrega/cadastro, F11 puxar venda salva, F12 mais opções,
// D desconto no item, O observação no item, Ctrl+O observação na venda, R reimprimir venda.
// Dados que grava: vendas, caixas, caixaMov, vendasSalvas (mesmo modelo lido pelos relatórios de gestão).

// ---------- aparência: temas, modelos e preferências (por computador) ----------
const PDV_TEMAS = [
 {id:'kstore', nome:'KStore roxo', cores:['#2b0a3a', '#0b4fc2', '#7b1fa2', '#b0125f', '#17a398']},
 {id:'grafite', nome:'Grafite', cores:['#0b0b10', '#1b1b25', '#8b5cf6', '#30303d', '#c4b5fd']},
 {id:'lilas', nome:'Lilás degradê', cores:['#b4a7d8', '#9a5fb0', '#7e1b8f', '#8a0f8a', '#ffffff']},
 {id:'food', nome:'Food delivery', cores:['#220a05', '#d9480f', '#c92a2a', '#e67700', '#2f9e44']},
 {id:'oceano', nome:'Oceano', cores:['#06182f', '#0b5cad', '#1d4ed8', '#0e7490', '#0f9d8a']},
 {id:'floresta', nome:'Floresta', cores:['#07200f', '#2e7d32', '#1b5e20', '#827717', '#00796b']},
 {id:'rosa', nome:'Rosa', cores:['#2a0a1f', '#be185d', '#9d174d', '#a21caf', '#0f766e']},
 {id:'ambar', nome:'Âmbar', cores:['#1a1405', '#b45309', '#92400e', '#9a3412', '#4d7c0f']},
 {id:'claro', nome:'Claro', cores:['#f1f2f7', '#2563eb', '#7c3aed', '#dc2626', '#0d9488']},
 {id:'contraste', nome:'Alto contraste', cores:['#000000', '#ffffff', '#ffe600', '#000000', '#ffffff']}
];
const PDV_MODELOS = [
 {id:'classico', nome:'Clássico', desc:'Logo e botões à esquerda, itens à direita.', grade:'1fr 2fr'},
 {id:'compacto', nome:'Compacto', desc:'Botões em uma faixa embaixo: mais espaço para os itens.', grade:'1fr'},
 {id:'toque', nome:'Toque', desc:'Botões grandes à direita, para tela touch.', grade:'2fr 1fr'}
];
const pdvPrefs = {
 ler(k, p) { try { const v = localStorage.getItem('2kstore.pdv.' + k); return v === null ? p : v; } catch { return p; } },
 gravar(k, v) { try { localStorage.setItem('2kstore.pdv.' + k, v); } catch (e) { logErros.gravar('pdv-pref', e.message, e.stack); } }
};
const animacaoGlobal = () => document.documentElement.dataset.animacoes === 'off' ? 'off' : 'on';
function aplicarAparenciaPdv() {
 const r = el('pdv'), tema = PDV_TEMAS.some(t => t.id === pdvPrefs.ler('tema', 'kstore')) ? pdvPrefs.ler('tema', 'kstore') : 'kstore', modelo = PDV_MODELOS.some(m => m.id === pdvPrefs.ler('modelo', 'classico')) ? pdvPrefs.ler('modelo', 'classico') : 'classico';
 r.dataset.tema = tema; r.dataset.modelo = modelo; r.dataset.anim = pdvPrefs.ler('anim', animacaoGlobal()); r.dataset.mascote = pdvPrefs.ler('mascote', 'on'); r.dataset.logo = pdvPrefs.ler('logo', 'on'); r.dataset.fonte = pdvPrefs.ler('fonte', 'normal');
 return tema;
}

// ---------- estado ----------
const novaVendaPdv = () => ({itens:[], cliente:{doc:'', nome:''}, vendedor:null, descTotal:0, obs:'', cancelados:[], iniciadaEm:new Date().toISOString()});
const pdv = {venda:novaVendaPdv(), caixa:null, sel:-1, qtd:1, aberto:false, relogio:null, ultimaFala:0};
const ativosPdv = () => pdv.venda.itens.filter(i => !i.cancelado);
const subItemPdv = i => Math.round(i.qtd * i.preco) - (i.desconto || 0);
const subtotalPdv = () => somar(ativosPdv(), subItemPdv);
const taxaEntregaPdv = () => pdv.venda.entrega?.taxa || 0;
// Taxa de serviço da mesa/comanda: percentual sobre o consumo já com desconto, recalculada quando a venda muda.
const taxaServicoPdv = () => pdv.venda.servico?.pct ? Math.round(Math.max(0, subtotalPdv() - (pdv.venda.descTotal || 0)) * pdv.venda.servico.pct / 100) : 0;
const couvertPdv = () => pdv.venda.couvert?.valor || 0;
const totalPdv = () => Math.max(0, subtotalPdv() - (pdv.venda.descTotal || 0)) + taxaEntregaPdv() + taxaServicoPdv() + couvertPdv();
const caixaNumero = () => String(pdvPrefs.ler('caixa', '1'));
const caixaAbertoPdv = () => tabela('caixas').todos().find(c => c.aberto && String(c.caixa) === caixaNumero()) ?? null;
const fmtQtd = q => Number.isInteger(q) ? String(q) : fmtNum(q, 3);

// ---------- ícones simples dos botões ----------
const PI = {
 preco:'<circle cx="12" cy="12" r="9"/><path d="M14.5 9.2c-.6-.8-1.5-1.2-2.5-1.2-1.4 0-2.5.8-2.5 1.9 0 2.6 5 1.2 5 3.9 0 1.1-1.1 2-2.5 2-1.1 0-2-.5-2.6-1.3M12 6.5V8m0 8v1.5"/>',
 busca:'<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/>', menos:'<circle cx="12" cy="12" r="9"/><path d="M7.5 12h9"/>', pessoa:'<circle cx="12" cy="8" r="4"/><path d="M4.5 20c.8-4 3.6-6 7.5-6s6.700 2 7.500 6"/>',
 ok:'<circle cx="12" cy="12" r="9"/><path d="M8 12.500l3 3 5-6"/>', x:'<path d="M6 6l12 12M18 6L6 18"/>', salvar:'<path d="M6 3h9l4 4v14H6z"/><path d="M9 3v5h6M9 14h6"/>',
 entrega:'<circle cx="8" cy="17" r="3"/><circle cx="18" cy="17" r="3"/><path d="M8 17h5l2-7h3M5 7h4l3 7"/>', puxar:'<path d="M6 3h9l4 4v14H6z"/><path d="M12 10v6m-3-3l3 3 3-3"/>', mais:'<path d="M5 7h14M5 12h14M5 17h14"/>',
 pct:'<path d="M18 5L6 19"/><circle cx="7.500" cy="7.500" r="2.200"/><circle cx="16.500" cy="16.500" r="2.200"/>', imprimir:'<path d="M7 9V3h10v6M7 17H4v-7h16v7h-3M7 14h10v7H7z"/>', obs:'<path d="M5 4h14v12H9l-4 4z"/><path d="M8 8h8M8 11h5"/>'
};
const icPdv = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${PI[n]}</svg>`;

// ---------- estrutura da tela ----------
document.body.insertAdjacentHTML('beforeend', `<div id="pdv" data-tema="kstore" data-modelo="classico" data-anim="on" data-mascote="on" data-logo="on" aria-label="2KPDV - ponto de venda">
 <div class="pdv-grade">
  <aside class="pdv-esq"><div class="pdv-logo" id="pdvLogo"></div>
   <div class="pdv-marca"><div class="pdv-mascote"><span class="pdv-fala" id="pdvFala" hidden></span><img src="assets/mascote.png" alt="" width="96" height="82" draggable="false"></div>
    <div class="txt"><b>K’INFOR</b><small>SISTEMA PDV E DELIVERY</small><span id="pdvTel"></span></div></div>
   <div class="pdv-botoes" id="pdvBotoes"></div></aside>
  <section class="pdv-dir">
   <div class="pdv-topo"><div class="pdv-info" id="pdvInfo"></div><div class="pdv-estado" id="pdvEstado"></div><div></div></div>
   <div class="pdv-entrada"><label for="pdvCodigo" id="pdvRotulo">Informe aqui o código ou função</label><input id="pdvCodigo" autocomplete="off" inputmode="text" aria-describedby="pdvMsg"></div>
   <div class="pdv-qtd">Quantidade<b id="pdvQtd">1</b></div><p id="pdvMsg" class="pdv-qtd" role="status" style="min-height:1.3em;margin:0;color:var(--pdv-destaque)"></p>
   <div class="pdv-cab"><span>Produto</span><span class="n">Qtd.</span><span class="n">Preço</span><span class="n">Total</span></div>
   <div class="pdv-lista" id="pdvLista" tabindex="-1"></div>
   <div class="pdv-rodape-venda"><div class="pdv-extra" id="pdvExtra"></div><div class="pdv-total"><small>Total da venda</small><b id="pdvTotal">R$ 0,00</b></div></div>
   <div class="pdv-base"><span id="pdvRodape"></span><span class="pdv-sessao" id="pdvSessao" hidden></span><span id="pdvHora"></span></div>
  </section></div></div>`);
const BOTOES_PDV = [
 ['F1', 'Consultar preço', 'preco', 1, () => consultarPrecoPdv()], ['F2', 'Pesquisar produto', 'busca', 2, () => pesquisarProdutoPdv()], ['F3', 'Cancelar produto', 'menos', 3, () => cancelarItemPdv()],
 ['F4', 'Cliente CPF/CNPJ', 'pessoa', 5, () => clientePdv()], ['F6', 'Finalizar venda', 'ok', 4, () => finalizarPdv(false)], ['F8', 'Cancelar venda', 'x', 3, () => cancelarVendaPdv()],
 ['F9', 'Salvar venda', 'salvar', 1, () => salvarVendaPdv()], ['F10', 'Entrega / cadastro', 'entrega', 2, () => entregaPdv()], ['F11', 'Puxar venda salva', 'puxar', 1, () => puxarVendaPdv()],
 ['F12', 'Mais opções', 'mais', 2, () => menuPdv()], ['D', 'Desconto item', 'pct', 5, () => descontoItemPdv()], ['R', 'Reimprimir venda', 'imprimir', 1, () => reimprimirPdv()],
 ['F7', 'Finalizar NFC-e', 'ok', 4, () => finalizarPdv(true)], ['Q', 'Quantidade', 'mais', 5, () => quantidadePdv()], ['V', 'Vendas (reimprimir, enviar, nota)', 'busca', 2, () => pesquisaVendasPdv()],
 ['T', 'Tara', 'menos', 3, () => taraItemPdv()], ['C', 'Fidelidade / cashback', 'pessoa', 4, () => fidelidadePdv()],
 ['S', 'Sangria', 'menos', 3, () => sangriaNovaPdv()], ['B', 'Bloquear caixa', 'x', 5, () => bloquearPdv()]
];
// Botões que aparecem na tela: Configurações do PDV › Botões da tela (as teclas F continuam valendo mesmo sem o botão).
const BOTOES_PADRAO_PDV = ['F1', 'F2', 'F3', 'F4', 'F6', 'F8', 'F9', 'F10', 'F11', 'F12', 'D', 'R'];
const botaoLigadoPdv = k => { const v = cfgLer('pdv')['btn_' + k]; return v === undefined ? BOTOES_PADRAO_PDV.includes(k) : v === true; };
// Caixa só fiscal: a tecla da venda não fiscal (F6) não aparece; o botão vira F7 · Finalizar com NFC-e (segurança diante da fiscalização).
// Só não fiscal: sem F7. Operador escolhe: F6 e F7 à vista. Só fiscal: o F6 some e o F7 fica no lugar dele.
const botoesVisiveisPdv = () => { const mf = typeof modoFiscalPdv === 'function' ? modoFiscalPdv() : 'operador', f7 = BOTOES_PDV.find(x => x[0] === 'F7');
 let opc = BOTOES_PDV.filter(x => botaoLigadoPdv(x[0]) || (mf === 'fiscal' && x[0] === 'F6' && botaoLigadoPdv('F7')));
 if (mf === 'fiscal') opc = opc.filter(x => x[0] !== 'F7').map(x => x[0] === 'F6' ? f7 : x); else if (mf === 'naoFiscal') opc = opc.filter(x => x[0] !== 'F7');
 return opc; };
function desenharBotoesPdv() { el('pdvBotoes').hidden = !botoesVisiveisPdv().length; el('pdvBotoes').innerHTML = botoesVisiveisPdv().map(([k, t, i, c], n) => `<button type="button" class="pdv-btn" data-c="${c}" data-n="${n}" data-k="${esc(k)}" title="${esc(t)} (${esc(k)})">${icPdv(i)}<kbd>${esc(k)}</kbd><span>${esc(t)}</span></button>`).join(''); }
desenharBotoesPdv();
el('pdvBotoes').onclick = e => { const b = e.target.closest('[data-n]'); if (b) executarPdv(() => botoesVisiveisPdv()[Number(b.dataset.n)][4]()); };
const msgPdv = (t, erro = false) => { const m = el('pdvMsg'); m.textContent = t; m.style.color = erro ? '#ff8a8a' : 'var(--pdv-destaque)'; clearTimeout(msgPdv.t); if (t) msgPdv.t = setTimeout(() => { m.textContent = ''; }, 6000); };
async function executarPdv(fn) { try { await fn(); } catch (err) { logErros.gravar('pdv', err.message, err.stack); msgPdv(err.message, true); } finally { if (pdv.aberto && !document.querySelector('.pdv-dlg[open]')) el('pdvCodigo').focus(); } }
function falaPdv(t) {
 if (el('pdv').dataset.mascote === 'off' || el('pdv').dataset.anim === 'off') return;
 const f = el('pdvFala'); f.textContent = t; f.hidden = false; clearTimeout(falaPdv.t); falaPdv.t = setTimeout(() => { f.hidden = true; }, 3200);
}

// ---------- desenho ----------
function logoDoCliente() { const l = cfgLer('loja'); return typeof l.logo === 'string' && l.logo.startsWith('data:') ? l.logo : ''; }
function desenharPdv() {
 const loja = cfgLer('loja'), cx = pdv.caixa, venda = pdv.venda, itens = ativosPdv();
 el('pdvLogo').classList.toggle('com-imagem', !!logoDoCliente()); el('pdvLogo').innerHTML = logoDoCliente() ? `<img class="cliente" src="${esc(logoDoCliente())}" alt="Logo da loja">` : `<div class="sem-logo"><b>${esc(loja.fantasia || loja.razao || 'SUA LOJA')}</b><small>${esc([loja.cidade, loja.uf].filter(Boolean).join(' · '))}</small></div>`;
 el('pdvTel').textContent = (config.telefones ?? '').split('|')[0].trim();
 el('pdvEstado').textContent = !cx ? 'CAIXA FECHADO' : itens.length ? 'VENDA' : 'CAIXA ABERTO'; el('pdvEstado').classList.toggle('fechado', !cx);
 el('pdvInfo').innerHTML = cx ? `Caixa ${esc(cx.caixa)}<br>Abertura: ${dataBr(cx.data)}<br>Atendido por: ${esc(nomeUsuario())}` : `Caixa ${esc(caixaNumero())}<br>Caixa fechado<br>${esc(nomeUsuario())}`;
 el('pdvQtd').textContent = fmtQtd(pdv.qtd);
 el('pdvLista').innerHTML = itens.length ? itens.map((i, n) => `<div class="pdv-item ${n === pdv.sel ? 'sel' : ''} ${i.novo ? 'novo' : ''}" data-n="${n}"><span>${String(n + 1).padStart(3, '0')} - ${esc(i.descricao)}${i.obs ? `<small class="obs">${esc(i.obs)}</small>` : ''}${i.tara && typeof textoTara === 'function' ? `<small class="obs">${esc(textoTara(i))}</small>` : ''}<small>${esc(i.codigo)}${i.desconto ? ` · <span class="desc">desconto ${brl(i.desconto)}</span>` : ''}</small></span><span class="n">${fmtQtd(i.qtd)} ${esc(i.un)}</span><span class="n">${brl(i.preco)}</span><span class="n">${brl(subItemPdv(i))}</span></div>`).join('') : `<p class="pdv-vazio">${cx ? 'Passe o produto ou digite o código e tecle Enter.' : 'O caixa está fechado. Tecle Enter ou F12 para abrir o caixa.'}</p>`;
 for (const i of venda.itens) delete i.novo;
 el('pdvTotal').textContent = brl(totalPdv());
 el('pdvExtra').innerHTML = [venda.cliente.doc || venda.cliente.nome ? `Cliente: ${esc(venda.cliente.nome || 'consumidor')} ${esc(venda.cliente.doc)}` : '', venda.vendedor ? `Vendedor: ${esc(venda.vendedor.nome)}` : '', venda.descTotal ? `Desconto na venda: ${brl(venda.descTotal)}` : '', venda.servico?.pct ? `Taxa de serviço ${fmtNum(venda.servico.pct, venda.servico.pct % 1 ? 1 : 0)}%: ${brl(taxaServicoPdv())}` : '', venda.couvert?.valor ? `Couvert artístico (${venda.couvert.h + venda.couvert.m} pessoa${venda.couvert.h + venda.couvert.m === 1 ? '' : 's'}): ${brl(venda.couvert.valor)}` : '', venda.entrega ? `Entrega: ${esc(venda.entrega.nome)} · ${esc(venda.entrega.endereco)}, ${esc(venda.entrega.numero)} · taxa ${brl(venda.entrega.taxa || 0)}` : '', venda.obs ? `Obs.: ${esc(venda.obs)}` : ''].filter(Boolean).join('<br>');
 el('pdvRodape').textContent = `${config.empresa} - ${config.telefones}`;
 const hom = (loja.ambiente ?? 'Homologação') !== 'Produção', s = el('pdvSessao'); s.hidden = false; s.textContent = hom ? 'Esta é uma sessão não comercial.' : 'Ambiente de produção'; s.classList.toggle('real', !hom);
 const sel = el('pdvLista').querySelector('.pdv-item.sel'); sel?.scrollIntoView({block:'nearest'});
}
const horaPdv = () => { const d = new Date(); el('pdvHora').textContent = d.toLocaleDateString('pt-BR') + ' ' + d.toLocaleTimeString('pt-BR', {hour:'2-digit', minute:'2-digit'}); };

// ---------- janelas do PDV ----------
// Abre uma janela com os campos em HTML; devolve os valores (FormData) ou null se cancelar. `validar(valores)` devolve texto de erro para manter a janela aberta.
function janelaPdv({titulo, corpo, ok = 'Confirmar', validar = null, aviso: nota = '', aoAbrir = null, semOk = false}) {
 return new Promise(resolve => {
  const d = document.createElement('dialog'); d.className = 'pdv-dlg'; d.dataset.tema = el('pdv').dataset.tema;
  d.innerHTML = `<form method="dialog" novalidate><h2>${esc(titulo)}</h2>${nota ? `<p class="mudo">${esc(nota)}</p>` : ''}${corpo}<p class="erro" role="alert"></p><div class="rodape"><button type="button" data-x>Cancelar (Esc)</button>${semOk ? '' : `<button class="primario" type="submit">${esc(ok)}</button>`}</div></form>`;
  document.body.append(d);
  let fim = false; const sair = v => { if (fim) return; fim = true; try { d.close(); } catch { /* já fechada */ } d.remove(); resolve(v); };
  const f = d.querySelector('form');
  f.onsubmit = e => { e.preventDefault(); const v = Object.fromEntries(new FormData(f)); const erro = validar ? validar(v, d) : ''; if (erro) { d.querySelector('.erro').textContent = erro; return; } sair(v); };
  d.querySelector('[data-x]').onclick = () => sair(null);
  d.addEventListener('cancel', e => { e.preventDefault(); sair(null); });
  d.addEventListener('keydown', e => e.stopPropagation());
  d.showModal(); aoAbrir?.(d, sair); (d.querySelector('[autofocus]') ?? d.querySelector('input:not([type=checkbox]), select, textarea'))?.focus();
 });
}
const alertaPdv = (titulo, texto) => janelaPdv({titulo, corpo:`<div class="alerta-pdv"><div class="alerta-icone">!</div><p style="white-space:pre-line;margin:0">${esc(texto)}</p><small>Aperte [Esc] para continuar</small></div>`, ok:'Entendi', semOk:true});
const confirmarPdv = (titulo, texto, ok = 'Confirmar') => janelaPdv({titulo, corpo:`<p style="margin:0">${esc(texto)}</p>`, ok}).then(v => v !== null);

// ---------- entrada de código ----------
function acharProdutoPdv(txt) {
 const t = txt.trim(); if (!t) return null;
 const l = todosProdutos().filter(p => p.ativo && p.tipo !== 'insumo'), num = /^\d+$/.test(t) ? String(Number(t)) : null;
 return l.find(p => p.barras && p.barras === t) ?? l.find(p => p.codigo === t || (num !== null && p.codigo === num)) ?? l.find(p => p.referencia && norm(p.referencia) === norm(t)) ?? null;
}
function precoParaQtd(p, qtd) {
 let pr = precoAtual(p);
 if (p.precoAtacado > 0 && p.qtdAtacado > 0 && qtd >= p.qtdAtacado) pr = Math.min(pr, p.precoAtacado);
 if (p.preco3 > 0 && p.qtd3 > 0 && qtd >= p.qtd3) pr = Math.min(pr, p.preco3);
 return pr;
}
// Restaurante/bar (recursos opcionais): confere o dia de venda, pede o tamanho e aplica o happy hour. Vale para PDV, salão e delivery.
function escolherTamanhoPdv(p, ts) {
 return janelaPdv({titulo:`Tamanho · ${p.descricao}`, semOk:true, corpo:`<div class="tam-pdv" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px">${ts.map((t, i) => `<button type="button" data-tam="${esc(t.sigla)}" style="padding:16px 10px;font-size:17px;border-radius:10px"><small style="opacity:.7">${i + 1}</small><br><b>${esc(t.nome)}</b><br>${brl(t.preco)}</button>`).join('')}</div><p class="mudo" style="margin-top:8px">Clique no tamanho ou tecle o número.</p>`,
  aoAbrir:(d, sair) => { for (const b of d.querySelectorAll('[data-tam]')) b.onclick = () => sair({t:b.dataset.tam}); d.addEventListener('keydown', e => { const n = Number(e.key); if (n >= 1 && n <= ts.length) { e.preventDefault(); sair({t:ts[n - 1].sigla}); } }); d.querySelector('[data-tam]')?.focus(); }}).then(v => v?.t ?? null);
}
function conferirDiaVenda(p) { const rec = typeof recursosCardapio === 'function' ? recursosCardapio() : {}, m = regrasCardapio.bloqueioDia(p, new Date(), rec.happyHour); if (m) throw new ErroOperacao(m); }
async function regrasItemCardapio(p, canal, precoBase) {
 const rec = typeof recursosCardapio === 'function' ? recursosCardapio() : {};
 conferirDiaVenda(p);
 const ts = regrasCardapio.tamanhosDe(p, rec.tamanhos); let tam = '';
 if (ts.length) { tam = await escolherTamanhoPdv(p, ts); if (!tam) return null; }
 const r = regrasCardapio.precoItem(p, {canal, tamanho:tam, recursos:rec, precoBase});
 if (r.erro) throw new ErroOperacao(r.erro);
 return r;
}
// ---------- quantidade digitada e peso (Configurações do PDV › Quantidade e peso) ----------
// permitir: digita à vontade · senha: digitar pede a liberação do gerente · bloquear: só a balança (ou a etiqueta da balança).
const REGRAS_DIGITAR = [['permitir', 'Permitir digitar'], ['senha', 'Digitar só com liberação do gerente'], ['bloquear', 'Não permitir digitar']];
const regraPesoPdv = p => p.flags?.soBalanca ? 'bloquear' : (cfgLer('pdv').pesoDigitado || 'permitir');
async function conferirQtdDigitadaPdv(p, qtd) {
 const r = cfgLer('pdv').qtdFracionada || 'permitir';
 if (r === 'bloquear') throw new ErroOperacao(`Não é permitido digitar a quantidade de ${p.descricao} (${siglaUn(p)}).`, 'Use a balança ou a etiqueta da balança.');
 if (r === 'senha' && !await liberar('pdv', 'Quantidade digitada', `${p.descricao}: ${fmtNum(qtd, 3)} ${siglaUn(p)}`)) throw new ErroOperacao('Quantidade não liberada.');
}
// Produto de balança: lê o peso (sozinho quando é "Pesagem automática" ou quando digitar não é permitido); digitado segue a regra.
async function pesoItemPdv(p) {
 const regra = regraPesoPdv(p), auto = regra === 'bloquear' || p.flags.pesagemAuto, comTara = typeof taraCfg === 'function' && taraCfg() && tarasAtivas().length > 0; let lido = null;
 const v = await janelaPdv({titulo:`Peso · ${p.descricao}`, aviso:regra === 'bloquear' ? 'Este produto só aceita o peso da balança.' : regra === 'senha' ? 'Peso digitado pede a liberação do gerente.' : '',
  corpo:`<div class="linha"><label style="flex:1">Peso em ${esc(siglaUn(p))}<input name="q" inputmode="decimal" autofocus autocomplete="off"${regra === 'bloquear' ? ' readonly' : ''}></label><button type="button" class="botao" id="pesoLer">Ler da balança</button></div>${comTara ? selectTaraHtml(taraAutomatica()?.id || '') : ''}`,
  aoAbrir:d => { const q = d.querySelector('[name=q]'), ler = async () => { try { d.querySelector('.erro').textContent = 'Lendo a balança…'; lido = await lerBalancaPdv(); q.value = fmtNum(lido, 3); d.querySelector('.erro').textContent = ''; } catch (e) { lido = null; d.querySelector('.erro').textContent = e.message; } };
   d.querySelector('#pesoLer').onclick = ler; q.addEventListener('input', () => { lido = null; }); if (auto) ler(); },
  validar:v => { const n = numero(v.q); if (regra === 'bloquear' && lido === null) return 'Leia o peso na balança (botão Ler da balança).'; return n > 0 && Number.isFinite(n) ? '' : 'Informe o peso, como 0,350.'; }});
 if (!v) return null;
 const tara = comTara ? tarasAtivas().find(t => t.id === v.tara) ?? null : null, qtd = Math.round((numero(v.q) - kgTaraSel(tara)) * 1000) / 1000;
 if (!(qtd > 0)) throw new ErroOperacao(`A tara ${tara?.nome} é maior que o peso lido.`, 'Confira a tara escolhida ou pese de novo.');
 const bruto = numero(v.q);
 if (lido === null && regra === 'senha' && !await liberar('pdv', 'Peso digitado', `${p.descricao}: ${fmtNum(bruto, 3)} ${siglaUn(p)}`)) return null;
 if (lido === null) auditar('caixa', 'Peso digitado no PDV', `${p.descricao}: ${fmtNum(bruto, 3)} ${siglaUn(p)}`);
 return {qtd:bruto, tara};
}
const kgTaraSel = t => t ? Math.round(Number(t.pesoG || 0)) / 1000 : 0;
async function quantidadePdv() {
 const v = await janelaPdv({titulo:'Quantidade', corpo:`<label>Quantidade do próximo item<input name="q" inputmode="decimal" autofocus autocomplete="off" value="${fmtNum(pdv.qtd, pdv.qtd % 1 ? 3 : 0)}"></label>`, aviso:'Dica: digite 3* antes do código (ex.: 3*7891000) para lançar direto.', validar:x => numero(x.q) > 0 ? '' : 'Quantidade inválida.'});
 if (!v) return; if (cfgLer('pdv').qtdMultiplicar === false) throw new Error('Quantidade digitada está desligada neste caixa (Configurações do PDV › Quantidade e peso).');
 pdv.qtd = numero(v.q); pdv.qtdDigitada = true; desenharPdv();
}
async function adicionarItemPdv(p, qtd, {pesoDefinido = false, precoFixo = null} = {}) {
 if (!(qtd > 0)) throw new Error('Quantidade inválida.');
 if (precoFixo === null) conferirDiaVenda(p);
 if (typeof conferirLimiteSangriaPdv === 'function') conferirLimiteSangriaPdv();
 const digitada = !!pdv.qtdDigitada; pdv.qtdDigitada = false;
 let taraEsc = null;
 if (p.flags.balanca && !pesoDefinido) { const ps = await pesoItemPdv(p); if (!ps) return; qtd = ps.qtd; taraEsc = ps.tara; }
 else if (!pesoDefinido && digitada && unidadeFracionavel(p.unidadeId)) await conferirQtdDigitadaPdv(p, qtd);

 if (!unidadeFracionavel(p.unidadeId) && !Number.isInteger(qtd)) throw new Error(`${p.descricao} não aceita quantidade fracionada (${siglaUn(p)}).`);
 let preco = precoFixo ?? precoParaQtd(p, qtd);
 if (precoFixo === null && (p.flags.precoVariavel || !(preco > 0))) {
  const v = await janelaPdv({titulo:`Preço · ${p.descricao}`, corpo:'<label>Preço unitário (R$)<input name="v" inputmode="decimal" autofocus autocomplete="off"></label>', validar:v => (centavos(v.v) > 0 ? '' : 'Informe o preço, como 12,50.')});
  if (!v) return; preco = centavos(v.v);
 }
 let extra = {};
 if (precoFixo === null) { const rg = await regrasItemCardapio(p, 'pdv', preco); if (!rg) return; preco = rg.preco; extra = {descricao:rg.descricao, ...(rg.tamanho ? {tamanho:rg.tamanho} : {}), ...(rg.hh ? {hh:true, precoCheio:rg.precoCheio} : {})}; }
 pdv.venda.itens.push({uid:novoId(), produtoId:p.id, codigo:p.codigo, descricao:p.descricao, categoriaId:p.categoriaId, un:siglaUn(p), qtd, preco, desconto:0, custo:p.custo, obs:'', novo:true, ...extra});
 if (taraEsc) aplicarTaraItem(pdv.venda.itens[pdv.venda.itens.length - 1], taraEsc);
 pdv.sel = ativosPdv().length - 1; pdv.qtd = 1;
 if (p.estoque < qtd && p.tipo === 'venda') msgPdv(`Atenção: estoque de ${p.descricao} é ${fmtNum(p.estoque, 3)}.`, true); else msgPdv('');
 desenharPdv();
}
async function entradaPdv() {
 const inp = el('pdvCodigo'); let t = inp.value.trim(); inp.value = '';
 if (!pdv.caixa) { await abrirCaixaPdv(); return; }
 if (!t) return;
 const fn = t.match(/^\/(\d+)$|^(\d+)\/$/); // número + barra (ou barra + número): chama a função pelo código, como no caixa antigo
 if (fn) { const f = funcaoPdvPorCodigo(Number(fn[1] || fn[2])); if (!f) throw new Error(`Não há função ${fn[1] || fn[2]}. Veja a lista em F12.`); return executarFuncaoPdv(f); }
 const m = t.match(/^(\d+(?:[.,]\d+)?)\*(.*)$/);
 if (m) { if (cfgLer('pdv').qtdMultiplicar === false) throw new Error('Quantidade × código está desligada neste caixa (Configurações do PDV › Quantidade e peso).');
  const q = numero(m[1]); if (!(q > 0)) throw new Error('Quantidade inválida.'); pdv.qtd = q; pdv.qtdDigitada = true; t = m[2].trim(); desenharPdv(); if (!t) return; }
 const p = acharProdutoPdv(t);
 if (p) { await adicionarItemPdv(p, pdv.qtd); return; }
 const etq = itemDaEtiqueta(t); // etiqueta de balança (começa com 2): o peso já vem no código
 if (etq) { await adicionarItemPdv(etq.produto, etq.qtd, {pesoDefinido:true, precoFixo:etq.preco}); return; }
 if (/^[a-z]$/i.test(t)) return teclaLetraPdv(t.toLowerCase());
 if (/^\d+$/.test(t) && funcaoPdvPorCodigo(Number(t))) return executarFuncaoPdv(funcaoPdvPorCodigo(Number(t)));
 await pesquisarProdutoPdv(t);
}

// ---------- ações da venda ----------
async function pesquisarProdutoPdv(texto = '') {
 let achados = [], sel = 0;
 const v = await janelaPdv({titulo:'Pesquisar produto', ok:'Adicionar', corpo:`<label>Nome, código ou barras<input name="q" id="pqQ" autofocus autocomplete="off" value="${esc(texto)}"></label><div style="max-height:46vh;overflow:auto"><table><thead><tr><th>Código</th><th>Produto</th><th class="n">Preço</th><th class="n">Estoque</th></tr></thead><tbody id="pqL"></tbody></table></div>`,
  validar: () => (achados[sel] ? '' : 'Escolha um produto da lista.'),
  aoAbrir(d, sair) {
   const desenhar = () => { const q = norm(d.querySelector('#pqQ').value.trim()); achados = todosProdutos().filter(p => p.ativo && p.tipo !== 'insumo' && (!q || norm(`${p.codigo} ${p.descricao} ${p.barras} ${p.referencia}`).includes(q))).slice(0, 60); sel = Math.min(sel, Math.max(0, achados.length - 1));
    d.querySelector('#pqL').innerHTML = achados.map((p, n) => `<tr data-n="${n}" class="${n === sel ? 'pdv-sel' : ''}"><td>${esc(p.codigo)}</td><td>${esc(p.descricao)}</td><td class="n">${brl(precoAtual(p))}</td><td class="n">${fmtNum(p.estoque, 3)}</td></tr>`).join('') || '<tr><td colspan="4">Nada encontrado.</td></tr>'; };
   d.querySelector('#pqQ').oninput = () => { sel = 0; desenhar(); };
   d.addEventListener('keydown', e => { if (e.key === 'ArrowDown' && sel < achados.length - 1) { sel++; desenhar(); e.preventDefault(); } if (e.key === 'ArrowUp' && sel > 0) { sel--; desenhar(); e.preventDefault(); } });
   d.querySelector('#pqL').onclick = e => { const tr = e.target.closest('tr[data-n]'); if (tr) { sel = Number(tr.dataset.n); desenhar(); } };
   d.querySelector('#pqL').ondblclick = () => d.querySelector('form').requestSubmit();
   desenhar();
  }});
 if (v && achados[sel]) await adicionarItemPdv(achados[sel], pdv.qtd);
}
// Motivo do cancelamento (Configurações do PDV › Cancelamento › Exigir motivo, ligado de fábrica): sai na auditoria e no fechamento.
async function motivoCancelamentoPdv() {
 if (cfgLer('pdv').cancMotivo === false) return '';
 const v = await janelaPdv({titulo:'Motivo do cancelamento', ok:'Confirmar', corpo:'<label>Motivo<input name="m" maxlength="80" autofocus autocomplete="off" placeholder="Ex.: cliente desistiu, lançado errado"></label>', validar:x => x.m.trim().length >= 3 ? '' : 'Informe o motivo.'});
 return v ? v.m.trim() : null;
}
async function cancelarItemPdv() {
 const itens = ativosPdv(); if (!itens.length) { msgPdv('Não há item para cancelar.', true); return; }
 const i = itens[pdv.sel] ?? itens.at(-1);
 if (!(await confirmarPdv('Cancelar produto', `Cancelar o item ${String(itens.indexOf(i) + 1).padStart(3, '0')} · ${i.descricao}?`, 'Cancelar item'))) return;
 const motivo = await motivoCancelamentoPdv(); if (motivo === null) return;
 const aut = await liberar('pdv', 'Cancelar item', `${i.descricao} · ${brl(subItemPdv(i))}${motivo ? ' · ' + motivo : ''}`); if (!aut) return;
 i.cancelado = true; pdv.venda.cancelados.push({descricao:i.descricao, qtd:i.qtd, valor:subItemPdv(i), em:new Date().toISOString(), usuario:nomeUsuario(), autorizadoPor:aut, motivo});
 pdv.sel = Math.min(pdv.sel, ativosPdv().length - 1); desenharPdv(); msgPdv('Item cancelado.');
}
async function descontoItemPdv() {
 const itens = ativosPdv(); if (!itens.length) { msgPdv('Não há item para dar desconto.', true); return; }
 if (!await liberar('pdv', 'Dar desconto no item')) return;
 const i = itens[pdv.sel] ?? itens.at(-1), bruto = Math.round(i.qtd * i.preco);
 const v = await janelaPdv({titulo:`Desconto · ${i.descricao}`, aviso:`Valor do item: ${brl(bruto)}`, corpo:'<div class="linha"><label style="flex:1">Valor<input name="v" inputmode="decimal" autofocus autocomplete="off"></label><label>Tipo<select name="t"><option value="pct">%</option><option value="rs">R$</option></select></label></div>',
  validar: v => { const n = v.t === 'pct' ? numero(v.v) : centavos(v.v) / 100; if (!Number.isFinite(n) || n < 0) return 'Informe um valor válido.'; const d = v.t === 'pct' ? Math.round(bruto * n / 100) : Math.round(n * 100); return d >= bruto ? 'O desconto não pode zerar o item.' : ''; }});
 if (!v) return;
 const n = v.t === 'pct' ? numero(v.v) : centavos(v.v) / 100; i.desconto = v.t === 'pct' ? Math.round(bruto * n / 100) : Math.round(n * 100); desenharPdv();
}
async function descontoTotalPdv() {
 if (!ativosPdv().length) return; const sub = subtotalPdv();
 if (!await liberar('pdv', 'Dar desconto na venda')) return;
 const v = await janelaPdv({titulo:'Desconto na venda', aviso:`Subtotal: ${brl(sub)}`, corpo:'<div class="linha"><label style="flex:1">Valor<input name="v" inputmode="decimal" autofocus autocomplete="off"></label><label>Tipo<select name="t"><option value="pct">%</option><option value="rs">R$</option></select></label></div>',
  validar: v => { const n = v.t === 'pct' ? numero(v.v) : centavos(v.v) / 100; if (!Number.isFinite(n) || n < 0) return 'Informe um valor válido.'; const d = v.t === 'pct' ? Math.round(sub * n / 100) : Math.round(n * 100); return d >= sub ? 'O desconto não pode zerar a venda.' : ''; }});
 if (!v) return; const n = v.t === 'pct' ? numero(v.v) : centavos(v.v) / 100; pdv.venda.descTotal = v.t === 'pct' ? Math.round(sub * n / 100) : Math.round(n * 100); desenharPdv();
}
async function obsItemPdv() { const itens = ativosPdv(); if (!itens.length) return; const i = itens[pdv.sel] ?? itens.at(-1); const v = await janelaPdv({titulo:`Observação · ${i.descricao}`, corpo:`<label>Observação<input name="o" maxlength="80" autofocus autocomplete="off" value="${esc(i.obs)}"></label>`}); if (v) { i.obs = v.o.trim(); desenharPdv(); } }
async function obsTotalPdv() { const v = await janelaPdv({titulo:'Observação na venda', corpo:`<label>Observação<input name="o" maxlength="200" autofocus autocomplete="off" value="${esc(pdv.venda.obs)}"></label>`}); if (v) { pdv.venda.obs = v.o.trim(); desenharPdv(); } }
async function vendedorPdv() {
 const l = tabela('funcionarios').todos().filter(f => f.ativo !== false); if (!l.length) { msgPdv('Cadastre funcionários em Pessoas para escolher o vendedor.', true); return; }
 const v = await janelaPdv({titulo:'Vendedor', corpo:`<label>Vendedor<select name="f" autofocus><option value="">(nenhum)</option>${l.map(f => `<option value="${esc(f.id)}" ${pdv.venda.vendedor?.id === f.id ? 'selected' : ''}>${esc(f.nome)}</option>`).join('')}</select></label>`});
 if (v) { const f = tabela('funcionarios').porId(v.f); pdv.venda.vendedor = f ? {id:f.id, nome:f.nome} : null; desenharPdv(); }
}
// D, R, O e A valem sempre (como no caixa antigo); as letras novas só valem com o botão ligado em Botões da tela.
const LETRAS_OPC_PDV = {q:() => quantidadePdv(), v:() => pesquisaVendasPdv(), t:() => taraItemPdv(), c:() => fidelidadePdv(), s:() => sangriaNovaPdv(), b:() => bloquearPdv()};
const letraAtivaPdv = k => 'drao'.includes(k) || (k in LETRAS_OPC_PDV && botaoLigadoPdv(k.toUpperCase()));
function teclaLetraPdv(k) { if (k in LETRAS_OPC_PDV) return letraAtivaPdv(k) ? LETRAS_OPC_PDV[k]() : undefined; if (k === 'd') return descontoItemPdv(); if (k === 'r') return reimprimirPdv(); if (k === 'o') return obsItemPdv(); if (k === 'a') { msgPdv('Acréscimo ainda não está disponível no PDV da 2kStore.', true); } }
async function cancelarVendaPdv() {
 if (!ativosPdv().length) { msgPdv('Não há venda em andamento.', true); return; }
 if (pdv.venda.substitui) { if (await confirmarPdv('Descartar alteração', 'A venda original continua como está. Descartar a alteração?', 'Descartar')) { pdv.venda = novaVendaPdv(); pdv.sel = -1; desenharPdv(); } return; }
 const v = await janelaPdv({titulo:'Cancelar venda', aviso:`${ativosPdv().length} item(ns), total ${brl(totalPdv())}. A venda fica registrada como cancelada.`, ok:'Cancelar venda', corpo:'<label>Motivo<input name="m" autofocus autocomplete="off" maxlength="120"></label>', validar: v => (v.m.trim().length < 3 ? 'Informe o motivo.' : '')});
 if (!v) return;
 const autC = await liberar('pdv', 'Cancelar venda', `${ativosPdv().length} item(ns), ${brl(totalPdv())}`); if (!autC) return;
 tabela('vendas').salvar({numero:proximoNumeroVenda(), data:new Date().toISOString(), status:'cancelada', caixa:caixaNumero(), caixaSessao:pdv.caixa?.id ?? '', operador:nomeUsuario(), canal:'balcao', total:totalPdv(), desconto:0, motivo:v.m.trim(), autorizadoPor:autC, pagamentos:[], itens:itensParaGravar(), clienteNome:pdv.venda.cliente.nome});
 pdv.venda = novaVendaPdv(); pdv.sel = -1; pdv.qtd = 1; desenharPdv(); msgPdv('Venda cancelada.');
}
async function salvarVendaPdv() {
 if (!ativosPdv().length) { msgPdv('Não há venda para salvar.', true); return; }
 tabela('vendasSalvas').salvar({data:new Date().toISOString(), operador:nomeUsuario(), total:totalPdv(), venda:pdv.venda});
 pdv.venda = novaVendaPdv(); pdv.sel = -1; pdv.qtd = 1; desenharPdv(); msgPdv('Venda salva. Use F11 para puxar de volta.');
}
async function abrirCaixaPdv() {
 if (pdv.caixa) { msgPdv('O caixa já está aberto.'); return; }
 if (!await liberar('pdv', 'Abrir o caixa')) return;
 const cf = cfgLer('pdv'), obrig = cf.fundoObrigatorio === true, soma = cf.fundoSoma !== false;
 const v = await janelaPdv({titulo:`Abrir caixa ${caixaNumero()}`, ok:'Abrir caixa', aviso:`Informe o dinheiro que está na gaveta (fundo de caixa)${obrig ? '' : ', se houver'}. ${soma ? 'O fundo SOMA no saldo do caixa: no fechamento, conte a gaveta inteira.' : 'O fundo NÃO soma no saldo do caixa: no fechamento, conte a gaveta sem o fundo.'}`,
  corpo:`<label>Fundo de caixa (R$)${obrig ? '' : ' · opcional'}<input name="v" inputmode="decimal" autofocus autocomplete="off" value="${obrig ? '' : '0,00'}" placeholder="0,00"></label>`,
  validar:x => { const n = String(x.v).trim() === '' ? 0 : centavos(x.v); return !(n >= 0) || !Number.isFinite(n) ? 'Valor inválido.' : obrig && !(n > 0) ? 'Informe o fundo de caixa (obrigatório neste caixa).' : ''; }});
 if (!v) return;
 const u = sessaoAtual(), fundo = String(v.v).trim() === '' ? 0 : centavos(v.v);
 pdv.caixa = tabela('caixas').salvar({data:new Date().toISOString(), caixa:caixaNumero(), operador:nomeUsuario(), operadorId:u?.id || '', turno:'', abertura:fundo, fundoSoma:soma, suprimentos:0, sangrias:0, recebimentos:0, informado:null, aberto:true});
 falaPdv('Caixa aberto! Boas vendas!'); desenharPdv();
}
const vendasDoCaixa = c => tabela('vendas').todos().filter(v => v.caixaSessao === c.id && v.status === 'concluida');
const dinheiroDoCaixa = c => somar(vendasDoCaixa(c), v => somar((v.pagamentos ?? []).filter(p => p.tipo === 'Dinheiro'), p => p.valor));
const proximoNumeroVenda = () => (typeof svcProximoNumero === 'function' ? svcProximoNumero('venda') : null) ?? tabela('vendas').todos().reduce((m, v) => Math.max(m, Number(v.numero) || 0), 0) + 1;
// Rateia o desconto da venda entre os itens (a NFC-e e os relatórios precisam do desconto por item).
function itensParaGravar() {
 const lista = ativosPdv().map(i => ({produtoId:i.produtoId, codigo:i.codigo, descricao:i.descricao, categoriaId:i.categoriaId, qtd:i.qtd, preco:i.preco, desconto:i.desconto || 0, custo:i.custo, obs:i.obs, promocao:false}));
 let resto = pdv.venda.descTotal || 0; const base = somar(lista, i => Math.round(i.qtd * i.preco) - i.desconto);
 lista.forEach((i, n) => { if (!resto || !base) return; const liq = Math.round(i.qtd * i.preco) - i.desconto, parte = n === lista.length - 1 ? resto : Math.min(resto, Math.round((pdv.venda.descTotal || 0) * liq / base)); i.desconto += parte; resto -= parte; });
 return lista;
}
function formasAtivas() { return tabela('formasPagamento').todos().filter(f => f.ativa !== false); }
function janelaPagamento(total) {
 return new Promise(resolve => {
  const formas = formasAtivas(); if (!formas.length) { alertaPdv('Formas de pagamento', 'Cadastre as formas de pagamento em Vendas › Formas de pagamento.'); resolve(null); return; }
  const lanc = [], d = document.createElement('dialog'); d.className = 'pdv-dlg'; d.dataset.tema = el('pdv').dataset.tema;
  d.innerHTML = `<form method="dialog" novalidate><h2>Pagamento</h2><div class="linha" style="justify-content:space-between"><span>Total<br><span class="grande">${brl(total)}</span></span><span id="pgFalta" style="text-align:right"></span></div>
   <div class="formas" id="pgFormas">${formas.map((f, n) => `<button type="button" class="botao" data-f="${n}">${n < 9 ? `<small>${n + 1}</small> ` : ''}${esc(f.descricao)}</button>`).join('')}</div>
   <div class="linha"><label style="flex:1">Valor recebido (R$)<input id="pgValor" inputmode="decimal" autocomplete="off"></label>${formas.some(f => (f.parcelasMax || 1) > 1) ? '<label style="width:110px">Parcelas<input id="pgParc" inputmode="numeric" value="1" autocomplete="off"></label>' : ''}</div>
   <table><tbody id="pgL"></tbody></table><label class="chave"${typeof modoImpressaoPdv === 'function' && modoImpressaoPdv(pdv.tipoImp || 'cupom') !== 'tela' ? ' hidden' : ''}><input type="checkbox" id="pgImp" ${pdvPrefs.ler('imprimir', 'on') === 'on' ? 'checked' : ''}> Imprimir cupom</label>
   <p class="erro" id="pgErro" role="alert"></p><div class="rodape"><button type="button" id="pgCancela">Voltar (Esc)</button><button type="submit" class="primario" id="pgOk" disabled>Concluir venda (Enter)</button></div></form>`;
  document.body.append(d); let fim = false; const sair = v => { if (fim) return; fim = true; if (!v) for (const l of lanc) if (l.tef && typeof tefDesfazer === 'function') tefDesfazer(l.tef); try { d.close(); } catch { /* fechada */ } d.remove(); resolve(v); };
  const pago = () => somar(lanc, l => l.recebido), falta = () => Math.max(0, total - pago());
  const desenhar = () => {
   d.querySelector('#pgFalta').innerHTML = falta() > 0 ? `Falta<br><span class="grande">${brl(falta())}</span>` : `Troco<br><span class="grande">${brl(pago() - total)}</span>`;
   d.querySelector('#pgL').innerHTML = lanc.map((l, n) => `<tr><td>${esc(l.forma.descricao)}${l.parcelas > 1 ? ` · ${l.parcelas}x de ${brl(Math.round(l.recebido / l.parcelas))}` : ''}</td><td class="n">${brl(l.recebido)}</td><td class="n"><button type="button" class="botao" data-r="${n}" aria-label="Remover">×</button></td></tr>`).join('');
   d.querySelector('#pgOk').disabled = falta() > 0; d.querySelector('#pgValor').value = falta() > 0 ? reais(falta()).replace('.', ',') : '';
  };
  const adicionar = n => {
   const f = formas[n]; if (!f) return; const err = d.querySelector('#pgErro'); err.textContent = '';
   if (falta() <= 0) { err.textContent = 'O valor já está pago. Remova um pagamento ou conclua.'; return; }
   const v = centavos(d.querySelector('#pgValor').value || '0'); if (!(v > 0) || !Number.isFinite(v)) { err.textContent = 'Informe o valor recebido.'; return; }
   if (f.geraReceber && !pdv.venda.cliente.nome) { err.textContent = 'Para vender a prazo informe o cliente (F4) antes de finalizar.'; return; }
   if (v > falta() && f.troco === false) { err.textContent = `${f.descricao} não permite troco: o valor passa de ${brl(falta())}.`; return; }
   if (v > falta() && f.tipo !== 'Dinheiro' && f.troco !== true && f.tipo !== 'Outros') { err.textContent = `Só dinheiro gera troco. Digite até ${brl(falta())}.`; return; }
   // Pix: mostra o QR Code com o valor (e a chave); com o banco ligado, confirma sozinho.
   if (/pix/i.test(f.tipo) && (f.pixChave || f.pixAuto) && typeof cobrarPixPdv === 'function') { if (v > falta()) { err.textContent = `Pix não gera troco: digite até ${brl(falta())}.`; return; } cobrarPixPdv(f, v).then(r => { if (r && !fim) { lanc.push({forma:f, recebido:v, pix:r}); desenhar(); } }); return; }
   if (f.integrado && typeof tefAtivo === 'function' && tefAtivo() && /cr[eé]dito|d[eé]bito/i.test(f.tipo)) { tefLancar(d, f, v).then(t => { if (t && !fim) { lanc.push({forma:f, recebido:v, tef:t}); desenhar(); } else if (t) tefDesfazer(t); }); return; }
   const pq = d.querySelector('#pgParc'), parcelas = (f.parcelasMax || 1) > 1 && pq ? Math.max(1, Math.floor(Number(pq.value) || 1)) : 1;
   if (parcelas > (f.parcelasMax || 1)) { err.textContent = `${f.descricao}: no máximo ${f.parcelasMax || 1} parcela(s).`; return; }
   lanc.push({forma:f, recebido:v, parcelas}); if (pq) pq.value = '1'; desenhar();
  };
  d.querySelector('#pgFormas').onclick = e => { const b = e.target.closest('[data-f]'); if (b) adicionar(Number(b.dataset.f)); };
  d.querySelector('#pgL').onclick = e => { const b = e.target.closest('[data-r]'); if (b) { const [x] = lanc.splice(Number(b.dataset.r), 1); if (x?.tef) tefDesfazer(x.tef); desenhar(); } };
  d.addEventListener('keydown', e => { e.stopPropagation(); if (/^[1-9]$/.test(e.key) && document.activeElement?.id !== 'pgValor') adicionar(Number(e.key) - 1); if (e.key === 'Enter' && document.activeElement?.id === 'pgValor') { e.preventDefault(); if (falta() > 0) { const n = formas.findIndex(f => f.tipo === 'Dinheiro'); adicionar(n >= 0 ? n : 0); } } });
  d.querySelector('form').onsubmit = e => { e.preventDefault(); if (falta() > 0) return; sair({lanc, troco:pago() - total, imprimir:d.querySelector('#pgImp').checked}); };
  d.querySelector('#pgCancela').onclick = () => sair(null); d.addEventListener('cancel', e => { e.preventDefault(); sair(null); });
  d.showModal(); desenhar(); d.querySelector('#pgValor').focus(); d.querySelector('#pgValor').select();
 });
}
function gravarVendaPdv(pg, comNota) {
 const itens = itensParaGravar(), total = totalPdv(), numeroV = proximoNumeroVenda(); let trocoRest = pg.troco;
 // Alteração de venda: a original vira "alterada" (estoque volta) e a nova guarda o histórico do que mudou, quem, quando e por quê.
 let alteracao = null;
 if (pdv.venda.substitui) { const o = tabela('vendas').porId(pdv.venda.substitui); if (o && o.status === 'concluida') {
  alteracao = {de:o.numero, deId:o.id, em:new Date().toISOString(), por:nomeUsuario(), motivo:pdv.venda.motivoAlteracao || '', autorizadoPor:pdv.venda.autorizadoAlteracao || '', totalAntes:o.total, ...diferencaItens(o.itens ?? [], itens)};
  anularVendaGravada(o, 'Venda alterada no caixa' + (alteracao.motivo ? ': ' + alteracao.motivo : ''), 'alterada'); } }
 const pagamentos = pg.lanc.map(l => { let valor = l.recebido; if (trocoRest > 0 && l.forma.tipo === 'Dinheiro') { const t = Math.min(trocoRest, valor); valor -= t; trocoRest -= t; }
  // Taxa e recebimentos pela configuração da forma (mesma regra da conciliação e da 2Kcloud). Sem configuração, vale o prazo de costume.
  const f = l.forma, temCfg = ['taxaPct', 'taxaFixa', 'prazoDias', 'taxasParcelas'].some(k => Number(f[k]) > 0 || (k === 'taxasParcelas' && f[k]));
  const tx = CALC.taxasDaForma(temCfg ? f : {...f, prazoDias:/cr[eé]dito/i.test(f.tipo) ? 30 : /d[eé]bito/i.test(f.tipo) ? 1 : 0}, valor, l.parcelas || 1, hoje());
  return {forma:f.descricao, tipo:f.tipo, valor, parcelas:tx.parcelas, taxaPct:tx.pct, taxa:tx.taxa, liquido:tx.liquido, previsto:tx.recebimentos[0].dia, recebimentos:tx.recebimentos,
   recebido:tx.recebimentos.length === 1 && tx.recebimentos[0].dias === 0 && !f.geraReceber ? tx.liquido : 0, conta:f.contaDestino || '', ...(l.tef ? {tef:tefResumo(l.tef)} : {}), ...(l.pix ? {pix:l.pix} : {})}; }).filter(p => p.valor > 0);
 for (const x of (pdv.venda.parciais ?? []).slice().reverse()) pagamentos.unshift({forma:x.forma, tipo:x.tipo, valor:x.valor, taxa:0, previsto:x.previsto, recebido:x.recebido, ...(x.ref ? {ref:x.ref} : {})});
 const venda = tabela('vendas').salvar({numero:numeroV, contaId:pdv.venda.contaId ?? '', deliveryId:pdv.venda.deliveryId ?? '', origemConta:pdv.venda.origemConta ?? '', data:new Date().toISOString(), status:'concluida', caixa:caixaNumero(), caixaSessao:pdv.caixa.id, operador:nomeUsuario(), vendedorId:pdv.venda.vendedor?.id ?? '', vendedor:pdv.venda.vendedor?.nome ?? '', clienteNome:pdv.venda.cliente.nome, clienteDoc:pdv.venda.cliente.doc, canal:pdv.venda.entrega ? 'delivery' : pdv.venda.tipoConta === 'comanda' ? 'comanda' : pdv.venda.contaId ? 'mesa' : 'balcao', entrega:pdv.venda.entrega ?? null, ...(pdv.venda.servico?.pct ? {taxaServico:{pct:pdv.venda.servico.pct, valor:taxaServicoPdv()}} : {}), ...(couvertPdv() ? {couvert:{...pdv.venda.couvert}} : {}), ...(pdv.venda.mesa ? {mesa:pdv.venda.mesa, garcom:pdv.venda.garcom || ''} : {}), substituiu:pdv.venda.substitui ? 'sim' : '', desconto:somar(itens, i => i.desconto), devolvido:0, total, troco:Math.max(0, pg.troco), obs:pdv.venda.obs, pagamentos, itens, cancelados:pdv.venda.cancelados, fiscal:comNota ? 'solicitada' : 'nao', ...(alteracao ? {alteracao} : {})});
 if (alteracao) tabela('vendas').salvar({id:alteracao.deId, substituidaPor:venda.id, substituidaPorNumero:venda.numero});
 if (pdv.venda.deliveryId && typeof deliveryConcluido === 'function') { try { deliveryConcluido(pdv.venda.deliveryId, venda); } catch (e) { logErros.gravar('delivery-fim', e.message, e.stack); } }
 if (pdv.venda.contaId && typeof salaoContaPaga === 'function') { try { salaoContaPaga(pdv.venda.contaId, venda); } catch (e) { logErros.gravar('salao-paga', e.message, e.stack); } }
 for (const i of itens) { try { const p = porIdProduto(i.produtoId); if (!p) continue;
  if (p.flags.estoqueComposto && p.componentes.length) for (const c of p.componentes) movimentar(c.produtoId, 'venda', -Math.round(c.qtd * i.qtd * 1000) / 1000, `Venda ${numeroV}`, {permiteNegativo:true});
  else movimentar(p, 'venda', -i.qtd, `Venda ${numeroV}`, {permiteNegativo:true}); } catch (e) { logErros.gravar('pdv-estoque', e.message, e.stack); } }
 // Crédito loja / fiado: uma conta a receber por parcela (prazo do cliente para a primeira, intervalo da forma entre as demais).
 for (const l of pg.lanc.filter(x => x.forma.geraReceber)) { const cad = achaClienteDocPdv(pdv.venda.cliente.doc), n = Math.max(1, l.parcelas || 1), base = Math.floor(l.recebido / n), prim = cad?.prazoDias || l.forma.prazoDias || 30, intv = l.forma.intervaloParcelas || 30;
  for (let k = 0; k < n; k++) tabela('contasReceber').salvar({cliente:pdv.venda.cliente.nome || cad?.nome || '', clienteId:cad?.id ?? '', clienteDoc:pdv.venda.cliente.doc, titulo:`Venda ${numeroV}${n > 1 ? ` · parcela ${k + 1}/${n}` : ''}`, tipo:'', emissao:hoje(), vencimento:somaDias(hoje(), prim + k * intv), valor:k === n - 1 ? l.recebido - base * (n - 1) : base, vendaId:venda.id, parcela:k + 1, parcelas:n}); }
 return venda;
}
// Cupom de conferência no modelo escolhido (Configurações › Modelos de documentos), com logo da loja e assinatura K'INFOR.
// Taxa de entrega, taxa de serviço e couvert artístico da venda gravada, para os documentos e o fechamento.
const acrescimosVenda = v => [v.entrega?.taxa ? {nome:'Taxa de entrega', valor:v.entrega.taxa} : null, v.taxaServico?.valor ? {nome:`Taxa de serviço (${fmtNum(v.taxaServico.pct, v.taxaServico.pct % 1 ? 1 : 0)}%)`, valor:v.taxaServico.valor} : null,
 v.couvert?.valor ? {nome:`Couvert artístico (${(v.couvert.h || 0) + (v.couvert.m || 0)}p)`, valor:v.couvert.valor} : null].filter(Boolean);
function cupomVenda(v, segundaVia = false) {
 const n = v.notaId ? tabela('notasFiscais').porId(v.notaId) : null;
 return cupomHtml({...v, acrescimos:acrescimosVenda(v), itens:v.itens.map(i => { const pr = porIdProduto(i.produtoId); return {...i, codigo:i.codigo || pr?.codigo || '', descReduzida:pr?.descAlt || ''}; })},
  {segundaVia, nota:n, rodape:cfgLer('pdv').rodape || '', parcelas:tabela('contasReceber').todos().filter(r => r.vendaId === v.id).sort((a, b) => (a.parcela || 0) - (b.parcela || 0)), tributos:typeof tribCfg === 'function' && tribCfg().cupom && tribCfg().modo !== 'nunca' ? tributosDaVenda(v.itens) : null, barras:i => porIdProduto(i.produtoId)?.barras || ''});
}
function imprimirCupom(v, forcar = false) {
 const c = impressoraCfg(); if (!c.ativa && !forcar) return Promise.resolve();
 const mm = parseInt(c.bobina) || 80, corpo = cupomVenda(v, forcar) + '<br>'.repeat(Math.max(0, c.linhasEntre));
 const css = `body{margin:0 ${c.mDir}mm 0 ${c.mEsq}mm}${CSS_DOCUMENTOS}.cupom{width:${mm - 8 - c.mEsq - c.mDir}mm;line-height:${1.25 + c.espacoLinhas * .15}}`;
 return Promise.resolve(c.confirmar && !forcar ? confirmarPdv('Imprimir cupom', 'Imprimir o cupom desta venda?', 'Imprimir') : true).then(ok => ok && imprimirHtml(corpo, 'Cupom ' + v.numero, css, `@page{margin:3mm;size:${mm}mm auto}`));
}
async function finalizarPdv(comNota) {
 if (!pdv.caixa) { await abrirCaixaPdv(); return; }
 if (!ativosPdv().length) { msgPdv('Não há item na venda.', true); return; }
 const mf = typeof modoFiscalPdv === 'function' ? modoFiscalPdv() : 'operador';
 if (comNota && mf === 'naoFiscal') { msgPdv('Este caixa está configurado só para venda não fiscal: finalize com F6. A nota, se o cliente pedir, sai depois em F12 › 57.', true); return; }
 const direto = mf === 'fiscal' && !comNota; if (direto) comNota = true; // toda venda emite NFC-e: F6 e F7 fazem o mesmo
 const nfe = comNota === 'nfe', dest55 = nfe ? pdv.nfeDest : null; pdv.nfeDest = null; pdv.tipoImp = nfe ? 'nfe' : comNota ? 'nfce' : 'cupom';
 if (comNota && !nfe && taxaEntregaPdv()) throw new Error('Entrega com taxa ainda não gera NFC-e pelo 2KPDV. Use F6 (sem nota) ou emita a nota depois em Notas fiscais.');
 if (comNota && !nfe && !direto && !(await confirmarPdv('NFC-e', 'Finalizar e emitir a NFC-e desta venda?', 'Sim, emitir'))) return;
 if (comNota && !nfe && cfgLer('pdv').perguntarCpf === true && !pdv.venda.cliente.doc) await clientePdv(true); // opção do PDV: perguntar CPF/CNPJ na nota
 const jaPago = (pdv.venda.parciais ?? []).reduce((t, x) => t + x.valor, 0), devido = Math.max(0, totalPdv() - jaPago);
 const pg = devido > 0 ? await janelaPagamento(devido) : {lanc:[], troco:0, imprimir:false}; if (!pg) return;
 // Venda a prazo (forma que gera conta a receber): cliente obrigatório, não bloqueado e dentro do limite de crédito (ou liberação do gerente).
 const prazo = somar(pg.lanc.filter(x => x.forma.geraReceber), x => x.recebido);
 if (prazo > 0) {
  const c = pdv.venda.cliente, cad = achaClienteDocPdv(c.doc) ?? tabela('pessoas').todos().find(p => c.nome && norm(p.nome) === norm(c.nome));
  if (!c.doc && !c.nome) { msgPdv('Venda a prazo precisa do cliente (F12 › 40 · Informar cliente).', true); return; }
  if (cad?.bloqueado) { msgPdv(`${cad.nome} está bloqueado para venda a prazo (cadastro do cliente).`, true); return; }
  if (!await liberar('pdv', 'Venda fiado', `${c.nome || c.doc} · ${brl(prazo)}`)) return;
  const aberto = somar(tabela('contasReceber').todos().filter(r => cad && (r.clienteId === cad.id || norm(r.cliente) === norm(cad.nome)) && !(r.pago >= r.valor)), r => (r.valor || 0) - (r.pago || 0));
  if (cad?.limiteCredito > 0 && aberto + prazo > cad.limiteCredito) {
   const aut = await liberar('pdv', 'Liberar acima do limite de crédito', `${cad.nome}: limite ${brl(cad.limiteCredito)}, em aberto ${brl(aberto)}, esta venda ${brl(prazo)}`);
   if (!aut) return;
   auditar('financeiro', 'Venda acima do limite de crédito', `${cad.nome}: limite ${brl(cad.limiteCredito)}, em aberto ${brl(aberto)}, venda ${brl(prazo)}`, {autorizadoPor:aut, gravidade:'alta'});
  }
 }
 pdvPrefs.gravar('imprimir', pg.imprimir ? 'on' : 'off');
 const venda = gravarVendaPdv(pg, comNota), doc = pdv.venda.cliente.doc;
 if (typeof tefConfirmarVenda === 'function') tefConfirmarVenda(pg.lanc);
 pdv.venda = novaVendaPdv(); pdv.sel = -1; pdv.qtd = 1; desenharPdv(); falaPdv(pg.troco > 0 ? `Troco: ${brl(pg.troco)}` : 'Venda finalizada!'); msgPdv(`Venda ${venda.numero} finalizada${pg.troco > 0 ? ' · troco ' + brl(pg.troco) : ''}.`);
 const imp = typeof deveImprimirPdv === 'function' ? t => deveImprimirPdv(t, pg.imprimir) : async () => pg.imprimir, envio = () => typeof perguntaEnvioPdv === 'function' && perguntaEnvioPdv() ? enviarVendaClientePdv(tabela('vendas').porId(venda.id) ?? venda, {aoFinalizar:true}) : null;
 if (typeof aposGravarVendaPdv === 'function') await aposGravarVendaPdv(venda);
 if (typeof avisoLimiteSangriaPdv === 'function') await avisoLimiteSangriaPdv();
 if (!comNota) { if (await imp('cupom')) { const f = docPrefs().vendaFinal || 'cupom'; if (f !== 'a4') imprimirCupom(tabela('vendas').porId(venda.id) ?? venda); if (f !== 'cupom') verVendaA4(venda); } await envio(); return; }
 if (nfe) { // NF-e modelo 55 direto do caixa (F12 › 56): o destinatário já foi conferido antes do pagamento
  try { await emitirNfeDaVendaPdv(venda, dest55); }
  catch (e) { tabela('vendas').salvar({id:venda.id, fiscal:'pendente'}); await alertaPdv('NF-e não emitida', `A venda ${venda.numero} foi gravada, mas a NF-e não saiu:\n${e.message}\n\nUse F12 › 57 · Transformar venda em NFC-e ou NF-e para tentar de novo.`); }
  return;
 }
 if (comNota) {
  msgPdv(`Venda ${venda.numero} gravada. Emitindo a NFC-e…`);
  try {
   const n = await emitirNfceDeVenda(venda, doc); tabela('vendas').salvar({id:venda.id, notaId:n.id, fiscal:situacaoFiscal(n)});
   if (n.status === 'autorizada') { msgPdv(`NFC-e ${n.numero} autorizada. Protocolo ${n.protocolo}.`); if (await imp('nfce')) imprimirCupom(tabela('vendas').porId(venda.id) ?? venda); await envio(); }
   else if (n.status === 'contingencia') { msgPdv(`SEFAZ fora do ar: NFC-e ${n.numero} emitida em CONTINGÊNCIA. O DANFC-e de contingência sai pela impressora do ACBr e a nota é transmitida sozinha quando a SEFAZ voltar.`, true); await envio(); }
   else await alertaPdv('NFC-e não autorizada', `A venda ${venda.numero} foi gravada, mas a SEFAZ respondeu:\n${n.cstat} ${n.motivo}\n\nUse F12 › Notas pendentes para tentar de novo.`);
  } catch (e) { tabela('vendas').salvar({id:venda.id, fiscal:'pendente'}); await alertaPdv('NFC-e não emitida', `A venda ${venda.numero} foi gravada, mas a nota não saiu:\n${e.message}\n\nUse F12 › Notas pendentes para tentar de novo.`); }
 }
}
async function notasPendentesPdv() {
 const l = tabela('vendas').todos().filter(v => v.fiscal === 'pendente' && v.status === 'concluida').sort((a, b) => b.data.localeCompare(a.data));
 if (!l.length) { msgPdv('Não há NFC-e pendente.'); return; }
 let sel = 0;
 const v = await janelaPdv({titulo:'NFC-e pendentes', ok:'Emitir de novo', aviso:'Se a nota ficou pendente por falha de comunicação, consulte em Notas fiscais antes de emitir de novo para não duplicar.', corpo:'<table><tbody id="npL"></tbody></table>', validar:() => '',
  aoAbrir(d) { const des = () => { d.querySelector('#npL').innerHTML = l.map((x, n) => `<tr data-n="${n}" class="${n === sel ? 'pdv-sel' : ''}"><td>Venda ${esc(x.numero)}</td><td>${dataHoraBr(x.data)}</td><td class="n">${brl(x.total)}</td></tr>`).join(''); }; d.querySelector('#npL').onclick = e => { const tr = e.target.closest('tr'); if (tr) { sel = Number(tr.dataset.n); des(); } }; des(); }});
 if (!v) return; const venda = l[sel];
 const antiga = tabela('notasFiscais').todos().find(n => n.vendaId === venda.id && n.status === 'pendente'); if (antiga) tabela('notasFiscais').salvar({id:antiga.id, status:'rejeitada', motivo:(antiga.motivo ?? '') + ' (substituída por nova tentativa)'});
 const n = await emitirNfceDeVenda(venda, venda.clienteDoc); tabela('vendas').salvar({id:venda.id, notaId:n.id, fiscal:situacaoFiscal(n)}); msgPdv(`NFC-e: ${n.cstat} ${n.motivo}`, n.status !== 'autorizada');
}
async function aparenciaPdv() {
 const atual = () => ({tema:pdvPrefs.ler('tema', 'kstore'), modelo:pdvPrefs.ler('modelo', 'classico')});
 await janelaPdv({titulo:'Aparência do PDV', ok:'Fechar', semOk:false, aviso:'A mudança vale na hora e fica salva neste computador. Em computador fraco, desligue as animações e o mascote.',
  corpo:`<h3 style="margin:0">Cores</h3><div class="temas" id="apT">${PDV_TEMAS.map(t => `<button type="button" class="tema" role="radio" data-t="${t.id}" aria-checked="false"><div class="amostra">${t.cores.map(c => `<i style="background:${c}"></i>`).join('')}</div>${esc(t.nome)}</button>`).join('')}</div>
  <h3 style="margin:6px 0 0">Modelo da tela</h3><div class="temas" id="apM">${PDV_MODELOS.map(m => `<button type="button" class="modelo" role="radio" data-m="${m.id}" aria-checked="false"><div class="mini" style="grid-template-columns:${m.grade}"><i></i><i></i></div><b>${esc(m.nome)}</b><br><span style="opacity:.8">${esc(m.desc)}</span></button>`).join('')}</div>
  <h3 style="margin:6px 0 0">Visual de mesas, comandas e delivery</h3><div class="linha">${[['mesa', 'Mesas'], ['comanda', 'Comandas'], ['delivery', 'Delivery']].map(([k, n]) => `<label>${n}<select data-vis="${k}"><option value="cards">Cards</option><option value="baloes">Balões</option><option value="lista">Lista</option></select></label>`).join('')}</div>
  <label class="chave"><input type="checkbox" id="apAnim"> Animações (movimento e brilho)</label><label class="chave"><input type="checkbox" id="apMasc"> Mostrar o robô mascote</label><label class="chave"><input type="checkbox" id="apLogo"> Mostrar a logo do cliente</label>
  <div class="linha"><label>Tamanho das letras<select id="apFonte"><option value="normal">Normal</option><option value="grande">Grande</option></select></label><label>Número deste caixa<input id="apCaixa" maxlength="3" inputmode="numeric" style="width:90px"></label></div>`,
  aoAbrir(d) {
   const marcar = () => { const a = atual(); d.querySelectorAll('[data-t]').forEach(b => b.setAttribute('aria-checked', b.dataset.t === a.tema)); d.querySelectorAll('[data-m]').forEach(b => b.setAttribute('aria-checked', b.dataset.m === a.modelo)); d.dataset.tema = a.tema; };
   d.querySelector('#apAnim').checked = el('pdv').dataset.anim === 'on'; d.querySelector('#apMasc').checked = el('pdv').dataset.mascote === 'on'; d.querySelector('#apLogo').checked = el('pdv').dataset.logo === 'on'; d.querySelector('#apFonte').value = el('pdv').dataset.fonte; d.querySelector('#apCaixa').value = caixaNumero();
   d.querySelector('#apT').onclick = e => { const b = e.target.closest('[data-t]'); if (b) { pdvPrefs.gravar('tema', b.dataset.t); aplicarAparenciaPdv(); marcar(); } };
   d.querySelector('#apM').onclick = e => { const b = e.target.closest('[data-m]'); if (b) { pdvPrefs.gravar('modelo', b.dataset.m); aplicarAparenciaPdv(); marcar(); } };
   d.querySelector('#apAnim').onchange = e => { pdvPrefs.gravar('anim', e.target.checked ? 'on' : 'off'); aplicarAparenciaPdv(); };
   d.querySelector('#apMasc').onchange = e => { pdvPrefs.gravar('mascote', e.target.checked ? 'on' : 'off'); aplicarAparenciaPdv(); };
   d.querySelector('#apLogo').onchange = e => { pdvPrefs.gravar('logo', e.target.checked ? 'on' : 'off'); aplicarAparenciaPdv(); };
   d.querySelector('#apFonte').onchange = e => { pdvPrefs.gravar('fonte', e.target.value); aplicarAparenciaPdv(); };
   d.querySelector('#apCaixa').onchange = e => { const n = soDigitos(e.target.value) || '1'; if (pdv.caixa && n !== caixaNumero()) { e.target.value = caixaNumero(); return; } pdvPrefs.gravar('caixa', n); desenharPdv(); };
   for (const sel of d.querySelectorAll('[data-vis]')) { sel.value = visPdv(sel.dataset.vis); sel.onchange = () => { pdvPrefs.gravar('vis-' + sel.dataset.vis, sel.value); aplicarVisPdv(); }; }
   marcar();
  }});
 aplicarAparenciaPdv(); desenharPdv();
}

// ---------- teclado ----------
const TECLAS_PDV = {F1:0, F2:1, F3:2, F4:3, F6:4, F8:5, F9:6, F10:7, F11:8, F12:9};
document.addEventListener('keydown', e => {
 if (!pdv.aberto || pdv.bloqueado || document.querySelector('.pdv-dlg[open], #salao.aberto, #delivery.aberto')) return;
 const k = e.key;
 if (k in TECLAS_PDV && !e.ctrlKey && !e.altKey) { e.preventDefault(); executarPdv(() => BOTOES_PDV[TECLAS_PDV[k]][4]()); return; }
 if (k === 'F7') { e.preventDefault(); executarPdv(() => finalizarPdv(true)); return; }
 if (k === 'Escape') { e.preventDefault(); executarPdv(menuPdv); return; }
 if ((e.ctrlKey && k.toLowerCase() === 'o')) { e.preventDefault(); executarPdv(obsTotalPdv); return; }
 if (k === 'ArrowDown' || k === 'ArrowUp') { const n = ativosPdv().length; if (n) { pdv.sel = Math.max(0, Math.min(n - 1, (pdv.sel < 0 ? n - 1 : pdv.sel) + (k === 'ArrowDown' ? 1 : -1))); desenharPdv(); } e.preventDefault(); return; }
 if (k === 'Enter' && e.target === el('pdvCodigo')) { e.preventDefault(); executarPdv(entradaPdv); return; }
 if (!e.ctrlKey && !e.altKey && !e.metaKey && /^[a-z]$/i.test(k) && el('pdvCodigo').value === '' && letraAtivaPdv(k.toLowerCase()) && pdv.caixa) { e.preventDefault(); executarPdv(() => teclaLetraPdv(k.toLowerCase())); }
}, true);
el('pdvLista').onclick = e => { const it = e.target.closest('[data-n]'); if (it) { pdv.sel = Number(it.dataset.n); desenharPdv(); } };
el('pdv').addEventListener('click', e => { if (!e.target.closest('button, .pdv-item, input, dialog')) el('pdvCodigo').focus(); });

// ---------- abrir e fechar o PDV ----------
function abrirPdv() {
 if (pdv.aberto) return;
 pdv.aberto = true; pdv.caixa = caixaAbertoPdv(); aplicarAparenciaPdv(); el('pdv').classList.add('aberto'); document.body.classList.add('pdv-ativo'); document.title = '2KPDV'; trocarIconeAba('assets/icones/2kpdv-256.png');
 desenharBotoesPdv(); desenharPdv(); horaPdv(); pdv.relogio = setInterval(horaPdv, 20000);
 el('pdvCodigo').focus(); if (!pdv.caixa) msgPdv('Caixa fechado. Tecle Enter para abrir o caixa.', true); else falaPdv('Pronto para vender!');
 if (typeof ajustarPdvModulos === 'function') ajustarPdvModulos();
 if (typeof tefAtivo === 'function' && tefAtivo()) setTimeout(() => tefChamar({acao:'pendentes'}, 8000).then(r => { if (r.ok && r.pendentes.length) msgPdv(`${r.pendentes.length} transação(ões) TEF pendente(s): use a função 88.`, true); }).catch(() => {}), 2500);
 if (typeof mostrarAvisoCertificado === 'function' && cfgLer('loja').idCsc) setTimeout(() => mostrarAvisoCertificado('pdv'), 1500);
}
function trocarIconeAba(h) { const i = document.getElementById('icone'); if (i) i.href = h; }
function fecharPdv() { if (!pdv.aberto) return; trocarIconeAba('assets/icones/2kstore-256.png'); pdv.aberto = false; el('pdv').classList.remove('aberto'); document.body.classList.remove('pdv-ativo'); clearInterval(pdv.relogio); }
addEventListener('hashchange', () => { if (pdv.aberto && !location.hash.startsWith('#pdv')) fecharPdv(); });
// Entradas fora do PDV: rota de Configurações › Aparência do PDV.
janela('configuracoes/pdv-aparencia', 'Aparência do PDV', 'pos', 'configuracoes/ponto-de-venda', () => { aplicarAparenciaPdv(); aparenciaPdv(); });
{ const h = rotas['configuracoes/ponto-de-venda']; if (h && !h.itens.includes('configuracoes/pdv-aparencia')) h.itens.unshift('configuracoes/pdv-aparencia'); }
