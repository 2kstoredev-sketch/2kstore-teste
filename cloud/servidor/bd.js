// 2Kcloud — banco (SQLite do próprio Node). Valores sempre em centavos.
// Rede = o cliente da K'INFOR (ex.: uma rede de lojas). Loja = matriz ou filial, cada uma com o seu 2K Service.
// O que vem das lojas fica em duas formas: "registros" (cópia fiel de cada tabela da loja, em JSON) e tabelas
// achatadas (vendas, itens, pagamentos, caixas, notas) para os relatórios rodarem rápido com muitas lojas.
'use strict';
const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const path = require('node:path');

const MIGRACOES = [
  `CREATE TABLE redes (id INTEGER PRIMARY KEY, nome TEXT NOT NULL, documento TEXT NOT NULL DEFAULT '', ativa INTEGER NOT NULL DEFAULT 1, criada TEXT NOT NULL);
   CREATE TABLE lojas (id INTEGER PRIMARY KEY, rede_id INTEGER NOT NULL REFERENCES redes(id), nome TEXT NOT NULL, apelido TEXT NOT NULL DEFAULT '',
     cnpj TEXT NOT NULL DEFAULT '', matriz INTEGER NOT NULL DEFAULT 0, cidade TEXT NOT NULL DEFAULT '', uf TEXT NOT NULL DEFAULT '',
     token_hash TEXT NOT NULL UNIQUE, token_fim TEXT NOT NULL DEFAULT '', ativa INTEGER NOT NULL DEFAULT 1,
     ultimo_contato TEXT, versao TEXT NOT NULL DEFAULT '', estacoes TEXT NOT NULL DEFAULT '[]', seq INTEGER NOT NULL DEFAULT 0, criada TEXT NOT NULL);
   CREATE TABLE usuarios (id INTEGER PRIMARY KEY, rede_id INTEGER REFERENCES redes(id), nome TEXT NOT NULL, email TEXT NOT NULL UNIQUE COLLATE NOCASE,
     senha TEXT NOT NULL, papel TEXT NOT NULL, permissoes TEXT NOT NULL DEFAULT '[]', lojas TEXT NOT NULL DEFAULT '[]', ativo INTEGER NOT NULL DEFAULT 1, criado TEXT NOT NULL);
   CREATE TABLE sessoes (token TEXT PRIMARY KEY, usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE, expira TEXT NOT NULL);
   CREATE TABLE registros (loja_id INTEGER NOT NULL, tabela TEXT NOT NULL, id TEXT NOT NULL, reg TEXT NOT NULL, em TEXT NOT NULL DEFAULT '', PRIMARY KEY (loja_id, tabela, id));
   CREATE TABLE vendas (loja_id INTEGER NOT NULL, id TEXT NOT NULL, numero INTEGER, data TEXT NOT NULL, dia TEXT NOT NULL, status TEXT NOT NULL, total INTEGER NOT NULL DEFAULT 0,
     desconto INTEGER NOT NULL DEFAULT 0, operador TEXT NOT NULL DEFAULT '', vendedor_id TEXT NOT NULL DEFAULT '', vendedor TEXT NOT NULL DEFAULT '', cliente_nome TEXT NOT NULL DEFAULT '',
     cliente_doc TEXT NOT NULL DEFAULT '', canal TEXT NOT NULL DEFAULT '', caixa TEXT NOT NULL DEFAULT '', caixa_sessao TEXT NOT NULL DEFAULT '', fiscal TEXT NOT NULL DEFAULT '', nota_id TEXT NOT NULL DEFAULT '',
     PRIMARY KEY (loja_id, id));
   CREATE INDEX vendas_dia ON vendas(dia, loja_id);
   CREATE TABLE venda_itens (loja_id INTEGER NOT NULL, venda_id TEXT NOT NULL, dia TEXT NOT NULL, produto_id TEXT NOT NULL DEFAULT '', codigo TEXT NOT NULL DEFAULT '', descricao TEXT NOT NULL DEFAULT '',
     categoria_id TEXT NOT NULL DEFAULT '', qtd REAL NOT NULL DEFAULT 0, preco INTEGER NOT NULL DEFAULT 0, desconto INTEGER NOT NULL DEFAULT 0, custo INTEGER NOT NULL DEFAULT 0, total INTEGER NOT NULL DEFAULT 0);
   CREATE INDEX itens_venda ON venda_itens(loja_id, venda_id);
   CREATE INDEX itens_dia ON venda_itens(dia, produto_id);
   CREATE TABLE venda_pag (loja_id INTEGER NOT NULL, venda_id TEXT NOT NULL, dia TEXT NOT NULL, forma TEXT NOT NULL DEFAULT '', valor INTEGER NOT NULL DEFAULT 0);
   CREATE INDEX pag_venda ON venda_pag(loja_id, venda_id);
   CREATE INDEX pag_dia ON venda_pag(dia);
   CREATE TABLE caixas (loja_id INTEGER NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, dia TEXT NOT NULL, caixa TEXT NOT NULL DEFAULT '', operador TEXT NOT NULL DEFAULT '', aberto INTEGER NOT NULL DEFAULT 0,
     abertura INTEGER NOT NULL DEFAULT 0, suprimentos INTEGER NOT NULL DEFAULT 0, sangrias INTEGER NOT NULL DEFAULT 0, informado INTEGER, esperado INTEGER, diferenca INTEGER, fechado_em TEXT NOT NULL DEFAULT '',
     PRIMARY KEY (loja_id, id));
   CREATE INDEX caixas_dia ON caixas(dia);
   CREATE TABLE notas (loja_id INTEGER NOT NULL, id TEXT NOT NULL, modelo INTEGER NOT NULL, serie TEXT NOT NULL DEFAULT '', numero INTEGER, emissao TEXT NOT NULL, dia TEXT NOT NULL, status TEXT NOT NULL DEFAULT '',
     destinatario TEXT NOT NULL DEFAULT '', documento TEXT NOT NULL DEFAULT '', total INTEGER NOT NULL DEFAULT 0, chave TEXT NOT NULL DEFAULT '', venda_id TEXT NOT NULL DEFAULT '', PRIMARY KEY (loja_id, id));
   CREATE INDEX notas_dia ON notas(dia);
   CREATE TABLE comandos (id INTEGER PRIMARY KEY, loja_id INTEGER NOT NULL, tipo TEXT NOT NULL, dados TEXT NOT NULL, lote TEXT NOT NULL DEFAULT '', descricao TEXT NOT NULL DEFAULT '',
     status TEXT NOT NULL DEFAULT 'pendente', criado TEXT NOT NULL, por TEXT NOT NULL DEFAULT '', entregue TEXT, resultado TEXT NOT NULL DEFAULT '', aplicar_em TEXT NOT NULL DEFAULT '');
   CREATE INDEX comandos_loja ON comandos(loja_id, status);
   CREATE TABLE auditoria (id INTEGER PRIMARY KEY, rede_id INTEGER, usuario TEXT NOT NULL, acao TEXT NOT NULL, detalhe TEXT NOT NULL DEFAULT '', em TEXT NOT NULL);`,
  `CREATE TABLE promocoes (id INTEGER PRIMARY KEY, rede_id INTEGER NOT NULL, nome TEXT NOT NULL, inicio TEXT NOT NULL, fim TEXT NOT NULL, lojas TEXT NOT NULL, itens TEXT NOT NULL,
     status TEXT NOT NULL DEFAULT 'agendada', criada TEXT NOT NULL, por TEXT NOT NULL DEFAULT '');
   CREATE TABLE transferencias (id INTEGER PRIMARY KEY, rede_id INTEGER NOT NULL, numero INTEGER NOT NULL, origem_id INTEGER NOT NULL, destino_id INTEGER NOT NULL, itens TEXT NOT NULL,
     status TEXT NOT NULL DEFAULT 'enviada', obs TEXT NOT NULL DEFAULT '', criada TEXT NOT NULL, por TEXT NOT NULL DEFAULT '', recebida TEXT, recebida_por TEXT NOT NULL DEFAULT '', divergencias TEXT NOT NULL DEFAULT '');`,
  // Conferência: a loja manda os totais de cada dia calculados na própria base; a Cloud compara com o que recebeu.
  `ALTER TABLE lojas ADD COLUMN fuso TEXT NOT NULL DEFAULT 'America/Fortaleza';
   ALTER TABLE lojas ADD COLUMN pendentes INTEGER NOT NULL DEFAULT 0;
   CREATE TABLE conferencias (loja_id INTEGER NOT NULL, dia TEXT NOT NULL, loja_qtd INTEGER NOT NULL, loja_total INTEGER NOT NULL, loja_canc INTEGER NOT NULL,
     cloud_qtd INTEGER NOT NULL, cloud_total INTEGER NOT NULL, cloud_canc INTEGER NOT NULL, confere INTEGER NOT NULL, em TEXT NOT NULL, pedido_reenvio TEXT NOT NULL DEFAULT '',
     PRIMARY KEY (loja_id, dia));`,
  // Erros do sistema e das telas, para a K'INFOR ver e corrigir (iguais em 10 min viram um registro com contagem).
  `CREATE TABLE erros (id INTEGER PRIMARY KEY, origem TEXT NOT NULL, mensagem TEXT NOT NULL, detalhe TEXT NOT NULL DEFAULT '', usuario TEXT NOT NULL DEFAULT '',
     vezes INTEGER NOT NULL DEFAULT 1, primeiro TEXT NOT NULL, ultimo TEXT NOT NULL, resolvido INTEGER NOT NULL DEFAULT 0);`,
  // Taxa de cada pagamento e os recebimentos previstos (conciliação com e sem taxa, agenda de recebíveis).
  `ALTER TABLE venda_pag ADD COLUMN taxa INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE venda_pag ADD COLUMN parcelas INTEGER NOT NULL DEFAULT 1;
   ALTER TABLE venda_pag ADD COLUMN recebimentos TEXT NOT NULL DEFAULT '';`,
];

function abrir(arquivo) {
  if (arquivo !== ':memory:') fs.mkdirSync(path.dirname(arquivo), { recursive: true });
  const db = new DatabaseSync(arquivo);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  db.exec('CREATE TABLE IF NOT EXISTS versao (n INTEGER NOT NULL)');
  let n = db.prepare('SELECT n FROM versao').get()?.n;
  if (n === undefined) { db.prepare('INSERT INTO versao VALUES (0)').run(); n = 0; }
  for (; n < MIGRACOES.length; n++) {
    db.exec('BEGIN'); try { db.exec(MIGRACOES[n]); db.prepare('UPDATE versao SET n = ?').run(n + 1); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; }
  }
  return db;
}
module.exports = { abrir };
