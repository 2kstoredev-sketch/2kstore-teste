import sys, os, json, subprocess
# Pizza por tamanho, happy hour e dias de venda (recursos opcionais de restaurante/bar).
#   python3 testes/t_cardapio.py            (opcional: RP_BACKUP=backup do RP Food para conferir os tamanhos nativos na migração)
RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
RP = os.environ.get('RP_BACKUP', '')
from playwright.sync_api import sync_playwright
falhas = []; erros = []
def confere(n, c, x=''):
    print(('OK   ' if c else 'FALHA'), n, x)
    if not c: falhas.append(n)

# 1) regras puras (as mesmas do 2K Service)
js = r"""
const R = require(process.argv[1]);
const p = {descricao:'PIZZA CALABRESA', precoVarejo:6590, tamanhos:{M:{nome:'Média', preco:4890}, G:{nome:'', preco:6590}},
 hh:{ativo:true, modo:'pct', pct:20, ini:'22:00', fim:'02:00', d5:true, pdv:true, mesa:true, comanda:false, delivery:false}, diasVenda:{d0:false, d1:true, d2:true, d3:true, d4:true, d5:true, d6:true}};
const sexta23 = new Date(2026, 10, 27, 23, 0), sab01 = new Date(2026, 10, 28, 1, 30), sab03 = new Date(2026, 10, 28, 3, 0), dom = new Date(2026, 10, 29, 12, 0), seg = new Date(2026, 10, 30, 12, 0);
const on = {tamanhos:true, happyHour:true};
console.log(JSON.stringify({
 tams:R.tamanhosDe(p, true).map(t => t.sigla + ':' + t.nome + ':' + t.preco), desligado:R.tamanhosDe(p, false).length,
 semTam:R.precoItem(p, {recursos:on, quando:seg}).erro,
 g:R.precoItem(p, {tamanho:'G', recursos:on, quando:seg}),
 hhSexta:R.precoItem(p, {tamanho:'G', recursos:on, quando:sexta23, canal:'mesa'}).preco,
 hhMadrugada:R.precoItem(p, {tamanho:'M', recursos:on, quando:sab01, canal:'pdv'}).preco,
 hhAcabou:R.precoItem(p, {tamanho:'M', recursos:on, quando:sab03, canal:'pdv'}).preco,
 hhComanda:R.precoItem(p, {tamanho:'G', recursos:on, quando:sexta23, canal:'comanda'}).preco,
 domingo:R.precoItem(p, {tamanho:'G', recursos:on, quando:dom}).erro,
 domingoDesligado:R.precoItem(p, {tamanho:'G', recursos:{tamanhos:true}, quando:dom}).preco,
 fixo:R.aplicarHH({hh:{ativo:true, modo:'preco', preco:900, ini:'00:00', fim:'00:00', d1:true}}, 1200, 'pdv', seg, true),
 fixoNaoEncarece:R.aplicarHH({hh:{ativo:true, modo:'preco', preco:1500, ini:'00:00', fim:'00:00', d1:true}}, 1200, 'pdv', seg, true).preco
}));
"""
r = json.loads(subprocess.run(['node', '-e', js, os.path.join(RAIZ, 'js/regras-cardapio.js')], capture_output=True, text=True, check=True).stdout); print(r)
confere('tamanhos com nome padrão', r['tams'] == ['M:Média:4890', 'G:Grande:6590'] and r['desligado'] == 0)
confere('pede o tamanho', 'Escolha o tamanho' in r['semTam'] and r['g']['preco'] == 6590 and r['g']['descricao'] == 'PIZZA CALABRESA (Grande)')
confere('happy hour 20% na sexta 23h, e na madrugada de sábado (faixa que passa da meia-noite)', r['hhSexta'] == 5272 and r['hhMadrugada'] == 3912 and r['hhAcabou'] == 4890)
confere('happy hour só nos canais marcados', r['hhComanda'] == 6590)
confere('dia de venda bloqueia; recurso desligado não bloqueia', 'só é vendido em' in r['domingo'] and r['domingoDesligado'] == 6590)
confere('preço fixo de happy hour nunca encarece', r['fixo'] == {'preco': 900, 'hh': True} and r['fixoNaoEncarece'] == 1200)

