// Ligação 2Kclick ↔ 2K Service com os dois sistemas de verdade rodando:
// vínculo dos itens, preço e disponibilidade da 2kStore indo para o cardápio, pedidos chegando (sem duplicar, sem perder
// mesmo com o serviço desligado), produção por setor, status nos dois sentidos e cancelamento.
// Uso: node testes/t_2kclick.js   (KCLICK_DIR = pasta do repositório 2kclick; padrão ../2kclick ao lado deste repositório)
'use strict';
const {spawn, execFileSync} = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const RAIZ = path.join(__dirname, '..'), KCLICK = process.env.KCLICK_DIR || path.join(RAIZ, '..', '2kclick');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 't2k-')), PK = 3711, PS = 3698, KC = `http://127.0.0.1:${PK}`, SV = `http://127.0.0.1:${PS}`;
const dorme = ms => new Promise(r => setTimeout(r, ms));
const espera = async (fn, ms = 20000, oque = 'condição') => { const fim = Date.now() + ms; while (Date.now() < fim) { const v = await fn(); if (v) return v; await dorme(300); } throw new Error('Tempo esgotado esperando ' + oque); };
let falhas = 0;
const ok = (cond, txt) => { console.log((cond ? '✔ ' : '✖ ') + txt); if (!cond) falhas++; };
const procs = [];
function subir(cmd, args, env, cwd) { const p = spawn(cmd, args, {cwd, env:{...process.env, NODE_NO_WARNINGS:'1', ...env}, stdio:['ignore', 'pipe', 'pipe']}); p.saida = ''; p.stdout.on('data', d => { p.saida += d; }); p.stderr.on('data', d => { p.saida += d; }); procs.push(p); return p; }
const json = async (url, {metodo = 'GET', corpo, cab = {}} = {}) => { const r = await fetch(url, {method:metodo, headers:{'Content-Type':'application/json', ...cab}, body:corpo === undefined ? undefined : JSON.stringify(corpo)}); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch { j = t; } return {status:r.status, j}; };
let cookie = '', token = '';
const kc = (caminho, op = {}) => json(KC + caminho, {...op, cab:{cookie, ...(op.cab || {})}});
const sv = (caminho, op = {}) => json(SV + caminho, {...op, cab:{'x-token':token}});
const ch = (tabela, reg) => ({uid:Math.random().toString(36).slice(2), tabela, id:reg.id, op:'salvar', reg:{...reg, atualizadoEm:new Date().toISOString()}, em:new Date().toISOString()});
const enviarCentral = lote => sv('/sync/enviar', {metodo:'POST', corpo:{estacao:'CX1', lote}});
const pubLoja = async () => (await json(`${KC}/api/publico/lojas/bella-massa`)).j;
const item = (loja, nome) => loja.categorias.flatMap(c => c.itens).find(i => i.nome === nome);
const pedidoKc = async corpo => (await json(`${KC}/api/publico/lojas/bella-massa/pedidos`, {metodo:'POST', corpo})).j;
const acomp = async t => (await json(`${KC}/api/publico/pedidos/${t}`)).j;
const pedidos2k = async () => (await sv('/pedidos')).j.pedidos.filter(p => p.canal === '2kclick');
const acao = (id, a, extra = {}) => sv(`/pedidos/${encodeURIComponent(id)}/acao`, {metodo:'POST', corpo:{acao:a, ...extra}});
function subirServico() { return subir('node', ['servico-2k/servico.js'], {SERVICO_PASTA:path.join(tmp, 'srv'), SERVICO_PORTA:String(PS)}, RAIZ); }

