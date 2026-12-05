'use strict';
// 2K Service — serviço local da 2kStore. Substitui o "KStore Service" (Java). Sem dependências: só precisa do Node.js 16+.
// Liga o 2KPDV, a retaguarda, mesa/comanda/delivery e a nuvem às plataformas de pedidos (iFood, 99Food, Mais Delivery) e ao suporte remoto.
// Uso:  node servico.js        (porta 3636, só aceita conexões desta máquina; todo pedido exige o token de servico.json)
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const {abrir} = require('./lib/armazem'), log = require('./lib/log'), pedidosLib = require('./lib/pedidos'), rustdeskLib = require('./lib/rustdesk');
const VERSAO = '1.9.0';
process.env.SERVICO_VERSAO = VERSAO; // a comanda de produção imprime a versão no rodapé
const pasta = process.env.SERVICO_PASTA || path.join(__dirname, 'dados');
fs.mkdirSync(pasta, {recursive:true}); log.iniciar(pasta);
const cfgPadrao = {porta:3636, escuta:'127.0.0.1', token:'', conectores:{
 ifood:{ativo:false, baseUrl:'', clientId:'', clientSecret:'', merchantId:'', intervaloS:30},
 ninenine:{ativo:false, baseUrl:'', caminhoToken:'/v1/oauth/token', clientId:'', clientSecret:'', merchantId:'', intervaloS:30},
 maisdelivery:{ativo:false, baseUrl:'', caminhoPedidos:'', caminhoStatus:'', token:'', cabecalhoToken:'', intervaloS:30},
 '2kclick':{ativo:false, baseUrl:'', chave:'', intervaloS:10, enviarPreco:true, enviarDisponibilidade:true, estoqueZeradoIndisponivel:false}},
 rustdesk:{exe:'', configString:'', senhaFixa:''},
 cloud:{ativo:false, url:'', token:'', intervaloS:15, fuso:'America/Fortaleza'},
 gtin:{token:''},
 pix:{provedor:'', token:'', email:'', minutos:15},
 avisos:{ativo:false, loja:'', categorias:['caixa', 'venda', 'mesa', 'estoque', 'fiscal', 'financeiro', 'acesso'], soGraves:false, resumoMin:0, telegram:{ativo:false, token:'', chats:''}, whatsapp:{ativo:false, token:'', telefoneId:'', numeros:'', modelo:'', idioma:'pt_BR'}, email:{ativo:false, provedor:'brevo', chave:'', de:'', para:''}}};
const A = abrir(path.join(pasta, 'servico.json'), cfgPadrao), cfg = A.dados;
let testeVoz = null; // pedido de "testar voz na TV" (só em memória)
const PAINEL_PADRAO = {titulo:'Painel de Chamadas', marca:"K'INFOR", marcaSub:'SISTEMA PDV E DELIVERY', marcaSlogan:'Tecnologia que impulsiona seu negócio!', whatsapp:'(85) 98765-3651', instagram:'@kinforsistema', faixaTopo:'Painel de Chamadas\nSua clínica ainda mais conectada!', faixaBase:"K'Infor,\nsempre com você!", rotuloSenha:'SENHA', rotuloNome:'PACIENTE', rotuloDestino:'DIRIJA-SE À', destinos:['Sala 01', 'Sala 02', 'Sala 03'], series:[{prefixo:'', nome:'Geral', prioridade:false}, {prefixo:'P', nome:'Preferencial', prioridade:true}], voz:true, vozPerfil:'auto', vozNome:'', vozVelocidade:92, vozVolume:100, falaNumero:true, falaNome:true, falaDestino:true, repetirVoz:2, cor:'#0b2a8f', midia:[], duracaoMidia:8};
cfg.painel = {...PAINEL_PADRAO, ...(cfg.painel || {})};
fs.mkdirSync(path.join(pasta, 'painel'), {recursive:true});
for (const k of Object.keys(cfgPadrao.conectores)) cfg.conectores[k] = {...cfgPadrao.conectores[k], ...(cfg.conectores[k] || {})};
cfg.rustdesk = {...cfgPadrao.rustdesk, ...(cfg.rustdesk || {})};
cfg.cloud = {...cfgPadrao.cloud, ...(cfg.cloud || {})};
cfg.gtin = {...cfgPadrao.gtin, ...(cfg.gtin || {})};
const gtin = require('./lib/gtin').criar(cfg.gtin, {pasta});
cfg.pix = {...cfgPadrao.pix, ...(cfg.pix || {})};
const pix = require('./lib/pix').criar(cfg.pix, log);
cfg.avisos = {...cfgPadrao.avisos, ...(cfg.avisos || {})}; for (const k of ['telegram', 'whatsapp', 'email']) cfg.avisos[k] = {...cfgPadrao.avisos[k], ...(cfg.avisos[k] || {})};
if (process.env.SERVICO_PORTA) cfg.porta = Number(process.env.SERVICO_PORTA);
if (process.env.SERVICO_ESCUTA) cfg.escuta = process.env.SERVICO_ESCUTA;
if (!cfg.token) { cfg.token = crypto.randomBytes(16).toString('hex'); A.agora(); }
fs.writeFileSync(path.join(pasta, 'token.txt'), cfg.token + '\n');