# 2) garçom no celular: o servidor calcula com as mesmas regras
jsm = r"""
const criar = require(process.argv[1]); const tabelas = {funcionarios:[{id:'f1', codigo:'1', nome:'ANA', pin:'1234', cargo:'Garçom'}], categorias:[], contas:[], contaItens:[], permissoes:[],
 parametrosLoja:[{id:'recursos', tamanhos:true, happyHour:true}],
 produtos:[{id:'p1', codigo:'13', descricao:'PIZZA CALABRESA', precoVarejo:6590, ativo:true, tamanhos:{M:{nome:'Média', preco:4890}, G:{preco:6590}}, tamanhoPadrao:'G'},
  {id:'p2', codigo:'20', descricao:'FEIJOADA', precoVarejo:3500, ativo:true, diasVenda:{d0:false, d1:false, d2:false, d3:false, d4:false, d5:false, d6:false}}]};
const lote = []; const central = {lista:n => tabelas[n] || [], enviar:(o, l) => { for (const m of l) { lote.push(m); (tabelas[m.tabela] ??= []).push(m.reg); } return {aceitos:l.length, seq:1}; }};
const rota = criar.criar(central, () => {}, {info(){}, erro(){}});
const chama = (m, path, corpo, h = {}) => new Promise(ok => rota({method:m, headers:h, socket:{remoteAddress:'x'}}, {}, new URL('http://x/m/api' + path), corpo, (res, st, b) => ok({st, ...b})));
(async () => {
 const lg = await chama('POST', '/login', {codigo:'1', senha:'1234'}), h = {'x-sessao':lg.sessao};
 const d = await chama('GET', '/dados', null, h);
 const semTam = await chama('POST', '/salvar', {tipo:'mesa', numero:'5', itens:[{produtoId:'p1', qtd:1}]}, h);
 const ok = await chama('POST', '/salvar', {tipo:'mesa', numero:'5', itens:[{uid:'a', produtoId:'p1', tamanho:'M', qtd:2}]}, h);
 const bloq = await chama('POST', '/salvar', {tipo:'mesa', numero:'5', itens:[{uid:'b', produtoId:'p2', qtd:1}]}, h);
 tabelas.parametrosLoja[0].comanda = false;
 const d2 = await chama('GET', '/dados', null, h), cmd = await chama('POST', '/salvar', {tipo:'comanda', numero:'9', itens:[{uid:'c', produtoId:'p2', qtd:1}]}, h);
 console.log(JSON.stringify({modos:d2.modos, cmd:cmd.erro, p1:d.produtos.find(x => x.id === 'p1'), p2:d.produtos.find(x => x.id === 'p2'), semTam:semTam.erro, ok:ok.total, item:tabelas.contaItens.map(i => [i.descricao, i.preco, i.tamanho]), bloq:bloq.erro}));
})();
"""
r = json.loads(subprocess.run(['node', '-e', jsm, os.path.join(RAIZ, 'servico-2k/lib/mobile.js')], capture_output=True, text=True, check=True).stdout); print(r)
confere('celular recebe os tamanhos', [t['sigla'] for t in r['p1']['tamanhos']] == ['M', 'G'] and 'sem nenhum dia' in r['p2']['bloq'])
confere('servidor exige o tamanho e grava "NOME (Média)" com o preço certo', 'Escolha o tamanho' in r['semTam'] and r['item'] == [['PIZZA CALABRESA (Média)', 4890, 'M']] and r['ok'] == 9780)
confere('servidor recusa produto fora do dia', 'está sem nenhum dia' in r['bloq'])
confere('celular: loja só de mesa não lança comanda', r['modos'] == {'mesa': True, 'comanda': False} and 'não usa comanda' in r['cmd'])

def entrar(pg, limpar=True):
    pg.goto('file://' + RAIZ + '/index.html'); pg.wait_for_function('window.armazemPronto === true')
    if limpar: pg.evaluate("localStorage.clear(); armazem._mem.clear(); indexedDB.deleteDatabase('2kstore-dados')"); pg.wait_for_timeout(300)
    pg.evaluate("sessionStorage.setItem(chaveSessao,'u-0'); localStorage.setItem('2kstore.abertura','off')"); pg.reload(); pg.wait_for_function('window.armazemPronto === true'); pg.wait_for_timeout(1000)
    pg.evaluate("document.body.classList.contains('sem-sessao') && entrarNoSistema()"); pg.wait_for_timeout(300)

