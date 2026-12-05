import os
import json,re,time,urllib.request
from playwright.sync_api import sync_playwright
tok=open('/tmp/kp/token-admin.txt').read().strip(); erros=[]
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1300,'height':900}); pg=ctx.new_page()
    pg.on('pageerror',lambda e:erros.append(str(e)))
    pg.goto('file://' + os.path.abspath(os.path.join(os.path.dirname(__file__), '..')) + '/kpixel/index.html'); pg.wait_for_function('window.armazemPronto === true')
    pg.evaluate("localStorage.setItem('kpixel.cfg', JSON.stringify({srv:'http://127.0.0.1:3837',tok:'%s'}))"%tok); pg.reload(); pg.wait_for_function('window.armazemPronto === true')
    pg.fill('#razao','Loja Joana Moda Feminina LTDA'); pg.fill('#fantasia','Joana Moda'); pg.fill('#doc','12.345.678/0001-99'); pg.fill('#endereco','Rua das Flores, 100, Centro'); pg.fill('#repres','Joana Silva'); pg.fill('#fone','85999990000'); pg.fill('#email','j@x.com')
    pg.click('[data-p=varejo]'); print('mensal varejo', pg.input_value('#mensal'), pg.input_value('#impl'), pg.input_value('#fiscal'), pg.input_value('#tef'))
    pg.fill('#estacoes','2'); pg.dispatch_event('#estacoes','change'); pg.fill('#tef','2'); pg.dispatch_event('#tef','change'); print('2 est + 2 tef:', pg.input_value('#mensal'), '(esperado 160+20+120+40=340)')
    pg.select_option('#anual','anual'); print(pg.inner_text('#resumo'))
    pg.click('#salvar')
    pg.click('#gEnv'); pg.wait_for_timeout(800); link=pg.input_value('#saida'); print('link', link, pg.inner_text('#msg'))
    # cliente assina
    cli=ctx.new_page(); cli.on('pageerror',lambda e:erros.append('cli '+str(e)))
    cli.goto(link); cli.wait_for_timeout(400); txt=cli.inner_text('#doc'); print('contrato tem', len(txt),'chars; 07h00:', '23h40' in txt, 'backup:', 'dois backups' in txt, 'TEF 2 maq:', '2 maquineta' in txt)
    cli.click('#ok'); print('sem dados:', cli.inner_text('#err'))
    cli.fill('#nome','Joana da Silva Souza'); cli.fill('#doc2','123.456.789-09'); cli.fill('#mail','j@x.com')
    cv=cli.locator('#cv'); bb=cv.bounding_box(); cli.mouse.move(bb['x']+30,bb['y']+80); cli.mouse.down(); cli.mouse.move(bb['x']+120,bb['y']+40,steps=8); cli.mouse.move(bb['x']+220,bb['y']+110,steps=8); cli.mouse.up()
    cli.click('#ok'); print('sem aceite:', cli.inner_text('#err')); cli.check('#ace'); cli.click('#ok'); cli.wait_for_timeout(800)
    print('err:', cli.inner_text('#err') if cli.locator('#err').count() else '-'); print('após assinar:', cli.inner_text('.ok')[:120].replace('\n',' '))
    cli.screenshot(path='/tmp/kp_assinado.png')
    pg.click('#gSt'); pg.wait_for_timeout(600); print('status:', pg.inner_text('#msg'))
    # reassinar bloqueado
    try: urllib.request.urlopen(urllib.request.Request(link+'/assinar',data=b'{}',headers={'Content-Type':'application/json'}))
    except Exception as e: print('reassinar:', e)
    # nuvem
    pg.click('#gBk'); pg.wait_for_timeout(800); cod=pg.input_value('#saida'); print('cod nuvem', cod[:30], pg.inner_text('#msg'))
    j=json.loads(__import__('base64').urlsafe_b64decode(cod[6:]+'==')); print(j['c'])
    rq=lambda m,u,d=None,t=None: urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:3837'+u,data=d,method=m,headers={'Authorization':'Bearer '+(t or j['t'])}))
    print(rq('PUT','/nuvem/%s/b1.json'%j['c'],b'{"app":"2kstore"}').read())
    print(rq('GET','/nuvem/%s'%j['c']).read()[:120])
    try: rq('GET','/nuvem/%s'%j['c'],t='errado')
    except Exception as e: print('token errado:', e)
    pg.click('#gPrev'); 
    print('erros', erros); b.close()
