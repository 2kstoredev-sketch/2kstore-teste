import json, sys, uuid, urllib.request, datetime
from playwright.sync_api import sync_playwright
# Aviso de pedido pronto no celular do garçom. Precisa do 2K Service: SERVICO_PASTA=/tmp/tp SERVICO_PORTA=3698 node servico-2k/servico.js
BASE = 'http://127.0.0.1:3698'; TOK = open('/tmp/tp/token.txt').read().strip()
def api(m, p, c=None):
    r = urllib.request.Request(BASE + p, method=m, data=json.dumps(c).encode() if c is not None else None, headers={'x-token':TOK, 'content-type':'application/json'})
    return json.loads(urllib.request.urlopen(r).read())
agora = lambda: datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.%f')[:-3] + 'Z'
ch = lambda t, reg: {'uid':str(uuid.uuid4()), 'tabela':t, 'id':reg['id'], 'op':'salvar', 'reg':{**reg, 'atualizadoEm':agora()}, 'em':agora()}
falhas = []
def confere(nome, cond, extra=''):
    print(('OK   ' if cond else 'FALHA'), nome, extra)
    if not cond: falhas.append(nome)
api('POST', '/sync/enviar', {'estacao':'CX1', 'lote':[ch('setores', {'id':'s1', 'nome':'Cozinha', 'impressora':''}), ch('produtos', {'id':'p1', 'descricao':'Baião de dois', 'setores':['s1'], 'precoVarejo':3200}),
    ch('funcionarios', {'id':'f1', 'codigo':'5', 'nome':'Ana', 'pin':'1234'}), ch('contas', {'id':'m3', 'tipo':'mesa', 'numero':'3', 'status':'aberta', 'abertaEm':agora()}), ch('contas', {'id':'m9', 'tipo':'mesa', 'numero':'9', 'status':'aberta', 'abertaEm':agora()})]})
erros = []
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width':400, 'height':800})
    pg.on('pageerror', lambda e: erros.append(str(e)))
    pg.goto(BASE + '/m'); pg.wait_for_timeout(500)
    pg.fill('#c', '5'); pg.keyboard.press('Enter'); pg.wait_for_timeout(500)
    pg.fill('#s', '1234'); pg.keyboard.press('Enter'); pg.wait_for_timeout(800)
    confere('entrou no início com "Prontos para servir"', 'Prontos para servir' in pg.inner_text('#tela'))
    api('POST', '/sync/enviar', {'estacao':'CX1', 'lote':[ch('contaItens', {'id':'i1', 'contaId':'m3', 'produtoId':'p1', 'descricao':'Baião de dois', 'qtd':1, 'preco':3200, 'obs':'sem coentro', 'atendente':'Ana'}),
        ch('contaItens', {'id':'i2', 'contaId':'m9', 'produtoId':'p1', 'descricao':'Baião de dois', 'qtd':2, 'preco':3200, 'atendente':'Beto'})]})
    pg.wait_for_timeout(1800)
    tks = {t['origem']:t['id'] for t in api('GET', '/producao/tickets')['tickets']}
    pg.wait_for_timeout(5500)  # primeira leitura marca o que já existe
    pg.evaluate("window._av=[]; new MutationObserver(m=>m.forEach(r=>r.addedNodes.forEach(n=>n.className==='aviso'&&_av.push(n.textContent)))).observe(document.body,{childList:true})")
    for o in ('Mesa 9', 'Mesa 3'): api('POST', '/producao/acao', {'id':tks[o], 'acao':'pronto'})
    pg.wait_for_timeout(5800)
    btn = pg.inner_text('#bPr') if pg.is_visible('#bPr') else ''
    confere('botão mostra prontos e os meus', '2 prontos' in btn and '1 seu' in btn, btn)
    avisos = pg.evaluate('window._av')
    confere('alerta só do meu pedido', any('Mesa 3' in a for a in avisos) and not any('Mesa 9' in a for a in avisos), str(avisos))
    pg.evaluate("document.getElementById('bPr').click()"); pg.wait_for_timeout(400)  # o botão pulsa: clique direto
    txt = pg.inner_text('#dlgC')
    confere('lista com o meu primeiro e observação', txt.index('Mesa 3') < txt.index('Mesa 9') and 'sem coentro' in txt, txt[:80])
    pg.screenshot(path='/tmp/prontos.png')
    pg.click('[data-sv]'); pg.wait_for_timeout(1200)
    st = {t['origem']:t['status'] for t in api('GET', '/producao/tickets?todos=1')['tickets']}
    confere('Servido marca entregue no KDS', st.get('Mesa 3') == 'entregue' and st.get('Mesa 9') == 'pronto', str(st))
    print('erros de página', erros); b.close()
sys.exit(1 if falhas or erros else 0)
