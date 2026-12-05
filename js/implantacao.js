'use strict';
// Implantação por módulos: quem instala escolhe o que o cliente usa; o que não estiver marcado some do menu, do caixa e das configurações.
// A licença assinada (js/licenca.js) define o teto do que foi contratado; a implantação escolhe dentro desse teto.
const MODULO_TOPO = {pdv:'pdv', producao:'producao', agenda:'agenda', financeiro:'financeiro', estoque:'estoque', 'notas-fiscais':'notas', os:'os', entrega:'entrega'};
const ROTA_RECURSO = {'vendas/pre-vendas':['mesa', 'comanda', 'delivery'], 'vendas/chamadas':['chamadas'], 'vendas/pedidos-online':['pedidosOnline'], 'vendas/entrega':['delivery', 'entrega'],
 'vendas/zonas-de-entrega':['delivery', 'entrega'], 'vendas/taxas-de-entrega':['delivery', 'entrega'], 'configuracoes/mesa':['mesa', 'comanda'], 'configuracoes/permissoes-mesa':['mesa', 'comanda'], 'configuracoes/comanda':['comanda'], 'configuracoes/delivery':['delivery'],
 'configuracoes/tef':['tef'], 'notas-fiscais/mdfe':['mdfe'], 'notas-fiscais/distribuicao':['distribuicao'], 'pessoas/ponto':['ponto'], 'os/nfse':['nfse'], 'os/nfse-config':['nfse']};