(async () => {
 // ---- 2Kclick com as lojas de exemplo ----
 const envK = {BANCO:path.join(tmp, 'kc.db'), PORTA:String(PK), BACKUP_HORAS:'', HOST:'127.0.0.1'};
 execFileSync('node', ['servidor/admin.js', 'revenda@kinfor.com.br', 'Revenda', 'SenhaForte123'], {cwd:KCLICK, env:{...process.env, ...envK}});
 execFileSync('node', ['servidor/semear.js'], {cwd:KCLICK, env:{...process.env, ...envK}});
 const k = subir('node', ['servidor/servidor.js'], envK, KCLICK);
 let s = subirServico();
 await espera(async () => (await fetch(KC + '/').catch(() => null))?.ok, 15000, '2Kclick no ar');
 await espera(async () => fs.existsSync(path.join(tmp, 'srv', 'token.txt')), 15000, '2K Service no ar');
 token = fs.readFileSync(path.join(tmp, 'srv', 'token.txt'), 'utf8').trim();
 const login = await fetch(KC + '/api/entrar', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({email:'revenda@kinfor.com.br', senha:'SenhaForte123'})});
 cookie = login.headers.get('set-cookie').split(';')[0];
 const chave = (await kc('/api/painel/integracoes/chaves?loja=1', {metodo:'POST', corpo:{nome:'2K Service', escopos:['pedidos.ler', 'pedidos.status', 'cardapio.ler', 'cardapio.escrever']}})).j.chave;
 ok(chave?.startsWith('kc_'), 'chave da API criada no 2Kclick para o 2K Service');

 // ---- produtos da 2kStore na base central (setor da cozinha) ----
 await enviarCentral([ch('setores', {id:'s1', nome:'Cozinha', impressora:''}), ch('setores', {id:'s2', nome:'Bar', impressora:''}),
  ch('produtos', {id:'p1', codigo:'101', descricao:'Refrigerante 2L', setores:['s2'], precoVarejo:1500, ativo:true}),
  ch('produtos', {id:'p2', codigo:'200', descricao:'Pizza: monte a sua', setores:['s1'], precoVarejo:4490, ativo:true})]);

 // ---- liga o canal ----
 const cfg = await sv('/config', {metodo:'POST', corpo:{conectores:{'2kclick':{ativo:true, baseUrl:KC, chave, intervaloS:3, enviarPreco:true, enviarDisponibilidade:true}}}});
 ok(cfg.j.ok, 'canal 2Kclick ativado no 2K Service');
 const teste = await sv('/conectores/2kclick/testar', {metodo:'POST', corpo:{}});
 ok(teste.j.ok && /Pizzaria Bella Massa/.test(teste.j.mensagem), 'teste de conexão: ' + (teste.j.mensagem || teste.j.erro));
 const cfgLida = await sv('/config');
 ok(cfgLida.j.config.conectores['2kclick'].chave === '••••', 'a chave não aparece na tela (fica só no serviço)');

 // ---- vínculo por sugestão de nome ----
 const vs = (await sv('/conectores/2kclick/vinculos')).j.itens;
 const refri = vs.find(i => i.nome === 'Refrigerante 2L'), pizza = vs.find(i => i.nome === 'Pizza: monte a sua');
 ok(refri && !refri.vinculado && refri.sugestao?.codigo === '101' && pizza.sugestao?.codigo === '200', 'sugestão de vínculo pelo nome');
 const vinc = await sv('/conectores/2kclick/vincular', {metodo:'POST', corpo:{itens:[{itemId:refri.itemId, codigo:'101'}, {itemId:pizza.itemId, codigo:'200'}]}});
 ok(vinc.j.ok && vinc.j.vinculados === 2, 'vínculos gravados no 2Kclick');
 ok(item(await pubLoja(), 'Refrigerante 2L').codigo === '101', 'o item do 2Kclick ficou com o código do produto daqui');

 // ---- preço e disponibilidade: 2kStore → 2Kclick ----
 const sinc = await sv('/conectores/2kclick/sincronizar', {metodo:'POST', corpo:{}});
 ok(sinc.j.ok && sinc.j.enviados === 1, 'envio inicial: só o refrigerante mudou de preço (a pizza tem tamanhos: preço fica no 2Kclick)');
 ok(item(await pubLoja(), 'Refrigerante 2L').preco === 1500, 'preço da 2kStore chegou no cardápio (R$ 15,00)');
 await enviarCentral([ch('produtos', {id:'p1', codigo:'101', descricao:'Refrigerante 2L', setores:['s2'], precoVarejo:1600, ativo:true})]);
 await espera(async () => item(await pubLoja(), 'Refrigerante 2L').preco === 1600, 15000, 'preço novo no 2Kclick');
 ok(true, 'mudou o preço no cadastro da 2kStore → o 2Kclick atualizou sozinho (R$ 16,00)');
 await enviarCentral([ch('produtos', {id:'p1', codigo:'101', descricao:'Refrigerante 2L', setores:['s2'], precoVarejo:1600, ativo:false})]);
 await espera(async () => item(await pubLoja(), 'Refrigerante 2L').indisponivel === true, 15000, 'item indisponível');
 ok(true, 'produto inativo na 2kStore → item indisponível no 2Kclick');
 await enviarCentral([ch('produtos', {id:'p1', codigo:'101', descricao:'Refrigerante 2L', setores:['s2'], precoVarejo:1600, ativo:true})]);
 await espera(async () => !item(await pubLoja(), 'Refrigerante 2L').indisponivel, 15000, 'item disponível de novo');
 const versoes = (await kc('/api/painel/versoes?loja=1')).j;
 ok(versoes.some(v => /integração "2K Service"/.test(v.motivo)), 'mudança de preço pela 2kStore ficou com cópia no histórico do cardápio do 2Kclick');

 // ---- pedido de entrega: 2Kclick → 2kStore ----
 const loja = await pubLoja(), pz = item(loja, 'Pizza: monte a sua'), rf = item(loja, 'Refrigerante 2L');
 const p1 = await pedidoKc({itens:[{id:pz.id, tam:1, sel:{sabores:[0, 4]}, qtd:1, obs:'sem cebola'}, {id:rf.id, qtd:2}], tipo:'entrega', bairro:'Aldeota', endereco:'Rua das Flores, 200',
  nome:'Maria Integração', whatsapp:'85999991234', pagamento:'Dinheiro', troco:'150', cpf:'52998224725', obs:'Interfone quebrado'});
 const l1 = await espera(async () => (await pedidos2k()).find(p => p.idExterno === String(p1.numero)), 20000, 'pedido no 2K Service');
 ok(l1.status === 'novo' && l1.cliente.nome === 'Maria Integração' && l1.cliente.doc === '52998224725' && l1.endereco.texto === 'Rua das Flores, 200 - Aldeota', 'pedido chegou com cliente, CPF e endereço');
 const ipz = l1.itens.find(i => i.codigo === '200'), irf = l1.itens.find(i => i.codigo === '101');
 ok(ipz && ipz.obs === 'sem cebola' && ipz.opcoes.some(o => o.startsWith('½ Calabresa')) && ipz.opcoes[0].startsWith('Grande') && irf?.qtd === 2, 'itens com código, tamanho, meio a meio e observação');
 ok(l1.pagamentos[0].forma === 'Dinheiro' && l1.pagamentos[0].troco === 15000 && l1.total === p1.total && /Interfone/.test(l1.obs), 'pagamento, troco, total e observação');
 const confirmado = await espera(async () => (await json(`${KC}/api/v1/pedidos/${p1.numero}`, {cab:{Authorization:'Bearer ' + chave}})).j.integracao.confirmado, 15000, 'confirmação');
 ok(!!confirmado, 'o 2K Service confirmou o recebimento no 2Kclick (não duplica)');
 // aceitar no 2KPDV → 2Kclick em preparo, produção por setor
 ok((await acao(l1.id, 'confirmar')).j.ok, 'aceitar no 2KPDV');
 ok((await acomp(p1.token)).status === 'preparo', 'cliente vê "em preparo" no 2Kclick');
 const tickets = await espera(async () => { const t = (await sv('/producao/tickets')).j.tickets.filter(x => x.origem.startsWith('2Kclick')); return t.length >= 2 ? t : null; }, 15000, 'tickets de produção');
 ok(tickets.some(t => t.setorNome === 'Cozinha' && t.itens.some(i => i.descricao === 'Pizza: monte a sua')) && tickets.some(t => t.setorNome === 'Bar'), 'pizza foi para a Cozinha e o refrigerante para o Bar (vínculo pelo código)');
 ok((await acao(l1.id, 'pronto')).j.ok && (await acomp(p1.token)).status === 'preparo', 'pronto na cozinha não muda o 2Kclick numa entrega (lá o próximo passo é "saiu")');
 ok((await acao(l1.id, 'despachar')).j.ok && (await acomp(p1.token)).status === 'saiu', 'saiu para entrega → 2Kclick "saiu"');
 ok((await acao(l1.id, 'concluir')).j.ok && (await acomp(p1.token)).status === 'entregue', 'entregue → 2Kclick "entregue" (conta na fidelidade e libera a avaliação)');
 ok((await pedidos2k()).find(p => p.id === l1.id).status === 'concluido', 'pedido concluído no 2K Service');

 // ---- retirada mudada no painel do 2Kclick → chega aqui; terminada aqui → volta lá ----
 const p2 = await pedidoKc({itens:[{id:rf.id, qtd:3}], tipo:'retirada', nome:'Retira Aqui', whatsapp:'85988881234', pagamento:'Pix'});
 await espera(async () => (await pedidos2k()).find(p => p.idExterno === String(p2.numero)), 15000, 'retirada no 2K Service');
 await kc(`/api/painel/pedidos/${p2.numero}/status?loja=1`, {metodo:'POST', corpo:{status:'preparo'}});
 const l2 = await espera(async () => { const p = (await pedidos2k()).find(x => x.idExterno === String(p2.numero)); return p.status === 'preparo' ? p : null; }, 15000, 'aceite feito no 2Kclick');
 ok(true, 'aceite feito no painel do 2Kclick apareceu no 2K Service');
 ok((await acao(l2.id, 'pronto')).j.ok && (await acomp(p2.token)).status === 'pronto', 'pronto para retirar → 2Kclick "pronto"');
 ok((await acao(l2.id, 'concluir')).j.ok && (await acomp(p2.token)).status === 'entregue', 'entregue ao cliente → 2Kclick "entregue"');

 // ---- recusa feita no 2Kclick com motivo ----
 const p3 = await pedidoKc({itens:[{id:rf.id, qtd:3}], tipo:'retirada', nome:'Vai Cancelar', whatsapp:'85977771234', pagamento:'Pix'});
 await espera(async () => (await pedidos2k()).find(p => p.idExterno === String(p3.numero)), 15000, 'pedido 3');
 await kc(`/api/painel/pedidos/${p3.numero}/status?loja=1`, {metodo:'POST', corpo:{status:'cancelado', motivo:'Item em falta'}});
 const l3 = await espera(async () => { const p = (await pedidos2k()).find(x => x.idExterno === String(p3.numero)); return p.status === 'cancelado' ? p : null; }, 15000, 'cancelamento');
 ok(/Item em falta/.test(l3.alerta), 'recusa feita no 2Kclick chegou com o motivo');
 // cancelar aqui
 const p4 = await pedidoKc({itens:[{id:rf.id, qtd:3}], tipo:'retirada', nome:'Cancela Aqui', whatsapp:'85966661234', pagamento:'Pix'});
 const l4 = await espera(async () => (await pedidos2k()).find(p => p.idExterno === String(p4.numero)), 15000, 'pedido 4');
 ok((await acao(l4.id, 'cancelar', {motivo:'Loja fechando'})).j.ok && (await acomp(p4.token)).status === 'cancelado', 'recusa feita no 2KPDV → 2Kclick "cancelado"');

 // ---- serviço desligado: os pedidos esperam e chegam todos depois, sem duplicar ----
 s.kill(); await dorme(800);
 const fora = [];
 for (let i = 0; i < 3; i++) fora.push(await pedidoKc({itens:[{id:rf.id, qtd:3}], tipo:'retirada', nome:'Fora ' + i, whatsapp:'8595555000' + i, pagamento:'Pix'}));
 s = subirServico();
 await espera(async () => { const l = await pedidos2k().catch(() => []); return fora.every(f => l.some(p => p.idExterno === String(f.numero))); }, 25000, 'pedidos feitos com o serviço desligado');
 ok(true, 'pedidos feitos com o 2K Service desligado chegaram quando ele voltou');
 const todos = await pedidos2k(), ids = todos.map(p => p.idExterno);
 ok(ids.length === new Set(ids).size && ids.length === 7, `nenhum pedido duplicado (${ids.length} pedidos, ${new Set(ids).size} únicos)`);

 console.log(falhas ? `\n${falhas} FALHA(S)` : '\nOK: 2Kclick e 2K Service ligados nos dois sentidos.');
})().catch(e => { console.error('ERRO:', e.message); falhas++; }).finally(() => {
 for (const p of procs) p.kill();
 if (falhas) { for (const p of procs) if (/ERRO|Error/.test(p.saida)) console.log('--- log ---\n' + p.saida.slice(-3000)); process.exitCode = 1; }
});
