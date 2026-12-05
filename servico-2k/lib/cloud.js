'use strict';
// Ligação da loja com a 2Kcloud (matriz e filiais).
//
// Subida (loja → Cloud): tudo o que entra na base central (vendas, caixas, notas, produtos, clientes, funcionários...) sobe em
// ordem de "seq". O cursor só anda depois de a Cloud confirmar a gravação: se a internet cair, continua de onde parou, sem perder
// nem repetir. Os saldos de estoque sobem à parte (só os que mudaram).
//
// Conferência (garantia de relatório igual): sempre que a fila está zerada, a loja manda os totais de cada dia (quantidade de vendas,
// valor e canceladas), calculados aqui com js/calculos.js, o MESMO arquivo que a Cloud usa. Se a Cloud tiver outro número, ela pede
// o dia de novo e a loja reenvia todas as vendas, caixas e notas daquele dia.
//
// Descida (Cloud → loja): comandos da matriz (produto, preço, promoção, estoque, transferência, pré-venda) entram na base central
// como uma estação chamada "cloud"; os caixas recebem como qualquer outra mudança. Cada comando tem id: repetido é ignorado.
const path = require('path');
const CALC = require('../../js/calculos');
const {pedir} = require('./http');
const {abrir} = require('./armazem');
const VERSAO_PROTOCOLO = 1;
const LOTE = 500;