const FUNCAO_PDV_RECURSO = {87:'tef', 88:'tef', 89:'tef', 95:'delivery', 96:'delivery', 99:'chamadas', 201:'pedidosOnline', 204:'mesa', 205:'comanda'};
const implCfg = () => cfgLer('implantacao');
const moduloOpcional = k => !!CATALOGO_MODULOS.find(m => m.k === k)?.opcional;
const moduloSobDemanda = k => !!CATALOGO_MODULOS.find(m => m.k === k)?.sobDemanda;
// Instalação nunca configurada: mesa/comanda só continuam se a loja já lançou alguma (não some no meio do expediente).
const salaoEmUso = {}; const jaUsou = k => (salaoEmUso[k] ??= (() => { try { return tabela('contas').todos().some(c => c.tipo === k); } catch { return false; } })());
const BASE_RESTAURANTE = ['mesa', 'comanda', 'delivery'];
function moduloAtivo(k) {
 if (LICENCA && !LICENCA.modulos.includes(k) && !(moduloOpcional(k) && BASE_RESTAURANTE.some(b => LICENCA.modulos.includes(b)))) return false;
 const c = implCfg();
 if (moduloOpcional(k)) return c.ativos?.[k] === true; // recurso extra: só quando marcado
 if (!c.configurado && moduloSobDemanda(k)) return jaUsou(k);
 return c.configurado ? c.ativos?.[k] === true : true; // instalação antiga (nunca configurada) segue com tudo liberado
}
// Os caixas e o 2K Service (garçom no celular) precisam saber quais regras de cardápio valem: vai numa tabela sincronizada.
function publicarRecursosLoja() {
 try {
  const r = {id:'recursos', tamanhos:moduloAtivo('tamanhos'), happyHour:moduloAtivo('happyHour'), mesa:moduloAtivo('mesa'), comanda:moduloAtivo('comanda')}, t = tabela('parametrosLoja'), atual = t.porId('recursos');
  if (!atual || Object.keys(r).some(k => atual[k] !== r[k])) t.salvar(r);
 } catch {}
}
const recursosCardapio = () => ({tamanhos:moduloAtivo('tamanhos'), happyHour:moduloAtivo('happyHour')});
const algumAtivo = l => l.some(moduloAtivo);
function rotaLiberada(chave) {
 const [topo] = String(chave || '').split('/'); if (!topo || topo === 'inicio') return true;
 if (MODULO_TOPO[topo] && !moduloAtivo(MODULO_TOPO[topo])) return false;
 for (let c = chave; c; c = c.includes('/') ? c.slice(0, c.lastIndexOf('/')) : '') if (ROTA_RECURSO[c] && !algumAtivo(ROTA_RECURSO[c])) return false;
 return true;
}
const modulosVisiveis = () => modulos.filter(m => rotaLiberada(m.id));
const funcoesPdvAtivas = () => FUNCOES_PDV.filter(f => !FUNCAO_PDV_RECURSO[f[0]] || moduloAtivo(FUNCAO_PDV_RECURSO[f[0]]));
function ajustarPdvModulos() { // barra PDV/MESA/COMANDA/DELIVERY: só os modos liberados; some se for só PDV
 const barra = el('pdvModos'); if (!barra) return; let n = 0;
 for (const b of barra.children) { const k = b.dataset.m; const ok = k === 'pdv' || moduloAtivo(k); b.hidden = !ok; if (ok && k !== 'pdv') n++; }
 barra.hidden = n === 0;
}
// ---------- tela ----------
function telaImplantacao() {
 const c = implCfg(), lic = LICENCA, grupos = [...new Set(CATALOGO_MODULOS.map(m => m.grupo))];
 const marcado = k => moduloAtivo(k);
 tela.innerHTML = cabecalho(ic.config, [['Configurações', '#configuracoes'], ['Implantação (módulos do cliente)']]) + `
 <p class="muted">Escolha o que este cliente usa. O que ficar desmarcado <b>não aparece</b> no menu, no caixa nem nas configurações: o sistema fica enxuto. Dá para mudar quando quiser.</p>
 <div class="cartao-info" style="padding:12px;border:1px solid #8884;border-radius:12px;margin-bottom:14px"><b>Licença:</b> ${lic ? `${esc(lic.cliente)} · CNPJ ${esc(lic.cnpj || '-')} · vence em ${esc(dataBr(lic.vence))} (${licDiasRestantes()} dia(s)) · ${lic.modulos.length} módulo(s) contratado(s)` : 'não instalada (modo demonstração: todos os módulos liberados para teste)'}
  <div style="margin-top:8px"><textarea id="licCodigo" rows="3" style="width:100%" placeholder="Cole aqui o código da licença (começa com K2L1.)"></textarea></div>
  <div class="acoes"><button class="botao primario" id="licInstalar" type="button">Instalar licença</button>${lic ? ' <button class="botao" id="licRemover" type="button">Remover licença</button>' : ''}</div></div>
 <h3>Perfil do cliente</h3><div class="acoes" id="impPerfis">${PERFIS_CLIENTE.map(p => `<button class="botao" type="button" data-p="${p.id}">${esc(p.nome)}</button>`).join(' ')}</div>
 <form id="fImp" novalidate>${grupos.map(g => `<h3>${esc(g)}</h3><div class="campos">${CATALOGO_MODULOS.filter(m => m.grupo === g).map(m => { const livre = !LICENCA || LICENCA.modulos.includes(m.k) || (m.opcional && BASE_RESTAURANTE.some(b => LICENCA.modulos.includes(b))); return `<label class="chave"><input type="checkbox" name="${m.k}" ${marcado(m.k) ? 'checked' : ''} ${livre ? '' : 'disabled'}> ${esc(m.nome)}${m.opcional ? ' <small class="muted">(opcional · restaurante e bar)</small>' : m.sobDemanda ? ' <small class="muted">(só aparece se marcado)</small>' : ''}${livre ? '' : ' 🔒 <small>(não contratado)</small>'}</label>`; }).join('')}</div>`).join('')}
 <div class="acoes"><button class="botao primario">Salvar implantação</button></div></form>`;
 const f = el('fImp');
 el('impPerfis').onclick = e => { const b = e.target.closest('[data-p]'); if (!b) return; const p = PERFIS_CLIENTE.find(x => x.id === b.dataset.p); for (const i of f.elements) if (i.type === 'checkbox' && !i.disabled) i.checked = p.ativos.includes(i.name); };
 f.onsubmit = e => { e.preventDefault(); const ativos = {}; for (const i of f.elements) if (i.type === 'checkbox') ativos[i.name] = i.checked && !i.disabled;
  const antes = implCfg(); armazem.gravar('2kstore.cfg.implantacao', {configurado:true, ativos, perfil:antes.perfil ?? '', em:new Date().toISOString(), por:nomeUsuario()}); publicarRecursosLoja(); aviso('Implantação salva. O menu foi atualizado.'); telaImplantacao(); };
 el('licInstalar').onclick = async () => { try { const l = await licVerificar(el('licCodigo').value); armazem.gravar(LIC_CHAVE, {codigo:el('licCodigo').value.replace(/\s+/g, ''), em:new Date().toISOString()}); licAplicar(l); aviso(`Licença de ${l.cliente} instalada.`); telaImplantacao(); } catch (err) { tratarErro('licenca', err); } };
 if (lic) el('licRemover').onclick = async () => { if (await confirmar('Remover a licença deste computador? O sistema volta ao modo demonstração.', {titulo:'Remover licença', ok:'Remover', perigo:true})) { armazem.gravar(LIC_CHAVE, {}); licAplicar(null); telaImplantacao(); } };
}
rota('configuracoes/implantacao', {nome:'Implantação e licença', icone:'config', tipo:'custom', pai:'configuracoes', tela:telaImplantacao});
if (rotas.configuracoes && !rotas.configuracoes.itens.includes('configuracoes/implantacao')) rotas.configuracoes.itens.unshift('configuracoes/implantacao');
// Primeiro uso: lembra o implantador de escolher os módulos.
setTimeout(() => { try { if (!implCfg().configurado && sessaoAtual() && pode('configuracoes') && location.hash !== '#configuracoes/implantacao') aviso('Escolha os módulos que este cliente vai usar.', false, {rotulo:'Abrir implantação', fazer:() => { location.hash = '#configuracoes/implantacao'; }}); } catch {} }, 5000);
setTimeout(() => licCarregar(), 60);
setTimeout(() => publicarRecursosLoja(), 1500);