// ---- eventos em tempo real (SSE) e barramento entre módulos ----
const ouvintes = new Set(), mensagens = []; let seqMsg = 0;
let seqEv = 0;
function emitir(ev) { const linha = 'id: ' + (++seqEv) + '\ndata: ' + JSON.stringify(ev) + '\n\n'; for (const r of ouvintes) { try { r.write(linha); } catch {} } }
const P = abrir(path.join(pasta, 'pedidos.json'), {lista:[]});
let aoEventoPedido = () => {}; // a produção se liga aqui logo abaixo
const pedidos = pedidosLib.criar(P, ev => { emitir(ev); try { aoEventoPedido(ev); } catch (e) { log.erro('producao', e.stack || e.message); } }); pedidos.limpar(30);
const central = require('./lib/central').criar(path.join(pasta, 'central'), log); central.carregar(); central.abrirDiario();
const publicarMsg = (topico, dados, de = '2k-service') => { const msg = {id:++seqMsg, topico, dados, de, em:new Date().toISOString()}; mensagens.push(msg); if (mensagens.length > 300) mensagens.shift(); emitir({tipo:'msg', ...msg}); return msg; };
// Produção por setor + KDS: observa tudo o que entra na base central (caixas, celulares, retaguarda).
// Pedido de plataforma: quando a cozinha começa / termina (todos os setores), avisa a plataforma (preparar / pronto).
async function avisarPlataforma(t, acao, de, para) {
 // Conta de mesa com pedido do autoatendimento (QR Code do 2Kclick): o cliente recebe "pronto" e "servido" no WhatsApp.
 const kc = conectores['2kclick'];
 if (!String(t.origemId).startsWith('online:')) { if (kc && cfg.conectores['2kclick']?.ativo && (para === 'pronto' || para === 'entregue') && kc.temMesa(t.origemId)) { try { await kc.mesaStatus(t.origemId, para); } catch (e) { log.erro('2kclick', `mesa ${t.origem}: ${e.message}`); } } return; }
 const ped = pedidos.porId(t.origemId.slice(7)); if (!ped || !de.includes(ped.status)) return;
 const c = conectores[ped.canal]; if (!c || !cfg.conectores[ped.canal]?.ativo) return;
 try { const novo = await c.acao(ped, acao, {}); pedidos.status(ped.canal, ped.idExterno, novo || para, 'KDS'); log.info('producao', `${ped.id}: ${acao} enviado à plataforma`); }
 catch (e) { log.erro('producao', `${ped.id}: ${acao} na plataforma falhou: ${e.message}`); pedidos.alerta(ped.canal, ped.idExterno, `KDS marcou ${acao === 'pronto' ? 'pronto' : 'em preparo'}, mas a plataforma recusou: ${e.message}`); }
}
const producao = require('./lib/producao').criar(central, pasta, emitir, log, publicarMsg, {
 aoPreparo:t => avisarPlataforma(t, 'preparar', ['confirmado'], 'preparo'),
 aoPronto:t => avisarPlataforma(t, 'pronto', ['confirmado', 'preparo'], 'pronto'),
 aoServido:t => avisarPlataforma(t, 'servido', [], 'entregue')});
aoEventoPedido = ev => { if (ev.pedido && (ev.tipo === 'pedido:novo' || ev.tipo === 'pedido:status' || ev.tipo === 'pedido:atualizado')) producao.observarPedidoOnline(ev.pedido); };
const firebird = require('./lib/firebird').criar(pasta, central, log);
// Produto alterado, vendido ou com entrada de estoque: o 2Kclick recebe preço e disponibilidade (se ligado).
{ const enviarOrig = central.enviar; central.enviar = (estacao, lote) => { const r = enviarOrig(estacao, lote); firebird.observar(r.saidas); try { producao.observar(r.saidas); } catch (e) { log.erro('producao', e.stack || e.message); } try { if (cfg.conectores['2kclick'].ativo) conectores['2kclick']?.observar(r.saidas); } catch (e) { log.erro('2kclick', e.stack || e.message); } try { avisos?.observar(r.saidas); } catch (e) { log.erro('avisos', e.stack || e.message); } return r; }; }
const ctx = {pedidos, emitir, pasta, central};
const rotaMobile = require('./lib/mobile').criar(central, emitir, log, {producao});
const historico = require('./lib/historico').criar(pasta, log); // histórico de vendas do sistema antigo (fica só no servidor)
const chamada = require('./lib/chamada').criar(central, cfg, emitir);
const rust = rustdeskLib.criar(cfg.rustdesk, () => A.gravar());
// Avisos ao dono (Telegram, WhatsApp, e-mail) a partir da auditoria que os caixas gravam.
const avisos = require('./lib/avisos').criar(cfg.avisos, {pasta, log});
avisos.iniciar();
// 2Kcloud (matriz e filiais): sobe vendas, caixas, notas e cadastros; recebe preços, produtos, promoções, estoque e pré-vendas.
const cloud = require('./lib/cloud').criar(cfg.cloud, {central, pasta, log, versao:VERSAO});
cloud.iniciar();