with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 1300, 'height': 900})
    pg.on('pageerror', lambda e: erros.append(str(e)))
    entrar(pg)
    # 3) oculto por padrão (varejo / instalação nunca configurada)
    confere('desligado por padrão, mesmo sem implantação (tamanhos, happy hour, mesa e comanda; delivery continua)', pg.evaluate("!moduloAtivo('tamanhos') && !moduloAtivo('happyHour') && !moduloAtivo('mesa') && !moduloAtivo('comanda') && moduloAtivo('delivery') && moduloAtivo('entrega')"))
    pg.evaluate("tabela('contas').salvar({id:'cm-velha', tipo:'comanda', numero:'3', status:'paga', abertaEm:new Date().toISOString()})"); pg.reload(); pg.wait_for_function('window.armazemPronto === true'); pg.wait_for_timeout(800)
    confere('instalação antiga que já usa comanda continua com comanda (e só ela)', pg.evaluate("moduloAtivo('comanda') && !moduloAtivo('mesa')"))
    pg.evaluate("tabela('contas').remover('cm-velha')")
    # só mesa: comanda some do caixa, das configurações e do celular
    pg.evaluate("armazem.gravar('2kstore.cfg.implantacao', {configurado:true, ativos:{pdv:true, mesa:true}}); publicarRecursosLoja()")
    pg.reload(); pg.wait_for_function('window.armazemPronto === true'); pg.wait_for_timeout(800)
    pg.evaluate("tabela('caixas').salvar({id:'cx0', data:new Date().toISOString(), caixa:'1', operador:'t', abertura:0, aberto:true}); abrirPdv()"); pg.wait_for_timeout(500)
    bt = pg.evaluate("[...el('pdvModos').children].filter(b=>!b.hidden).map(b=>b.dataset.m)"); print(bt)
    confere('só mesa: barra do caixa sem comanda', bt == ['pdv', 'mesa'])
    confere('só mesa: config "Mesa e comanda" e permissões aparecem; "Comanda" não', pg.evaluate("rotaLiberada('configuracoes/mesa') && rotaLiberada('configuracoes/permissoes-mesa') && !rotaLiberada('configuracoes/comanda')"))
    confere('só mesa: celular recebe a informação', pg.evaluate("tabela('parametrosLoja').porId('recursos').mesa === true && tabela('parametrosLoja').porId('recursos').comanda === false"))
    pg.evaluate("armazem.gravar('2kstore.cfg.implantacao', {configurado:true, ativos:{pdv:true, comanda:true}})"); pg.reload(); pg.wait_for_function('window.armazemPronto === true'); pg.wait_for_timeout(800)
    pg.evaluate("abrirPdv()"); pg.wait_for_timeout(500)
    bt = pg.evaluate("[...el('pdvModos').children].filter(b=>!b.hidden).map(b=>b.dataset.m)"); confere('só comanda: barra do caixa sem mesa', bt == ['pdv', 'comanda'], bt)
    pg.evaluate("localStorage.removeItem('2kstore.cfg.implantacao'); armazem.remover('2kstore.cfg.implantacao')"); pg.reload(); pg.wait_for_function('window.armazemPronto === true'); pg.wait_for_timeout(800)
    pg.evaluate("abrirProduto(null,{novo:true})"); pg.wait_for_timeout(500)
    confere('aba some no cadastro do produto', pg.evaluate("el('aba-cardapio').hidden"))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300); pg.evaluate("document.querySelector('#dlgProduto')?.open && document.querySelector('#dlgProduto').close()")
    pg.evaluate("location.hash='#configuracoes/implantacao'"); pg.wait_for_timeout(500)
    t = pg.inner_text('body'); confere('implantação mostra os dois como opcionais', 'Pizza e produtos por tamanho' in t and 'Happy hour e dias de venda' in t and '(opcional · restaurante e bar)' in t)
    pg.click('[data-p=varejo]'); confere('perfil varejo deixa desmarcado', not pg.is_checked('input[name=tamanhos]') and not pg.is_checked('input[name=happyHour]'))
    pg.click('[data-p=restaurante]'); confere('perfil restaurante marca', pg.is_checked('input[name=tamanhos]') and pg.is_checked('input[name=happyHour]'))
    pg.click('#fImp button.primario'); pg.wait_for_timeout(400)
    confere('ligado e publicado para caixas e celular', pg.evaluate("moduloAtivo('tamanhos') && moduloAtivo('happyHour') && tabela('parametrosLoja').porId('recursos').tamanhos === true"))
    # 4) cadastro pela janela do produto
    pg.evaluate("abrirProduto(null,{novo:true})"); pg.wait_for_timeout(500)
    confere('aba aparece', not pg.evaluate("el('aba-cardapio').hidden"))
    pg.fill('[data-k=descricao]', 'PIZZA CALABRESA'); pg.click('#aba-cardapio'); pg.wait_for_timeout(200)
    pg.fill('[data-k="tamanhos.M.preco"]', '48,90'); pg.fill('[data-k="tamanhos.G.preco"]', '65,90'); pg.fill('[data-k="tamanhos.G.nome"]', 'Grande 8 fatias')
    pg.select_option('[data-k=tamanhoPadrao]', 'G'); pg.wait_for_timeout(100)
    pg.screenshot(path='/tmp/cardapio-produto.png')
    pg.click('#jpSalvar'); pg.wait_for_timeout(600)
    pz = pg.evaluate("todosProdutos().find(x=>x.descricao==='PIZZA CALABRESA')"); print({k: pz.get(k) for k in ['codigo', 'precoVarejo', 'tamanhos', 'tamanhoPadrao']} if pz else pz)
    confere('salvou os tamanhos e o preço de varejo = tamanho padrão', pz and pz['tamanhos']['M']['preco'] == 4890 and pz['precoVarejo'] == 6590 and pz['tamanhoPadrao'] == 'G')
    pg.evaluate("document.querySelector('#dlgProduto').open && document.querySelector('#dlgProduto').close()")
    pg.evaluate("""()=>{ const t=tabela('produtos');
      t.salvar({...produtoPadrao(), id:'PCH', codigo:'50', descricao:'CHOPP 300ML', precoVarejo:1200, hh:{...produtoPadrao().hh, ativo:true, modo:'preco', preco:900, ini:'00:00', fim:'00:00', d0:true,d1:true,d2:true,d3:true,d4:true,d5:true,d6:true}});
      const dias={d0:true,d1:true,d2:true,d3:true,d4:true,d5:true,d6:true}; dias['d'+new Date().getDay()]=false;
      t.salvar({...produtoPadrao(), id:'PFJ', codigo:'51', descricao:'FEIJOADA', precoVarejo:3500, diasVenda:dias}); }""")
    # 5) PDV
    pg.evaluate("tabela('caixas').salvar({id:'cx', data:new Date().toISOString(), caixa:'1', operador:'t', abertura:0, aberto:true})")
    pg.evaluate("abrirPdv()"); pg.wait_for_timeout(600)
    cod = pz['codigo']
    pg.fill('#pdvCodigo', cod); pg.press('#pdvCodigo', 'Enter'); pg.wait_for_selector('[data-tam]', timeout=5000)
    pg.screenshot(path='/tmp/cardapio-pdv-tamanho.png')
    pg.keyboard.press('1'); pg.wait_for_timeout(300)
    pg.fill('#pdvCodigo', '50'); pg.press('#pdvCodigo', 'Enter'); pg.wait_for_timeout(300)
    pg.fill('#pdvCodigo', '51'); pg.press('#pdvCodigo', 'Enter'); pg.wait_for_timeout(500)
    its = pg.evaluate("pdv.venda.itens.map(i=>[i.descricao,i.preco,i.tamanho||'',!!i.hh])"); print(its)
    confere('PDV: escolhe o tamanho pelo número', ['PIZZA CALABRESA (Média)', 4890, 'M', False] in its)
    confere('PDV: chopp no happy hour a R$ 9,00', ['CHOPP 300ML', 900, '', True] in its)
    confere('PDV: feijoada fora do dia não entra', not any(i[0] == 'FEIJOADA' for i in its))
    pg.screenshot(path='/tmp/cardapio-pdv.png')
    # 6) salão (mesa)
    pg.evaluate("pdv.venda.itens=[]; desenharPdv(); modoPdv('mesa')"); pg.wait_for_timeout(400)
    pg.evaluate("abrirContaSalao && abrirContaSalao('mesa','7')") if pg.evaluate("typeof abrirContaSalao==='function'") else None
    if not pg.query_selector('#slAdd'):
        pg.fill('#salaoNum', '7'); pg.press('#salaoNum', 'Enter'); pg.wait_for_timeout(500)
    pg.fill('[name=prod]', cod); pg.press('[name=prod]', 'Enter'); pg.wait_for_selector('[data-tam]', timeout=5000)
    pg.click('[data-tam=G]'); pg.wait_for_timeout(400)
    sl = pg.evaluate("contaSalao('mesa','7') && itensDaContaSalao(contaSalao('mesa','7').ids).map(i=>[i.descricao,i.preco,i.tamanho])"); print(sl)
    confere('salão: mesa lança com tamanho', sl == [['PIZZA CALABRESA (Grande 8 fatias)', 6590, 'G']])
    pg.screenshot(path='/tmp/cardapio-salao.png')
    # 7) desligando o recurso, tudo volta ao normal
    pg.evaluate("const c=cfgLer('implantacao'); c.ativos.tamanhos=false; c.ativos.happyHour=false; armazem.gravar('2kstore.cfg.implantacao', c)")
    pg.evaluate("for (const d of document.querySelectorAll('dialog[open]')) { d.close(); d.remove(); } pdv.venda.itens=[]; modoPdv('pdv')"); pg.wait_for_timeout(300)
    for c in [cod, '50', '51']: pg.fill('#pdvCodigo', c); pg.press('#pdvCodigo', 'Enter'); pg.wait_for_timeout(300)
    its = pg.evaluate("pdv.venda.itens.map(i=>[i.descricao,i.preco])"); print(its)
    confere('recurso desligado: preço normal, sem perguntar tamanho e sem bloquear dia', its == [['PIZZA CALABRESA', 6590], ['CHOPP 300ML', 1200], ['FEIJOADA', 3500]] and not pg.query_selector('[data-tam]'))
    # 8) migração do RP com tamanhos dentro do produto
    if os.path.exists(RP):
        entrar(pg)
        pg.evaluate("armazem.gravar('2kstore.cfg.implantacao', {configurado:true, ativos:Object.fromEntries(PERFIS_CLIENTE.find(p=>p.id==='restaurante').ativos.map(k=>[k,true]))})")
        pg.evaluate("location.hash='#configuracoes/migracao'"); pg.wait_for_timeout(500); pg.click('[data-fonte=rp]'); pg.wait_for_timeout(300)
        pg.set_input_files('#ksArq', RP); pg.wait_for_selector('#ksImportar', timeout=180000)
        confere('RP com tamanhos ligados: 537 produtos (sem duplicar por tamanho)', pg.evaluate("ksEstado.dados.produtos.length") == 537)
        pg.click('#ksImportar'); pg.wait_for_timeout(300); pg.click('#confirmaOk'); pg.wait_for_timeout(4000)
        p13 = pg.evaluate("(()=>{const p=todosProdutos().find(x=>x.codigo==='13'); return {t:p.tamanhos, pad:p.tamanhoPadrao, v:p.precoVarejo}})()"); print(p13)
        confere('pizza do RP com M e G dentro do produto', p13['t']['M'] == {'nome': 'Média', 'preco': 4890} and p13['t']['G']['preco'] == 6590 and p13['pad'] == 'G' and p13['v'] == 6590)
        cf = pg.evaluate("ksEstado.conferencia"); confere('conferência bate', all(l['bate'] for l in cf), [l for l in cf if not l['bate']])
    print('erros', erros); b.close()
sys.exit(1 if falhas or erros else 0)
