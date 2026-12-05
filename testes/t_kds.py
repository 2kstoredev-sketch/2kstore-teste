import json, sys, time, uuid, urllib.request, datetime
from playwright.sync_api import sync_playwright
# Produção por setor + KDS. Precisa do 2K Service: SERVICO_PASTA=/tmp/tk SERVICO_PORTA=3699 node servico-2k/servico.js
BASE = 'http://127.0.0.1:3699'; TOK = open('/tmp/tk/token.txt').read().strip()
def api(m, p, c=None):
    r = urllib.request.Request(BASE + p, method=m, data=json.dumps(c).encode() if c is not None else None, headers={'x-token':TOK, 'content-type':'application/json'})
    return json.loads(urllib.request.urlopen(r).read())
agora = lambda: datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.%f')[:-3] + 'Z'
ch = lambda t, reg: {'uid':str(uuid.uuid4()), 'tabela':t, 'id':reg['id'], 'op':'salvar', 'reg':{**reg, 'atualizadoEm':agora()}, 'em':agora()}
falhas = []
def confere(nome, cond, extra=''):
    print(('OK   ' if cond else 'FALHA'), nome, extra)
    if not cond: falhas.append(nome)
api('POST', '/sync/enviar', {'estacao':'CX1', 'lote':[ch('setores', {'id':'s1', 'nome':'Cozinha', 'impressora':''}), ch('setores', {'id':'s2', 'nome':'Bar', 'impressora':''}),
    ch('produtos', {'id':'p1', 'descricao':'Pizza calabresa', 'setores':['s1'], 'precoVarejo':5000}), ch('produtos', {'id':'p2', 'descricao':'Chopp', 'setores':['s2'], 'precoVarejo':1200})]})
erros = []
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width':1366, 'height':768})
    pg.on('pageerror', lambda e: erros.append(str(e)))
    pg.goto(BASE + '/kds?token=' + TOK + '&setor=s1'); pg.wait_for_timeout(800)
    confere('token some da barra de endereço', 'token' not in pg.url, pg.url)
    confere('título do setor', 'Cozinha' in pg.inner_text('#titulo'))
    api('POST', '/sync/enviar', {'estacao':'CX1', 'lote':[ch('contas', {'id':'c7', 'tipo':'comanda', 'numero':'7', 'status':'aberta', 'abertaEm':agora()}),
        ch('contaItens', {'id':'a1', 'contaId':'c7', 'produtoId':'p1', 'descricao':'Pizza calabresa', 'qtd':1, 'preco':5000, 'obs':'borda recheada', 'atendente':'Bia'}),
        ch('contaItens', {'id':'a2', 'contaId':'c7', 'produtoId':'p2', 'descricao':'Chopp', 'qtd':2, 'preco':1200, 'atendente':'Bia'})]})
    pg.wait_for_timeout(2500)
    novos = pg.inner_text('#lNovo')
    confere('ticket chega em tempo real', 'Comanda 7' in novos and 'Pizza calabresa' in novos and 'borda recheada' in novos, novos[:120])
    confere('setor filtra (Chopp fica no Bar)', 'Chopp' not in novos)
    pg.click('#lNovo .tk .principal'); pg.wait_for_timeout(800)
    confere('Iniciar → em preparo', 'Comanda 7' in pg.inner_text('#lPreparo'))
    pg.click('#lPreparo .tk .principal'); pg.wait_for_timeout(800)
    confere('Pronto → prontos', 'Comanda 7' in pg.inner_text('#lPronto'))
    pg.screenshot(path='/tmp/kds.png')
    pg.click('#lPronto .tk .principal'); pg.wait_for_timeout(800)
    confere('Entregue some da tela', 'Comanda 7' not in pg.inner_text('main'))
    api('POST', '/sync/enviar', {'estacao':'CX1', 'lote':[ch('contaItens', {'id':'a1', 'contaId':'c7', 'produtoId':'p1', 'descricao':'Pizza calabresa', 'qtd':1, 'preco':5000, 'cancelado':True})]})
    pg.wait_for_timeout(2500)
    confere('cancelamento aparece em vermelho', pg.locator('#lNovo .tk.cancel').count() == 1)
    pg.click('#lNovo .tk.cancel .principal'); pg.wait_for_timeout(800)
    confere('Ciente tira o cancelado', pg.locator('#lNovo .tk.cancel').count() == 0)
    pg.goto(BASE + '/kds?setor=s2'); pg.wait_for_timeout(1000)
    confere('outra tela (Bar) usa o token guardado', 'Chopp' in pg.inner_text('#lNovo'))
    print('erros de página', erros); b.close()
sys.exit(1 if falhas or erros else 0)