// ---- conectores ----
const fabricas = {
 ifood:() => require('./conectores/ifood').criar(cfg.conectores.ifood, ctx),
 ninenine:() => require('./conectores/opendelivery').criar(cfg.conectores.ninenine, ctx, 'ninenine'),
 maisdelivery:() => require('./conectores/maisdelivery').criar(cfg.conectores.maisdelivery, ctx),
 '2kclick':() => require('./conectores/2kclick').criar(cfg.conectores['2kclick'], ctx)};
const rotulos = {ifood:'iFood', ninenine:'99Food (Open Delivery)', maisdelivery:'Mais Delivery', '2kclick':'2Kclick (cardápio digital K’INFOR)'};
const conectores = {};
function religar(id) {
 conectores[id]?.parar();
 conectores[id] = fabricas[id]();
 if (cfg.conectores[id].ativo) conectores[id].iniciar();
}
for (const id of Object.keys(fabricas)) religar(id);

// ---- utilidades de servidor ----
const SEGREDOS = {clientSecret:1, token:1, senhaFixa:1, configString:1, chave:1};
const mascarar = o => JSON.parse(JSON.stringify(o, (k, v) => SEGREDOS[k] && v ? '••••' : v));
const cab = {'Access-Control-Allow-Origin':'*', 'Access-Control-Allow-Headers':'content-type, x-token', 'Access-Control-Allow-Methods':'GET, POST, OPTIONS', 'Access-Control-Allow-Private-Network':'true'};
const resp = (res, st, obj) => { res.writeHead(st, {...cab, 'Content-Type':'application/json; charset=utf-8'}); res.end(JSON.stringify(obj)); };
const igual = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
function mesclar(dest, orig) { for (const [k, v] of Object.entries(orig || {})) { if (v && typeof v === 'object' && !Array.isArray(v)) mesclar(dest[k] ??= {}, v); else if (SEGREDOS[k] && (v === '' || v === '••••')) continue; else dest[k] = v; } }
const ACOES = ['confirmar', 'preparar', 'pronto', 'despachar', 'concluir', 'cancelar'];

