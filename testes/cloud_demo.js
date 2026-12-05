// Sobe uma 2Kcloud de demonstração com 3 lojas e uma semana de vendas (para ver as telas e testar no navegador).
// node testes/cloud_demo.js 3799   → dono@demo.com / demo-1234 · kinfor@demo.com / kinfor-1234
'use strict';
const http = require('node:http'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const bd = require('../cloud/servidor/bd'), S = require('../cloud/servidor/servidor'), seg = require('../cloud/servidor/seguranca');
const silencioso = {info() {}, erro() {}};
const porta = Number(process.argv[2]) || 3799;
(async () => {
 const db = bd.abrir(':memory:');
 S.garantirAdmin(db, 'kinfor@demo.com', 'kinfor-1234');
 db.prepare("INSERT INTO redes (nome, criada) VALUES ('Atacadão das Redes', ?)").run(new Date().toISOString());
 db.prepare("INSERT INTO usuarios (rede_id, nome, email, senha, papel, criado) VALUES (1, 'Erialdo Dono', 'dono@demo.com', ?, 'dono', ?)").run(seg.gerarHash('demo-1234'), new Date().toISOString());
 const srv = http.createServer(S.criarApp(db)); await new Promise(r => srv.listen(porta, '127.0.0.1', r));
 const base = 'http://127.0.0.1:' + porta, tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cloud-demo-'));
 const lojas = [['ATACADAO REDES PARAIBA MATRIZ LTDA', 'Matriz', 1, 'Fortaleza'], ['ATACADAO REDES PARAIBA COMERCIO LTDA', 'Leste Oeste', 0, 'Fortaleza'], ['ATACADAO REDES PACAJUS LTDA', 'Pacajus', 0, 'Pacajus']];
 const crypto = require('node:crypto');
 const produtos = [['100', 'COBERTOR MICROFIBRA ZMTEX', 1800, 900], ['200', 'TAPETE VINIL ESTAMPADO TAPECOL', 2748, 1200], ['300', 'TOALHA SOCIAL BRK', 204, 100], ['400', 'CORTINA BELA JANELA 100% BLACKOUT', 8400, 4000], ['500', 'TRAVESSEIRO DISNEY', 3990, 1800], ['600', 'FRONHA BODY PILLOW', 1560, 700], ['700', 'JOGO DE CAMA CASAL 4 PEÇAS', 12990, 6500], ['800', 'EDREDOM KING DUPLA FACE', 18990, 9000]];
 const vendedores = [['f1', 'Ana', 2], ['f2', 'Beto', 1.5], ['f3', 'Carla', 2]];
 const clientes = [['JHONNY', '12345678909'], ['MARIA SOUZA', ''], ['ALICE', '98765432100'], ['', ''], ['', ''], ['IRANEIDE', '11122233344']];
 const formas = ['Dinheiro', 'Pix', 'Cartão de crédito', 'Cartão de débito'];
 let semente = 7; const ale = () => { semente = (semente * 16807) % 2147483647; return semente / 2147483647; };
 for (const [i, [nome, apelido, matriz, cidade]] of lojas.entries()) {
  const tk = '2ks_demo' + i, id = Number(db.prepare('INSERT INTO lojas (rede_id, nome, apelido, cnpj, matriz, cidade, uf, token_hash, token_fim, criada) VALUES (1,?,?,?,?,?,?,?,?,?)').run(nome, apelido, '362440630001' + String(i).padStart(2, '0'), matriz, cidade, 'CE', crypto.createHash('sha256').update(tk).digest('hex'), tk.slice(-4), new Date().toISOString()).lastInsertRowid);
  const pasta = path.join(tmp, 'l' + i); fs.mkdirSync(pasta);
  const central = require('../servico-2k/lib/central').criar(path.join(pasta, 'central'), silencioso); central.carregar(); central.abrirDiario();
  let n = 0; const salvar = (tabela, reg, extra = {}) => central.enviar('caixa1', [{uid:'d' + (++n), tabela, id:reg.id, op:'salvar', em:new Date().toISOString(), reg:{...reg, atualizadoEm:new Date().toISOString()}, ...extra}]);
  salvar('categorias', {id:'cat1', nome:'Cama, mesa e banho'});
  for (const [fid, fn, c] of vendedores) salvar('funcionarios', {id:fid, nome:fn, comissao:c, ativo:true});
  for (const [cod, d, p, c] of produtos) salvar('produtos', {id:'p' + cod, codigo:cod, descricao:d, categoriaId:'cat1', precoVarejo:p, precoAtacado:Math.round(p * .9), custo:c, estoque:Math.round(ale() * 60), minimo:10, ativo:true, flags:{comissao:true}}, {inicial:true});
  salvar('pessoas', {id:'c1', nome:'JHONNY', documento:'12345678909', telefone:'85996778287'});
  let nv = 0;
  for (let dia = 6; dia >= 0; dia--) {
   const cx = `cx${dia}`, ab = new Date(Date.now() - dia * 864e5); ab.setUTCHours(11, 0, 0, 0);
   let totCx = 0;
   const qtdV = 8 + Math.floor(ale() * (matriz ? 20 : 12));
   for (let k = 0; k < qtdV; k++) {
    const data = new Date(ab.getTime() + Math.floor(ale() * 11 * 3600e3)); if (data > new Date()) continue;
    const itens = Array.from({length:1 + Math.floor(ale() * 3)}, () => { const [cod, d, p, c] = produtos[Math.floor(ale() * produtos.length)]; const q = 1 + Math.floor(ale() * 2); return {produtoId:'p' + cod, codigo:cod, descricao:d, categoriaId:'cat1', qtd:q, preco:p, desconto:ale() < .15 ? Math.round(p * q * .05) : 0, custo:c}; });
    const total = itens.reduce((s, it) => s + Math.round(it.qtd * it.preco) - it.desconto, 0), [cn, cd] = clientes[Math.floor(ale() * clientes.length)], [vid, vn] = vendedores[Math.floor(ale() * 3)];
    const canc = ale() < .05, nf = !canc && ale() < .6, vid_ = 'v' + (++nv);
    if (!canc) totCx += total;
    salvar('vendas', {id:vid_, numero:nv, data:data.toISOString(), status:canc ? 'cancelada' : 'concluida', caixa:'1', caixaSessao:cx, operador:'MARIA CANDIDA', vendedorId:vid, vendedor:vn, clienteNome:cn, clienteDoc:cd, canal:'balcao', total, desconto:itens.reduce((s, it) => s + it.desconto, 0), pagamentos:[{forma:formas[Math.floor(ale() * 4)], valor:total}], itens, fiscal:nf ? 'autorizada' : 'nao', notaId:nf ? 'n' + vid_ : ''});
    if (nf) salvar('notasFiscais', {id:'n' + vid_, modelo:65, serie:'1', numero:nv, emissao:data.toISOString(), status:'autorizada', ambiente:'Homologação', total, vendaId:vid_, protocolo:'123' + nv, chave:('2326113624406300010' + i + '650010000' + String(nv).padStart(5, '0') + '1000000' + String(nv).padStart(3, '0')).slice(0, 44).padEnd(44, '0'), xml:`<nfeProc><qrCode><![CDATA[https://nfceh.sefaz.ce.gov.br/pages/ShowNFCe.html?p=2326${nv}|2|2|1|ABC]]></qrCode></nfeProc>`});
   }
   const fechado = dia > 0;
   salvar('caixas', {id:cx, data:ab.toISOString(), caixa:'1', operador:'MARIA CANDIDA', aberto:!fechado, abertura:10000, suprimentos:0, sangrias:fechado ? 5000 : 0, ...(fechado ? {informado:totCx + 5000, esperado:totCx + 5000, diferenca:dia === 2 ? -350 : 0, fechadoEm:new Date(ab.getTime() + 11.5 * 3600e3).toISOString(), fechadoPor:'MARIA CANDIDA'} : {})});
  }
  const cloud = require('../servico-2k/lib/cloud').criar({ativo:true, url:base, token:tk, intervaloS:10}, {central, pasta, log:silencioso, versao:'1.4.0'});
  if (i < 2) cloud.iniciar(); else await cloud.agora(); // a terceira fica "offline" depois do primeiro envio
  await cloud.agora();
 }
 console.log(`2Kcloud de demonstração em ${base}  (dono@demo.com / demo-1234)`);
})();