function criar(cfg, {central, pasta, log, versao}) {
 const E = abrir(path.join(pasta, 'cloud.json'), {seq:0, saldos:{}, aplicados:[], resultados:[], diasConferir:[]});
 const est = E.dados;
 const estado = {conectado:false, ultimoEnvio:'', ultimoErro:'', pendentes:0, enviadas:0};
 let timer = null, rodando = false, ultimaConf = 0;

 const fuso = () => cfg.fuso || CALC.FUSO_PADRAO;
 const diaDe = iso => CALC.diaLocal(iso, fuso());
 const DATA = {vendas:'data', caixas:'data', notasFiscais:'emissao'};

 // Mudanças depois do cursor. Usa a memória da base central; se a loja ficou muito tempo fora, lê o diário do disco.
 function proximas() {
  const r = central.baixar(est.seq, '__cloud', LOTE);
  if (!r.reiniciar) return {lista:r.mudancas.map(c => ({seq:c.seq, tabela:c.tabela, id:c.id, op:c.op, reg:c.reg ?? null})), ate:r.seq, mais:r.mais};
  const l = central.desde(est.seq).slice(0, LOTE);
  return {lista:l, ate:l.length ? l[l.length - 1].seq : est.seq, mais:l.length === LOTE};
 }
 function saldosMudados() {
  const mud = {}; let n = 0;
  for (const p of central.lista('produtos')) { const s = Number(p.estoque) || 0; if (est.saldos[p.id] !== s) { mud[p.id] = s; if (++n >= 5000) break; } }
  return mud;
 }
 // Totais por dia, para a Cloud conferir. Dias: os tocados agora + hoje + ontem + os que a Cloud pediu.
 function conferencia(dias) {
  const alvo = new Set(dias), hoje = diaDe(new Date().toISOString());
  alvo.add(hoje); alvo.add(CALC.diaLocal(new Date(Date.now() - 864e5).toISOString(), fuso()));
  const por = {}; for (const d of alvo) por[d] = [];
  for (const v of central.lista('vendas')) { const d = diaDe(v.data); if (por[d]) por[d].push(v); }
  return Object.fromEntries(Object.entries(por).map(([d, l]) => [d, CALC.resumoDia(l)]));
 }
 // Reenvio de um dia inteiro (pedido da conferência): vendas, caixas e notas daquele dia.
 function doDia(dia) {
  const l = [];
  for (const [t, campo] of Object.entries(DATA)) for (const r of central.lista(t)) if (diaDe(r[campo]) === dia) l.push({seq:0, tabela:t, id:r.id, op:'salvar', reg:r});
  return l;
 }

 // ---- comandos da Cloud ----
 const porCodigo = () => new Map(central.lista('produtos').map(p => [String(p.codigo), p]));
 function aplicar(c) {
  const agora = new Date().toISOString(), uid = i => `cloud-${c.id}-${i}`;
  if (c.tipo === 'salvar') {
   if (!/^\w+$/.test(String(c.tabela)) || !Array.isArray(c.regs)) throw new Error('Comando inválido.');
   const cods = c.tabela === 'produtos' ? porCodigo() : null;
   const lote = c.regs.map((r, i) => {
    let id = r.id;
    // Produto da matriz: se a loja já tem o mesmo código, atualiza esse cadastro (não cria outro).
    if (cods && r.codigo != null && cods.has(String(r.codigo))) id = cods.get(String(r.codigo)).id;
    if (!id) throw new Error('Registro sem id.');
    return {uid:uid(i), tabela:c.tabela, id, op:'salvar', em:agora, inicial:c.tabela === 'produtos' && !central.lista('produtos').some(p => p.id === id), reg:{...r, id, atualizadoEm:agora}};
   });
   const r = central.enviar('cloud', lote);
   return `${r.aceitos} registro(s) gravado(s)`;
  }
  if (c.tipo === 'estoque') { // transferência, ajuste: movimentos com quantidade + (entrada) ou − (saída)
   const cods = porCodigo(), lote = [];
   (c.movimentos || []).forEach((m, i) => {
    const p = cods.get(String(m.codigo)); if (!p) throw new Error(`Produto ${m.codigo} não existe nesta loja.`);
    lote.push({uid:uid(i), tabela:'movEstoque', id:`cloud-${c.id}-${i}`, op:'salvar', em:agora, reg:{data:agora, produtoId:p.id, descricao:p.descricao, tipo:m.tipo || 'transferencia', qtd:Number(m.qtd), usuario:m.usuario || 'Cloud', motivo:String(m.motivo || '').slice(0, 200), documento:m.documento || '', atualizadoEm:agora}});
   });
   const r = central.enviar('cloud', lote);
   return `${r.aceitos} movimento(s) de estoque`;
  }
  if (c.tipo === 'prevenda') {
   const cods = porCodigo();
   const itens = (c.itens || []).map(i => { const p = cods.get(String(i.codigo)); if (!p) throw new Error(`Produto ${i.codigo} não existe nesta loja.`); return {uid:'cl' + c.id + Math.random().toString(36).slice(2, 7), produtoId:p.id, codigo:p.codigo, descricao:p.descricao, categoriaId:p.categoriaId || '', un:'UN', qtd:Number(i.qtd) || 1, preco:Math.round(i.preco), desconto:Math.round(i.desconto || 0), custo:p.custo || 0, obs:i.obs || ''}; });
   const venda = {itens, cliente:{doc:c.cliente?.doc || '', nome:c.cliente?.nome || ''}, vendedor:c.vendedor || null, descTotal:0, obs:'Pré-venda ' + (c.numero || c.id) + ' (Cloud)' + (c.obs ? ' · ' + c.obs : ''), cancelados:[], iniciadaEm:agora};
   central.enviar('cloud', [{uid:uid(0), tabela:'vendasSalvas', id:'cloud-pv-' + c.id, op:'salvar', em:agora, reg:{data:agora, operador:c.usuario || 'Cloud', total:itens.reduce((s, i) => s + Math.round(i.qtd * i.preco) - i.desconto, 0), caixa:'', venda, atualizadoEm:agora}}]);
   return 'pré-venda disponível no caixa (puxar venda salva)';
  }
  if (c.tipo === 'reenviar') { if (/^\d{4}-\d\d-\d\d$/.test(c.dia)) { reenvio.push(...doDia(c.dia)); est.diasConferir = [...new Set([...est.diasConferir, c.dia])]; } return 'dia ' + c.dia + ' reenviado'; }
  throw new Error('Comando desconhecido: ' + c.tipo);
 }
 const reenvio = [];

 async function ciclo() {
  if (rodando || !cfg.ativo || !cfg.url || !cfg.token) return;
  rodando = true;
  try {
   for (let volta = 0; volta < 20; volta++) {
    const p = proximas(), extra = reenvio.splice(0, LOTE), saldos = saldosMudados();
    const tocados = [...new Set([...p.lista, ...extra].filter(m => DATA[m.tabela] && m.reg).map(m => diaDe(m.reg[DATA[m.tabela]])))];
    const fila = p.mais || reenvio.length > 0;
    // A conferência só vai com a fila zerada (senão a Cloud ainda não tem tudo e daria diferença falsa).
    const conf = !fila && (tocados.length || est.diasConferir.length || Date.now() - ultimaConf > 300000) ? conferencia([...tocados, ...est.diasConferir]) : null;
    const corpo = {protocolo:VERSAO_PROTOCOLO, versao:versao, seq:p.ate, mudancas:[...p.lista, ...extra], estoque:Object.keys(saldos).length ? saldos : undefined,
     resultados:est.resultados, conferencia:conf || undefined, pendentes:fila ? LOTE : 0, estacoes:central.listaEstacoes().map(e => ({rotulo:e.rotulo, online:e.online, caixa:e.caixa, versao:e.versao}))};
    const r = await pedir('POST', cfg.url.replace(/\/+$/, '') + '/api/loja/sincronizar', {cabecalhos:{Authorization:'Bearer ' + cfg.token}, corpo, tempoMs:60000});
    if (r.status !== 200 || !r.json?.ok) throw new Error(r.json?.erro || 'A 2Kcloud respondeu ' + r.status);
    // Gravado na Cloud: agora sim o cursor anda.
    est.seq = p.ate; Object.assign(est.saldos, saldos); est.resultados = []; if (conf) { ultimaConf = Date.now(); est.diasConferir = []; }
    estado.enviadas += corpo.mudancas.length;
    for (const c of r.json.comandos || []) {
     if (est.aplicados.includes(c.id)) { est.resultados.push({id:c.id, ok:true, info:'já aplicado'}); continue; }
     try { const info = aplicar(c); est.resultados.push({id:c.id, ok:true, info}); log.info('cloud', `comando ${c.id} (${c.tipo}): ${info}`); }
     catch (e) { est.resultados.push({id:c.id, ok:false, erro:e.message}); log.erro('cloud', `comando ${c.id} (${c.tipo}): ${e.message}`); }
     est.aplicados.push(c.id); if (est.aplicados.length > 2000) est.aplicados.splice(0, est.aplicados.length - 2000);
    }
    E.agora();
    estado.conectado = true; estado.ultimoEnvio = new Date().toISOString(); estado.ultimoErro = ''; estado.pendentes = fila ? 1 : 0;
    if (!fila && !(r.json.comandos || []).length && !est.resultados.length) break;
   }
  } catch (e) { estado.conectado = false; estado.ultimoErro = e.message; log.erro('cloud', e.message); }
  finally { rodando = false; }
 }
 return {
  estado,
  iniciar() { this.parar(); if (!cfg.ativo) return; ciclo(); timer = setInterval(ciclo, Math.max(5, Number(cfg.intervaloS) || 15) * 1000); },
  parar() { if (timer) clearInterval(timer); timer = null; },
  agora: ciclo,
  async testar() { if (!cfg.url || !cfg.token) throw new Error('Informe o endereço da 2Kcloud e o token da loja.'); const r = await pedir('GET', cfg.url.replace(/\/+$/, '') + '/api/loja/eu', {cabecalhos:{Authorization:'Bearer ' + cfg.token}}); if (r.status !== 200) throw new Error(r.json?.erro || 'A 2Kcloud respondeu ' + r.status); return 'Conectado como ' + r.json.loja.nome; },
 };
}
module.exports = {criar};
