'use strict';
// TEF (cartão integrado) pelo Gerenciador Padrão instalado no caixa: SiTef Client (Fiserv), CTFClient/Auttar ("C-TEF"), PayGo etc.
// A 2kStore fala com a ponte TEF local (pasta ponte-tef), que usa o protocolo de arquivos IntPos. Cada caixa tem a sua ponte, pois o gerenciador roda na mesma máquina da maquininha/PIN pad.
// Fluxo da venda: cobra o cartão ao lançar a forma de pagamento → grava a venda → confirma (CNF). Se a venda é abandonada ou o item removido, desfaz (NCN).
const TEF_PADRAO = {ativo:false, url:'http://127.0.0.1:3737', token:'', imprimirComprovante:true};
const tefCfg = () => ({...TEF_PADRAO, ...cfgLer('tef')});
const tefAtivo = () => tefCfg().ativo === true && (typeof moduloAtivo !== 'function' || moduloAtivo('tef'));
async function tefChamar(corpo, tempoMs = 270000) {
 const c = tefCfg(), ac = new AbortController(), tm = setTimeout(() => ac.abort(), tempoMs);
 try {
  const r = await fetch(c.url.replace(/\/+$/, ''), {method:'POST', headers:{'Content-Type':'application/json', ...(c.token ? {'x-token':c.token} : {})}, body:JSON.stringify(corpo), signal:ac.signal});
  if (r.status === 401) throw new ErroOperacao('Token da ponte TEF incorreto.', 'Confira o token em Configurações › TEF e no ponte-tef.json.');
  return await r.json();
 } catch (e) {
  if (e.name === 'AbortError') throw new ErroOperacao('A ponte TEF demorou demais.', 'Confira a maquininha/PIN pad e a janela do gerenciador antes de tentar de novo; se cobrou, use TEF › Pendências (F88).');
  if (e instanceof TypeError) throw new ErroOperacao('Não consegui falar com a ponte TEF em ' + c.url + '.', 'Abra o iniciar-ponte-tef.bat (pasta ponte-tef) neste computador e tente de novo.');
  throw e;
 } finally { clearTimeout(tm); }
}
const tefTipo = f => /d[eé]bito/i.test(f.tipo) ? 'debito' : 'credito';
function tefAguarde(texto) { // janela sem botões enquanto o cliente usa o PIN pad
 const d = document.createElement('dialog'); d.className = 'pdv-dlg'; d.dataset.tema = el('pdv')?.dataset.tema ?? '';
 d.innerHTML = `<form method="dialog" novalidate><h2>Cartão (TEF)</h2><p style="font-size:1.2em">${esc(texto)}</p><p class="muted">Siga as instruções na maquininha / PIN pad e na janela do gerenciador TEF.</p></form>`;
 d.addEventListener('cancel', e => e.preventDefault()); document.body.append(d); d.showModal(); return () => { try { d.close(); } catch {} d.remove(); };
}
// Chamado pelo pagamento do PDV: devolve {id, nsu, ...} ou null (negada/cancelada/erro: a mensagem já foi mostrada).
async function tefLancar(d, forma, valor) {
 if (d.dataset.tefOcupado) return null; d.dataset.tefOcupado = '1';
 const id = 'T' + Date.now().toString(36).toUpperCase(), fecha = tefAguarde(`Cobrando ${brl(valor)} no ${forma.descricao}…`);
 try {
  const r = await tefChamar({acao:'pagar', id, valor, tipo:forma.tipo, cupom:String((pdv.venda?.numero) ?? '')});
  fecha();
  if (!r.ok) { await alertaPdv('Cartão não aprovado', (r.erro || 'Transação não aprovada.') + (r.negada ? '' : '\n\nSe a maquininha chegou a cobrar, use TEF › Pendências para desfazer.')); return null; }
  if (tefCfg().imprimirComprovante && r.comprovante?.length) tefImprimir(r);
  return r;
 } catch (e) { fecha(); await alertaPdv('TEF', e.message); return null; }
 finally { delete d.dataset.tefOcupado; }
}
function tefImprimir(t) {
 const css = 'body{font:11px/1.25 "Courier New",monospace;width:72mm;margin:0}pre{margin:0;white-space:pre-wrap}';
 imprimirHtml(`<pre>${esc(t.comprovante.join('\n'))}</pre>`, 'Comprovante TEF', css, '@page{margin:3mm}');
}
async function tefDesfazer(t) { try { await tefChamar({acao:'desfazer', id:t.id}, 60000); } catch (e) { logErros.gravar('tef-desfazer', e.message, e.stack); aviso('Não consegui desfazer a transação TEF ' + t.nsu + ': ' + e.message + ' (veja TEF › Pendências).', true); } }
// Depois que a venda foi gravada: confirma no gerenciador e guarda NSU/autorização/bandeira em cada pagamento.
async function tefConfirmarVenda(lanc) {
 for (const l of lanc.filter(x => x.tef)) { try { const r = await tefChamar({acao:'confirmar', id:l.tef.id}, 60000); if (!r.ok) throw new Error(r.erro || 'falhou'); } catch (e) { logErros.gravar('tef-confirmar', e.message, e.stack); aviso('Venda gravada, mas a confirmação do cartão (NSU ' + l.tef.nsu + ') não chegou ao TEF: ' + e.message + ' (veja TEF › Pendências).', true); } }
}
const tefResumo = t => ({id:t.id, nsu:t.nsu, autorizacao:t.autorizacao, rede:t.rede, bandeira:t.bandeira, data:t.data, hora:t.hora});
// ---------- funções do caixa ----------
async function tefPendentesPdv() {
 if (!tefAtivo()) return alertaPdv('TEF', 'O TEF não está ativado neste caixa (Configurações › TEF).');
 let r; try { r = await tefChamar({acao:'pendentes'}, 15000); } catch (e) { return alertaPdv('TEF', e.message); }
 const l = r.pendentes ?? []; if (!l.length) { msgPdv('Nenhuma transação TEF pendente.'); return; }
 const v = await janelaPdv({titulo:'Transações TEF pendentes', ok:'Desfazer todas', aviso:'Transação aprovada no cartão cuja venda não foi concluída. Desfazer cancela a cobrança no gerenciador (NCN). Se a venda foi gravada, use Confirmar.', corpo:`<table><tbody>${l.map(p => `<tr><td>${esc(p.id)}</td><td>NSU ${esc(p.nsu)}</td><td class="n">${brl(p.valor)}</td><td><button type="button" data-c="${esc(p.id)}">Confirmar</button></td></tr>`).join('')}</tbody></table>`,
  aoAbrir(d, sair) { d.querySelectorAll('[data-c]').forEach(b => b.onclick = () => sair({confirmar:b.dataset.c})); }});
 if (!v) return;
 if (v.confirmar) { const x = await tefChamar({acao:'confirmar', id:v.confirmar}, 60000); msgPdv(x.ok ? 'Transação confirmada.' : x.erro, !x.ok); return; }
 for (const p of l) await tefDesfazer(p); msgPdv('Pendências desfeitas.');
}
async function tefAdmPdv() {
 if (!tefAtivo()) return alertaPdv('TEF', 'O TEF não está ativado neste caixa (Configurações › TEF).');
 const fecha = tefAguarde('Abrindo o menu administrativo do TEF…');
 try { const r = await tefChamar({acao:'adm'}); fecha(); if (!r.ok) return alertaPdv('TEF', r.erro || r.mensagem || 'Operação não concluída.'); if (r.comprovante?.length) tefImprimir(r); msgPdv('Operação administrativa concluída.'); } catch (e) { fecha(); alertaPdv('TEF', e.message); }
}
async function tefCancelarPdv() {
 if (!tefAtivo()) return alertaPdv('TEF', 'O TEF não está ativado neste caixa (Configurações › TEF).');
 const vendas = tabela('vendas').todos().filter(v => v.status === 'concluida' && (v.pagamentos ?? []).some(p => p.tef)).sort((a, b) => b.data.localeCompare(a.data)).slice(0, 20);
 if (!vendas.length) return alertaPdv('TEF', 'Não há vendas com cartão TEF para cancelar.');
 const v = await janelaPdv({titulo:'Cancelar pagamento no cartão (TEF)', ok:'Cancelar no TEF', aviso:'Cancele a venda no sistema primeiro (ou depois). O gerenciador vai pedir a senha de supervisor e os dados do cartão.',
  corpo:`<label>Venda<select name="v">${vendas.map(x => `<option value="${esc(x.id)}">Venda ${esc(x.numero)} · ${dataHoraBr(x.data)} · ${brl(x.total)}</option>`).join('')}</select></label>`, validar:val => val.v ? '' : 'Escolha a venda.'});
 if (!v) return; const venda = vendas.find(x => x.id === v.v), p = venda.pagamentos.find(x => x.tef);
 const fecha = tefAguarde('Cancelando no gerenciador TEF…');
 try { const r = await tefChamar({acao:'cancelar', valor:p.valor, nsu:p.tef.nsu, data:p.tef.data}); fecha();
  if (!r.ok) return alertaPdv('TEF', r.erro || 'Cancelamento não aprovado.');
  if (r.comprovante?.length) tefImprimir(r); await tefChamar({acao:'confirmar', id:r.id}, 60000);
  tabela('vendas').salvar({id:venda.id, pagamentos:venda.pagamentos.map(x => x === p ? {...x, tef:{...x.tef, cancelado:true}} : x)}); msgPdv('Pagamento cancelado no TEF.'); } catch (e) { fecha(); alertaPdv('TEF', e.message); }
}
FUNCOES_PDV.push([88, 'TEF: PENDÊNCIAS', () => tefPendentesPdv()], [89, 'TEF: ADMINISTRATIVO', () => tefAdmPdv()], [87, 'TEF: CANCELAR CARTÃO', () => tefCancelarPdv()]);
// ---------- configuração ----------
function telaTef() {
 const c = tefCfg();
 tela.innerHTML = cabecalho(ic.config, [['Configurações', '#configuracoes'], ['TEF (cartão integrado)']]) + `
 <p class="muted">Cartão integrado com SiTef (Fiserv), C-TEF/CTFClient (Auttar), PayGo, outro Gerenciador Padrão ou a maquininha <b>Mercado Pago Point</b> (modo <code>mppoint</code> no ponte-tef.json). Instale o gerenciador neste computador, abra a ponte TEF (pasta <b>ponte-tef</b>, arquivo <b>iniciar-ponte-tef.bat</b>) e ative abaixo. Depois, em Vendas › Formas de pagamento, marque <b>Pagamento integrado</b> nas formas de crédito e débito.</p>
 <form id="fTef" class="campos" novalidate><label class="chave"><input type="checkbox" name="ativo" ${c.ativo ? 'checked' : ''}><span class="trilho"></span> Usar TEF neste caixa</label>
 <label>Endereço da ponte TEF<input name="url" value="${esc(c.url)}"></label><label>Token da ponte (se definido)<input name="token" type="password" value="${esc(c.token)}"></label>
 <label class="chave"><input type="checkbox" name="imprimirComprovante" ${c.imprimirComprovante ? 'checked' : ''}><span class="trilho"></span> Imprimir o comprovante do cartão na aprovação</label>
 <div class="acoes"><button class="botao primario">Salvar</button> <button type="button" class="botao" id="tTeste">Testar comunicação</button></div><p id="tMsg" role="status"></p></form>
 <p class="muted">O modo (SiTef ou C-TEF), as pastas de troca (<code>C:\\Cliente\\Req|Resp</code> ou <code>C:\\TEF_DIAL\\req|resp</code>) e o nome da empresa ficam no arquivo <code>ponte-tef.json</code>. Na primeira vez, a Fiserv/Auttar precisa homologar a integração do seu software.</p>`;
 const f = el('fTef'), lerForm = () => ({ativo:f.elements.ativo.checked, url:f.elements.url.value.trim(), token:f.elements.token.value, imprimirComprovante:f.elements.imprimirComprovante.checked});
 f.onsubmit = e => { e.preventDefault(); const v = lerForm(); if (!/^https?:\/\//.test(v.url)) { aviso('O endereço começa com http://', true); return; } armazem.gravar('2kstore.cfg.tef', v); aviso('TEF salvo.'); };
 el('tTeste').onclick = async () => { const m = el('tMsg'); armazem.gravar('2kstore.cfg.tef', lerForm()); m.textContent = 'Testando…'; try { const r = await tefChamar({acao:'ativo'}, 30000); m.textContent = r.ok ? 'Comunicação com o gerenciador TEF OK.' : 'O gerenciador respondeu com erro: ' + (r.erro || r.mensagem || ''); } catch (e) { m.textContent = e.message; } };
}
rota('configuracoes/tef', {nome:'TEF (cartão integrado)', icone:'config', tipo:'custom', pai:'configuracoes', tela:telaTef});
if (rotas.configuracoes && !rotas.configuracoes.itens.includes('configuracoes/tef')) rotas.configuracoes.itens.push('configuracoes/tef');
