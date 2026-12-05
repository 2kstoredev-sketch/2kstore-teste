'use strict';
// Garçom no celular (2K Service /m): permissões do cargo (Configurações › Permissões da mesa), cancelar item com motivo e transferir.
// Uso: node testes/t_mobile_perm.js
const fs = require('fs'), os = require('os'), path = require('path');
const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'mob-'));
const central = require('../servico-2k/lib/central').criar(path.join(pasta, 'c'), {info() {}, erro() {}, aviso() {}}); central.carregar(); central.abrirDiario();
const rota = require('../servico-2k/lib/mobile').criar(central, () => {}, {info() {}, erro() {}});
let erros = 0; const ok = (c, t) => { console.log((c ? 'OK   ' : 'FALHA') + ' ' + t); if (!c) erros++; };
const t = new Date().toISOString(), reg = (tabela, r) => ({uid:tabela + r.id, tabela, id:r.id, op:'salvar', em:t, reg:{...r, atualizadoEm:t}});
central.enviar('RET', [reg('funcionarios', {id:'F1', codigo:'7', nome:'JOSE GARCOM', pin:'1234', cargo:'Garçom', ativo:true}), reg('funcionarios', {id:'F2', codigo:'8', nome:'ANA GERENTE', pin:'4321', cargo:'Gerente', ativo:true}),
 reg('produtos', {id:'P1', codigo:'1', descricao:'CERVEJA', precoVarejo:900, ativo:true}),
 reg('permissoes', {id:'mesa', porCargo:{'Garçom':['Abrir mesa', 'Lançar pedido', 'Pré-fechamento']}})]);
const chamar = (m, p, corpo = {}, sessao = '') => new Promise(r => rota({method:m, headers:{'x-sessao':sessao}, socket:{}}, {}, new URL('http://x/m/api' + p), corpo, (res, st, j) => r({st, ...j})));
(async () => {
 const g = (await chamar('POST', '/login', {codigo:'7', senha:'1234'})).sessao, ge = (await chamar('POST', '/login', {codigo:'8', senha:'4321'})).sessao;
 const d = await chamar('GET', '/dados', {}, g);
 ok(d.permissoes.includes('Lançar pedido') && !d.permissoes.includes('Cancelar item'), 'garçom recebe só as permissões do cargo dele');
 ok((await chamar('POST', '/salvar', {tipo:'mesa', numero:'3', itens:[{produtoId:'P1', qtd:2}]}, g)).ok, 'garçom lança na mesa 3');
 const conta = await chamar('GET', '/conta?tipo=mesa&numero=3', {}, g), item = conta.itens[0];
 const c1 = await chamar('POST', '/cancelar', {id:item.id, motivo:'cliente desistiu'}, g);
 ok(c1.st === 403, 'garçom sem permissão não cancela item');
 ok((await chamar('POST', '/transferir', {tipo:'mesa', de:'3', para:'4'}, g)).st === 403, 'garçom sem permissão não transfere');
 ok((await chamar('POST', '/cancelar', {id:item.id, motivo:'x'}, ge)).st === 400, 'cancelar exige motivo');
 ok((await chamar('POST', '/cancelar', {id:item.id, motivo:'cliente desistiu'}, ge)).ok, 'gerente cancela com motivo');
 ok(central.lista('contaItens').find(i => i.id === item.id).cancelado && central.lista('auditoria').some(a => /cancelado no celular/.test(a.acao)), 'item cancelado e registrado na auditoria');
 await chamar('POST', '/salvar', {tipo:'mesa', numero:'3', itens:[{produtoId:'P1', qtd:1}]}, g);
 ok((await chamar('POST', '/transferir', {tipo:'mesa', de:'3', para:'9'}, ge)).ok && (await chamar('GET', '/conta?tipo=mesa&numero=9', {}, ge)).itens.length === 1, 'gerente transfere a mesa 3 para a 9');
 console.log(erros ? `\n${erros} falha(s)` : '\nOK: permissões do garçom no celular.'); process.exit(erros ? 1 : 0);
})();
