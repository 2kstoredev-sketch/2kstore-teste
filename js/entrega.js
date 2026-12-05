'use strict';
// Entrega para o varejo (mercadinho, loja de roupa, armarinho): leva a venda até o cliente com controle.
// Segurança: código de confirmação (o cliente informa ao entregador), falha com motivo obrigatório, cobrança na entrega com prestação de contas do entregador e histórico de tudo.
// O delivery (restaurante: kanban, cozinha, zonas) é outro módulo; aqui é o essencial, simples de operar.
const tabEntregas = () => tabela('entregas');
const ENT_STATUS = [['separando', 'Separando', '#6b7280'], ['saiu', 'Saiu para entrega', '#1a73e8'], ['entregue', 'Entregue', '#1b5e20'], ['falhou', 'Não entregue', '#b3261e'], ['cancelada', 'Cancelada', '#6d6d6d']];
const entRot = k => ENT_STATUS.find(s => s[0] === k)?.[1] ?? k, entCor = k => ENT_STATUS.find(s => s[0] === k)?.[2] ?? '#666';
const entNum = e => String(e.numero).padStart(4, '0');
const proximoNumeroEntrega = () => tabEntregas().todos().reduce((m, e) => Math.max(m, Number(e.numero) || 0), 0) + 1;
const novoCodigoEntrega = () => String(Math.floor(1000 + Math.random() * 9000));
const entEndereco = e => [e.endereco, e.numeroEnd, e.bairro, e.cidade].filter(Boolean).join(', ') + (e.referencia ? ' (' + e.referencia + ')' : '');
const entHist = (e, status, nota = '') => [...(e.historico ?? []), {em:new Date().toISOString(), status, por:nomeUsuario(), nota}];
function textoEntrega(e) { return [`*Entrega ${entNum(e)}* · ${config.empresa}`, `Olá, ${e.cliente}! Seu pedido saiu para entrega${e.entregador ? ' com ' + e.entregador : ''}.`, `Código de confirmação: *${e.codigo}* (informe ao entregador somente ao receber).`, e.cobrar ? `Valor a pagar na entrega: ${brl(e.valor + (e.taxa ?? 0))}${e.trocoPara ? ' · troco para ' + brl(e.trocoPara) : ''}` : 'Pagamento já realizado.', rodapeTexto()].join('\n'); }
function imprimirRomaneio(lista, entregador) {
 const tot = lista.reduce((t, e) => t + (e.cobrar ? e.valor + (e.taxa ?? 0) : 0), 0);
 imprimirHtml(`<div style="font:12px Arial"><h2 style="margin:0">Romaneio de entregas${entregador ? ' · ' + esc(entregador) : ''}</h2><p>${esc(dataBr(hoje()))} · ${lista.length} entrega(s) · a cobrar ${brl(tot)}</p><table style="width:100%;border-collapse:collapse" border="1" cellpadding="4"><thead><tr><th>Nº</th><th>Cliente / telefone</th><th>Endereço</th><th>Cobrar</th><th>Assinatura / código</th></tr></thead><tbody>${lista.map(e => `<tr><td>${entNum(e)}</td><td>${esc(e.cliente)}<br>${esc(e.fone || '')}</td><td>${esc(entEndereco(e))}<br><small>${esc(e.itens || '')}</small></td><td>${e.cobrar ? brl(e.valor + (e.taxa ?? 0)) + '<br><small>' + esc(e.formaCobranca || '') + (e.trocoPara ? ' · troco p/ ' + brl(e.trocoPara) : '') + '</small>' : 'Pago'}</td><td style="width:34mm"></td></tr>`).join('')}</tbody></table>${rodapeKinfor('Código de confirmação: pedir ao cliente, não ao portador.')}</div>`, 'Romaneio', '', '@page{margin:10mm}');
}
function salvarEntrega(v, atual = {}) {
 const b = {...atual, ...v}; if (!b.cliente?.trim()) throw new ErroOperacao('Informe o nome do cliente.', 'Digite o nome de quem vai receber.');
 if (!b.endereco?.trim()) throw new ErroOperacao('Informe o endereço da entrega.', 'Preencha rua, número e bairro: sem isso o entregador não encontra o cliente.');
 if (!b.fone || soDigitos(b.fone).length < 10) throw new ErroOperacao('Informe um telefone com DDD.', 'O entregador e o aviso por WhatsApp dependem dele.');
 if (b.cobrar && !(b.valor > 0)) throw new ErroOperacao('Informe o valor a cobrar na entrega.', 'Ou desmarque "cobrar na entrega" se já foi pago.');
 if (b.agendada && b.agendada < hoje()) throw new ErroOperacao('A data agendada já passou.', 'Escolha hoje ou uma data futura.');
 return b.id ? tabEntregas().salvar(b) : tabEntregas().salvar({...b, numero:proximoNumeroEntrega(), codigo:novoCodigoEntrega(), status:'separando', historico:entHist({}, 'separando', 'Entrega criada'), diaCriacao:hoje()});
}
function editarEntrega(id = '', inicial = {}) {
 return new Promise(resolve => {
  const e0 = id ? tabEntregas().porId(id) : {taxa:0, valor:0, cobrar:false, ...inicial}, trava = ['entregue', 'cancelada'].includes(e0.status), entregadores = tabela('funcionarios').todos().filter(f => f.ativo !== false);
  const zonas = tabela('zonasEntrega').todos(), clientes = tabela('pessoas').todos().filter(p => p.cliente === true || p.cliente === 'true');
  const d = document.createElement('dialog'); d.style.cssText = 'width:min(900px,96vw);max-height:94vh;overflow:auto';
  const campo = (n, r, extra = '') => `<label>${r}<input name="${n}" value="${esc(e0[n] ?? '')}" ${extra} ${trava ? 'disabled' : ''}></label>`;
  d.innerHTML = `<form method="dialog" novalidate><h2>${e0.id ? 'Entrega ' + entNum(e0) + ' · ' + esc(entRot(e0.status)) : 'Nova entrega'}</h2><p class="erro" id="enErro" role="alert"></p><datalist id="enClis">${clientes.map(c => `<option value="${esc(c.nome)}"></option>`).join('')}</datalist>
  <div class="campos">${campo('cliente', 'Cliente', 'list="enClis" autocomplete="off"')}${campo('fone', 'Telefone / WhatsApp', 'inputmode="tel"')}${campo('endereco', 'Rua / endereço')}${campo('numeroEnd', 'Número')}${campo('bairro', 'Bairro')}${campo('cidade', 'Cidade')}${campo('referencia', 'Ponto de referência')}
  ${campo('itens', 'O que vai na entrega (resumo)')}<label>Valor das mercadorias (R$)<input name="valor" value="${esc(reais(e0.valor ?? 0).replace('.', ','))}" inputmode="decimal" ${trava ? 'disabled' : ''}></label><label>Taxa de entrega (R$)<input name="taxa" value="${esc(reais(e0.taxa ?? 0).replace('.', ','))}" inputmode="decimal" ${trava ? 'disabled' : ''}></label>
  ${zonas.length ? `<label>Zona (preenche a taxa)<select name="zona" ${trava ? 'disabled' : ''}><option value="">—</option>${zonas.map(z => `<option value="${esc(z.id)}" data-t="${z.taxa ?? 0}">${esc(z.nome || z.descricao || '')} · ${brl(z.taxa ?? 0)}</option>`).join('')}</select></label>` : ''}
  <label>Entregador<select name="entregador" ${trava ? 'disabled' : ''}><option value="">—</option>${entregadores.map(f => `<option ${f.nome === e0.entregador ? 'selected' : ''}>${esc(f.nome)}</option>`).join('')}</select></label><label>Agendar para (data)<input type="date" name="agendada" value="${esc(e0.agendada ?? '')}" ${trava ? 'disabled' : ''}></label>
  <label class="chave"><input type="checkbox" name="cobrar" ${e0.cobrar ? 'checked' : ''} ${trava ? 'disabled' : ''}> Cobrar na entrega</label><label>Forma de cobrança<input name="formaCobranca" value="${esc(e0.formaCobranca ?? '')}" placeholder="Dinheiro, cartão (maquininha)..." ${trava ? 'disabled' : ''}></label><label>Troco para (R$)<input name="trocoPara" value="${esc(e0.trocoPara ? reais(e0.trocoPara).replace('.', ',') : '')}" inputmode="decimal" ${trava ? 'disabled' : ''}></label></div>
  ${e0.id ? `<p>Código de confirmação: <b style="font-size:1.4em;letter-spacing:.2em">${esc(e0.codigo)}</b></p>` : ''}${(e0.historico ?? []).length ? `<details><summary>Histórico (${e0.historico.length})</summary>${e0.historico.slice().reverse().map(h => `<div>${esc(dataHoraBr(h.em))} · <b>${esc(entRot(h.status))}</b> · ${esc(h.por)}${h.nota ? ' · ' + esc(h.nota) : ''}</div>`).join('')}</details>` : ''}
  <div class="rodape" style="flex-wrap:wrap;gap:6px"><button type="button" id="enSalvar" class="primario" ${trava ? 'hidden' : ''}>Salvar</button>${e0.id && !trava ? `<button type="button" id="enWpp">Avisar cliente (WhatsApp)</button>${e0.status === 'separando' ? '<button type="button" id="enSaiu">Saiu para entrega</button>' : ''}${e0.status === 'saiu' ? '<button type="button" id="enOk">Confirmar entrega</button><button type="button" id="enFalha">Não entregue</button>' : ''}<button type="button" id="enCan">Cancelar entrega</button>` : ''}<button value="x">Fechar</button></div></form>`;
  document.body.append(d); abrirDialogo(d); d.addEventListener('close', () => { d.remove(); resolve(); });
  const f = d.querySelector('form'), erro = t => { d.querySelector('#enErro').textContent = t; }, v = n => f.elements[n]?.value ?? '';
  const coletar = () => ({cliente:v('cliente').trim(), fone:soDigitos(v('fone')), endereco:v('endereco').trim(), numeroEnd:v('numeroEnd'), bairro:v('bairro'), cidade:v('cidade'), referencia:v('referencia'), itens:v('itens'), valor:centavos(v('valor') || '0'), taxa:centavos(v('taxa') || '0'), entregador:v('entregador'), agendada:v('agendada'), cobrar:f.elements.cobrar.checked, formaCobranca:v('formaCobranca'), trocoPara:v('trocoPara') ? centavos(v('trocoPara')) : 0, ...(e0.vendaId ? {vendaId:e0.vendaId} : {})});
  const gravar = () => { try { erro(''); const r = salvarEntrega(coletar(), e0.id ? tabEntregas().porId(e0.id) : {...inicial}); return r; } catch (e) { if (e instanceof ErroOperacao) erro(textoOperacao(e)); else tratarErro('entrega', e); return null; } };
  f.elements.cliente?.addEventListener('change', () => { const c = clientes.find(x => norm(x.nome) === norm(v('cliente'))); if (c) { if (!v('fone')) f.elements.fone.value = c.tel1 || c.telefone || ''; if (!v('endereco')) f.elements.endereco.value = c.endereco || ''; if (!v('numeroEnd')) f.elements.numeroEnd.value = c.numero || ''; if (!v('bairro')) f.elements.bairro.value = c.bairro || ''; if (!v('cidade')) f.elements.cidade.value = c.cidade || ''; } });
  f.elements.zona?.addEventListener('change', () => { const o = f.elements.zona.selectedOptions[0]; if (o?.dataset.t) f.elements.taxa.value = reais(Number(o.dataset.t)).replace('.', ','); });
  d.querySelector('#enSalvar')?.addEventListener('click', () => { const r = gravar(); if (r) { aviso('Entrega ' + entNum(r) + ' salva.'); d.close(); } });
  d.querySelector('#enWpp')?.addEventListener('click', () => { const r = gravar(); if (r) abrirEnvio({canal:'whatsapp', titulo:'Entrega ' + entNum(r), mensagem:textoEntrega(r), telefone:r.fone}); });
  d.querySelector('#enSaiu')?.addEventListener('click', () => { const r = gravar(); if (!r) return; if (!r.entregador) { erro('Escolha o entregador antes de sair para a entrega.'); return; } tabEntregas().salvar({id:r.id, status:'saiu', saiuEm:new Date().toISOString(), historico:entHist(r, 'saiu', 'Entregador ' + r.entregador)}); aviso('Saiu para entrega. Avise o cliente pelo WhatsApp.'); d.close(); });
  d.querySelector('#enOk')?.addEventListener('click', async () => { const r = gravar(); if (!r) return; d.close(); await confirmarEntrega(r.id); });
  d.querySelector('#enFalha')?.addEventListener('click', async () => { const r = gravar(); if (!r) return; d.close(); await falhaEntrega(r.id); });
  d.querySelector('#enCan')?.addEventListener('click', async () => { if (await confirmar('Cancelar a entrega ' + entNum(e0) + '?', {titulo:'Cancelar entrega', ok:'Cancelar entrega', perigo:true})) { tabEntregas().salvar({id:e0.id, status:'cancelada', historico:entHist(e0, 'cancelada', 'Cancelada por ' + nomeUsuario())}); d.close(); } });
 });
}
function confirmarEntrega(id) {
 const e = tabEntregas().porId(id), total = e.valor + (e.taxa ?? 0);
 return new Promise(res => abrirForm({titulo:`Confirmar entrega ${entNum(e)}`, aviso:`Peça o código ao cliente. Se ele não tiver o código, informe quem recebeu e o motivo: fica registrado.${e.cobrar ? ' Cobrar ' + brl(total) + '.' : ''}`, ok:'Confirmar entrega',
  campos:[{n:'codigo', r:'Código informado pelo cliente (4 números)', t:'texto', obrig:false}, {n:'recebedor', r:'Quem recebeu (nome)', t:'texto', padrao:e.cliente}, {n:'semCodigo', r:'Cliente sem o código (justificar abaixo)', t:'chk', padrao:false}, {n:'justificativa', r:'Justificativa (se sem código)', t:'texto', obrig:false}, ...(e.cobrar ? [{n:'recebido', r:'Valor recebido do cliente (R$)', t:'din', padrao:reais(total).replace('.', ',')}] : [])],
  salvar(v) {
   if (!v.semCodigo && String(v.codigo).trim() !== e.codigo) throw new ErroOperacao('O código não confere.', 'Peça de novo ao cliente. Se ele não tiver, marque "cliente sem o código" e justifique.');
   if (v.semCodigo && !String(v.justificativa).trim()) throw new ErroOperacao('Justifique a entrega sem código.', 'Escreva por que o cliente não tinha o código; fica no histórico.');
   if (e.cobrar && v.recebido < total) throw new ErroOperacao(`O valor recebido (${brl(v.recebido)}) é menor que o valor a cobrar (${brl(total)}).`, 'Receba o valor total ou registre como não entregue.');
   tabEntregas().salvar({id:e.id, status:'entregue', entregueEm:new Date().toISOString(), recebedor:v.recebedor, entregueSemCodigo:!!v.semCodigo, ...(e.cobrar ? {recebido:v.recebido, acertado:false} : {}), historico:entHist(e, 'entregue', (v.semCodigo ? 'SEM CÓDIGO: ' + v.justificativa + ' · ' : 'Código conferido · ') + 'recebido por ' + v.recebedor)});
  }, depois() { aviso('Entrega confirmada.'); res(); }}));
}
function falhaEntrega(id) {
 const e = tabEntregas().porId(id);
 return new Promise(res => abrirForm({titulo:`Entrega ${entNum(e)} não realizada`, aviso:'A mercadoria volta para a loja. Registre o motivo.', ok:'Registrar',
  campos:[{n:'motivo', r:'Motivo', t:'sel', op:['Cliente ausente', 'Endereço não encontrado', 'Cliente recusou', 'Cliente não atende', 'Outro']}, {n:'obs', r:'Observação', t:'texto', obrig:false}],
  salvar(v) { tabEntregas().salvar({id:e.id, status:'falhou', motivoFalha:v.motivo, historico:entHist(e, 'falhou', v.motivo + (v.obs ? ' · ' + v.obs : ''))}); }, depois() { aviso('Registrado como não entregue.'); res(); }}));
}
let entFiltro = 'abertas';
function telaEntregas() {
 const todas = tabEntregas().todos().sort((a, b) => (Number(b.numero) || 0) - (Number(a.numero) || 0)), ab = e => ['separando', 'saiu'].includes(e.status), conta = k => todas.filter(e => k === 'abertas' ? ab(e) : k === 'todas' ? true : e.status === k).length;
 const aAcertar = todas.filter(e => e.status === 'entregue' && e.cobrar && !e.acertado), chip = (k, r) => `<button class="botao ${entFiltro === k ? 'primario' : ''}" data-f="${k}">${esc(r)} (${conta(k)})</button>`;
 tela.innerHTML = cabecalho(ic.estoque, [['Entrega']]) + `<div class="acoes" style="margin-bottom:10px"><button class="botao primario" id="enNova">+ Nova entrega</button><button class="botao" id="enVenda">Entrega de uma venda</button><button class="botao" id="enRom">Romaneio do dia</button><button class="botao" id="enAcerto">Acerto do entregador (${aAcertar.length})</button></div>
 <div class="acoes" id="enChips" style="margin-bottom:10px">${chip('abertas', 'Em aberto')}${ENT_STATUS.map(s => chip(s[0], s[1])).join('')}${chip('todas', 'Todas')}</div><div class="tabela-area"><table><thead><tr><th>Nº</th><th>Cliente</th><th>Endereço</th><th>Entregador</th><th>Situação</th><th class="num">Cobrar</th><th>Agendada</th></tr></thead><tbody id="enL"></tbody></table></div><p class="vazio" id="enVazio" hidden>Nenhuma entrega neste filtro.</p>`;
 const lista = () => { const q = norm(el('busca').value.trim()); const l = todas.filter(e => (entFiltro === 'abertas' ? ab(e) : entFiltro === 'todas' ? true : e.status === entFiltro) && (!q || norm([entNum(e), e.cliente, e.fone, e.bairro, e.endereco].join(' ')).includes(q)));
  el('enL').innerHTML = l.map(e => `<tr data-id="${esc(e.id)}" style="cursor:pointer"><td>${entNum(e)}</td><td>${esc(e.cliente)}<br><small>${esc(e.fone)}</small></td><td>${esc(entEndereco(e))}</td><td>${esc(e.entregador || '—')}</td><td><span style="background:${entCor(e.status)};color:#fff;border-radius:99px;padding:2px 10px;font-size:.85em">${esc(entRot(e.status))}</span></td><td class="num">${e.cobrar ? brl(e.valor + (e.taxa ?? 0)) : 'pago'}</td><td>${esc(e.agendada ? dataBr(e.agendada) : '')}</td></tr>`).join(''); el('enVazio').hidden = l.length > 0; };
 definirBusca('Número, cliente, telefone ou bairro', lista); lista();
 el('enChips').onclick = e => { const b = e.target.closest('[data-f]'); if (b) { entFiltro = b.dataset.f; telaEntregas(); } };
 el('enL').onclick = async e => { const tr = e.target.closest('[data-id]'); if (tr) { await editarEntrega(tr.dataset.id); telaEntregas(); } };
 el('enNova').onclick = async () => { await editarEntrega(''); telaEntregas(); };
 el('enVenda').onclick = async () => { const vs = tabela('vendas').todos().filter(v => v.status === 'concluida' && !v.deliveryId && !tabEntregas().todos().some(x => x.vendaId === v.id)).sort((a, b) => b.data.localeCompare(a.data)).slice(0, 30);
  if (!vs.length) { aviso('Não há venda recente sem entrega.', true); return; }
  abrirForm({titulo:'Entrega de uma venda', ok:'Continuar', campos:[{n:'v', r:'Venda', t:'sel', op:vs.map(v => [v.id, `Venda ${v.numero} · ${dataHoraBr(v.data)} · ${brl(v.total)} · ${v.clienteNome || 'sem cliente'}`])}], salvar() {}, async depois(v) { const venda = vs.find(x => x.id === v.v); await editarEntrega('', {vendaId:venda.id, cliente:venda.clienteNome ?? '', valor:venda.total, itens:(venda.itens ?? []).slice(0, 4).map(i => i.descricao).join(', ')}); telaEntregas(); }}); };
 el('enRom').onclick = () => { const l = todas.filter(e => ab(e)); if (!l.length) { aviso('Nenhuma entrega em aberto.', true); return; } imprimirRomaneio(l, ''); };
 el('enAcerto').onclick = () => acertoEntregador(aAcertar);
 atalhoNovo = () => el('enNova').click();
}
const esperadoAcerto = l => l.reduce((t, e) => t + (e.recebido ?? 0), 0);
function acertoEntregador(lista) {
 if (!lista.length) { aviso('Nenhum valor pendente de acerto.'); return; }
 const por = {}; for (const e of lista) (por[e.entregador || 'Sem entregador'] ??= []).push(e);
 abrirForm({titulo:'Acerto do entregador', aviso:'Confira o dinheiro e os comprovantes que o entregador trouxe. Ao acertar, as entregas saem desta lista.', ok:'Registrar acerto',
  campos:[{n:'quem', r:'Entregador', t:'sel', op:Object.entries(por).map(([n, l]) => [n, `${n} · ${l.length} entrega(s) · ${brl(l.reduce((t, e) => t + (e.recebido ?? 0), 0))}`])}, {n:'conferido', r:'Valor conferido (R$)', t:'din'}],
  salvar(v) { const l = por[v.quem], esperado = l.reduce((t, e) => t + (e.recebido ?? 0), 0);
   for (const e of l) tabEntregas().salvar({id:e.id, acertado:true, acertoEm:new Date().toISOString(), acertoPor:nomeUsuario(), acertoDiferenca:v.conferido - esperado, historico:entHist(e, 'entregue', 'Acerto conferido por ' + nomeUsuario())}); }, depois(v) { aviso('Acerto registrado.' + (v.conferido !== esperadoAcerto(por[v.quem]) ? ' Atenção: há diferença de valor, ela ficou registrada nas entregas.' : ''), v.conferido !== esperadoAcerto(por[v.quem])); telaEntregas(); }});
}
// Venda do PDV com endereço de entrega (F29) vira entrega automaticamente, se o módulo estiver ligado.
ganchosTabela.push((op, nome, reg) => { try { if (op !== 'salvar' || nome !== 'vendas' || !reg.entrega || reg.deliveryId || reg.osId || reg.status !== 'concluida') return; if (typeof moduloAtivo === 'function' && !moduloAtivo('entrega')) return; if (typeof moduloAtivo === 'function' && moduloAtivo('delivery')) return;
 if (tabEntregas().todos().some(x => x.vendaId === reg.id)) return; const en = reg.entrega;
 tabEntregas().salvar({numero:proximoNumeroEntrega(), codigo:novoCodigoEntrega(), status:'separando', vendaId:reg.id, cliente:en.nome || reg.clienteNome || '', fone:soDigitos(en.tel1 || ''), endereco:en.endereco || '', numeroEnd:en.numero || '', bairro:en.bairro || '', cidade:en.cidade || '', itens:(reg.itens ?? []).slice(0, 4).map(i => i.descricao).join(', '), valor:reg.total - (en.taxa ?? 0), taxa:en.taxa ?? 0, cobrar:false, historico:entHist({}, 'separando', 'Criada pela venda ' + reg.numero), diaCriacao:hoje()}); } catch (e) { logErros.gravar('entrega-venda', e.message, e.stack); } });
rota('entrega', {nome:'Entrega', icone:'estoque', tipo:'custom', pai:null, tela:telaEntregas});
if (typeof registrarModulo === 'function') registrarModulo('entrega', 'Entrega (varejo)', versao);
