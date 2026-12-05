'use strict';
// KPixel · servidor da K'INFOR (zero dependências, Node 18+).
// 1) Assinatura de contrato por link: o cliente abre o link, lê, desenha a assinatura e aceita. Fica registrado data/hora, IP, aparelho e a impressão digital (SHA-256) do texto assinado.
// 2) Nuvem de backups: cada cliente envia seus backups (2 por dia) com um token próprio; na instalação lista e baixa o último.
// Rode na máquina da K'INFOR (ou em um servidor/VPS) e publique a porta por um endereço https (ex.: túnel Cloudflare, VPS com Caddy/Nginx). Sem https o link funciona, mas não é recomendado.
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const PORTA = Number(process.env.KPIXEL_PORTA || 3737 + 100), PASTA = process.env.KPIXEL_DADOS || path.join(__dirname, 'dados');
const BASE_PUBLICA = (process.env.KPIXEL_URL_PUBLICA || '').replace(/\/$/, '');
fs.mkdirSync(path.join(PASTA, 'contratos'), {recursive:true}); fs.mkdirSync(path.join(PASTA, 'nuvem'), {recursive:true});
const arqToken = path.join(PASTA, 'token-admin.txt');
if (!fs.existsSync(arqToken)) fs.writeFileSync(arqToken, crypto.randomBytes(24).toString('hex'), {mode:0o600});
const ADMIN = process.env.KPIXEL_TOKEN || fs.readFileSync(arqToken, 'utf8').trim();
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;'}[c]));
const sha = t => crypto.createHash('sha256').update(t).digest('hex');
const igual = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const lerJson = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const gravarJson = (f, o) => { const t = f + '.tmp'; fs.writeFileSync(t, JSON.stringify(o, null, 1)); fs.renameSync(t, f); };
const idOk = s => /^[A-Za-z0-9_-]{8,64}$/.test(s), arqOk = s => /^[A-Za-z0-9._-]{3,120}$/.test(s) && !s.includes('..');
const ipDe = req => (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').toString().split(',')[0].trim();
function corpo(req, max = 12e6) { return new Promise((ok, no) => { const p = []; let n = 0; req.on('data', c => { n += c.length; if (n > max) { no(new Error('Conteúdo grande demais.')); req.destroy(); } else p.push(c); }); req.on('end', () => ok(Buffer.concat(p))); req.on('error', no); }); }
function json(res, st, o) { res.writeHead(st, {'Content-Type':'application/json; charset=utf-8', 'Cache-Control':'no-store', 'Access-Control-Allow-Origin':'*', 'Access-Control-Allow-Headers':'Authorization, Content-Type', 'Access-Control-Allow-Methods':'GET, POST, PUT, OPTIONS'}); res.end(JSON.stringify(o)); }
function html(res, st, t) { res.writeHead(st, {'Content-Type':'text/html; charset=utf-8', 'Cache-Control':'no-store', 'X-Content-Type-Options':'nosniff', 'Referrer-Policy':'no-referrer'}); res.end(t); }
const arqContrato = id => path.join(PASTA, 'contratos', id + '.json');
const adminOk = req => igual((req.headers.authorization || '').replace(/^Bearer\s+/i, ''), ADMIN);
const rodape = '<p class="rod">K’INFOR Sistemas · Tecnologia que impulsiona seu negócio! · www.kinfor.com.br · @kinforsistema · WhatsApp (85) 98765-3651</p>';
const CSS = `*{box-sizing:border-box}body{font-family:"Segoe UI",system-ui,Arial,sans-serif;background:#eef1fb;color:#14183a;margin:0}header{background:linear-gradient(90deg,#0a1f73,#1747d1);color:#fff;padding:14px 20px}header b{font-size:19px}main{max-width:860px;margin:14px auto;padding:0 12px}.cx{background:#fff;border-radius:14px;padding:18px;margin-bottom:14px;box-shadow:0 2px 8px #0b2a8f14}.doc{font:14px/1.6 "Times New Roman",serif;max-height:60vh;overflow:auto;border:1px solid #c5cbe8;border-radius:10px;padding:16px;background:#fff}label{display:block;font-weight:600;font-size:14px;margin:10px 0 3px}input[type=text],input[type=email]{width:100%;padding:11px;border:1px solid #c5cbe8;border-radius:8px;font-size:16px}canvas{border:2px dashed #8d98d8;border-radius:10px;background:#fff;width:100%;height:170px;touch-action:none}button{border:0;border-radius:10px;padding:12px 18px;font-weight:700;font-size:16px;background:#1747d1;color:#fff;cursor:pointer;margin:6px 6px 0 0}button.s{background:#e6ebff;color:#0b2a8f}button:disabled{opacity:.5}.erro{color:#b3261e;font-weight:600;min-height:22px}.ok{background:#e7f6ec;border:1px solid #8fd1a4;border-radius:10px;padding:12px}.rod{font-size:12px;color:#555;text-align:center;margin:16px 0}.aviso{background:#fff7e0;border:1px solid #f0d27a;border-radius:10px;padding:10px;font-size:13px}`;
function evidencias(c) { const a = c.assinatura; if (!a) return ''; return `<div style="page-break-before:always;font:13px/1.5 Arial"><h2>Registro da assinatura eletrônica</h2><p>Contrato <b>${esc(c.id)}</b> · ${esc(c.titulo || '')}</p><table border="1" cellpadding="6" style="border-collapse:collapse;width:100%"><tr><td>Contratante</td><td>${esc(a.nome)} · CPF/CNPJ ${esc(a.documento)}</td></tr><tr><td>Assinado em</td><td>${esc(new Date(a.em).toLocaleString('pt-BR', {timeZone:'America/Fortaleza'}))} (Fortaleza)</td></tr><tr><td>Endereço IP</td><td>${esc(a.ip)}</td></tr><tr><td>Aparelho</td><td>${esc(a.agente)}</td></tr><tr><td>Impressão digital do texto (SHA-256)</td><td style="word-break:break-all;font-family:monospace">${esc(c.hash)}</td></tr><tr><td>Contratada</td><td>${esc(c.contratada || 'K’INFOR')} · assinatura eletrônica ao emitir o link em ${esc(new Date(c.criadoEm).toLocaleString('pt-BR', {timeZone:'America/Fortaleza'}))}</td></tr></table><p>Assinatura desenhada:</p><img alt="assinatura" style="max-width:360px;border:1px solid #999" src="${esc(a.desenho)}"><p style="font-size:11px">Assinatura eletrônica simples, nos termos da Lei 14.063/2020 e do art. 10, §2º, da MP 2.200-2/2001. Se qualquer palavra do texto for alterada, a impressão digital deixa de conferir.</p></div>`; }
function paginaAssinar(c) {
 const ass = c.assinatura;
 return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Contrato K’INFOR</title><style>${CSS}</style></head><body><header><b>K’INFOR Sistemas</b> · Contrato para assinatura</header><main>
 <div class="cx"><p>Olá! Leia o contrato abaixo. Se estiver de acordo, preencha seus dados, desenhe sua assinatura e toque em <b>Assinar</b>. Leva menos de 2 minutos.</p><div class="doc" id="doc">${c.html}</div></div>
 ${ass ? `<div class="cx ok"><b>Contrato assinado</b> por ${esc(ass.nome)} em ${esc(new Date(ass.em).toLocaleString('pt-BR', {timeZone:'America/Fortaleza'}))}.<br>Código de verificação: <b>${esc(c.hash.slice(0, 16).toUpperCase())}</b><br><button onclick="location.href=location.pathname.replace(/\\/$/,'')+'/documento'">Ver / imprimir via assinada (PDF)</button></div>` :
 `<div class="cx"><label>Nome completo de quem assina<input type="text" id="nome" autocomplete="name"></label><label>CPF (ou CNPJ)<input type="text" id="doc2" inputmode="numeric"></label><label>E-mail (para receber a cópia)<input type="email" id="mail"></label><label>Desenhe sua assinatura abaixo</label><canvas id="cv"></canvas><button class="s" id="limpa" type="button">Limpar</button>
 <label style="font-weight:400;display:flex;gap:8px;align-items:flex-start;margin-top:14px"><input type="checkbox" id="ace" style="width:20px;height:20px;margin-top:2px"> Li e concordo com todos os termos do contrato acima e confirmo que tenho poderes para assiná-lo.</label><p class="erro" id="err"></p><button id="ok" type="button">Assinar contrato</button></div>`}${rodape}</main>
 <script>const c=document.getElementById('cv');if(c){const x=c.getContext('2d');let d=false,t=false;const aj=()=>{const r=c.getBoundingClientRect();c.width=r.width*2;c.height=r.height*2;x.scale(2,2);x.lineWidth=2.4;x.lineCap='round';x.strokeStyle='#0a1f73'};aj();const p=e=>{const r=c.getBoundingClientRect();return[e.clientX-r.left,e.clientY-r.top]};c.onpointerdown=e=>{d=true;c.setPointerCapture(e.pointerId);x.beginPath();x.moveTo(...p(e))};c.onpointermove=e=>{if(d){x.lineTo(...p(e));x.stroke();t=true}};c.onpointerup=()=>d=false;document.getElementById('limpa').onclick=()=>{x.clearRect(0,0,c.width,c.height);t=false};
 document.getElementById('ok').onclick=async()=>{const er=document.getElementById('err'),b=document.getElementById('ok'),v=i=>document.getElementById(i).value.trim();er.textContent='';const doc=v('doc2').replace(/\\D/g,'');if(v('nome').length<5){er.textContent='Digite seu nome completo.';return}if(doc.length!==11&&doc.length!==14){er.textContent='Digite o CPF (11 números) ou CNPJ (14 números).';return}if(!t){er.textContent='Desenhe sua assinatura no quadro.';return}if(!document.getElementById('ace').checked){er.textContent='Marque que leu e concorda com o contrato.';return}
 b.disabled=true;try{const r=await fetch(location.pathname.replace(/\\/$/,'')+'/assinar',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({nome:v('nome'),documento:doc,email:v('mail'),desenho:c.toDataURL('image/png')})});const j=await r.json();if(!r.ok)throw new Error(j.erro||'Não foi possível assinar.');location.reload()}catch(e){er.textContent=e.message+' Se persistir, chame a K’INFOR no WhatsApp (85) 98765-3651.';b.disabled=false}}}</script></body></html>`;
}
http.createServer(async (req, res) => {
 try {
  const u = new URL(req.url, 'http://x'), p = u.pathname.replace(/\/+$/, '') || '/', ip = ipDe(req);
  if (req.method === 'OPTIONS') { res.writeHead(204, {'Access-Control-Allow-Origin':'*', 'Access-Control-Allow-Headers':'Authorization, Content-Type', 'Access-Control-Allow-Methods':'GET, POST, PUT, OPTIONS', 'Access-Control-Max-Age':'600'}); return res.end(); }
  if (p === '/' ) return html(res, 200, `<!DOCTYPE html><meta charset="utf-8"><title>KPixel</title><body style="font-family:sans-serif;text-align:center;padding:40px"><h2>K’INFOR · KPixel</h2><p>Servidor de contratos e backups. Use o link que a K’INFOR enviou.</p><p>www.kinfor.com.br · (85) 98765-3651</p></body>`);
  if (p === '/api/ping') return json(res, 200, {ok:true, servico:'kpixel', versao:'1.0.0'});
  // ----- assinatura (público, por id aleatório) -----
  let m = p.match(/^\/a\/([A-Za-z0-9_-]+)(?:\/(assinar|documento))?$/);
  if (m) {
   if (!idOk(m[1])) return html(res, 404, 'Link inválido.');
   const c = lerJson(arqContrato(m[1])); if (!c) return html(res, 404, '<meta charset="utf-8">Contrato não encontrado. Peça um novo link à K’INFOR: (85) 98765-3651.');
   if (c.cancelado) return html(res, 410, '<meta charset="utf-8">Este link foi cancelado pela K’INFOR. Peça um novo: (85) 98765-3651.');
   if (!m[2]) { if (req.method !== 'GET') return json(res, 405, {erro:'Método não permitido.'}); if (!c.visto) { c.visto = {em:new Date().toISOString(), ip}; gravarJson(arqContrato(c.id), c); } return html(res, 200, paginaAssinar(c)); }
   if (m[2] === 'documento') { if (!c.assinatura) return html(res, 409, '<meta charset="utf-8">Ainda não assinado.'); return html(res, 200, `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Contrato ${esc(c.id)} assinado</title><style>.rod{font-size:11px;text-align:center;color:#444}</style></head><body><button onclick="print()" style="margin:8px">Imprimir / salvar em PDF</button>${c.html}${evidencias(c)}${rodape}</body></html>`); }
   if (req.method !== 'POST') return json(res, 405, {erro:'Método não permitido.'});
   if (c.assinatura) return json(res, 409, {erro:'Este contrato já foi assinado.'});
   if (c.expiraEm && Date.parse(c.expiraEm) < Date.now()) return json(res, 410, {erro:'O prazo para assinar este link terminou. Peça um novo à K’INFOR.'});
   const b = JSON.parse((await corpo(req, 2e6)).toString() || '{}'), doc = String(b.documento || '').replace(/\D/g, '');
   if (String(b.nome || '').trim().length < 5) return json(res, 400, {erro:'Informe o nome completo.'});
   if (![11, 14].includes(doc.length)) return json(res, 400, {erro:'CPF ou CNPJ inválido.'});
   if (!/^data:image\/png;base64,[A-Za-z0-9+/=]{200,}$/.test(String(b.desenho || '')) || b.desenho.length > 1.5e6) return json(res, 400, {erro:'Desenhe a assinatura.'});
   c.assinatura = {nome:String(b.nome).trim().slice(0, 120), documento:doc, email:String(b.email || '').slice(0, 120), desenho:b.desenho, em:new Date().toISOString(), ip, agente:String(req.headers['user-agent'] || '').slice(0, 200)};
   gravarJson(arqContrato(c.id), c); return json(res, 200, {ok:true, codigo:c.hash.slice(0, 16).toUpperCase()});
  }
  // ----- administração (token da K'INFOR) -----
  if (p.startsWith('/api/contratos')) {
   if (!adminOk(req)) return json(res, 401, {erro:'Token de administrador inválido.'});
   if (p === '/api/contratos' && req.method === 'POST') {
    const b = JSON.parse((await corpo(req)).toString() || '{}'); if (!b.html || String(b.html).length < 500) return json(res, 400, {erro:'Contrato vazio.'});
    const id = crypto.randomBytes(18).toString('base64url'), dias = Math.min(Math.max(Number(b.diasValidade) || 15, 1), 90);
    const c = {id, titulo:String(b.titulo || 'Contrato').slice(0, 160), clienteId:String(b.clienteId || ''), contratada:String(b.contratada || 'K’INFOR SISTEMA PDV E DELIVERY LTDA'), html:String(b.html), hash:sha(String(b.html)), criadoEm:new Date().toISOString(), expiraEm:new Date(Date.now() + dias * 864e5).toISOString()};
    gravarJson(arqContrato(id), c); const base = BASE_PUBLICA || (req.headers['x-forwarded-proto'] || 'http') + '://' + req.headers.host; return json(res, 200, {id, link:base + '/a/' + id, hash:c.hash, expiraEm:c.expiraEm});
   }
   m = p.match(/^\/api\/contratos\/([A-Za-z0-9_-]+)(?:\/(cancelar))?$/);
   if (m && idOk(m[1])) { const c = lerJson(arqContrato(m[1])); if (!c) return json(res, 404, {erro:'Contrato não encontrado.'});
    if (m[2] === 'cancelar' && req.method === 'POST') { if (c.assinatura) return json(res, 409, {erro:'Contrato já assinado não pode ser cancelado aqui.'}); c.cancelado = true; gravarJson(arqContrato(c.id), c); return json(res, 200, {ok:true}); }
    return json(res, 200, {id:c.id, titulo:c.titulo, criadoEm:c.criadoEm, expiraEm:c.expiraEm, visto:c.visto ?? null, cancelado:!!c.cancelado, assinado:!!c.assinatura, assinadoEm:c.assinatura?.em ?? null, assinante:c.assinatura ? {nome:c.assinatura.nome, documento:c.assinatura.documento, ip:c.assinatura.ip} : null, hash:c.hash}); }
   return json(res, 404, {erro:'Rota não encontrada.'});
  }
  // ----- nuvem de backups (token do cliente) -----
  m = p.match(/^\/nuvem\/([A-Za-z0-9_-]{3,40})(?:\/([^/]+))?$/);
  if (m) {
   const cli = m[1], pasta = path.join(PASTA, 'nuvem', cli), tok = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
   const arqTok = path.join(pasta, 'token.txt'), cadastrado = fs.existsSync(arqTok) ? fs.readFileSync(arqTok, 'utf8').trim() : null;
   if (m[2] === 'token' && req.method === 'PUT') { if (!adminOk(req)) return json(res, 401, {erro:'Somente a K’INFOR cadastra o token do cliente.'}); const b = JSON.parse((await corpo(req, 1e4)).toString() || '{}'); if (String(b.token || '').length < 16) return json(res, 400, {erro:'Token muito curto.'}); fs.mkdirSync(pasta, {recursive:true}); fs.writeFileSync(arqTok, b.token, {mode:0o600}); return json(res, 200, {ok:true}); }
   if (!cadastrado || !(igual(tok, cadastrado) || adminOk(req))) return json(res, 401, {erro:'Token do cliente inválido. Confira em Configurações › Backup.'});
   if (!m[2] && req.method === 'GET') { const l = fs.readdirSync(pasta).filter(f => f.endsWith('.json') && f !== 'token.txt').map(f => { const s = fs.statSync(path.join(pasta, f)); return {arquivo:f, tamanho:s.size, em:s.mtime.toISOString()}; }).sort((a, b) => b.em.localeCompare(a.em)); return json(res, 200, {lista:l}); }
   if (m[2] && !arqOk(m[2])) return json(res, 400, {erro:'Nome de arquivo inválido.'});
   if (m[2] && req.method === 'PUT') { const dados = await corpo(req, 40e6); try { JSON.parse(dados.toString()); } catch { return json(res, 400, {erro:'O backup não é um JSON válido.'}); } fs.writeFileSync(path.join(pasta, m[2]), dados);
    const todos = fs.readdirSync(pasta).filter(f => f.endsWith('.json')).map(f => [f, fs.statSync(path.join(pasta, f)).mtimeMs]).sort((a, b) => b[1] - a[1]); for (const [f] of todos.slice(Number(process.env.KPIXEL_MANTER || 120))) fs.unlinkSync(path.join(pasta, f)); return json(res, 200, {ok:true, tamanho:dados.length}); }
   if (m[2] && req.method === 'GET') { const f = path.join(pasta, m[2]); if (!fs.existsSync(f)) return json(res, 404, {erro:'Backup não encontrado.'}); res.writeHead(200, {'Content-Type':'application/json; charset=utf-8', 'Access-Control-Allow-Origin':'*'}); return res.end(fs.readFileSync(f)); }
   return json(res, 405, {erro:'Método não permitido.'});
  }
  json(res, 404, {erro:'Rota não encontrada.'});
 } catch (e) { console.error(new Date().toISOString(), e.stack); json(res, 500, {erro:'Erro interno: ' + e.message}); }
}).listen(PORTA, process.env.KPIXEL_HOST || '0.0.0.0', () => console.log(`KPixel servidor em http://localhost:${PORTA}\nToken de administrador (cole no painel KPixel): ${ADMIN}\nDados em ${PASTA}`));
