// 2Kcloud — painel da rede (matriz e filiais) e ponto de ligação com o 2K Service de cada loja.
// Só usa o que vem no Node.js 22. Rodar: node cloud/servidor/servidor.js  (PORTA, BANCO, HTTPS=1 atrás do Nginx, PROXY=1)
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const bd = require('./bd');
const seg = require('./seguranca');
const CALC = require('../../js/calculos');
const VERSAO = '1.3.1';
const WEB = path.join(__dirname, '..', 'web');
const TIPOS = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.jpg': 'image/jpeg' };
const ONLINE_MS = 2 * 60000; // loja sem contato há mais de 2 min = offline
// Permissões por menu (o dono da rede e a K'INFOR têm todas).
const PERMISSOES = {
  dashboard: 'Painel', vendas: 'Vendas e cupons', caixas: 'Resumo de caixa', vendedores: 'Vendedores e comissão', clientes: 'Clientes',
  produtos: 'Produtos e estoque', relatorios: 'Relatórios', notas: 'Notas fiscais (ver)', emitirFiscal: 'Emitir NF-e e MDF-e (pela loja)', auditoria: 'Auditoria', prevendas: 'Pré-vendas',
  precos: 'Preços e promoções', cadastro: 'Enviar produtos às lojas', transferencias: 'Transferências de estoque', lojas: 'Lojas', usuarios: 'Usuários',
};
class Erro extends Error { constructor(m, s = 400) { super(m); this.status = s; } }

