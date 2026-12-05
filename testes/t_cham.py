import os
import json, urllib.request, time
from playwright.sync_api import sync_playwright
TOKEN=open('/tmp/t6s/token.txt').read().strip(); URL='http://127.0.0.1:3643'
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
    pg.evaluate("""()=>{ tabela('funcionarios').salvar({id:'f1', codigo:'1', nome:'Dra. Ana', pin:'1234', ativo:true, chamadaPerm:'total', chamadaDestino:'Sala 01'});
      tabela('funcionarios').salvar({id:'f2', codigo:'2', nome:'Recepção', pin:'5555', ativo:true, chamadaPerm:'emitir'});
      tabela('funcionarios').salvar({id:'f3', codigo:'3', nome:'Sem acesso', pin:'7777', ativo:true}); }""")
    pg.evaluate("svcSemear()"); pg.evaluate("svcEnviar()"); pg.wait_for_timeout(600)
    # emite pela retaguarda (sem imprimir) e pela API
    s1=pg.evaluate("emitirSenhaPainel('Geral','Maria Souza',false)"); s2=pg.evaluate("emitirSenhaPainel('Preferencial','José Idoso',false)"); s3=pg.evaluate("emitirSenhaPainel('Geral','Pedro',false)")
    print('senhas', s1['senha'], s2['senha'], s2['prioridade'], s3['senha'])
    # permissões
    print('sem acesso', req('/c/api/login',{'codigo':'3','senha':'7777'}).get('erro'))
    r=req('/c/api/login',{'codigo':'2','senha':'5555'}); rec={'x-sessao':r['sessao']}; print('recepção perms', r['perms'])
    print('recepção tenta chamar', req('/c/api/proxima',{},rec).get('erro'))
    print('recepção emite', req('/c/api/emitir',{'serie':'Geral','nome':'Lucas'},rec)['senha']['senha'])
    r=req('/c/api/login',{'codigo':'1','senha':'1234'}); med={'x-sessao':r['sessao']}; print('doutora', r['perms'], r['destino'])
    c1=req('/c/api/proxima',{'destino':'Sala 09'},med); print('1ª chamada (prioridade deve vir primeiro, destino fixo Sala 01)', c1['senha']['senha'], c1['senha']['destino'])
    pub=req('/painel/api'); print('painel atual', pub['atual']['senha'], pub['atual']['prioridade'], 'espera', pub['espera'])
    pg2=ctx.new_page(); pg2.goto(URL+'/painel'); pg2.set_viewport_size({'width':1600,'height':900}); pg2.wait_for_timeout(2500); pg2.screenshot(path='/tmp/painel_prio.png')
    req('/c/api/atendido',{'id':c1['senha']['id']},med)
    c2=req('/c/api/proxima',{},med); print('2ª', c2['senha']['senha'], c2['senha']['nome'])
    print('rechamar', req('/c/api/rechamar',{'id':c2['senha']['id']},med)['senha']['nChamadas'])
    pub=req('/painel/api'); print('painel', pub['atual']['senha'], 'ultimas', [u['senha'] for u in pub['ultimas']])
    pg2.wait_for_timeout(2500); pg2.screenshot(path='/tmp/painel2.png')
    # mídia: foto e vídeo
    png=open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'kinfor-banner.jpg'),'rb').read()
    rr=urllib.request.Request(URL+'/painel/upload?ext=jpg&nome=Fornecedor',data=png,headers={'x-token':TOKEN}); print('upload foto', json.load(urllib.request.urlopen(rr)))
    rr=urllib.request.Request(URL+'/painel/upload?ext=mp4&nome=Video',data=b'\0'*5000,headers={'x-token':TOKEN}); print('upload video', json.load(urllib.request.urlopen(rr)))
    rr=urllib.request.Request(URL+'/painel/upload?ext=exe',data=b'x',headers={'x-token':TOKEN})
    try: urllib.request.urlopen(rr)
    except urllib.error.HTTPError as e: print('exe recusado', e.code)
    m=req('/painel/api')['config']['midia']; print('midia', [(x['tipo']) for x in m])
    rg=urllib.request.Request(URL+m[1]['url'],headers={'Range':'bytes=0-9'}); print('range', urllib.request.urlopen(rg).status)
    # telas
    pg.evaluate("go('vendas/chamadas')" if False else "abrirRota('vendas/chamadas')") if False else None
    pg.evaluate("telaChamadas()"); pg.wait_for_timeout(1500); pg.screenshot(path='/tmp/console_cham.png')
    # celular
    pm=b.new_context(viewport={'width':390,'height':844}).new_page(); pm.goto(URL+'/c'); pm.fill('#cod','2'); pm.fill('#pw','5555'); pm.click('#entrar'); pm.wait_for_timeout(2500); pm.screenshot(path='/tmp/cel_cham.png')
    print('erros', erros)
    b.close()
