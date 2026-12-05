// 2Kcloud — relatórios. Tudo em centavos; o dia é o dia no fuso da loja (calculado ao receber a venda).
// As regras (venda válida, valor da venda, valor do item, comissão) vêm de js/calculos.js, o mesmo arquivo da retaguarda.
'use strict';
const CALC = require('../../js/calculos');
const VALIDA = "v.status NOT IN ('cancelada','aberta','orcamento','alterada')"; // igual a CALC.vendaValida

function criar(db, sinc) {
  const marcas = l => l.map(() => '?').join(',') || 'NULL';
  // Filtro padrão: período e lojas (já limitadas ao que o usuário pode ver).
  const filtro = (f, al = 'v') => ({ sql: `${al}.dia BETWEEN ? AND ? AND ${al}.loja_id IN (${marcas(f.lojas)})`, args: [f.de, f.ate, ...f.lojas] });
  const nomesLojas = f => Object.fromEntries(db.prepare(`SELECT id, nome, apelido FROM lojas WHERE id IN (${marcas(f.lojas)})`).all(...f.lojas).map(l => [l.id, l.apelido || l.nome]));

  function resumo(f) {
    const F = filtro(f);
    const t = db.prepare(`SELECT COUNT(*) q, COALESCE(SUM(total),0) t, COALESCE(SUM(desconto),0) d FROM vendas v WHERE ${F.sql} AND ${VALIDA}`).get(...F.args);
    const c = db.prepare(`SELECT COUNT(*) q, COALESCE(SUM(total),0) t FROM vendas v WHERE ${F.sql} AND v.status = 'cancelada'`).get(...F.args);
    const itens = db.prepare(`SELECT COALESCE(SUM(i.qtd),0) q, COALESCE(SUM(i.total - ROUND(i.qtd * i.custo)),0) lucro FROM venda_itens i JOIN vendas v ON v.loja_id = i.loja_id AND v.id = i.venda_id WHERE ${F.sql} AND ${VALIDA}`).get(...F.args);
    const formas = db.prepare(`SELECT p.forma, SUM(p.valor) valor, SUM(p.taxa) taxa, SUM(p.valor - p.taxa) liquido, COUNT(DISTINCT p.loja_id || '|' || p.venda_id) vendas FROM venda_pag p JOIN vendas v ON v.loja_id = p.loja_id AND v.id = p.venda_id WHERE ${F.sql} AND ${VALIDA} GROUP BY p.forma ORDER BY valor DESC`).all(...F.args);
    const nomes = nomesLojas(f);
    const porLoja = db.prepare(`SELECT v.loja_id, COUNT(*) q, SUM(total) t FROM vendas v WHERE ${F.sql} AND ${VALIDA} GROUP BY v.loja_id`).all(...F.args);
    const lojas = f.lojas.map(id => { const r = porLoja.find(x => x.loja_id === id) || { q: 0, t: 0 }; return { id, nome: nomes[id] || '#' + id, vendas: r.q, total: r.t, ticket: r.q ? Math.round(r.t / r.q) : 0 }; }).sort((a, b) => b.total - a.total);
    const dias = db.prepare(`SELECT v.dia, COUNT(*) q, SUM(total) t FROM vendas v WHERE ${F.sql} AND ${VALIDA} GROUP BY v.dia ORDER BY v.dia`).all(...F.args);
    const caixasAbertos = db.prepare(`SELECT COUNT(*) n FROM caixas c WHERE c.loja_id IN (${marcas(f.lojas)}) AND c.aberto = 1`).get(...f.lojas).n;
    return { receita: t.t, vendas: t.q, ticket: t.q ? Math.round(t.t / t.q) : 0, descontos: t.d, itens: itens.q, lucroBruto: itens.lucro, canceladas: c.q, valorCanceladas: c.t, formas, lojas, dias, caixasAbertos };
  }

  function porHora(f) {
    // A hora vem do fuso de cada loja (o mesmo usado no dia).
    const F = filtro(f), fusos = Object.fromEntries(db.prepare(`SELECT id, fuso FROM lojas WHERE id IN (${marcas(f.lojas)})`).all(...f.lojas).map(l => [l.id, l.fuso]));
    const h = Array.from({ length: 24 }, (_, i) => ({ hora: i, vendas: 0, total: 0 }));
    for (const v of db.prepare(`SELECT loja_id, data, total FROM vendas v WHERE ${F.sql} AND ${VALIDA}`).iterate(...F.args)) { const x = h[CALC.horaLocal(v.data, fusos[v.loja_id])]; x.vendas++; x.total += v.total; }
    return h;
  }

  function vendas(f, { busca = '', status = '', pagina = 1, porPagina = 50, vendedor = '', operador = '', cliente = '' } = {}) {
    const F = filtro(f); let w = F.sql; const a = [...F.args];
    if (status === 'validas') w += ` AND ${VALIDA}`; else if (status) { w += ' AND v.status = ?'; a.push(status); }
    if (vendedor) { w += ' AND v.vendedor = ?'; a.push(vendedor); }
    if (operador) { w += ' AND v.operador = ?'; a.push(operador); }
    if (cliente) { w += ' AND (v.cliente_doc = ? OR v.cliente_nome = ?)'; a.push(cliente, cliente); }
    if (busca) { w += " AND (CAST(v.numero AS TEXT) = ? OR v.cliente_nome LIKE ? OR v.cliente_doc LIKE ? OR v.vendedor LIKE ? OR v.operador LIKE ?)"; const b = '%' + busca + '%'; a.push(busca, b, b, b, b); }
    const total = db.prepare(`SELECT COUNT(*) n, COALESCE(SUM(CASE WHEN ${VALIDA} THEN total ELSE 0 END),0) t FROM vendas v WHERE ${w}`).get(...a);
    const nomes = nomesLojas(f);
    const l = db.prepare(`SELECT * FROM vendas v WHERE ${w} ORDER BY v.data DESC LIMIT ? OFFSET ?`).all(...a, porPagina, (Math.max(1, pagina) - 1) * porPagina)
      .map(v => ({ ...v, loja: nomes[v.loja_id] }));
    return { total: total.n, valor: total.t, pagina, porPagina, lista: l };
  }
  // Venda completa (para ver, reimprimir o cupom e abrir a nota).
  function venda(lojaId, id) {
    const v = sinc.registro(lojaId, 'vendas', id); if (!v) return null;
    const nota = v.notaId ? sinc.registro(lojaId, 'notasFiscais', v.notaId) : null;
    const loja = db.prepare('SELECT id, nome, apelido, cnpj, cidade, uf, fuso FROM lojas WHERE id = ?').get(lojaId);
    const cfg = sinc.registros(lojaId, 'configLoja')[0] || null;
    return { venda: v, nota: nota ? { ...nota, xml: undefined, temXml: !!nota.xml } : null, loja, empresa: cfg };
  }

  function porLoja(f) { return resumo(f).lojas; }

  // Vendedores e comissão. Regra única em CALC.comissaoItem (produto > vendedor).
  function vendedores(f) {
    const F = filtro(f), mapa = new Map(), produtos = new Map(), funcs = new Map();
    for (const id of f.lojas) {
      produtos.set(id, new Map(sinc.registros(id, 'produtos').map(p => [p.id, p])));
      funcs.set(id, new Map(sinc.registros(id, 'funcionarios').map(x => [x.id, x])));
    }
    for (const v of db.prepare(`SELECT v.loja_id, v.id, v.vendedor_id, v.vendedor, v.total FROM vendas v WHERE ${F.sql} AND ${VALIDA}`).iterate(...F.args)) {
      const nome = v.vendedor || '(sem vendedor)', k = nome.toLowerCase();
      const x = mapa.get(k) || { vendedor: nome, vendas: 0, total: 0, itens: 0, comissao: 0, lojas: new Set() };
      x.vendas++; x.total += v.total; x.lojas.add(v.loja_id);
      const func = funcs.get(v.loja_id).get(v.vendedor_id);
      if (v.vendedor) for (const i of db.prepare('SELECT produto_id, qtd, preco, desconto FROM venda_itens WHERE loja_id = ? AND venda_id = ?').all(v.loja_id, v.id)) {
        x.itens += i.qtd; x.comissao += CALC.comissaoItem(i, produtos.get(v.loja_id).get(i.produto_id), func?.comissao);
      } else for (const i of db.prepare('SELECT qtd FROM venda_itens WHERE loja_id = ? AND venda_id = ?').all(v.loja_id, v.id)) x.itens += i.qtd;
      mapa.set(k, x);
    }
    const nomes = nomesLojas(f);
    return [...mapa.values()].map(x => ({ ...x, ticket: x.vendas ? Math.round(x.total / x.vendas) : 0, lojas: [...x.lojas].map(id => nomes[id]).join(', ') })).sort((a, b) => b.total - a.total);
  }

  // Resumo de caixa: cada abertura de caixa com o que entrou por forma de pagamento, sangria, suprimento e diferença.
  function caixas(f, { operador = '' } = {}) {
    const nomes = nomesLojas(f), args = [f.de, f.ate, ...f.lojas];
    let w = `c.dia BETWEEN ? AND ? AND c.loja_id IN (${marcas(f.lojas)})`; if (operador) { w += ' AND c.operador = ?'; args.push(operador); }
    return db.prepare(`SELECT c.* FROM caixas c WHERE ${w} ORDER BY c.data DESC`).all(...args).map(c => {
      const vs = db.prepare(`SELECT COUNT(*) q, COALESCE(SUM(total),0) t FROM vendas v WHERE v.loja_id = ? AND v.caixa_sessao = ? AND ${VALIDA}`).get(c.loja_id, c.id);
      const canc = db.prepare(`SELECT COUNT(*) q FROM vendas v WHERE v.loja_id = ? AND v.caixa_sessao = ? AND v.status = 'cancelada'`).get(c.loja_id, c.id).q;
      const formas = db.prepare(`SELECT p.forma, SUM(p.valor) valor FROM venda_pag p JOIN vendas v ON v.loja_id = p.loja_id AND v.id = p.venda_id WHERE v.loja_id = ? AND v.caixa_sessao = ? AND ${VALIDA} GROUP BY p.forma ORDER BY valor DESC`).all(c.loja_id, c.id);
      const reg = sinc.registro(c.loja_id, 'caixas', c.id) || {};
      return { ...c, loja: nomes[c.loja_id], vendas: vs.q, total: vs.t, canceladas: canc, formas, declarado: reg.declarado || null, fechadoPor: reg.fechadoPor || '' };
    });
  }
  function caixaPorOperador(f) {
    const m = new Map();
    for (const c of caixas(f)) {
      const k = c.operador || '(sem operador)', x = m.get(k) || { operador: k, caixas: 0, vendas: 0, total: 0, sangrias: 0, suprimentos: 0, diferenca: 0, canceladas: 0, formas: {} };
      x.caixas++; x.vendas += c.vendas; x.total += c.total; x.sangrias += c.sangrias; x.suprimentos += c.suprimentos; x.diferenca += c.diferenca || 0; x.canceladas += c.canceladas;
      for (const fp of c.formas) x.formas[fp.forma] = (x.formas[fp.forma] || 0) + fp.valor;
      m.set(k, x);
    }
    return [...m.values()].sort((a, b) => b.total - a.total);
  }

  // Clientes: quem compra, quanto e quando foi a última vez.
  function clientes(f, { busca = '' } = {}) {
    const F = filtro(f); let w = `${F.sql} AND ${VALIDA} AND (v.cliente_doc <> '' OR v.cliente_nome <> '')`; const a = [...F.args];
    if (busca) { w += ' AND (v.cliente_nome LIKE ? OR v.cliente_doc LIKE ?)'; a.push('%' + busca + '%', '%' + busca.replace(/\D/g, '') + '%'); }
    return db.prepare(`SELECT CASE WHEN v.cliente_doc <> '' THEN v.cliente_doc ELSE LOWER(v.cliente_nome) END chave, MAX(v.cliente_nome) nome, MAX(v.cliente_doc) doc,
      COUNT(*) vendas, SUM(total) total, MAX(v.data) ultima, COUNT(DISTINCT v.loja_id) lojas FROM vendas v WHERE ${w} GROUP BY chave ORDER BY total DESC LIMIT 500`).all(...a)
      .map(c => ({ ...c, ticket: c.vendas ? Math.round(c.total / c.vendas) : 0 }));
  }
  // Quem comprou um produto (por código, código de barras ou parte do nome).
  function clientesDoProduto(f, produto) {
    const F = filtro(f), p = String(produto || '').trim(); if (!p) return { produtos: [], clientes: [] };
    const nomes = nomesLojas(f);
    const cond = '(i.codigo = ? OR i.descricao LIKE ?)', pa = [p, '%' + p + '%'];
    const produtos = db.prepare(`SELECT i.codigo, i.descricao, SUM(i.qtd) qtd, SUM(i.total) total FROM venda_itens i JOIN vendas v ON v.loja_id = i.loja_id AND v.id = i.venda_id WHERE ${F.sql} AND ${VALIDA} AND ${cond} GROUP BY i.codigo, i.descricao ORDER BY qtd DESC LIMIT 30`).all(...F.args, ...pa);
    const clientes = db.prepare(`SELECT v.loja_id, v.cliente_nome nome, v.cliente_doc doc, v.numero, v.id venda_id, v.data, v.vendedor, i.descricao, i.qtd, i.total
      FROM venda_itens i JOIN vendas v ON v.loja_id = i.loja_id AND v.id = i.venda_id WHERE ${F.sql} AND ${VALIDA} AND ${cond} ORDER BY v.data DESC LIMIT 1000`).all(...F.args, ...pa)
      .map(c => ({ ...c, loja: nomes[c.loja_id] }));
    return { produtos, clientes };
  }

  // Produtos vendidos (curva ABC por faturamento, por lucro ou por quantidade).
  function produtos(f, { ordem = 'total' } = {}) {
    const F = filtro(f), col = { total: 'total', lucro: 'lucro', qtd: 'qtd' }[ordem] || 'total';
    const l = db.prepare(`SELECT i.codigo, MAX(i.descricao) descricao, SUM(i.qtd) qtd, SUM(i.total) total, SUM(i.total - ROUND(i.qtd * i.custo)) lucro, SUM(i.desconto) desconto
      FROM venda_itens i JOIN vendas v ON v.loja_id = i.loja_id AND v.id = i.venda_id WHERE ${F.sql} AND ${VALIDA} GROUP BY i.codigo ORDER BY ${col} DESC LIMIT 2000`).all(...F.args);
    return abc(l, col);
  }
  function abc(l, col) {
    const soma = l.reduce((s, x) => s + Math.max(0, x[col]), 0); let acum = 0;
    return l.map(x => { acum += Math.max(0, x[col]); const pc = soma ? acum / soma * 100 : 0; return { ...x, participacao: soma ? x[col] / soma * 100 : 0, acumulado: pc, classe: pc <= 80 ? 'A' : pc <= 95 ? 'B' : 'C' }; });
  }
  function formas(f) { return abc(resumo(f).formas, 'valor'); }
  // Agenda de recebíveis: o que cai em cada dia (líquido), por forma, pelas vendas do período.
  function recebiveis(f) {
    const F = filtro(f), m = new Map();
    for (const p of db.prepare(`SELECT p.forma, p.valor, p.taxa, p.recebimentos, p.dia FROM venda_pag p JOIN vendas v ON v.loja_id = p.loja_id AND v.id = p.venda_id WHERE ${F.sql} AND ${VALIDA}`).iterate(...F.args)) {
      if (/dinheiro/i.test(p.forma)) continue;
      const rec = p.recebimentos ? JSON.parse(p.recebimentos) : [{ dia: p.dia, valor: p.valor - p.taxa }];
      for (const r of rec) { const k = (r.dia || p.dia) + '|' + p.forma, x = m.get(k) || { dia: r.dia || p.dia, forma: p.forma, recebimentos: 0, liquido: 0 }; x.recebimentos++; x.liquido += r.valor; m.set(k, x); }
    }
    return [...m.values()].sort((a, b) => a.dia.localeCompare(b.dia) || a.forma.localeCompare(b.forma));
  }

  // Estoque por loja (saldo vindo da própria loja) e produtos abaixo do mínimo.
  function estoque(f, { busca = '', abaixoMinimo = false, pagina = 1, porPagina = 100 } = {}) {
    const nomes = nomesLojas(f), b = String(busca).trim().toLowerCase(), l = [];
    for (const id of f.lojas) for (const p of sinc.registros(id, 'produtos')) {
      if (p.ativo === false || p.tipo === 'servico') continue;
      if (b && !(`${p.codigo} ${p.barras || ''} ${p.descricao}`.toLowerCase().includes(b))) continue;
      const saldo = Number(p.estoque) || 0, min = Number(p.minimo) || 0;
      if (abaixoMinimo && !(min > 0 && saldo < min)) continue;
      l.push({ loja_id: id, loja: nomes[id], id: p.id, codigo: p.codigo, barras: p.barras || '', descricao: p.descricao, saldo, minimo: min, preco: p.precoVarejo || 0, custo: p.custo || 0, oferta: p.precoOferta || 0, ofertaIni: p.ofertaIni || '', ofertaFim: p.ofertaFim || '' });
    }
    l.sort((a, b2) => String(a.descricao).localeCompare(String(b2.descricao), 'pt') || String(a.loja).localeCompare(String(b2.loja), 'pt'));
    return { total: l.length, lista: l.slice((pagina - 1) * porPagina, pagina * porPagina) };
  }
  // Mesmo produto em todas as lojas, lado a lado (pelo código).
  function produtoNasLojas(f, codigo) {
    const nomes = nomesLojas(f);
    return f.lojas.map(id => { const p = sinc.registros(id, 'produtos').find(x => String(x.codigo) === String(codigo)); return { loja_id: id, loja: nomes[id], produto: p ? { id: p.id, descricao: p.descricao, estoque: Number(p.estoque) || 0, precoVarejo: p.precoVarejo || 0, precoOferta: p.precoOferta || 0, ofertaIni: p.ofertaIni || '', ofertaFim: p.ofertaFim || '', custo: p.custo || 0, minimo: p.minimo || 0 } : null }; });
  }

  function notas(f, { modelo = '', status = '', busca = '' } = {}) {
    const nomes = nomesLojas(f); let w = `n.dia BETWEEN ? AND ? AND n.loja_id IN (${marcas(f.lojas)})`; const a = [f.de, f.ate, ...f.lojas];
    if (modelo) { w += ' AND n.modelo = ?'; a.push(Number(modelo)); }
    if (status) { w += ' AND n.status = ?'; a.push(status); }
    if (busca) { w += ' AND (CAST(n.numero AS TEXT) = ? OR n.destinatario LIKE ? OR n.documento LIKE ? OR n.chave LIKE ?)'; a.push(busca, '%' + busca + '%', '%' + busca + '%', '%' + busca + '%'); }
    const l = db.prepare(`SELECT * FROM notas n WHERE ${w} ORDER BY n.emissao DESC LIMIT 1000`).all(...a).map(n => ({ ...n, loja: nomes[n.loja_id] }));
    const tot = {}; for (const n of l) { const k = (n.modelo === 65 ? 'NFC-e' : n.modelo === 55 ? 'NF-e' : 'Mod. ' + n.modelo) + ' ' + n.status; tot[k] = (tot[k] || 0) + n.total; }
    return { lista: l, totais: tot };
  }

  // Conferência: dias em que a loja e a Cloud não bateram (ou ainda não foram conferidos).
  function conferencia(f) {
    const nomes = nomesLojas(f);
    return db.prepare(`SELECT * FROM conferencias WHERE dia BETWEEN ? AND ? AND loja_id IN (${marcas(f.lojas)}) ORDER BY dia DESC, loja_id`).all(f.de, f.ate, ...f.lojas).map(c => ({ ...c, loja: nomes[c.loja_id] }));
  }

  // Auditoria das lojas (quem fez o quê no caixa, na mesa, no estoque, nos cadastros e no fiscal).
  // Filtra pela hora do fato (reg.em), não pela hora em que chegou: loja que ficou dias sem internet manda a auditoria atrasada.
  function auditoria(f, { categoria = '', busca = '', gravidade = '' } = {}) {
    const nomes = nomesLojas(f), fusos = Object.fromEntries(db.prepare(`SELECT id, fuso FROM lojas WHERE id IN (${marcas(f.lojas)})`).all(...f.lojas).map(l => [l.id, l.fuso]));
    const ini = new Date(Date.parse(f.de + 'T00:00:00Z') - 864e5).toISOString(), fim = new Date(Date.parse(f.ate + 'T00:00:00Z') + 2 * 864e5).toISOString(), b = String(busca).toLowerCase(), l = [];
    for (const r of db.prepare(`SELECT loja_id, reg FROM registros WHERE tabela = 'auditoria' AND loja_id IN (${marcas(f.lojas)}) AND json_extract(reg, '$.em') BETWEEN ? AND ?`).iterate(...f.lojas, ini, fim)) {
      const a = JSON.parse(r.reg), dia = CALC.diaLocal(a.em, fusos[r.loja_id]);
      if (dia < f.de || dia > f.ate || (categoria && a.categoria !== categoria) || (gravidade && a.gravidade !== gravidade)) continue;
      if (b && !`${a.acao} ${a.detalhe} ${a.usuario} ${a.autorizadoPor || ''}`.toLowerCase().includes(b)) continue;
      l.push({ loja_id: r.loja_id, loja: nomes[r.loja_id], em: a.em, categoria: a.categoria, acao: a.acao, detalhe: a.detalhe, usuario: a.usuario, autorizadoPor: a.autorizadoPor || '', caixa: a.caixa || '', gravidade: a.gravidade || 'normal' });
    }
    return l.sort((x, y) => y.em.localeCompare(x.em)).slice(0, 5000);
  }

  return { recebiveis, auditoria, resumo, porHora, vendas, venda, porLoja, vendedores, caixas, caixaPorOperador, clientes, clientesDoProduto, produtos, formas, estoque, produtoNasLojas, notas, conferencia };
}
module.exports = { criar };