function criarApp(db, opcoes = {}) {
  const sinc = require('./sincronia').criar(db);
  const rel = require('./relatorios').criar(db, sinc);
  const agoraIso = () => new Date().toISOString();
  const hashToken = t => crypto.createHash('sha256').update(String(t)).digest('hex');
  const ip = req => (opcoes.confiarProxy && req.headers['x-forwarded-for'] ? req.headers['x-forwarded-for'].split(',')[0].trim() : req.socket.remoteAddress) || '';
  const auditar = (u, acao, detalhe = '') => db.prepare('INSERT INTO auditoria (rede_id, usuario, acao, detalhe, em) VALUES (?,?,?,?,?)').run(u.rede_id ?? null, u.email, acao, String(detalhe).slice(0, 2000), agoraIso());

  function registrarErro(origem, mensagem, detalhe = '', usuario = '') {
    const agora = agoraIso(), desde = new Date(Date.now() - 10 * 60000).toISOString();
    mensagem = String(mensagem).slice(0, 500); detalhe = String(detalhe).slice(0, 4000); origem = String(origem).slice(0, 200);
    try {
      const igual = db.prepare('SELECT id FROM erros WHERE origem = ? AND mensagem = ? AND ultimo > ? AND resolvido = 0').get(origem, mensagem, desde);
      if (igual) { db.prepare('UPDATE erros SET vezes = vezes + 1, ultimo = ? WHERE id = ?').run(agora, igual.id); return igual.id; }
      return Number(db.prepare('INSERT INTO erros (origem, mensagem, detalhe, usuario, primeiro, ultimo) VALUES (?,?,?,?,?,?)').run(origem, mensagem, detalhe, usuario, agora, agora).lastInsertRowid);
    } catch { return 0; }
  }
  function enviar(res, st, corpo, extra = {}) { res.writeHead(st, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra }); res.end(JSON.stringify(corpo)); }
  function lerCorpo(req, limite = 256 * 1024) {
    return new Promise((ok, erro) => {
      if (!(req.headers['content-type'] || '').startsWith('application/json')) return erro(new Erro('Envie os dados em JSON.', 415));
      let tam = 0; const partes = [];
      req.on('data', p => { tam += p.length; if (tam > limite) { erro(new Erro('Dados grandes demais.', 413)); req.destroy(); } else partes.push(p); });
      req.on('end', () => { try { ok(partes.length ? JSON.parse(Buffer.concat(partes).toString('utf8')) : {}); } catch { erro(new Erro('JSON inválido.')); } });
      req.on('error', erro);
    });
  }
  const cookies = req => Object.fromEntries((req.headers.cookie || '').split(';').map(c => c.trim().split('=')).filter(p => p[0]).map(([k, ...v]) => [k, decodeURIComponent(v.join('='))]));
  const cookieSessao = (t, seg_) => `sessao=${t}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${seg_}${opcoes.https ? '; Secure' : ''}`;

  // ---------- usuários ----------
  function usuarioDa(req) {
    const t = cookies(req).sessao; if (!t) return null;
    const u = db.prepare(`SELECT u.* FROM sessoes s JOIN usuarios u ON u.id = s.usuario_id WHERE s.token = ? AND s.expira > ? AND u.ativo = 1`).get(seg.hashSessao(t), agoraIso());
    if (!u) return null;
    u.permissoes = JSON.parse(u.permissoes); u.lojas = JSON.parse(u.lojas); u.token = t;
    return u;
  }
  const todas = u => u.papel === 'kinfor' || u.papel === 'dono';
  const pode = (u, p) => todas(u) || u.permissoes.includes(p);
  const exigir = (u, p) => { if (!pode(u, p)) throw new Erro('Seu usuário não tem acesso a esta parte.', 403); };
  // Lojas que o usuário pode ver (o dono vê todas da rede; os demais, só as vinculadas).
  function lojasDo(u, redeId) {
    const rede = u.papel === 'kinfor' ? Number(redeId) || null : u.rede_id;
    if (!rede) return [];
    const l = db.prepare('SELECT id FROM lojas WHERE rede_id = ? AND ativa = 1 ORDER BY matriz DESC, nome').all(rede).map(r => r.id);
    return todas(u) ? l : l.filter(id => u.lojas.includes(id));
  }
  function filtroDe(u, q) {
    const pod = lojasDo(u, q.get('rede')), pedidas = (q.get('lojas') || '').split(',').map(Number).filter(Boolean);
    const lojas = pedidas.length ? pedidas.filter(id => pod.includes(id)) : pod;
    const hoje = CALC.diaLocal(agoraIso());
    const d = s => /^\d{4}-\d\d-\d\d$/.test(s || '') ? s : hoje;
    let de = d(q.get('de')), ate = d(q.get('ate')); if (de > ate) [de, ate] = [ate, de];
    return { lojas, de, ate };
  }
  const lojaDaRede = (u, id) => { const l = db.prepare('SELECT * FROM lojas WHERE id = ?').get(Number(id)); if (!l || !lojasDo(u, l.rede_id).includes(l.id)) throw new Erro('Loja não encontrada.', 404); return l; };
  // Identidade que a loja publica (logo, razão social, endereço) para os documentos impressos pela 2Kcloud saírem iguais aos da loja.
  const identidadeDe = l => { const x = sinc.registro(l.id, 'identidadeLoja', 'loja'); if (!x) return {}; const o = {}; for (const k of ['nome', 'razao', 'cnpj', 'ie', 'im', 'endereco', 'cidade', 'uf', 'fone']) if (x[k]) o[k] = String(x[k]).slice(0, 200); for (const k of ['logo', 'logoTermica']) if (/^data:image\/(png|jpe?g|gif|webp);base64,/.test(x[k] || '') && x[k].length < 1.5e6) o[k] = x[k]; return o; };
  const situacao = l => {
    const conf = db.prepare('SELECT SUM(confere = 0) dif, MAX(em) em FROM conferencias WHERE loja_id = ? AND dia >= ?').get(l.id, CALC.diaLocal(new Date(Date.now() - 7 * 864e5).toISOString()));
    return { id: l.id, nome: l.nome, apelido: l.apelido, cnpj: l.cnpj, matriz: !!l.matriz, cidade: l.cidade, uf: l.uf, fuso: l.fuso, ativa: !!l.ativa, versao: l.versao,
      online: !!l.ultimo_contato && Date.now() - Date.parse(l.ultimo_contato) < ONLINE_MS, ultimoContato: l.ultimo_contato, estacoes: JSON.parse(l.estacoes || '[]'), tokenFim: l.token_fim,
      pendentes: l.pendentes, conferencia: { divergentes: conf.dif || 0, em: conf.em || null } };
  };

  // ---------- comandos para as lojas ----------
  const lote = () => crypto.randomBytes(6).toString('hex');
  function produtosAlvo(lojaId, sel) {
    const ps = sinc.registros(lojaId, 'produtos').filter(p => p.ativo !== false);
    if (sel.codigos?.length) { const s = new Set(sel.codigos.map(String)); return ps.filter(p => s.has(String(p.codigo))); }
    let l = ps;
    if (sel.categoria) { const cats = sinc.registros(lojaId, 'categorias').filter(c => CALC && String(c.nome).toLowerCase() === String(sel.categoria).toLowerCase()).map(c => c.id); l = l.filter(p => cats.includes(p.categoriaId)); }
    if (sel.busca) { const b = String(sel.busca).toLowerCase(); l = l.filter(p => `${p.codigo} ${p.descricao}`.toLowerCase().includes(b)); }
    return sel.categoria || sel.busca ? l : [];
  }
  const arred = (v, r) => { v = Math.max(0, Math.round(v)); if (r === '90') return Math.max(90, Math.round((v + 10) / 100) * 100 - 10); if (r === '99') return Math.max(99, Math.round((v + 1) / 100) * 100 - 1); return v; };
  function calcularPrecos(u, b) {
    const lojas = (b.lojas || []).map(Number).filter(id => lojasDo(u, null).includes(id) || u.papel === 'kinfor');
    if (!lojas.length) throw new Erro('Escolha pelo menos uma loja.');
    const campo = ['precoVarejo', 'precoAtacado', 'preco3', 'custo'].includes(b.campo) ? b.campo : 'precoVarejo', valor = Number(b.valor) || 0;
    const nomes = Object.fromEntries(db.prepare(`SELECT id, nome, apelido FROM lojas WHERE id IN (${lojas.map(() => '?').join(',')})`).all(...lojas).map(l => [l.id, l.apelido || l.nome]));
    const l = [];
    for (const id of lojas) for (const p of produtosAlvo(id, b)) {
      const antes = Number(p[campo]) || 0;
      const depois = b.tipo === 'percentual' ? arred(antes * (1 + valor / 100), b.arredondar) : b.tipo === 'valor' ? arred(antes + Math.round(valor * 100), b.arredondar) : arred(Math.round(valor * 100), b.arredondar);
      if (depois !== antes) l.push({ loja_id: id, loja: nomes[id], id: p.id, codigo: p.codigo, descricao: p.descricao, antes, depois });
    }
    return { campo, lista: l };
  }

  // ---------- rotas ----------
  async function rotear(req, res, url) {
    const m = req.method, p = url.pathname, q = url.searchParams;
    let mm;

    // ===== 2K Service da loja =====
    if (p.startsWith('/api/loja/')) {
      const t = (req.headers.authorization || '').replace(/^Bearer /, '');
      const loja = t && db.prepare('SELECT * FROM lojas WHERE token_hash = ? AND ativa = 1').get(hashToken(t));
      if (!loja) { if (seg.excedeu('loja|' + ip(req), 30, 10)) throw new Erro('Muitas tentativas.', 429); throw new Erro('Token da loja inválido.', 401); }
      if (m === 'GET' && p === '/api/loja/eu') return enviar(res, 200, { ok: true, loja: { id: loja.id, nome: loja.nome, fuso: loja.fuso } });
      if (m === 'POST' && p === '/api/loja/sincronizar') {
        const b = await lerCorpo(req, 40 * 1024 * 1024);
        const r = sinc.receber(loja, b);
        return enviar(res, 200, { ok: true, recebidas: r.aplicadas, seq: r.seq, fuso: loja.fuso, comandos: sinc.pendentes(loja.id) });
      }
      throw new Erro('Rota não encontrada.', 404);
    }

    // ===== entrar / sair =====
    if (m === 'POST' && p === '/api/entrar') {
      const b = await lerCorpo(req), chave = ip(req) + '|' + String(b.email).toLowerCase();
      if (seg.bloqueado(chave)) throw new Erro('Muitas tentativas. Espere 15 minutos.', 429);
      const u = db.prepare('SELECT * FROM usuarios WHERE email = ? AND ativo = 1').get(String(b.email || '').trim());
      if (!u || !seg.conferir(b.senha || '', u.senha)) { seg.errou(chave); throw new Erro('E-mail ou senha incorretos.', 401); }
      seg.acertou(chave);
      const tk = seg.token(); db.prepare('INSERT INTO sessoes VALUES (?,?,?)').run(seg.hashSessao(tk), u.id, new Date(Date.now() + 30 * 864e5).toISOString());
      auditar(u, 'entrou', ip(req));
      return enviar(res, 200, { ok: true }, { 'Set-Cookie': cookieSessao(tk, 30 * 86400) });
    }
    const u = usuarioDa(req);
    if (m === 'POST' && p === '/api/erros') {
      if (seg.excedeu('erro|' + ip(req), 20, 10)) return enviar(res, 200, { ok: true });
      const b = await lerCorpo(req, 16 * 1024);
      const id = registrarErro('tela ' + String(b.pagina || '').slice(0, 120), b.mensagem || 'sem mensagem', b.detalhe || '', u?.email || '');
      return enviar(res, 200, { ok: true, codigo: 'E' + id });
    }
    if (!u) throw new Erro('Entre com seu usuário.', 401);
    // Proteção contra envio de outro site: toda mudança exige o cabeçalho próprio do painel.
    if (m !== 'GET' && req.headers['x-2k'] !== '1') throw new Erro('Pedido recusado.', 403);
    if (m === 'POST' && p === '/api/sair') { db.prepare('DELETE FROM sessoes WHERE token = ?').run(seg.hashSessao(u.token)); return enviar(res, 200, { ok: true }, { 'Set-Cookie': cookieSessao('', 0) }); }
    if (m === 'GET' && p === '/api/eu') {
      const redes = u.papel === 'kinfor' ? db.prepare('SELECT id, nome FROM redes WHERE ativa = 1 ORDER BY nome').all() : db.prepare('SELECT id, nome FROM redes WHERE id = ?').all(u.rede_id);
      const perms = todas(u) ? Object.keys(PERMISSOES) : u.permissoes;
      return enviar(res, 200, { usuario: { nome: u.nome, email: u.email, papel: u.papel, permissoes: perms }, redes, rotulos: PERMISSOES, versao: VERSAO, hoje: CALC.diaLocal(agoraIso()) });
    }
    if (m === 'POST' && p === '/api/senha') {
      const b = await lerCorpo(req);
      if (!seg.conferir(b.atual || '', db.prepare('SELECT senha FROM usuarios WHERE id = ?').get(u.id).senha)) throw new Erro('Senha atual incorreta.');
      if (String(b.nova || '').length < 8) throw new Erro('A nova senha precisa ter pelo menos 8 caracteres.');
      db.prepare('UPDATE usuarios SET senha = ? WHERE id = ?').run(seg.gerarHash(b.nova), u.id); db.prepare('DELETE FROM sessoes WHERE usuario_id = ? AND token <> ?').run(u.id, seg.hashSessao(u.token));
      return enviar(res, 200, { ok: true });
    }

    if (p === '/api/erros' && m === 'GET') {
      if (u.papel !== 'kinfor') throw new Erro('Só a K\'INFOR vê o registro de erros.', 403);
      return enviar(res, 200, { erros: db.prepare('SELECT * FROM erros ORDER BY resolvido, ultimo DESC LIMIT 300').all() });
    }
    if ((mm = /^\/api\/erros\/(\d+)\/resolvido$/.exec(p)) && m === 'POST') {
      if (u.papel !== 'kinfor') throw new Erro('Sem acesso.', 403);
      db.prepare('UPDATE erros SET resolvido = 1 WHERE id = ?').run(Number(mm[1])); return enviar(res, 200, { ok: true });
    }

    // ===== redes (só K'INFOR) =====
    if (p === '/api/redes' && m === 'POST') {
      if (u.papel !== 'kinfor') throw new Erro('Só a K\'INFOR cria redes.', 403);
      const b = await lerCorpo(req); if (!String(b.nome || '').trim()) throw new Erro('Informe o nome da rede.');
      const id = Number(db.prepare('INSERT INTO redes (nome, documento, criada) VALUES (?,?,?)').run(String(b.nome).trim().slice(0, 120), String(b.documento || '').replace(/\D/g, ''), agoraIso()).lastInsertRowid);
      let senha = null;
      if (b.email) { senha = seg.senhaProvisoria(); db.prepare('INSERT INTO usuarios (rede_id, nome, email, senha, papel, criado) VALUES (?,?,?,?,?,?)').run(id, String(b.dono || b.nome).slice(0, 80), String(b.email).trim(), seg.gerarHash(senha), 'dono', agoraIso()); }
      auditar(u, 'criou rede', b.nome);
      return enviar(res, 200, { ok: true, id, senhaDono: senha });
    }

    // ===== lojas =====
    if (p === '/api/lojas' && m === 'GET') {
      const ids = lojasDo(u, q.get('rede'));
      const l = ids.length ? db.prepare(`SELECT * FROM lojas WHERE id IN (${ids.map(() => '?').join(',')}) ORDER BY matriz DESC, nome`).all(...ids).map(situacao) : [];
      return enviar(res, 200, { lojas: l, online: l.filter(x => x.online).length });
    }
    if (p === '/api/lojas' && m === 'POST') {
      exigir(u, 'lojas'); const b = await lerCorpo(req), rede = u.papel === 'kinfor' ? Number(b.rede) : u.rede_id;
      if (!rede || !db.prepare('SELECT 1 FROM redes WHERE id = ?').get(rede)) throw new Erro('Escolha a rede.');
      if (!String(b.nome || '').trim()) throw new Erro('Informe o nome da loja.');
      const tk = '2ks_' + crypto.randomBytes(24).toString('base64url');
      const id = Number(db.prepare('INSERT INTO lojas (rede_id, nome, apelido, cnpj, matriz, cidade, uf, token_hash, token_fim, criada) VALUES (?,?,?,?,?,?,?,?,?,?)')
        .run(rede, String(b.nome).trim().slice(0, 120), String(b.apelido || '').slice(0, 60), String(b.cnpj || '').replace(/\D/g, ''), b.matriz ? 1 : 0, String(b.cidade || '').slice(0, 60), String(b.uf || '').toUpperCase().slice(0, 2), hashToken(tk), tk.slice(-4), agoraIso()).lastInsertRowid);
      auditar(u, 'criou loja', b.nome);
      return enviar(res, 200, { ok: true, id, token: tk });
    }
    if ((mm = /^\/api\/lojas\/(\d+)$/.exec(p)) && m === 'PUT') {
      exigir(u, 'lojas'); const l = lojaDaRede(u, mm[1]), b = await lerCorpo(req);
      let fuso = l.fuso; if (b.fuso) { try { CALC.diaLocal(agoraIso(), b.fuso); fuso = b.fuso; } catch { throw new Erro('Fuso horário inválido.'); } }
      db.prepare('UPDATE lojas SET nome = ?, apelido = ?, cnpj = ?, matriz = ?, cidade = ?, uf = ?, fuso = ?, ativa = ? WHERE id = ?').run(String(b.nome ?? l.nome).slice(0, 120), String(b.apelido ?? l.apelido).slice(0, 60),
        String(b.cnpj ?? l.cnpj).replace(/\D/g, ''), b.matriz === undefined ? l.matriz : b.matriz ? 1 : 0, String(b.cidade ?? l.cidade).slice(0, 60), String(b.uf ?? l.uf).toUpperCase().slice(0, 2), fuso, b.ativa === false ? 0 : 1, l.id);
      if (b.matriz) db.prepare('UPDATE lojas SET matriz = 0 WHERE rede_id = ? AND id <> ?').run(l.rede_id, l.id);
      auditar(u, 'alterou loja', l.nome);
      return enviar(res, 200, { ok: true });
    }
    if ((mm = /^\/api\/lojas\/(\d+)\/token$/.exec(p)) && m === 'POST') {
      exigir(u, 'lojas'); const l = lojaDaRede(u, mm[1]), tk = '2ks_' + crypto.randomBytes(24).toString('base64url');
      db.prepare('UPDATE lojas SET token_hash = ?, token_fim = ? WHERE id = ?').run(hashToken(tk), tk.slice(-4), l.id);
      auditar(u, 'novo token da loja', l.nome);
      return enviar(res, 200, { ok: true, token: tk });
    }

    // ===== usuários =====
    if (p === '/api/usuarios' && m === 'GET') {
      exigir(u, 'usuarios');
      const rede = u.papel === 'kinfor' ? Number(q.get('rede')) : u.rede_id;
      return enviar(res, 200, { usuarios: db.prepare("SELECT id, nome, email, papel, permissoes, lojas, ativo FROM usuarios WHERE rede_id = ? ORDER BY nome").all(rede).map(x => ({ ...x, permissoes: JSON.parse(x.permissoes), lojas: JSON.parse(x.lojas), ativo: !!x.ativo })), permissoes: PERMISSOES });
    }
    if ((p === '/api/usuarios' && m === 'POST') || ((mm = /^\/api\/usuarios\/(\d+)$/.exec(p)) && m === 'PUT')) {
      exigir(u, 'usuarios'); const b = await lerCorpo(req), rede = u.papel === 'kinfor' ? Number(b.rede) : u.rede_id;
      const perms = (Array.isArray(b.permissoes) ? b.permissoes : []).filter(x => PERMISSOES[x]);
      const lojas = (Array.isArray(b.lojas) ? b.lojas : []).map(Number).filter(id => db.prepare('SELECT 1 FROM lojas WHERE id = ? AND rede_id = ?').get(id, rede));
      const papel = b.papel === 'dono' ? 'dono' : 'usuario';
      if (papel === 'dono' && !todas(u)) throw new Erro('Só o dono da rede cria outro dono.', 403);
      if (!String(b.nome || '').trim() || !/^\S+@\S+\.\S+$/.test(String(b.email || ''))) throw new Erro('Informe nome e e-mail.');
      if (mm) {
        const alvo = db.prepare('SELECT * FROM usuarios WHERE id = ? AND rede_id = ?').get(Number(mm[1]), rede); if (!alvo) throw new Erro('Usuário não encontrado.', 404);
        if (alvo.papel === 'dono' && !todas(u)) throw new Erro('Só o dono altera outro dono.', 403);
        db.prepare('UPDATE usuarios SET nome = ?, email = ?, papel = ?, permissoes = ?, lojas = ?, ativo = ? WHERE id = ?').run(String(b.nome).slice(0, 80), String(b.email).trim(), papel, JSON.stringify(perms), JSON.stringify(lojas), b.ativo === false ? 0 : 1, alvo.id);
        if (b.ativo === false) db.prepare('DELETE FROM sessoes WHERE usuario_id = ?').run(alvo.id);
        let senha = null; if (b.novaSenha) { senha = seg.senhaProvisoria(); db.prepare('UPDATE usuarios SET senha = ? WHERE id = ?').run(seg.gerarHash(senha), alvo.id); db.prepare('DELETE FROM sessoes WHERE usuario_id = ?').run(alvo.id); }
        auditar(u, 'alterou usuário', b.email);
        return enviar(res, 200, { ok: true, senha });
      }
      if (db.prepare('SELECT 1 FROM usuarios WHERE email = ?').get(String(b.email).trim())) throw new Erro('Já existe um usuário com este e-mail.');
      const senha = seg.senhaProvisoria();
      db.prepare('INSERT INTO usuarios (rede_id, nome, email, senha, papel, permissoes, lojas, criado) VALUES (?,?,?,?,?,?,?,?)').run(rede, String(b.nome).slice(0, 80), String(b.email).trim(), seg.gerarHash(senha), papel, JSON.stringify(perms), JSON.stringify(lojas), agoraIso());
      auditar(u, 'criou usuário', b.email);
      return enviar(res, 200, { ok: true, senha });
    }

    // ===== relatórios =====
    if (m === 'GET' && (mm = /^\/api\/rel\/(\w+)$/.exec(p))) {
      const nome = mm[1], f = filtroDe(u, q);
      const perm = { resumo: 'dashboard', porHora: 'dashboard', porLoja: 'dashboard', vendas: 'vendas', vendedores: 'vendedores', caixas: 'caixas', caixaPorOperador: 'caixas', clientes: 'clientes',
        clientesDoProduto: 'clientes', produtos: 'relatorios', formas: 'relatorios', recebiveis: 'relatorios', estoque: 'produtos', produtoNasLojas: 'produtos', notas: 'notas', conferencia: 'dashboard', auditoria: 'auditoria' }[nome];
      if (!perm) throw new Erro('Relatório não encontrado.', 404);
      exigir(u, perm);
      const o = Object.fromEntries(q);
      const args = { pagina: Number(q.get('pagina')) || 1, ...o, abaixoMinimo: q.get('abaixoMinimo') === '1' };
      const dados = nome === 'clientesDoProduto' ? rel.clientesDoProduto(f, q.get('produto')) : nome === 'produtoNasLojas' ? rel.produtoNasLojas(f, q.get('codigo')) : rel[nome](f, args);
      // Até quando os dados estão garantidos: último envio e conferência de cada loja do filtro.
      const lojas = f.lojas.length ? db.prepare(`SELECT * FROM lojas WHERE id IN (${f.lojas.map(() => '?').join(',')})`).all(...f.lojas).map(situacao) : [];
      return enviar(res, 200, { filtro: f, dados, lojas: lojas.map(l => ({ id: l.id, nome: l.apelido || l.nome, online: l.online, ultimoContato: l.ultimoContato, pendentes: l.pendentes, divergentes: l.conferencia.divergentes })) });
    }
    if (m === 'GET' && (mm = /^\/api\/vendas\/(\d+)\/([\w.-]+)$/.exec(p))) {
      exigir(u, 'vendas'); const l = lojaDaRede(u, mm[1]), v = rel.venda(l.id, mm[2]);
      if (!v) throw new Erro('Venda não encontrada.', 404);
      return enviar(res, 200, { ...v, loja: { ...(v.loja || {}), ...identidadeDe(l) } });
    }
    if (m === 'GET' && (mm = /^\/api\/notas\/(\d+)\/([\w.-]+)\/xml$/.exec(p))) {
      exigir(u, 'notas'); const l = lojaDaRede(u, mm[1]), n = sinc.registro(l.id, 'notasFiscais', mm[2]);
      if (!n?.xml) throw new Erro('XML não disponível para esta nota.', 404);
      res.writeHead(200, { 'Content-Type': 'application/xml; charset=utf-8', 'Content-Disposition': `attachment; filename="${(n.chave || n.id)}.xml"`, 'Cache-Control': 'no-store' });
      return res.end(n.xml);
    }
    if (m === 'GET' && (mm = /^\/api\/notas\/(\d+)\/([\w.-]+)$/.exec(p))) {
      exigir(u, 'notas'); const l = lojaDaRede(u, mm[1]), n = sinc.registro(l.id, 'notasFiscais', mm[2]);
      if (!n) throw new Erro('Nota não encontrada.', 404);
      const venda = n.vendaId ? sinc.registro(l.id, 'vendas', n.vendaId) : null;
      return enviar(res, 200, { nota: { ...n, xml: undefined, ini: undefined, retorno: undefined, temXml: !!n.xml, qr: qrDoXml(n.xml) }, venda, loja: { ...situacao(l), ...identidadeDe(l) } });
    }

    // ===== preços e promoções =====
    if (m === 'POST' && p === '/api/precos/previa') { exigir(u, 'precos'); return enviar(res, 200, calcularPrecos(u, await lerCorpo(req))); }
    if (m === 'POST' && p === '/api/precos/aplicar') {
      exigir(u, 'precos'); const b = await lerCorpo(req), c = calcularPrecos(u, b), lt = lote();
      const por = new Map(); for (const x of c.lista) { if (!por.has(x.loja_id)) por.set(x.loja_id, []); por.get(x.loja_id).push(x); }
      for (const [lojaId, l] of por) sinc.comando(lojaId, 'salvar', { tabela: 'produtos', regs: l.map(x => ({ id: x.id, [c.campo]: x.depois })), antes: l.map(x => ({ id: x.id, [c.campo]: x.antes })) }, { lote: lt, descricao: `Reajuste de ${l.length} preço(s)`, por: u.email });
      auditar(u, 'reajuste de preços', `${c.lista.length} produto(s), lote ${lt}`);
      return enviar(res, 200, { ok: true, lote: lt, produtos: c.lista.length, lojas: por.size });
    }
    if (m === 'POST' && (mm = /^\/api\/lotes\/(\w+)\/desfazer$/.exec(p))) {
      exigir(u, 'precos'); const pod = lojasDo(u, null);
      const l = db.prepare("SELECT * FROM comandos WHERE lote = ? AND tipo = 'salvar'").all(mm[1]).filter(c => pod.includes(c.loja_id) || u.papel === 'kinfor');
      if (!l.length) throw new Erro('Lote não encontrado.', 404);
      const lt = lote();
      for (const c of l) { const d = JSON.parse(c.dados); if (d.antes) sinc.comando(c.loja_id, 'salvar', { tabela: d.tabela, regs: d.antes }, { lote: lt, descricao: 'Desfazer ' + c.descricao, por: u.email }); }
      auditar(u, 'desfez lote', mm[1]);
      return enviar(res, 200, { ok: true, lote: lt });
    }
    if (m === 'GET' && p === '/api/promocoes') {
      exigir(u, 'precos'); const rede = u.papel === 'kinfor' ? Number(q.get('rede')) : u.rede_id, hoje = CALC.diaLocal(agoraIso());
      return enviar(res, 200, { promocoes: db.prepare('SELECT * FROM promocoes WHERE rede_id = ? ORDER BY inicio DESC LIMIT 200').all(rede).map(x => ({ ...x, lojas: JSON.parse(x.lojas), itens: JSON.parse(x.itens), situacao: x.status === 'cancelada' ? 'cancelada' : hoje < x.inicio ? 'agendada' : hoje > x.fim ? 'encerrada' : 'em vigor' })) });
    }
    if (m === 'POST' && p === '/api/promocoes') {
      // A promoção usa o preço de oferta com data de início e fim que o caixa já respeita sozinho, mesmo sem internet.
      exigir(u, 'precos'); const b = await lerCorpo(req), rede = u.papel === 'kinfor' ? Number(b.rede) : u.rede_id;
      const dia = s => /^\d{4}-\d\d-\d\d$/.test(s || '') ? s : null, ini = dia(b.inicio), fim = dia(b.fim);
      if (!String(b.nome || '').trim() || !ini || !fim || ini > fim) throw new Erro('Informe nome, início e fim (o fim não pode ser antes do início).');
      const lojas = (b.lojas || []).map(Number).filter(id => lojasDo(u, rede).includes(id)); if (!lojas.length) throw new Erro('Escolha as lojas.');
      const itens = (b.itens || []).filter(i => i.codigo && (Number(i.preco) > 0 || Number(i.percentual) > 0)).slice(0, 5000);
      if (!itens.length) throw new Erro('Informe os produtos com o preço de oferta ou o percentual de desconto.');
      const id = Number(db.prepare('INSERT INTO promocoes (rede_id, nome, inicio, fim, lojas, itens, criada, por) VALUES (?,?,?,?,?,?,?,?)').run(rede, String(b.nome).slice(0, 80), ini, fim, JSON.stringify(lojas), JSON.stringify(itens), agoraIso(), u.email).lastInsertRowid);
      let n = 0;
      for (const lojaId of lojas) {
        const ps = new Map(sinc.registros(lojaId, 'produtos').map(x => [String(x.codigo), x])), regs = [];
        for (const i of itens) { const pr = ps.get(String(i.codigo)); if (!pr) continue; const oferta = Number(i.preco) > 0 ? Math.round(Number(i.preco) * 100) : Math.round((pr.precoVarejo || 0) * (1 - Number(i.percentual) / 100)); if (oferta > 0) regs.push({ id: pr.id, precoOferta: oferta, ofertaIni: ini, ofertaFim: fim }); }
        if (regs.length) { sinc.comando(lojaId, 'salvar', { tabela: 'produtos', regs }, { lote: 'promo' + id, descricao: `Promoção "${b.nome}" (${regs.length} produto(s))`, por: u.email }); n += regs.length; }
      }
      auditar(u, 'criou promoção', b.nome);
      return enviar(res, 200, { ok: true, id, produtos: n });
    }
    if (m === 'POST' && (mm = /^\/api\/promocoes\/(\d+)\/cancelar$/.exec(p))) {
      exigir(u, 'precos'); const pr = db.prepare('SELECT * FROM promocoes WHERE id = ?').get(Number(mm[1]));
      if (!pr || (u.papel !== 'kinfor' && pr.rede_id !== u.rede_id)) throw new Erro('Promoção não encontrada.', 404);
      for (const lojaId of JSON.parse(pr.lojas)) {
        const ps = new Map(sinc.registros(lojaId, 'produtos').map(x => [String(x.codigo), x]));
        const regs = JSON.parse(pr.itens).map(i => ps.get(String(i.codigo))).filter(x => x && x.ofertaIni === pr.inicio && x.ofertaFim === pr.fim).map(x => ({ id: x.id, precoOferta: 0, ofertaIni: '', ofertaFim: '' }));
        if (regs.length) sinc.comando(lojaId, 'salvar', { tabela: 'produtos', regs }, { lote: 'promo' + pr.id, descricao: `Fim da promoção "${pr.nome}"`, por: u.email });
      }
      db.prepare("UPDATE promocoes SET status = 'cancelada' WHERE id = ?").run(pr.id);
      auditar(u, 'cancelou promoção', pr.nome);
      return enviar(res, 200, { ok: true });
    }

    // ===== cadastro de produtos (matriz → lojas) =====
    if (m === 'POST' && p === '/api/produtos/enviar') {
      exigir(u, 'cadastro'); const b = await lerCorpo(req), origem = lojaDaRede(u, b.origem);
      const destinos = (b.lojas || []).map(Number).filter(id => id !== origem.id && lojasDo(u, origem.rede_id).includes(id));
      if (!destinos.length) throw new Erro('Escolha as lojas que vão receber.');
      const cods = new Set((b.codigos || []).map(String)), ps = sinc.registros(origem.id, 'produtos').filter(x => cods.has(String(x.codigo)));
      if (!ps.length) throw new Erro('Nenhum produto com esses códigos na loja de origem.');
      const cats = new Map(sinc.registros(origem.id, 'categorias').map(c => [c.id, c]));
      const campos = b.campos === 'precos' ? ['codigo', 'precoVarejo', 'precoAtacado', 'qtdAtacado', 'preco3', 'qtd3', 'custo'] : null;
      const lt = lote();
      for (const d of destinos) {
        const catsDest = new Map(sinc.registros(d, 'categorias').map(c => [String(c.nome).toLowerCase(), c.id]));
        const novasCats = [];
        const regs = ps.map(x => {
          const { estoque, ...r } = x; let reg = campos ? Object.fromEntries(campos.filter(k => k in r).map(k => [k, r[k]])) : r;
          if (!campos && r.categoriaId && cats.has(r.categoriaId)) { const nome = String(cats.get(r.categoriaId).nome).toLowerCase(); if (catsDest.has(nome)) reg = { ...reg, categoriaId: catsDest.get(nome) }; else if (!novasCats.some(c => c.id === r.categoriaId)) novasCats.push(cats.get(r.categoriaId)); }
          return { ...reg, id: campos ? undefined : r.id };
        });
        if (novasCats.length) sinc.comando(d, 'salvar', { tabela: 'categorias', regs: novasCats }, { lote: lt, descricao: `${novasCats.length} categoria(s) da ${origem.apelido || origem.nome}`, por: u.email });
        // Com "só preços", o id é achado pelo código na loja de destino.
        const regsOk = campos ? regs.map(r => { const alvo = sinc.registros(d, 'produtos').find(x => String(x.codigo) === String(r.codigo)); return alvo ? { ...r, id: alvo.id } : null; }).filter(Boolean) : regs;
        if (regsOk.length) sinc.comando(d, 'salvar', { tabela: 'produtos', regs: regsOk }, { lote: lt, descricao: `${regsOk.length} produto(s) da ${origem.apelido || origem.nome}`, por: u.email });
      }
      auditar(u, 'enviou produtos', `${ps.length} produto(s) para ${destinos.length} loja(s)`);
      return enviar(res, 200, { ok: true, lote: lt, produtos: ps.length, lojas: destinos.length });
    }

    // ===== transferências de estoque =====
    if (m === 'GET' && p === '/api/transferencias') {
      exigir(u, 'transferencias'); const pod = lojasDo(u, q.get('rede'));
      const l = pod.length ? db.prepare(`SELECT * FROM transferencias WHERE origem_id IN (${pod.map(() => '?').join(',')}) OR destino_id IN (${pod.map(() => '?').join(',')}) ORDER BY id DESC LIMIT 300`).all(...pod, ...pod) : [];
      const nomes = Object.fromEntries(db.prepare('SELECT id, nome, apelido FROM lojas').all().map(x => [x.id, x.apelido || x.nome]));
      return enviar(res, 200, { transferencias: l.map(t => ({ ...t, itens: JSON.parse(t.itens), divergencias: t.divergencias ? JSON.parse(t.divergencias) : [], origem: nomes[t.origem_id], destino: nomes[t.destino_id] })) });
    }
    if (m === 'POST' && p === '/api/transferencias') {
      exigir(u, 'transferencias'); const b = await lerCorpo(req), o = lojaDaRede(u, b.origem), d = lojaDaRede(u, b.destino);
      if (o.id === d.id) throw new Erro('A origem e o destino precisam ser lojas diferentes.');
      const ps = new Map(sinc.registros(o.id, 'produtos').map(x => [String(x.codigo), x])), psD = new Map(sinc.registros(d.id, 'produtos').map(x => [String(x.codigo), x]));
      const itens = (b.itens || []).map(i => ({ codigo: String(i.codigo), qtd: Number(i.qtd) })).filter(i => i.qtd > 0);
      if (!itens.length) throw new Erro('Informe os produtos e as quantidades.');
      for (const i of itens) {
        const pr = ps.get(i.codigo); if (!pr) throw new Erro(`O produto ${i.codigo} não existe na ${o.apelido || o.nome}.`);
        if (!psD.has(i.codigo)) throw new Erro(`O produto ${i.codigo} não existe na ${d.apelido || d.nome}. Envie o cadastro antes.`);
        i.descricao = pr.descricao; i.custo = pr.custo || 0;
        if (!b.permitirNegativo && (Number(pr.estoque) || 0) < i.qtd) throw new Erro(`Saldo insuficiente de ${pr.descricao} na origem (${pr.estoque || 0}).`);
      }
      const numero = (db.prepare('SELECT MAX(numero) n FROM transferencias WHERE rede_id = ?').get(o.rede_id).n || 0) + 1;
      const id = Number(db.prepare('INSERT INTO transferencias (rede_id, numero, origem_id, destino_id, itens, obs, criada, por) VALUES (?,?,?,?,?,?,?,?)').run(o.rede_id, numero, o.id, d.id, JSON.stringify(itens), String(b.obs || '').slice(0, 300), agoraIso(), u.email).lastInsertRowid);
      // Saída na origem já; a entrada no destino só quando o destino confirmar o recebimento (a mercadoria fica "em trânsito").
      sinc.comando(o.id, 'estoque', { movimentos: itens.map(i => ({ codigo: i.codigo, qtd: -i.qtd, tipo: 'transferencia', motivo: `Transferência ${numero} para ${d.apelido || d.nome}`, documento: 'TR' + numero, usuario: u.nome })) }, { lote: 'tr' + id, descricao: `Saída da transferência ${numero}`, por: u.email });
      auditar(u, 'transferência', `${numero}: ${o.nome} → ${d.nome}`);
      return enviar(res, 200, { ok: true, id, numero });
    }
    if (m === 'POST' && (mm = /^\/api\/transferencias\/(\d+)\/(receber|cancelar)$/.exec(p))) {
      exigir(u, 'transferencias'); const t = db.prepare('SELECT * FROM transferencias WHERE id = ?').get(Number(mm[1]));
      if (!t || t.status !== 'enviada') throw new Erro('Transferência não encontrada ou já finalizada.');
      const b = await lerCorpo(req), itens = JSON.parse(t.itens);
      if (mm[2] === 'cancelar') {
        lojaDaRede(u, t.origem_id);
        sinc.comando(t.origem_id, 'estoque', { movimentos: itens.map(i => ({ codigo: i.codigo, qtd: i.qtd, tipo: 'transferencia', motivo: `Cancelamento da transferência ${t.numero}`, documento: 'TR' + t.numero, usuario: u.nome })) }, { lote: 'tr' + t.id, descricao: `Estorno da transferência ${t.numero}`, por: u.email });
        db.prepare("UPDATE transferencias SET status = 'cancelada' WHERE id = ?").run(t.id);
        return enviar(res, 200, { ok: true });
      }
      lojaDaRede(u, t.destino_id);
      // Conferência na chegada: quantidade recebida de cada item (diferença fica registrada).
      const rec = new Map((b.itens || []).map(i => [String(i.codigo), Number(i.qtd)])), div = [];
      const movs = itens.map(i => { const qr = rec.has(i.codigo) && Number.isFinite(rec.get(i.codigo)) ? rec.get(i.codigo) : i.qtd; if (qr !== i.qtd) div.push({ codigo: i.codigo, descricao: i.descricao, enviado: i.qtd, recebido: qr }); return { codigo: i.codigo, qtd: qr, tipo: 'transferencia', motivo: `Transferência ${t.numero} recebida`, documento: 'TR' + t.numero, usuario: u.nome }; }).filter(x => x.qtd > 0);
      if (movs.length) sinc.comando(t.destino_id, 'estoque', { movimentos: movs }, { lote: 'tr' + t.id, descricao: `Entrada da transferência ${t.numero}`, por: u.email });
      db.prepare("UPDATE transferencias SET status = ?, recebida = ?, recebida_por = ?, divergencias = ? WHERE id = ?").run(div.length ? 'recebida com diferença' : 'recebida', agoraIso(), u.email, JSON.stringify(div), t.id);
      auditar(u, 'recebeu transferência', String(t.numero));
      return enviar(res, 200, { ok: true, divergencias: div });
    }

    // ===== pré-venda (vai para o caixa da loja) =====
    if (m === 'POST' && p === '/api/prevendas') {
      exigir(u, 'prevendas'); const b = await lerCorpo(req), l = lojaDaRede(u, b.loja);
      const ps = new Map(sinc.registros(l.id, 'produtos').map(x => [String(x.codigo), x]));
      const itens = (b.itens || []).map(i => { const pr = ps.get(String(i.codigo)); if (!pr) throw new Erro(`Produto ${i.codigo} não existe nesta loja.`); return { codigo: pr.codigo, qtd: Number(i.qtd) || 1, preco: Math.round(Number(i.preco ?? (pr.precoVarejo / 100)) * 100), desconto: Math.round((Number(i.desconto) || 0) * 100), obs: String(i.obs || '').slice(0, 100) }; });
      if (!itens.length) throw new Erro('Adicione os produtos.');
      const vend = b.vendedorId ? sinc.registro(l.id, 'funcionarios', b.vendedorId) : null;
      const id = sinc.comando(l.id, 'prevenda', { itens, cliente: { nome: String(b.cliente?.nome || '').slice(0, 80), doc: String(b.cliente?.doc || '').replace(/\D/g, '') }, vendedor: vend ? { id: vend.id, nome: vend.nome } : null, obs: String(b.obs || '').slice(0, 200), usuario: u.nome }, { descricao: 'Pré-venda', por: u.email });
      return enviar(res, 200, { ok: true, id, total: itens.reduce((s, i) => s + Math.round(i.qtd * i.preco) - i.desconto, 0) });
    }
    if (m === 'GET' && (mm = /^\/api\/lojas\/(\d+)\/(funcionarios|clientes|produtos)$/.exec(p))) {
      const l = lojaDaRede(u, mm[1]), b = String(q.get('busca') || '').toLowerCase();
      if (mm[2] === 'funcionarios') return enviar(res, 200, { lista: sinc.registros(l.id, 'funcionarios').filter(f => f.ativo !== false).map(f => ({ id: f.id, nome: f.nome })) });
      if (mm[2] === 'clientes') return enviar(res, 200, { lista: sinc.registros(l.id, 'pessoas').filter(c => !b || `${c.nome} ${c.documento || c.cpf || ''}`.toLowerCase().includes(b)).slice(0, 30).map(c => ({ id: c.id, nome: c.nome, doc: c.documento || c.cpf || c.cnpj || '', telefone: c.telefone || c.celular || '' })) });
      return enviar(res, 200, { lista: sinc.registros(l.id, 'produtos').filter(x => x.ativo !== false && (!b || `${x.codigo} ${x.barras || ''} ${x.descricao}`.toLowerCase().includes(b))).slice(0, 40)
        .map(x => ({ codigo: x.codigo, descricao: x.descricao, estoque: Number(x.estoque) || 0, precoVarejo: x.precoVarejo || 0, precoAtacado: x.precoAtacado || 0, preco3: x.preco3 || 0, oferta: CALC && x.precoOferta > 0 && (!x.ofertaIni || x.ofertaIni <= CALC.diaLocal(agoraIso())) && (!x.ofertaFim || x.ofertaFim >= CALC.diaLocal(agoraIso())) ? x.precoOferta : 0 })) });
    }

    // ===== fiscal: MDF-e, NFS-e, documentos e pedidos de emissão (a nota sai pelo certificado e o ACBr da loja) =====
    if (m === 'GET' && p === '/api/fiscal/docs') {
      exigir(u, 'notas'); const f = filtroDe(u, q), tab = { mdfe: 'mdfe', nfse: 'nfse', solicitacoes: 'solicitacoesFiscais', fornecedores: 'distribuicaoNfe' }[q.get('tipo')];
      if (!tab) throw new Erro('Tipo de documento inválido.');
      const nomes = Object.fromEntries(db.prepare('SELECT id, nome, apelido, fuso FROM lojas').all().map(x => [x.id, x]));
      const l = [];
      for (const id of f.lojas) for (const x of sinc.registros(id, tab)) {
        const quando = x.emitidoEm || x.emissao || x.pedidoEm || x.criadoEm || ''; const dia = /^\d{4}-\d\d-\d\d$/.test(quando) ? quando : CALC.diaLocal(quando, nomes[id]?.fuso);
        if (tab === 'distribuicaoNfe') x.entrada = sinc.registros(id, 'notasEntrada').some(n => n.chave === x.chave);
        if (tab !== 'solicitacoesFiscais' && (dia < f.de || dia > f.ate)) continue;
        const { ini, retorno, xml, ...resto } = x; l.push({ ...resto, loja_id: id, loja: nomes[id]?.apelido || nomes[id]?.nome, quando });
      }
      return enviar(res, 200, { lista: l.sort((a, b) => String(b.quando).localeCompare(String(a.quando))).slice(0, 1000) });
    }
    if (m === 'GET' && (mm = /^\/api\/fiscal\/(\d+)\/(notasFiscais|mdfe|nfse)\/([\w.-]+)$/.exec(p))) {
      exigir(u, 'notas'); const l = lojaDaRede(u, mm[1]), x = sinc.registro(l.id, mm[2], mm[3]); if (!x) throw new Erro('Documento não encontrado.', 404);
      const { retorno, ...doc } = x; return enviar(res, 200, { doc: { ...doc, xml: mm[2] === 'notasFiscais' ? (/<qrCode>[\s\S]*?<\/qrCode>/.exec(x.xml || '') || [''])[0] : undefined }, loja: { ...situacao(l), ...identidadeDe(l) } });
    }
    // Dados da loja para montar o pedido de NF-e ou MDF-e.
    if (m === 'GET' && (mm = /^\/api\/lojas\/(\d+)\/(vendasSemNota|prevendasAbertas|veiculos|motoristas|nfeSemMdfe)$/.exec(p))) {
      exigir(u, 'emitirFiscal'); const l = lojaDaRede(u, mm[1]);
      if (mm[2] === 'vendasSemNota') { const comNota = new Set(sinc.registros(l.id, 'notasFiscais').filter(n => ['autorizada', 'pendente', 'contingencia'].includes(n.status)).map(n => n.vendaId).filter(Boolean));
        return enviar(res, 200, { lista: db.prepare("SELECT id, numero, data, total, cliente_nome, cliente_doc FROM vendas WHERE loja_id = ? AND status = 'concluida' ORDER BY data DESC LIMIT 300").all(l.id).filter(v => !comNota.has(v.id)) }); }
      if (mm[2] === 'prevendasAbertas') return enviar(res, 200, { lista: sinc.registros(l.id, 'vendasSalvas').map(x => ({ id: x.id, data: x.data, total: x.total, cliente: x.venda?.cliente?.nome || '', operador: x.operador || '' })) });
      if (mm[2] === 'veiculos') return enviar(res, 200, { lista: sinc.registros(l.id, 'mdfeVeiculos').map(v => ({ id: v.id, placa: v.placa, tipo: v.tipo, tpRod: v.tpRod || '', terceiro: !!v.terceiro })) });
      if (mm[2] === 'motoristas') return enviar(res, 200, { lista: sinc.registros(l.id, 'funcionarios').filter(f => f.ativo !== false && String(f.cpf || '').replace(/\D/g, '').length === 11).map(f => ({ id: f.id, nome: f.nome })) });
      const usadas = new Set(sinc.registros(l.id, 'mdfe').filter(x => !['cancelado', 'rejeitado'].includes(x.status)).flatMap(x => x.notaIds || []));
      return enviar(res, 200, { lista: sinc.registros(l.id, 'notasFiscais').filter(n => n.modelo === 55 && n.status === 'autorizada' && !usadas.has(n.id)).map(n => ({ id: n.id, numero: n.numero, destinatario: n.destinatario, total: n.total, uf: n.dest?.uf || '', cidade: n.dest?.cidade || '', emissao: n.emissao })).sort((a, b) => b.emissao.localeCompare(a.emissao)).slice(0, 60) });
    }
    if (m === 'POST' && p === '/api/fiscal/solicitar') {
      exigir(u, 'emitirFiscal'); const b = await lerCorpo(req), l = lojaDaRede(u, b.loja);
      if (!['nfe', 'mdfe'].includes(b.tipo)) throw new Erro('Tipo de documento inválido.');
      const d = b.dados || {};
      if (b.tipo === 'nfe' && !d.origem?.id && !(d.itens || []).length) throw new Erro('Importe uma venda ou pré-venda, ou informe os itens.');
      if (b.tipo === 'nfe' && !d.origem?.id && !d.clienteId && !d.dest?.documento) throw new Erro('Informe o destinatário (cliente cadastrado na loja).');
      if (b.tipo === 'mdfe' && (!(d.notaIds || []).length || !d.tracaoId || !(d.condutores || []).length)) throw new Erro('Escolha as NF-e, o veículo de tração e o motorista.');
      const id = 'sf-' + crypto.randomBytes(6).toString('hex'), reg = { id, tipo: b.tipo, dados: d, status: 'pendente', pedidoEm: agoraIso(), por: u.nome, porEmail: u.email };
      sinc.comando(l.id, 'salvar', { tabela: 'solicitacoesFiscais', regs: [reg] }, { descricao: `Pedido de ${b.tipo === 'nfe' ? 'NF-e' : 'MDF-e'} (a loja emite)`, por: u.email });
      auditar(u, 'pedido de ' + b.tipo, l.nome);
      return enviar(res, 200, { ok: true, id });
    }

    // ===== envios para as lojas (situação dos comandos) =====
    if (m === 'GET' && p === '/api/comandos') {
      const pod = lojasDo(u, q.get('rede')); if (!pod.length) return enviar(res, 200, { comandos: [] });
      const nomes = Object.fromEntries(db.prepare('SELECT id, nome, apelido FROM lojas').all().map(x => [x.id, x.apelido || x.nome]));
      return enviar(res, 200, { comandos: db.prepare(`SELECT id, loja_id, tipo, lote, descricao, status, criado, por, entregue, resultado FROM comandos WHERE loja_id IN (${pod.map(() => '?').join(',')}) ORDER BY id DESC LIMIT 300`).all(...pod).map(c => ({ ...c, loja: nomes[c.loja_id] })) });
    }
    throw new Erro('Rota não encontrada.', 404);
  }

  // QR Code da NFC-e: o endereço vem do próprio XML autorizado.
  function qrDoXml(xml) { const m = /<qrCode>\s*(?:<!\[CDATA\[)?([^<\]]+)/.exec(String(xml || '')); return m ? m[1].trim() : ''; }

  function estatico(req, res, p) {
    let arq = p === '/' || p === '/painel' ? '/index.html' : p;
    if (arq === '/entrar') arq = '/entrar.html';
    // As regras de cálculo da 2kStore (as mesmas da loja) também servem às telas: valor por extenso, dia no fuso da loja.
    if (arq === '/documentos.js') { res.writeHead(200, { 'Content-Type': TIPOS['.js'], 'Cache-Control': 'public, max-age=300' }); return fs.createReadStream(path.join(__dirname, '..', '..', 'js', 'documentos.js')).pipe(res); }
    if (arq === '/temas.js') { res.writeHead(200, { 'Content-Type': TIPOS['.js'], 'Cache-Control': 'public, max-age=300' }); return fs.createReadStream(path.join(__dirname, '..', '..', 'js', 'temas.js')).pipe(res); }
    if (arq === '/qrcode.js') { res.writeHead(200, { 'Content-Type': TIPOS['.js'], 'Cache-Control': 'public, max-age=300' }); return fs.createReadStream(path.join(__dirname, '..', '..', 'js', 'qrcode.js')).pipe(res); }
    if (arq === '/calculos.js') { res.writeHead(200, { 'Content-Type': TIPOS['.js'], 'Cache-Control': 'public, max-age=300' }); return fs.createReadStream(path.join(__dirname, '..', '..', 'js', 'calculos.js')).pipe(res); }
    const f = path.normalize(path.join(WEB, arq));
    if (!f.startsWith(WEB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Não encontrado'); }
    res.writeHead(200, { 'Content-Type': TIPOS[path.extname(f)] || 'application/octet-stream', 'Cache-Control': arq.endsWith('.html') ? 'no-cache' : 'public, max-age=300' });
    fs.createReadStream(f).pipe(res);
  }
  const CABECALHOS = { 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin',
    'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'" };
  return async function app(req, res) {
    for (const [k, v] of Object.entries(CABECALHOS)) res.setHeader(k, v);
    if (opcoes.https) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
    const url = new URL(req.url, 'http://x');
    if (!url.pathname.startsWith('/api/')) return estatico(req, res, url.pathname);
    try { await rotear(req, res, url); }
    catch (e) {
      const st = e.status || 500;
      let codigo = '';
      if (st === 500) { console.error(new Date().toISOString(), req.method, url.pathname, e.stack || e.message); codigo = 'E' + registrarErro(req.method + ' ' + url.pathname, e.message, e.stack || ''); }
      // Engano de uso (dado faltando, permissão) explica como corrigir; falha do sistema leva o código para o suporte.
      if (!res.headersSent) enviar(res, st, st === 500 ? { ok: false, tipo: 'sistema', codigo, erro: 'Algo deu errado do nosso lado. O erro ' + codigo + ' já ficou registrado para a K\'INFOR corrigir.' } : { ok: false, tipo: st === 401 || st === 403 ? 'acesso' : 'uso', erro: e.message });
    }
  };
}

// Primeiro acesso: cria o usuário da K'INFOR (e-mail e senha nas variáveis ADMIN_EMAIL e ADMIN_SENHA).
function garantirAdmin(db, email, senha) {
  if (!email || db.prepare("SELECT 1 FROM usuarios WHERE papel = 'kinfor'").get()) return false;
  db.prepare("INSERT INTO usuarios (rede_id, nome, email, senha, papel, criado) VALUES (NULL, 'K''INFOR', ?, ?, 'kinfor', ?)").run(email, seg.gerarHash(senha), new Date().toISOString());
  return true;
}

// Backup do banco (cópia consistente com VACUUM INTO) às 3h, guardando 14 dias.
function agendarBackup(db, pasta) {
  fs.mkdirSync(pasta, { recursive: true });
  let feito = '';
  setInterval(() => {
    const agora = CALC.local(new Date().toISOString()), dia = agora.slice(0, 10);
    if (agora.slice(11, 13) !== '03' || feito === dia) return;
    feito = dia;
    try {
      const arq = path.join(pasta, `cloud-${dia}.db`); if (fs.existsSync(arq)) fs.unlinkSync(arq);
      db.exec(`VACUUM INTO '${arq.replace(/'/g, "''")}'`);
      for (const f of fs.readdirSync(pasta).filter(f => /^cloud-\d{4}-\d\d-\d\d\.db$/.test(f)).sort().slice(0, -14)) fs.unlinkSync(path.join(pasta, f));
      console.log('backup', arq);
    } catch (e) { console.error('backup falhou', e.message); }
  }, 60000).unref();
}

if (require.main === module) {
  const arqBanco = process.env.BANCO || path.join(__dirname, '..', 'dados', 'cloud.db');
  const db = bd.abrir(arqBanco);
  agendarBackup(db, process.env.BACKUPS || path.join(path.dirname(arqBanco), 'backups'));
  if (garantirAdmin(db, process.env.ADMIN_EMAIL, process.env.ADMIN_SENHA || seg.senhaProvisoria())) console.log('Usuário K\'INFOR criado: ' + process.env.ADMIN_EMAIL);
  const porta = Number(process.env.PORTA) || 3700;
  http.createServer(criarApp(db, { https: process.env.HTTPS === '1', confiarProxy: process.env.PROXY === '1' })).listen(porta, process.env.ESCUTA || '127.0.0.1', () => console.log(`2Kcloud ${VERSAO} em http://${process.env.ESCUTA || '127.0.0.1'}:${porta}`));
}
module.exports = { criarApp, garantirAdmin, PERMISSOES, VERSAO };
