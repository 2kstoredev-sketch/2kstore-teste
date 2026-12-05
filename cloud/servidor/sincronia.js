// 2Kcloud — recebe o que cada loja envia (mudanças da base central do 2K Service) e entrega os comandos da matriz.
// A loja manda as mudanças em ordem de "seq". Reenviar o mesmo lote não duplica nada (tudo é gravado por chave).
'use strict';

const CALC = require('../../js/calculos'); // mesmas regras da retaguarda e do 2K Service
const TABELAS_ACEITAS = /^[A-Za-z]\w{0,39}$/;
const int = v => Math.round(Number(v) || 0);
const txt = (v, n = 200) => String(v ?? '').slice(0, n);

function criar(db) {
  const st = {
    reg: db.prepare('INSERT INTO registros (loja_id, tabela, id, reg, em) VALUES (?,?,?,?,?) ON CONFLICT(loja_id, tabela, id) DO UPDATE SET reg = excluded.reg, em = excluded.em'),
    regGet: db.prepare('SELECT reg FROM registros WHERE loja_id = ? AND tabela = ? AND id = ?'),
    regDel: db.prepare('DELETE FROM registros WHERE loja_id = ? AND tabela = ? AND id = ?'),
    venda: db.prepare(`INSERT OR REPLACE INTO vendas (loja_id, id, numero, data, dia, status, total, desconto, operador, vendedor_id, vendedor, cliente_nome, cliente_doc, canal, caixa, caixa_sessao, fiscal, nota_id)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`),
    vendaDel: db.prepare('DELETE FROM vendas WHERE loja_id = ? AND id = ?'),
    itensDel: db.prepare('DELETE FROM venda_itens WHERE loja_id = ? AND venda_id = ?'),
    item: db.prepare('INSERT INTO venda_itens (loja_id, venda_id, dia, produto_id, codigo, descricao, categoria_id, qtd, preco, desconto, custo, total) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)'),
    pagDel: db.prepare('DELETE FROM venda_pag WHERE loja_id = ? AND venda_id = ?'),
    pag: db.prepare('INSERT INTO venda_pag (loja_id, venda_id, dia, forma, valor, taxa, parcelas, recebimentos) VALUES (?,?,?,?,?,?,?,?)'),
    caixa: db.prepare(`INSERT OR REPLACE INTO caixas (loja_id, id, data, dia, caixa, operador, aberto, abertura, suprimentos, sangrias, informado, esperado, diferenca, fechado_em)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`),
    caixaDel: db.prepare('DELETE FROM caixas WHERE loja_id = ? AND id = ?'),
    nota: db.prepare(`INSERT OR REPLACE INTO notas (loja_id, id, modelo, serie, numero, emissao, dia, status, destinatario, documento, total, chave, venda_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`),
    notaDel: db.prepare('DELETE FROM notas WHERE loja_id = ? AND id = ?'),
  };

  // Uma venda vira: linha em "vendas", itens e pagamentos. Valores em centavos, como na 2kStore.
  function achatarVenda(lojaId, v, fuso) {
    const d = CALC.diaLocal(v.data, fuso);
    st.venda.run(lojaId, v.id, int(v.numero) || null, txt(v.data, 40), d, txt(v.status || 'concluida', 20), int(v.total), int(v.desconto), txt(v.operador, 80), txt(v.vendedorId, 60), txt(v.vendedor, 80),
      txt(v.clienteNome, 120), txt(v.clienteDoc, 20).replace(/\D/g, ''), txt(v.canal, 20), txt(v.caixa, 20), txt(v.caixaSessao, 60), txt(v.fiscal, 20), txt(v.notaId, 60));
    st.itensDel.run(lojaId, v.id); st.pagDel.run(lojaId, v.id);
    for (const i of Array.isArray(v.itens) ? v.itens : []) {
      const qtd = Number(i.qtd) || 0, preco = int(i.preco), desc = int(i.desconto);
      st.item.run(lojaId, v.id, d, txt(i.produtoId, 60), txt(i.codigo, 40), txt(i.descricao, 160), txt(i.categoriaId, 60), qtd, preco, desc, int(i.custo), CALC.liquidoItem(i));
    }
    for (const p of Array.isArray(v.pagamentos) ? v.pagamentos : []) st.pag.run(lojaId, v.id, d, txt(CALC.formaDe(p), 60), int(p.valor), int(p.taxa), Math.max(1, int(p.parcelas) || 1), Array.isArray(p.recebimentos) ? JSON.stringify(p.recebimentos.slice(0, 24).map(r => ({ dia: txt(r.dia, 10), valor: int(r.valor) }))) : '');
  }
  function achatar(lojaId, tabela, reg, fuso) {
    const dia = iso => CALC.diaLocal(iso, fuso);
    if (tabela === 'vendas') return achatarVenda(lojaId, reg, fuso);
    if (tabela === 'caixas') return st.caixa.run(lojaId, reg.id, txt(reg.data, 40), dia(reg.data), txt(reg.caixa, 20), txt(reg.operador, 80), reg.aberto ? 1 : 0, int(reg.abertura), int(reg.suprimentos), int(reg.sangrias),
      reg.informado == null ? null : int(reg.informado), reg.esperado == null ? null : int(reg.esperado), reg.diferenca == null ? null : int(reg.diferenca), txt(reg.fechadoEm, 40));
    if (tabela === 'notasFiscais') return st.nota.run(lojaId, reg.id, int(reg.modelo), txt(reg.serie, 5), int(reg.numero) || null, txt(reg.emissao, 40), dia(reg.emissao), txt(reg.status, 20),
      txt(reg.destinatario, 120), txt(reg.documento, 20), int(reg.total), txt(reg.chave, 60), txt(reg.vendaId, 60));
  }
  function remover(lojaId, tabela, id) {
    st.regDel.run(lojaId, tabela, id);
    if (tabela === 'vendas') { st.vendaDel.run(lojaId, id); st.itensDel.run(lojaId, id); st.pagDel.run(lojaId, id); }
    if (tabela === 'caixas') st.caixaDel.run(lojaId, id);
    if (tabela === 'notasFiscais') st.notaDel.run(lojaId, id);
  }

  // Lote vindo da loja: [{seq, tabela, id, op:'salvar'|'remover', reg}] + saldos de estoque atuais.
  function receber(loja, corpo) {
    const mud = Array.isArray(corpo.mudancas) ? corpo.mudancas.slice(0, 2000) : [];
    let aplicadas = 0, maior = loja.seq;
    db.exec('BEGIN');
    try {
      for (const m of mud) {
        const seq = int(m.seq);
        if (!m || !TABELAS_ACEITAS.test(String(m.tabela)) || !m.id) continue;
        const id = txt(m.id, 80);
        if (m.op === 'remover') remover(loja.id, m.tabela, id);
        else if (m.op === 'salvar' && m.reg && typeof m.reg === 'object') {
          const antes = st.regGet.get(loja.id, m.tabela, id);
          let reg = { ...(antes ? JSON.parse(antes.reg) : {}), ...m.reg, id };
          // A base central não repete o saldo do produto em cada mudança: o saldo vem à parte (corpo.estoque).
          if (m.tabela === 'produtos' && antes && m.reg.estoque === undefined) reg.estoque = JSON.parse(antes.reg).estoque;
          st.reg.run(loja.id, m.tabela, id, JSON.stringify(reg), txt(reg.atualizadoEm || m.em || '', 40));
          achatar(loja.id, m.tabela, reg, loja.fuso);
        } else continue;
        aplicadas++; if (seq > maior) maior = seq;
      }
      // Saldos: {produtoId: saldo}. Só os que mudaram desde o último envio.
      if (corpo.estoque && typeof corpo.estoque === 'object') {
        for (const [pid, saldo] of Object.entries(corpo.estoque).slice(0, 50000)) {
          const r = st.regGet.get(loja.id, 'produtos', pid); if (!r) continue;
          const reg = JSON.parse(r.reg); reg.estoque = Number(saldo) || 0;
          st.reg.run(loja.id, 'produtos', pid, JSON.stringify(reg), reg.atualizadoEm || '');
        }
      }
      // Resultado dos comandos já aplicados pela loja.
      for (const r of Array.isArray(corpo.resultados) ? corpo.resultados.slice(0, 500) : []) {
        db.prepare("UPDATE comandos SET status = ?, resultado = ? WHERE id = ? AND loja_id = ?").run(r.ok ? 'aplicado' : 'erro', txt(r.erro || r.info || '', 500), int(r.id), loja.id);
        if (r.ok) aoAplicar(loja, int(r.id));
      }
      // Conferência dia a dia: {dia: {qtd, total, canceladas}} calculado pela loja com as mesmas regras.
      if (corpo.conferencia && typeof corpo.conferencia === 'object') for (const [d, r] of Object.entries(corpo.conferencia).slice(0, 62)) conferir(loja, d, r);
      db.prepare('UPDATE lojas SET pendentes = ? WHERE id = ?').run(int(corpo.pendentes), loja.id);
      const est = Array.isArray(corpo.estacoes) ? corpo.estacoes.slice(0, 50).map(e => ({ rotulo: txt(e.rotulo, 40), online: !!e.online, caixa: txt(e.caixa, 10), versao: txt(e.versao, 20) })) : null;
      db.prepare('UPDATE lojas SET ultimo_contato = ?, versao = ?, seq = ?' + (est ? ', estacoes = ?' : '') + ' WHERE id = ?')
        .run(...[new Date().toISOString(), txt(corpo.versao, 30), maior, ...(est ? [JSON.stringify(est)] : []), loja.id]);
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
    return { aplicadas, seq: maior };
  }

  function totaisCloud(lojaId, d) {
    const r = db.prepare(`SELECT SUM(CASE WHEN status NOT IN ('cancelada','aberta','orcamento','alterada') THEN 1 ELSE 0 END) q, SUM(CASE WHEN status NOT IN ('cancelada','aberta','orcamento','alterada') THEN total ELSE 0 END) t,
      SUM(CASE WHEN status = 'cancelada' THEN 1 ELSE 0 END) c FROM vendas WHERE loja_id = ? AND dia = ?`).get(lojaId, d);
    return { qtd: int(r.q), total: int(r.t), canceladas: int(r.c) };
  }
  function conferir(loja, d, r) {
    if (!/^\d{4}-\d\d-\d\d$/.test(d) || !r) return;
    const c = totaisCloud(loja.id, d), ok = c.qtd === int(r.qtd) && c.total === int(r.total) && c.canceladas === int(r.canceladas);
    const antes = db.prepare('SELECT pedido_reenvio FROM conferencias WHERE loja_id = ? AND dia = ?').get(loja.id, d);
    let pedido = antes?.pedido_reenvio || '';
    // Não bateu: pede à loja para reenviar o dia inteiro (no máximo uma vez a cada 30 min por dia).
    if (!ok && (!pedido || Date.now() - Date.parse(pedido) > 30 * 60000)) { pedido = new Date().toISOString(); comando(loja.id, 'reenviar', { dia: d }, { descricao: 'Reenvio do dia ' + d + ' (conferência)', por: 'conferência automática' }); }
    if (ok) pedido = '';
    db.prepare(`INSERT OR REPLACE INTO conferencias VALUES (?,?,?,?,?,?,?,?,?,?,?)`).run(loja.id, d, int(r.qtd), int(r.total), int(r.canceladas), c.qtd, c.total, c.canceladas, ok ? 1 : 0, new Date().toISOString(), pedido);
  }

  // Transferência: quando a origem confirma a saída, nada muda; a entrada no destino só acontece quando o destino confirma.
  function aoAplicar() { /* reservado para avisos em tempo real */ }

  // Comandos que a loja ainda não recebeu (ou recebeu e não confirmou em 10 min: reenvia; a loja ignora repetidos pelo id).
  function pendentes(lojaId) {
    const agora = new Date().toISOString(), antes = new Date(Date.now() - 10 * 60000).toISOString();
    const l = db.prepare(`SELECT id, tipo, dados FROM comandos WHERE loja_id = ? AND (status = 'pendente' OR (status = 'entregue' AND entregue < ?)) AND (aplicar_em = '' OR aplicar_em <= ?) ORDER BY id LIMIT 50`).all(lojaId, antes, agora);
    if (l.length) db.prepare(`UPDATE comandos SET status = 'entregue', entregue = ? WHERE id IN (${l.map(() => '?').join(',')})`).run(agora, ...l.map(c => c.id));
    return l.map(c => ({ id: c.id, tipo: c.tipo, ...JSON.parse(c.dados) }));
  }
  function comando(lojaId, tipo, dados, { lote = '', descricao = '', por = '', aplicarEm = '' } = {}) {
    return Number(db.prepare('INSERT INTO comandos (loja_id, tipo, dados, lote, descricao, criado, por, aplicar_em) VALUES (?,?,?,?,?,?,?,?)')
      .run(lojaId, tipo, JSON.stringify(dados), lote, descricao, new Date().toISOString(), por, aplicarEm).lastInsertRowid);
  }
  const registros = (lojaId, tabela) => db.prepare('SELECT reg FROM registros WHERE loja_id = ? AND tabela = ?').all(lojaId, tabela).map(r => JSON.parse(r.reg));
  const registro = (lojaId, tabela, id) => { const r = st.regGet.get(lojaId, tabela, id); return r ? JSON.parse(r.reg) : null; };
  return { receber, pendentes, comando, registros, registro, totaisCloud };
}
module.exports = { criar };