async function rota(req, res, u, corpo) {
 const m = req.method, p = u.pathname;
 if (m === 'GET' && p === '/') return resp(res, 200, {ok:true, servico:'2k-service', versao:VERSAO});
 if (m === 'GET' && p === '/diagnostico') return resp(res, 200, {ok:true, servico:'2K Service ' + VERSAO, node:process.version, em:new Date().toISOString(), erros:log.recentes()});
 if (m === 'GET' && p === '/status') {
  const cs = {}; for (const [id, c] of Object.entries(conectores)) cs[id] = {rotulo:rotulos[id], ativo:!!cfg.conectores[id].ativo, ...c.estado};
  const enderecos = Object.values(os.networkInterfaces()).flat().filter(i => i && i.family === 'IPv4' && !i.internal).map(i => i.address);
  return resp(res, 200, {ok:true, versao:VERSAO, maquina:os.hostname(), enderecos, porta:cfg.porta, firebird:firebird.estado, ativoDesde:new Date(Date.now() - process.uptime() * 1000).toISOString(), conectores:cs, pedidos:pedidos.listar().length, abertos:pedidos.listar({status:'novo,confirmado,preparo,pronto,despachado'}).length, central:central.estatistica()});
 }
 if (m === 'GET' && p === '/pedidos') return resp(res, 200, {ok:true, pedidos:pedidos.listar({desde:u.searchParams.get('desde') || '', status:u.searchParams.get('status') || ''})});
 let mm;
 if (m === 'POST' && (mm = /^\/pedidos\/(.+)\/acao$/.exec(p))) {
  const ped = pedidos.porId(decodeURIComponent(mm[1]));
  if (!ped) return resp(res, 404, {ok:false, erro:'Pedido não encontrado.'});
  if (!ACOES.includes(corpo.acao)) return resp(res, 400, {ok:false, erro:'Ação desconhecida: ' + corpo.acao});
  if (ped.status === 'cancelado' || ped.status === 'concluido') return resp(res, 200, {ok:false, erro:'O pedido já está ' + ped.status + '.'});
  try {
   const novo = await conectores[ped.canal].acao(ped, corpo.acao, corpo);
   if (novo) pedidos.status(ped.canal, ped.idExterno, novo, 'ação local'); else if (corpo.acao === 'cancelar') pedidos.alerta(ped.canal, ped.idExterno, 'Cancelamento solicitado, aguardando a plataforma');
   return resp(res, 200, {ok:true, pedido:pedidos.porId(ped.id)});
  } catch (e) { log.erro('acao', ped.id, corpo.acao, e.message); return resp(res, 200, {ok:false, erro:e.message}); }
 }
 if (p.startsWith('/chamada/') && (m === 'POST' || m === 'GET')) return chamada.rotaToken(req, res, p, corpo, resp);
 if (m === 'POST' && p === '/painel/testar-voz') { testeVoz = {em:Date.now(), texto:String(corpo.texto || 'Senha 12, Maria Souza, dirija-se à Sala 01').slice(0, 160)}; return resp(res, 200, {ok:true}); }
 if (m === 'POST' && p === '/painel/config') { const c = corpo.painel || {}; for (const k of Object.keys(PAINEL_PADRAO)) if (k in c && k !== 'midia') cfg.painel[k] = c[k]; A.agora(); return resp(res, 200, {ok:true}); }
 if (m === 'POST' && p === '/painel/midia') { const mt = /^data:(image\/(jpeg|png|webp|gif));base64,(.+)$/.exec(String(corpo.dataUrl || '')); if (!mt) return resp(res, 400, {ok:false, erro:'Envie uma imagem JPG, PNG, WebP ou GIF.'}); const buf = Buffer.from(mt[3], 'base64'); if (buf.length > 4e6) return resp(res, 400, {ok:false, erro:'Imagem acima de 4 MB.'}); const nome = Date.now().toString(36) + '.' + (mt[2] === 'jpeg' ? 'jpg' : mt[2]); fs.writeFileSync(path.join(pasta, 'painel', nome), buf); cfg.painel.midia.push({arquivo:nome, titulo:String(corpo.nome || '').slice(0, 60)}); A.agora(); return resp(res, 200, {ok:true, arquivo:nome}); }
 if (m === 'POST' && p === '/painel/midia/apagar') { const n = path.basename(String(corpo.arquivo || '')); cfg.painel.midia = cfg.painel.midia.filter(x => x.arquivo !== n); try { fs.unlinkSync(path.join(pasta, 'painel', n)); } catch { /* já não existe */ } A.agora(); return resp(res, 200, {ok:true}); }
 if (m === 'POST' && p === '/painel/midia/ordem') { const ordem = Array.isArray(corpo.ordem) ? corpo.ordem : []; cfg.painel.midia.sort((x, y) => ordem.indexOf(x.arquivo) - ordem.indexOf(y.arquivo)); A.agora(); return resp(res, 200, {ok:true}); }
 if (m === 'GET' && p === '/config') return resp(res, 200, {ok:true, config:mascarar({conectores:cfg.conectores, rustdesk:cfg.rustdesk, cloud:cfg.cloud, avisos:cfg.avisos, gtin:cfg.gtin, pix:cfg.pix})});
 // Pix com confirmação pelo banco (o token fica aqui; o caixa só recebe o QR e o "pago/não pago").
 if (m === 'GET' && p === '/pix/estado') return resp(res, 200, {ok:true, ativo:pix.ativo(), provedor:cfg.pix.provedor, provedores:pix.provedores});
 if (m === 'POST' && p === '/pix/cobrar') { try { return resp(res, 200, {ok:true, ...await pix.cobrar(corpo)}); } catch (e) { return resp(res, 200, {ok:false, erro:e.message}); } }
 if (m === 'GET' && (mm = /^\/pix\/status\/([\w-]{1,40})$/.exec(p))) { try { return resp(res, 200, {ok:true, ...await pix.status(mm[1])}); } catch (e) { return resp(res, 200, {ok:false, erro:e.message}); } }
 if (m === 'POST' && (mm = /^\/pix\/cancelar\/([\w-]{1,40})$/.exec(p))) { try { return resp(res, 200, await pix.cancelar(mm[1])); } catch (e) { return resp(res, 200, {ok:false, erro:e.message}); } }
 if (m === 'GET' && (mm = /^\/gtin\/(\d{8,14})$/.exec(p))) { try { return resp(res, 200, await gtin.consultar(mm[1])); } catch (e) { return resp(res, 200, {ok:false, erro:e.message}); } }
 if (m === 'GET' && p === '/avisos/estado') return resp(res, 200, {ok:true, ...avisos.estado()});
 if (m === 'POST' && p === '/avisos/documento') { try { return resp(res, 200, {ok:true, ...(await avisos.documento(corpo))}); } catch (e) { return resp(res, 200, {ok:false, erro:e.message}); } }
 if (m === 'POST' && p === '/avisos/testar') { try { return resp(res, 200, {ok:true, mensagem:await avisos.testar()}); } catch (e) { return resp(res, 200, {ok:false, erro:e.message}); } }
 if (m === 'GET' && p === '/cloud/estado') return resp(res, 200, {ok:true, ativo:!!cfg.cloud.ativo, ...cloud.estado});
 if (m === 'POST' && p === '/cloud/testar') { try { return resp(res, 200, {ok:true, mensagem:await cloud.testar()}); } catch (e) { return resp(res, 200, {ok:false, erro:e.message}); } }
 if (m === 'POST' && p === '/cloud/agora') { await cloud.agora(); return resp(res, 200, {ok:!cloud.estado.ultimoErro, erro:cloud.estado.ultimoErro || undefined, ...cloud.estado}); }
 if (m === 'POST' && p === '/config') {
  const antes = JSON.stringify(cfg.conectores);
  mesclar(cfg.conectores, corpo.conectores); mesclar(cfg.rustdesk, corpo.rustdesk); const cloudAntes = JSON.stringify(cfg.cloud); if (corpo.cloud) mesclar(cfg.cloud, corpo.cloud); if (corpo.gtin) mesclar(cfg.gtin, corpo.gtin); if (corpo.pix) mesclar(cfg.pix, corpo.pix); const avAntes = JSON.stringify(cfg.avisos); if (corpo.avisos) { if (Array.isArray(corpo.avisos.categorias)) cfg.avisos.categorias = corpo.avisos.categorias.filter(c => typeof c === 'string'); const {categorias, ...resto} = corpo.avisos; mesclar(cfg.avisos, resto); } A.agora();
  if (JSON.stringify(cfg.avisos) !== avAntes) avisos.iniciar();
  if (JSON.stringify(cfg.cloud) !== cloudAntes) cloud.iniciar();
  for (const id of Object.keys(fabricas)) religar(id);
  return resp(res, 200, {ok:true, mudou:antes !== JSON.stringify(cfg.conectores)});
 }
 if (m === 'POST' && (mm = /^\/conectores\/(\w+)\/testar$/.exec(p))) {
  const c = conectores[mm[1]]; if (!c) return resp(res, 404, {ok:false, erro:'Canal desconhecido.'});
  try { return resp(res, 200, {ok:true, mensagem:await c.testar()}); } catch (e) { return resp(res, 200, {ok:false, erro:e.message}); }
 }
 // 2Kclick: vínculo dos itens do cardápio com os produtos daqui e envio de preço/disponibilidade de todos.
 if (p.startsWith('/conectores/2kclick/') && p !== '/conectores/2kclick/testar') {
  const c = conectores['2kclick'];
  try {
   if (m === 'GET' && p === '/conectores/2kclick/vinculos') return resp(res, 200, {ok:true, itens:await c.vinculos()});
   if (m === 'POST' && p === '/conectores/2kclick/vincular') return resp(res, 200, {ok:true, ...await c.vincular(corpo.itens)});
   if (m === 'POST' && p === '/conectores/2kclick/sincronizar') return resp(res, 200, {ok:true, ...await c.enviarProdutos()});
  } catch (e) { log.erro('2kclick', p, e.message); return resp(res, 200, {ok:false, erro:e.message}); }
 }
 if (m === 'POST' && (mm = /^\/webhook\/(\w+)$/.exec(p))) {
  const c = conectores[mm[1]]; if (!c?.webhook) return resp(res, 404, {ok:false, erro:'Este canal não recebe webhook.'});
  try { return resp(res, 200, {ok:true, recebidos:c.webhook(corpo)}); } catch (e) { return resp(res, 400, {ok:false, erro:e.message}); }
 }
 if (m === 'POST' && p === '/publicar') { // barramento: mesa, comanda, delivery, PDV e nuvem trocam mensagens por aqui
  if (!corpo.topico) return resp(res, 400, {ok:false, erro:'Informe o tópico.'});
  const msg = publicarMsg(String(corpo.topico), corpo.dados ?? null, corpo.de || '');
  return resp(res, 200, {ok:true, id:msg.id});
 }
 if (m === 'GET' && p === '/mensagens') { const apos = Number(u.searchParams.get('apos')) || 0, t = u.searchParams.get('topico'); return resp(res, 200, {ok:true, mensagens:mensagens.filter(x => x.id > apos && (!t || x.topico === t))}); }
 if (m === 'POST' && p === '/sync/enviar') {
  if (!Array.isArray(corpo.lote) || corpo.lote.length > 1000) return resp(res, 400, {ok:false, erro:'Envie "lote" com até 1000 mudanças.'});
  const r = central.enviar(String(corpo.estacao || '?'), corpo.lote);
  if (r.saidas.length) emitir({tipo:'sync', seq:r.seq, de:corpo.estacao});
  return resp(res, 200, {ok:true, aceitos:r.aceitos, duplicados:r.duplicados, antigos:r.antigos, seq:r.seq});
 }
 if (m === 'GET' && p === '/sync/baixar') return resp(res, 200, {ok:true, ...central.baixar(Number(u.searchParams.get('apos')) || 0, u.searchParams.get('estacao') || '', Math.min(Number(u.searchParams.get('limite')) || 500, 2000))});
 if (m === 'POST' && p === '/sync/snapshot') return resp(res, 200, {ok:true, ...central.snapshotIniciar()});
 if (m === 'GET' && p === '/sync/snapshot') { const r = central.snapshotPagina(u.searchParams.get('id'), u.searchParams.get('tabela'), Number(u.searchParams.get('de')) || 0, 500); return r ? resp(res, 200, {ok:true, ...r}) : resp(res, 410, {ok:false, erro:'Cópia expirada; comece de novo.'}); }
 if (m === 'GET' && p === '/sync/estado') return resp(res, 200, {ok:true, ...central.estatistica()});
 if (m === 'POST' && p === '/sequencia') { try { return resp(res, 200, {ok:true, ...central.bloco(String(corpo.nome || ''), corpo.bloco, corpo.estacao)}); } catch (e) { return resp(res, 400, {ok:false, erro:e.message}); } }
 if (m === 'POST' && p === '/sequencia/piso') return resp(res, 200, {ok:true, proximo:central.iniciarSequencia(String(corpo.nome || ''), Number(corpo.minimo) || 0)});
 if (m === 'POST' && p === '/estacoes/ping') { const voltou = central.ping(corpo); if (voltou) emitir({tipo:'estacoes'}); return resp(res, 200, {ok:true, hora:new Date().toISOString(), seq:central.estatistica().seq}); }
 if (m === 'GET' && p === '/estacoes') return resp(res, 200, {ok:true, estacoes:central.listaEstacoes()});
 if (m === 'GET' && p === '/producao/tickets') return resp(res, 200, {ok:true, tickets:producao.tickets({setor:u.searchParams.get('setor') || '', todos:u.searchParams.get('todos') === '1'}), resumo:producao.resumo()});
 if (m === 'GET' && p === '/producao/setores') return resp(res, 200, {ok:true, setores:producao.setores()});
 if (m === 'POST' && p === '/producao/acao') { try { return resp(res, 200, {ok:true, ticket:producao.acao(String(corpo.id || ''), String(corpo.acao || ''))}); } catch (e) { return resp(res, 200, {ok:false, erro:e.message}); } }
 if (m === 'POST' && p === '/producao/testar') { try { return resp(res, 200, {ok:true, mensagem:await producao.testarImpressora(String(corpo.setor || ''))}); } catch (e) { return resp(res, 200, {ok:false, erro:e.message}); } }
 if (m === 'GET' && p === '/suporte') return resp(res, 200, {ok:true, ...await rust.info(), senha:undefined, temSenha:!!cfg.rustdesk.senhaFixa});
 if (m === 'POST' && p === '/suporte/preparar') { try { const r = await rust.preparar(); log.info('suporte', 'preparado', r.passos.join('; ')); return resp(res, 200, r); } catch (e) { return resp(res, 200, {ok:false, erro:e.message}); } }
 if (m === 'POST' && p === '/suporte/abrir') { try { rust.abrir(); return resp(res, 200, {ok:true}); } catch (e) { return resp(res, 200, {ok:false, erro:e.message}); } }
 return resp(res, 404, {ok:false, erro:'Caminho desconhecido: ' + p});
}
const servidor = http.createServer((req, res) => {
 if (req.method === 'OPTIONS') { res.writeHead(204, cab); return res.end(); }
 const u = new URL(req.url, 'http://127.0.0.1');
 if (u.pathname === '/m/manifest.webmanifest') { res.writeHead(200, {'Content-Type':'application/manifest+json', 'Cache-Control':'no-cache'}); return res.end(JSON.stringify({name:'2kStore Mobile', short_name:'2kStore Mobile', start_url:'/m', scope:'/m', display:'standalone', background_color:'#faf9ff', theme_color:'#8566d1', icons:[{src:'/m/icone.png', sizes:'256x256', type:'image/png'}]})); }
 if (u.pathname === '/m/icone.png') { try { res.writeHead(200, {'Content-Type':'image/png', 'Cache-Control':'max-age=86400'}); return res.end(fs.readFileSync(path.join(__dirname, 'web', 'icone-mobile.png'))); } catch { res.writeHead(404); return res.end(); } }
 if (u.pathname === '/m' || u.pathname === '/m/') { try { const h = fs.readFileSync(path.join(__dirname, 'web', 'mobile.html')); res.writeHead(200, {'Content-Type':'text/html; charset=utf-8', 'Cache-Control':'no-cache'}); return res.end(h); } catch { return resp(res, 500, {ok:false, erro:'Página mobile não encontrada.'}); } }
 if (u.pathname === '/painel' || u.pathname === '/painel/') { try { const h = fs.readFileSync(path.join(__dirname, 'web', 'painel.html')); res.writeHead(200, {'Content-Type':'text/html; charset=utf-8', 'Cache-Control':'no-cache'}); return res.end(h); } catch { return resp(res, 500, {ok:false, erro:'Página do painel não encontrada.'}); } }
 if (u.pathname === '/painel/api') { const dia = new Date().toLocaleDateString('sv'), c = cfg.painel, l = central.lista('chamadas').filter(x => x.dia === dia), esp = l.filter(x => x.status === 'espera').length, ch = l.filter(x => x.chamadoEm).sort((x, y) => y.chamadoEm.localeCompare(x.chamadoEm)), pub = x => ({senha:x.senha, nome:x.nome || '', destino:x.destino || '', status:x.status, em:x.chamadoEm, n:x.nChamadas || 1, hora:x.chamadoEm.slice(11, 16), prioridade:!!x.prioridade});
  const atual = ch.find(x => x.status === 'chamando'), resto = ch.filter(x => x !== atual).slice(0, 4);
  return resp(res, 200, {ok:true, config:{...c, midia:(c.midia || []).map(m => ({...m, url:'/painel/midia/' + m.arquivo, tipo:m.tipo || (/\.(mp4|webm)$/i.test(m.arquivo) ? 'video' : 'imagem')}))}, teste:testeVoz, atual:atual ? pub(atual) : null, ultimas:resto.map(pub), espera:esp}); }
 if (u.pathname.startsWith('/painel/midia/') && req.method === 'GET') { const n = path.basename(u.pathname), f = path.join(pasta, 'painel', n), tipos = {'.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.png':'image/png', '.webp':'image/webp', '.gif':'image/gif', '.mp4':'video/mp4'}, t = tipos[path.extname(n).toLowerCase()]; if (!t || !fs.existsSync(f)) return resp(res, 404, {ok:false, erro:'Arquivo não encontrado.'}); const tam = fs.statSync(f).size, rg = /bytes=(\d*)-(\d*)/.exec(req.headers.range || ''); if (rg) { const ini = rg[1] ? +rg[1] : 0, fim = rg[2] ? Math.min(+rg[2], tam - 1) : tam - 1; res.writeHead(206, {'Content-Type':t, 'Content-Range':`bytes ${ini}-${fim}/${tam}`, 'Accept-Ranges':'bytes', 'Content-Length':fim - ini + 1}); return fs.createReadStream(f, {start:ini, end:fim}).pipe(res); } res.writeHead(200, {'Content-Type':t, 'Content-Length':tam, 'Accept-Ranges':'bytes', 'Cache-Control':'public, max-age=3600'}); return fs.createReadStream(f).pipe(res); }
 if (u.pathname.startsWith('/web/') && req.method === 'GET') { const n = path.basename(u.pathname), f = path.join(__dirname, 'web', n), tipos = {'.png':'image/png', '.jpg':'image/jpeg', '.svg':'image/svg+xml', '.ico':'image/x-icon'}, t = tipos[path.extname(n).toLowerCase()]; if (!t || !fs.existsSync(f)) return resp(res, 404, {ok:false, erro:'Arquivo não encontrado.'}); res.writeHead(200, {'Content-Type':t, 'Cache-Control':'public, max-age=86400'}); return fs.createReadStream(f).pipe(res); }
 if (u.pathname === '/kds' || u.pathname === '/kds/') { try { const h = fs.readFileSync(path.join(__dirname, 'web', 'kds.html')); res.writeHead(200, {'Content-Type':'text/html; charset=utf-8', 'Cache-Control':'no-cache'}); return res.end(h); } catch { return resp(res, 404, {ok:false, erro:'kds.html não encontrado.'}); } }
 if (u.pathname === '/c' || u.pathname === '/c/') { try { const h = fs.readFileSync(path.join(__dirname, 'web', 'chamada.html')); res.writeHead(200, {'Content-Type':'text/html; charset=utf-8', 'Cache-Control':'no-cache'}); return res.end(h); } catch { return resp(res, 500, {ok:false, erro:'Página de chamada não encontrada.'}); } }
 if (u.pathname.startsWith('/c/api/')) { let t = ''; req.on('data', d => { t += d; if (t.length > 1e5) req.destroy(); }); req.on('end', () => { let c = {}; try { c = t ? JSON.parse(t) : {}; } catch { return resp(res, 400, {ok:false, erro:'Corpo inválido.'}); } try { chamada.rotaWeb(req, res, u, c, resp); } catch (e) { log.erro('chamada', e.stack || e.message); resp(res, 500, {ok:false, erro:e.message}); } }); return; }
 if (u.pathname.startsWith('/m/api/')) { let t = ''; req.on('data', d => { t += d; if (t.length > 1e6) req.destroy(); }); req.on('end', () => { let c = {}; try { c = t ? JSON.parse(t) : {}; } catch { return resp(res, 400, {ok:false, erro:'JSON inválido.'}); } try { rotaMobile(req, res, u, c, resp); } catch (e) { log.erro('mobile', e.stack || e.message); if (!res.headersSent) resp(res, 500, {ok:false, erro:e.message}); } }); return; }
 const token = req.headers['x-token'] || u.searchParams.get('token') || '';
 if (!(req.method === 'GET' && u.pathname === '/') && !igual(token, cfg.token)) return resp(res, 401, {ok:false, erro:'Token do serviço incorreto. Copie o token do arquivo dados/token.txt.'});
 if (u.pathname.startsWith('/historico/') && historico.rota(req, res, u, resp)) return;
 if (req.method === 'POST' && u.pathname === '/painel/upload') {
  const ext = (u.searchParams.get('ext') || '').toLowerCase().replace(/[^a-z0-9]/g, ''), ok = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'mp4', 'webm'];
  if (!ok.includes(ext)) return resp(res, 400, {ok:false, erro:'Formatos aceitos: JPG, PNG, WebP, GIF, MP4 e WebM.'});
  const limite = (ext === 'mp4' || ext === 'webm') ? 80e6 : 6e6, nome = Date.now().toString(36) + '.' + ext, f = path.join(pasta, 'painel', nome), ws = fs.createWriteStream(f); let tot = 0, estourou = false;
  req.on('data', d => { tot += d.length; if (tot > limite) { estourou = true; ws.destroy(); req.destroy(); } else ws.write(d); });
  req.on('end', () => { if (estourou) return; ws.end(() => { cfg.painel.midia.push({arquivo:nome, titulo:String(u.searchParams.get('nome') || '').slice(0, 60), tipo:(ext === 'mp4' || ext === 'webm') ? 'video' : 'imagem'}); A.agora(); resp(res, 200, {ok:true, arquivo:nome}); }); });
  req.on('close', () => { if (estourou) { try { fs.unlinkSync(f); } catch {} } });
  return;
 }
 if (req.method === 'GET' && u.pathname === '/eventos') {
  res.writeHead(200, {...cab, 'Content-Type':'text/event-stream', 'Cache-Control':'no-cache', Connection:'keep-alive'});
  res.write('retry: 4000\ndata: ' + JSON.stringify({tipo:'conectado', versao:VERSAO}) + '\n\n');
  ouvintes.add(res); const bt = setInterval(() => { try { res.write(': batida\n\n'); } catch {} }, 20000);
  req.on('close', () => { ouvintes.delete(res); clearInterval(bt); }); return;
 }
 let texto = ''; const limiteCorpo = u.pathname === '/avisos/documento' ? 36e6 : 4e6; req.on('data', d => { texto += d; if (texto.length > limiteCorpo) req.destroy(); });
 req.on('end', async () => {
  let corpo = {}; try { corpo = texto ? JSON.parse(texto) : {}; } catch { return resp(res, 400, {ok:false, erro:'O corpo precisa ser JSON.'}); }
  try { await rota(req, res, u, corpo); } catch (e) { log.erro('rota', req.method, u.pathname, e.stack || e.message); if (!res.headersSent) resp(res, 500, {ok:false, erro:e.message}); }
 });
});
servidor.keepAliveTimeout = 65000; servidor.headersTimeout = 70000; servidor.requestTimeout = 60000; servidor.maxConnections = 400;
servidor.listen(cfg.porta, cfg.escuta, () => { log.info(`2K Service ${VERSAO} em http://${cfg.escuta}:${cfg.porta}` + (cfg.escuta === '127.0.0.1' ? ' (só esta máquina)' : ' (rede: os caixas acessam pelo IP desta máquina)')); log.info('Token de acesso em ' + path.join(pasta, 'token.txt')); });
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { A.agora(); P.agora(); producao.gravarAgora(); firebird.parar(); cloud.parar(); avisos.parar(); central.fechar(); process.exit(0); });
process.on('uncaughtException', e => log.erro('fatal', e.stack || e.message));
process.on('unhandledRejection', e => log.erro('promessa', e?.stack || e));
