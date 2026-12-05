'use strict';
// Painel de chamadas: regras de senha, chamada, prioridade e controle remoto (celular/web).
// Fonte única de verdade: o serviço. Retaguarda/PDV usam /chamada/* (token) e celular/web usam /c/api/* (login do funcionário + permissão).
const crypto = require('crypto');
const sessoes = new Map(), falhas = new Map();
const agora = () => new Date().toISOString();
const dia = () => new Date().toLocaleDateString('sv');
const PERMS = {chamar:['chamar'], emitir:['chamar', 'emitir'], total:['chamar', 'emitir', 'gerir']};
function criar(central, cfg, avisar) {
 const lista = () => central.lista('chamadas').filter(c => c.dia === dia());
 const igual = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
 const grava = reg => { const r = central.enviar('PAINEL', [{uid:crypto.randomUUID(), tabela:'chamadas', id:reg.id, op:'salvar', reg:{...reg, atualizadoEm:agora(), versao:(reg.versao || 0) + 1}, em:agora()}]); if (r.aceitos) avisar({tipo:'sync', seq:r.seq, de:'PAINEL'}); return reg; };
 const pub = c => ({id:c.id, senha:c.senha, nome:c.nome || '', prioridade:!!c.prioridade, status:c.status, destino:c.destino || '', serie:c.serie || '', emissaoEm:c.emissaoEm, chamadoEm:c.chamadoEm || '', nChamadas:c.nChamadas || 0});
 function estado() {
  const l = lista(), esp = l.filter(c => c.status === 'espera').sort(ordemFila);
  return {ok:true, config:{series:cfg.painel.series, destinos:cfg.painel.destinos, rotuloNome:cfg.painel.rotuloNome, rotuloSenha:cfg.painel.rotuloSenha, rotuloDestino:cfg.painel.rotuloDestino},
   espera:esp.map(pub), atual:pub(l.filter(c => c.status === 'chamando')[0] || {}), recentes:l.filter(c => c.chamadoEm).sort((a, b) => b.chamadoEm.localeCompare(a.chamadoEm)).slice(0, 12).map(pub), contagem:{espera:esp.length, atendidos:l.filter(c => c.status === 'atendido').length, ausentes:l.filter(c => c.status === 'ausente').length}};
 }
 // prioritárias primeiro; dentro de cada grupo, ordem de emissão
 const ordemFila = (a, b) => (b.prioridade ? 1 : 0) - (a.prioridade ? 1 : 0) || a.emissaoEm.localeCompare(b.emissaoEm);
 function emitir(c, quem) {
  const serie = cfg.painel.series.find(s => s.nome === c.serie) || cfg.painel.series[0] || {prefixo:'', nome:'Geral'}, pref = String(serie.prefixo || '');
  const n = lista().filter(x => (x.prefixo || '') === pref).reduce((m, x) => Math.max(m, x.numero), 0) + 1;
  return grava({id:`${dia()}-${pref || '_'}-${n}`, dia:dia(), prefixo:pref, numero:n, senha:pref + n, serie:serie.nome, nome:String(c.nome || '').trim().slice(0, 60), prioridade:!!(serie.prioridade || c.prioridade), status:'espera', emissaoEm:agora(), nChamadas:0, operador:quem, criadoEm:agora()});
 }
 function chamar(id, destino, quem) {
  const l = lista(); let c = id ? l.find(x => x.id === id) : l.filter(x => x.status === 'espera').sort(ordemFila)[0];
  if (!c) return {ok:false, erro:id ? 'Senha não encontrada.' : 'Não há ninguém na fila.'};
  for (const x of l.filter(x => x.status === 'chamando' && x.id !== c.id)) grava({...x, status:'atendendo'}); // só uma senha em destaque no painel
  return {ok:true, senha:pub(grava({...c, status:'chamando', destino:destino || c.destino || cfg.painel.destinos[0] || '', chamadoEm:agora(), nChamadas:(c.nChamadas || 0) + 1, operador:quem}))};
 }
 function mudar(id, status) { const c = lista().find(x => x.id === id); if (!c) return {ok:false, erro:'Senha não encontrada.'}; return {ok:true, senha:pub(grava({...c, status}))}; }
 function acao(nome, b, quem, perms) {
  const pode = p => perms.includes(p);
  if (nome === 'estado') return estado();
  if (nome === 'emitir') return pode('emitir') ? {ok:true, senha:pub(emitir(b, quem))} : {ok:false, erro:'Você não tem permissão para emitir senhas.'};
  if (!pode('chamar')) return {ok:false, erro:'Você não tem permissão para chamar.'};
  if (nome === 'proxima') return chamar('', b.destino, quem);
  if (nome === 'chamar' || nome === 'rechamar') return chamar(b.id, b.destino, quem);
  if (nome === 'atendido') return mudar(b.id, 'atendido');
  if (nome === 'ausente') return mudar(b.id, 'ausente');
  if (nome === 'voltar') return mudar(b.id, 'espera');
  return {ok:false, erro:'Ação desconhecida.'};
 }
 // login do celular/web: código do funcionário + senha (a mesma do KStore Mobile); permissão no cadastro do funcionário
 const func = codigo => central.lista('funcionarios').find(f => String(f.codigo) === String(codigo).trim() && f.ativo !== false);
 const permDe = f => PERMS[f.chamadaPerm] || [];
 function rotaWeb(req, res, u, corpo, resp) {
  const p = u.pathname.replace(/^\/c\/api/, ''), m = req.method;
  if (m === 'POST' && p === '/login') {
   const chave = (req.socket.remoteAddress || '') + '|' + corpo.codigo, f = falhas.get(chave);
   if (f && f.n >= 5 && f.ate > Date.now()) return resp(res, 429, {ok:false, erro:'Muitas tentativas. Aguarde um minuto.'});
   const fu = func(corpo.codigo || '');
   if (!fu || !String(fu.pin || '') || !igual(fu.pin, corpo.senha || '')) { falhas.set(chave, {n:(f && f.ate > Date.now() ? f.n : 0) + 1, ate:Date.now() + 60000}); return resp(res, 401, {ok:false, erro:'Código ou senha incorretos.'}); }
   if (!permDe(fu).length) return resp(res, 403, {ok:false, erro:'Seu usuário não tem acesso ao painel de chamadas. Peça ao responsável (cadastro do funcionário).'});
   falhas.delete(chave); const t = crypto.randomBytes(18).toString('hex'); sessoes.set(t, {nome:fu.nome, perms:permDe(fu), destino:fu.chamadaDestino || '', ate:Date.now() + 12 * 3600e3});
   return resp(res, 200, {ok:true, sessao:t, nome:fu.nome, perms:permDe(fu), destino:fu.chamadaDestino || ''});
  }
  const s = sessoes.get(req.headers['x-sessao']); if (!s || s.ate < Date.now()) return resp(res, 401, {ok:false, erro:'Sessão expirada. Entre de novo.', sair:true});
  const nome = p.replace(/^\//, ''); if (s.destino && !corpo.destino) corpo.destino = s.destino; if (s.destino) corpo.destino = s.destino; // destino fixo do usuário
  const r = acao(nome, corpo, s.nome, s.perms); return resp(res, r.ok === false ? 400 : 200, r);
 }
 function rotaToken(req, res, p, corpo, resp) { const r = acao(p.replace(/^\/chamada\//, ''), corpo, corpo.operador || 'Retaguarda', PERMS.total); return resp(res, r.ok === false ? 400 : 200, r); }
 return {rotaWeb, rotaToken, estado};
}
module.exports = {criar};
