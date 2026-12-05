import os
import json,base64,urllib.request
from playwright.sync_api import sync_playwright
tok=open('/tmp/kp/token-admin.txt').read().strip()
def api(m,u,d=None,t=tok):
    return urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:3837'+u,data=d,method=m,headers={'Authorization':'Bearer '+t,'Content-Type':'application/json'})).read()
api('PUT','/nuvem/cli-teste/token',json.dumps({'token':'t'*32}).encode())
cod='KPBK1.'+base64.urlsafe_b64encode(json.dumps({'u':'http://127.0.0.1:3837','c':'cli-teste','t':'t'*32}).encode()).decode().rstrip('=')
erros=[]
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1280,'height':850}); pg.on('pageerror',lambda e:erros.append(str(e)))
    pg.goto('file://' + os.path.abspath(os.path.join(os.path.dirname(__file__), '..')) + '/index.html'); pg.wait_for_function('window.armazemPronto === true')
    pg.evaluate("sessionStorage.setItem(chaveSessao,'u-0'); localStorage.setItem('2kstore.abertura','off')"); pg.reload(); pg.wait_for_function('window.armazemPronto === true'); pg.wait_for_timeout(1500); pg.evaluate("document.body.classList.contains('sem-sessao') && entrarNoSistema()")
    print('sem config:', pg.evaluate("fazerBackupNuvem().then(()=>'ok',e=>e.message)"))
    pg.evaluate("armazem.gravar('2kstore.cfg.backup',{codigo:'lixo'})"); print('código ruim:', pg.evaluate("fazerBackupNuvem().then(()=>'ok',e=>e.message)"))
    pg.evaluate("tabela('produtos').salvar({id:'PX',codigo:'9',descricao:'Camisa Teste',precoVarejo:5000,ativo:true})")
    pg.evaluate("armazem.gravar('2kstore.cfg.backup',{codigo:%s})"%json.dumps(cod)); n=pg.evaluate("fazerBackupNuvem('teste')"); print('backup enviado:', n)
    print('automático (horário já passou):'); pg.evaluate("armazem.gravar('2kstore.cfg.backup',{codigo:%s,horarios:['00:01','00:02']})"%json.dumps(cod)); pg.evaluate("bkVerificarHorario()"); pg.wait_for_timeout(1500); print(pg.evaluate("JSON.stringify(bkStatus().feitos)"))
    print('lista nuvem:', [x['arquivo'] for x in json.loads(api('GET','/nuvem/cli-teste'))['lista']])
    pg.evaluate("location.hash='#configuracoes/backup-nuvem'"); pg.wait_for_timeout(500); pg.click('#bkListar'); pg.wait_for_timeout(800); pg.screenshot(path='/tmp/bk.png')
    # apaga tudo e restaura (como instalação em PC vazio)
    pg.evaluate("tabela('produtos').remover('PX')"); print('produtos antes:', pg.evaluate("tabela('produtos').todos().length"))
    pg.evaluate("void (window.__r=restaurarDaNuvem(document.querySelector('[data-bk]').dataset.bk))"); pg.wait_for_timeout(700)
    pg.evaluate("document.querySelector('dialog[open] button.primario, dialog[open] #cfOk, dialog[open] [data-ok]')?.click()"); pg.wait_for_timeout(2500)
    print('produtos depois:', pg.evaluate("tabela('produtos').todos().map(x=>x.descricao)"))
    print('erros', erros); b.close()
