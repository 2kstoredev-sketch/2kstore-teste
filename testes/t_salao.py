import os
import json, time, urllib.request
from playwright.sync_api import sync_playwright
TOKEN=open('/tmp/t5s/token.txt').read().strip(); URL='http://127.0.0.1:3641'
def req(c, corpo=None, h=None):
    hh={'Content-Type':'application/json'}; hh.update(h or {})
    r=urllib.request.Request(URL+c, data=json.dumps(corpo).encode() if corpo is not None else None, headers=hh)
    try: return json.load(urllib.request.urlopen(r, timeout=10))
    except urllib.error.HTTPError as e: return json.loads(e.read())
erros=[]
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1280,'height':800}); pg=ctx.new_page()
    pg.on('pageerror', lambda e: erros.append(str(e)))
    pg.on('console', lambda m: erros.append(m.text) if m.type=='error' and 'ERR_' not in m.text and 'Failed to load' not in m.text else None)
    pg.goto('file://' + os.path.abspath(os.path.join(os.path.dirname(__file__), '..')) + '/index.html'); pg.wait_for_function('window.armazemPronto === true')
    pg.evaluate("sessionStorage.setItem(chaveSessao,'u-0'); localStorage.setItem('2kstore.abertura','off')")
    pg.evaluate("localStorage.setItem('2kstore.servico', JSON.stringify({url:%s, token:%s, estacao:'CX1', rotulo:'Caixa 1', modo:'', beep:false}))"%(json.dumps(URL),json.dumps(TOKEN)))
    pg.reload(); pg.wait_for_function('window.armazemPronto === true'); pg.wait_for_timeout(800)
    pg.evaluate("""()=>{ tabela('funcionarios').salvar({id:'f1', codigo:'1', nome:'Maria Garçom', pin:'1234', ativo:true});
      tabela('categorias').salvar({id:'c1', nome:'Bebidas'});
      tabela('produtos').salvar({id:'P1', codigo:'10', descricao:'Suco de laranja', categoriaId:'c1', precoVarejo:800, ativo:true, estoque:20});
      tabela('produtos').salvar({id:'P2', codigo:'11', descricao:'Pizza grande', categoriaId:'c1', precoVarejo:4500, ativo:true, estoque:20}); }""")
    print('semeou', pg.evaluate("svcSemear()"))
    # API mobile
    print('codigo', req('/m/api/codigo',{'codigo':'1'}))
    print('senha errada', req('/m/api/login',{'codigo':'1','senha':'0000'}))
    r=req('/m/api/login',{'codigo':'1','senha':'1234'}); s={'x-sessao':r['sessao']}; print('login', r['ok'], r['nome'])
    d=req('/m/api/dados',None,s); print('produtos', [(x['codigo'],x['preco']) for x in d['produtos']], 'cats', d['categorias'])
    print('salvar', req('/m/api/salvar',{'tipo':'mesa','numero':'5','itens':[{'uid':'a1','produtoId':'P1','qtd':2,'obs':'sem gelo'},{'uid':'a2','produtoId':'P2','qtd':1}]},s))
    print('salvar repetido (idempotente)', req('/m/api/salvar',{'tipo':'mesa','numero':'5','itens':[{'uid':'a1','produtoId':'P1','qtd':2}]},s))
    print('sem sessao', req('/m/api/dados')['erro'])
    print('lista', req('/m/api/contas?tipo=mesa',None,s)['contas'])
    pg.evaluate("svcBaixarTudo()"); pg.wait_for_timeout(500)
    print('caixa vê conta', pg.evaluate("contasAbertasSalao('mesa').map(c=>[c.numero,c.total,c.mobile])"))
    # desktop: lança mais um item, parcial, fecha conta
    pg.evaluate("""()=>{ const c=contaSalao('mesa','5'); lancarItemSalao(c, porIdProduto('P2'), 1, '', 'Caixa'); }""")
    print('total após lançar', pg.evaluate("contaSalao('mesa','5').total"))
    pg.evaluate("tabela('caixas').salvar({id:'cx', data:new Date().toISOString(), caixa:'1', operador:'t', abertura:0, aberto:true})")
    pg.evaluate("abrirPdv()"); pg.wait_for_timeout(500)
    pg.evaluate("tabContas().salvar({id:contaSalao('mesa','5').principal.id, parciais:[{forma:'Dinheiro', tipo:'Dinheiro', valor:2000, previsto:hoje(), recebido:2000}]})")
    pg.evaluate("modoPdv('mesa')"); pg.wait_for_timeout(300); pg.screenshot(path='/tmp/salao.png')
    pg.evaluate("fecharContaNoCaixa(contaSalao('mesa','5'))"); pg.wait_for_timeout(600)
    print('pdv itens', pg.evaluate("pdv.venda.itens.map(i=>[i.descricao,i.qtd,i.preco])"), 'parciais', pg.evaluate("pdv.venda.parciais.length"), 'total', pg.evaluate("totalPdv()"))
    v=pg.evaluate("""()=>{ const dev=totalPdv()-pdv.venda.parciais.reduce((s,x)=>s+x.valor,0); const v=gravarVendaPdv({lanc:[{forma:{descricao:'Dinheiro',tipo:'Dinheiro'}, recebido:dev}], troco:0}, false); return {n:v.numero,total:v.total,pag:v.pagamentos.map(p=>[p.forma,p.valor]),conta:v.contaId}; }""")
    print('venda', v, '| conta status', pg.evaluate("tabContas().todos().map(c=>c.status)"))
    pg.wait_for_timeout(800); print('mobile vê aberta?', req('/m/api/contas?tipo=mesa',None,s)['contas'])
    # delivery
    pg.evaluate("""()=>{ pdv.venda=novaVendaPdv(); tabela('pessoas').salvar({id:'cl1', nome:'João Cliente', tel1:'85999990000', cliente:true, endereco:'Rua A', numero:'10', bairro:'Centro', cidade:'Fortaleza'}); deliveryEstado.cliente='cl1'; }""")
    pg.evaluate("""()=>{ tabDelivery().salvar({numero:'D1', status:'processo', clienteId:'cl1', clienteNome:'João Cliente', tel:'85999990000', endereco:{endereco:'Rua A',numero:'10',bairro:'Centro',cidade:'Fortaleza'}, taxa:500, retirada:false, agendadoPara:'', itens:[{produtoId:'P2',codigo:'11',descricao:'Pizza grande',qtd:1,preco:4500,obs:'sem cebola'}], pagamentos:[{forma:'Dinheiro',valor:5000,troco:10000}], obs:'', pedidoEm:new Date(Date.now()-50*60000).toISOString()});
      tabDelivery().salvar({numero:'D2', status:'processo', clienteId:'cl1', clienteNome:'Maria Retira', tel:'', endereco:{}, taxa:0, retirada:true, agendadoPara:'', itens:[{produtoId:'P1',codigo:'10',descricao:'Suco de laranja',qtd:2,preco:800,obs:''}], pagamentos:[], obs:'', pedidoEm:new Date().toISOString()}); }""")
    pg.evaluate("modoPdv('delivery')"); pg.wait_for_timeout(800); pg.screenshot(path='/tmp/delivery.png')
    print('cartões', pg.evaluate("cartoesDelivery().map(c=>[c.numero,c.coluna,c.total])"))
    pg.evaluate("deliveryEstado.sel='proprio'+tabDelivery().todos().find(x=>x.numero==='D1').id")
    pg.evaluate("tabDelivery().salvar({id:tabDelivery().todos().find(x=>x.numero==='D1').id, status:'transito'})")
    pg.evaluate("finalizarDeliveryNoCaixa(tabDelivery().todos().find(x=>x.numero==='D1'))"); pg.wait_for_timeout(600)
    print('pdv entrega taxa', pg.evaluate("pdv.venda.entrega?.taxa"), 'total', pg.evaluate("totalPdv()"))
    pg.evaluate("gravarVendaPdv({lanc:[{forma:{descricao:'Dinheiro',tipo:'Dinheiro'}, recebido:totalPdv()}], troco:0}, false)")
    print('D1 status', pg.evaluate("tabDelivery().todos().find(x=>x.numero==='D1').status"), '| venda canal', pg.evaluate("tabela('vendas').todos().slice(-1)[0].canal"))
    # UI do editor da mesa
    pg.evaluate("modoPdv('mesa')"); pg.evaluate("void editarContaSalao('mesa','7')"); pg.wait_for_timeout(300)
    pg.fill('dialog[open] [name=prod]','suco'); pg.wait_for_timeout(200); pg.click('dialog[open] [data-p="0"]'); pg.keyboard.press('Enter'); pg.wait_for_timeout(300)
    print('itens mesa 7 via UI', pg.evaluate("contaSalao('mesa','7')?.total")); pg.screenshot(path='/tmp/editor.png')
    # mobile page
    m=ctx.new_page(); m.set_viewport_size({'width':390,'height':780}); m.on('pageerror', lambda e: erros.append('mobile '+str(e)))
    m.goto(URL+'/m'); m.fill('#c','1'); m.click('#b'); m.wait_for_timeout(300); m.fill('#s','1234'); m.click('#b'); m.wait_for_timeout(400)
    m.click('#m'); m.wait_for_timeout(500); m.screenshot(path='/tmp/m_lista.png')
    m.fill('#n','9'); m.click('#ir'); m.wait_for_timeout(500); m.fill('#cod','11'); m.click('#add'); m.wait_for_timeout(200); m.screenshot(path='/tmp/m_editor.png')
    m.click('#sv'); m.wait_for_timeout(800)
    print('mesa 9 pelo celular', req('/m/api/contas?tipo=mesa',None,s)['contas'])
print('ERROS', erros)
