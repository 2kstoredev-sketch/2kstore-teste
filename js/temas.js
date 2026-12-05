'use strict';
// Paletas de cores da K'INFOR: as mesmas na retaguarda/2KPDV da 2kStore e na 2Kcloud (e base para o 2Kclick).
// "mini" desenha a miniatura da escolha; "tela" são as cores das telas claras/escuras da 2Kcloud.
// Para criar uma paleta nova, inclua aqui (e o CSS da retaguarda em css/tema.css): ela aparece nos dois sistemas.
const TEMAS = (() => {
 const escuro = (fundo, cartao, pri, pri2, borda = '#ffffff22') => ({fundo, cartao, tx:'#f3f1f8', tx2:'#b9b3c9', borda, pri, pri2, priTx:'#ffffff', ok:'#4ade80', okf:'#14532d', erro:'#fca5a5', errof:'#7f1d1d', av:'#fcd34d', avf:'#78350f', cabec:cartao});
 const claro = (fundo, pri, pri2) => ({fundo, cartao:'#ffffff', tx:'#1f2937', tx2:'#6b7280', borda:'#e5e7eb', pri, pri2, priTx:'#ffffff', ok:'#15803d', okf:'#dcfce7', erro:'#b91c1c', errof:'#fee2e2', av:'#b45309', avf:'#fef3c7', cabec:'#ffffff'});
 return [
  {id:'mosaico', nome:'Roxo vibrante', principal:true, descricao:'Roxo, azul e verde-água. A paleta de sempre.', mini:['#2a0032', '#4a0080', '#0050aa', '#009490'], tela:escuro('#1c0322', '#2a0a33', '#a855f7', '#3b0f47')},
  {id:'mosaico-lilas', nome:'Azul lilás', descricao:'Azul-marinho profundo puxando para o lilás.', mini:['#0f1033', '#1e3a8a', '#4c2a9e', '#7b4fd0'], tela:escuro('#0b0c26', '#15173d', '#818cf8', '#1e2156')},
  {id:'mosaico-delivery', nome:'Brasa delivery', descricao:'Vermelho, laranja e verde-folha.', mini:['#260a08', '#d32f2f', '#d9480f', '#2e7d32'], tela:escuro('#1c0806', '#2b0f0c', '#f97316', '#3d1610')},
  {id:'oceano', nome:'Oceano', descricao:'Azuis e verde-mar.', mini:['#06182f', '#0b5cad', '#0e7490', '#0f9d8a'], tela:escuro('#061427', '#0c2140', '#38bdf8', '#0f2c52')},
  {id:'floresta', nome:'Floresta', descricao:'Verdes profundos.', mini:['#07200f', '#2e7d32', '#00796b', '#827717'], tela:escuro('#06190c', '#0d2a16', '#4ade80', '#123a1f')},
  {id:'turquesa', nome:'Turquesa', descricao:'Verde-água escuro, calmo para o dia inteiro.', mini:['#04201f', '#0f766e', '#0e7490', '#15803d'], tela:escuro('#041a19', '#0a2c2a', '#2dd4bf', '#0f3c39')},
  {id:'rosa', nome:'Rosa', descricao:'Rosa e magenta sobre fundo vinho.', mini:['#2a0a1f', '#be185d', '#a21caf', '#0f766e'], tela:escuro('#22081a', '#341029', '#f472b6', '#4a1439')},
  {id:'vinho', nome:'Vinho', descricao:'Vinho e carmim, elegante.', mini:['#1f0710', '#9f1239', '#be123c', '#86198f'], tela:escuro('#1a060d', '#2c0c18', '#fb7185', '#3f1021')},
  {id:'ambar', nome:'Âmbar', descricao:'Dourado e terra.', mini:['#1a1405', '#b45309', '#9a3412', '#4d7c0f'], tela:escuro('#161104', '#271e09', '#f59e0b', '#38290b')},
  {id:'grafite', nome:'Grafite', descricao:'Cinza-escuro sóbrio.', mini:['#18181c', '#2f2f3a', '#43364f', '#8b5cf6'], tela:escuro('#141417', '#1f1f25', '#a78bfa', '#2c2c36')},
  {id:'escuro', nome:'Escuro roxo', descricao:'Quase preto com detalhes em roxo.', mini:['#0a0a0f', '#3b1d7a', '#5b21b6', '#7c3aed'], tela:escuro('#08080c', '#14141c', '#8b5cf6', '#221a3a')},
  {id:'claro', nome:'Claro', descricao:'Fundo claro, para ambientes iluminados.', mini:['#f4f5f9', '#6d28d9', '#2563eb', '#0d9488'], tela:claro('#f6f5fb', '#6d28d9', '#ede9fe')},
  {id:'claro-azul', nome:'Claro azul', descricao:'Fundo claro com azul.', mini:['#eef4fc', '#1d4ed8', '#0369a1', '#4f46e5'], tela:claro('#eef4fc', '#1d4ed8', '#dbeafe')},
  {id:'claro-verde', nome:'Claro verde', descricao:'Fundo claro com verde.', mini:['#eff7f1', '#15803d', '#0f766e', '#4d7c0f'], tela:claro('#eff7f1', '#15803d', '#dcfce7')},
  {id:'contraste', nome:'Alto contraste', descricao:'Preto, branco e amarelo. Para enxergar melhor.', mini:['#000', '#000', '#ffe600', '#fff'], tela:{fundo:'#000000', cartao:'#000000', tx:'#ffffff', tx2:'#ffffff', borda:'#ffffff', pri:'#ffe600', pri2:'#333300', priTx:'#000000', ok:'#00ff66', okf:'#003311', erro:'#ff6666', errof:'#330000', av:'#ffe600', avf:'#333300', cabec:'#000000'}},
 ];
})();
// Organização dos blocos (Início da retaguarda, painel da 2Kcloud) e formato dos cantos.
const MODELOS_TELA = [
 {id:'mosaico', nome:'Mosaico', descricao:'Blocos coloridos grandes, ícone no centro.'},
 {id:'cartoes', nome:'Cartões', descricao:'Cartões sóbrios com ícone no canto.'},
 {id:'compacto', nome:'Compacto', descricao:'Blocos pequenos, mais informação na tela sem rolar.'},
 {id:'lista', nome:'Lista', descricao:'Linhas largas, fácil de ler.'},
 {id:'baloes', nome:'Balões', descricao:'Círculos coloridos, parecido com aplicativo de celular.'}
];
const CANTOS_TELA = [['tema', 'Da paleta'], ['retos', 'Retos'], ['suaves', 'Suaves'], ['redondos', 'Bem redondos']];
if (typeof module !== 'undefined') module.exports = {TEMAS, MODELOS_TELA, CANTOS_TELA};
