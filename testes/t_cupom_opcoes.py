"""Cupom do cliente: desconto, acréscimo, tara e observação saem ou não (Configurações do PDV › Cupom). python3 testes/t_cupom_opcoes.py"""
import os,sys
from playwright.sync_api import sync_playwright
R=os.path.abspath(os.path.join(os.path.dirname(__file__), '..')); F=[]
def ok(c,t):
    print(('OK   ' if c else 'FALHA'),t); 
    if not c: F.append(t)
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(); er=[]; pg.on('pageerror',lambda e: er.append(str(e)))
    pg.goto('file://'+R+'/index.html'); pg.wait_for_function('window.armazemPronto === true')
    pg.evaluate("sessionStorage.setItem(chaveSessao,'u-0'); localStorage.setItem('2kstore.abertura','off')"); pg.reload(); pg.wait_for_function('window.armazemPronto === true'); pg.wait_for_timeout(1000)
    v="({numero:9, data:new Date().toISOString(), total:5675, desconto:500, entrega:{taxa:500}, pagamentos:[], itens:[{descricao:'ACAI', codigo:'1', qtd:0.5, preco:4990, desconto:0, tara:{nome:'Tigela', kg:0.045, valor:225}}, {descricao:'CAMISA', codigo:'2', qtd:1, preco:3000, desconto:500, obs:'sem etiqueta'}]})"
    h=pg.evaluate(f"cupomVenda({v})").replace('\xa0',' ')
    ok('Tara Tigela' in h and 'Obs.: sem etiqueta' in h and '25,00' in h and 'Descontos' in h and 'Taxa de entrega' in h, 'padrão: desconto, acréscimo, tara e observação saem no cupom')
    pg.evaluate("armazem.gravar('2kstore.cfg.pdv', {...cfgLer('pdv'), cupDesconto:false, cupAcrescimo:false, cupTara:false, cupObs:false})")
    h=pg.evaluate(f"cupomVenda({v})").replace('\xa0',' ')
    ok('Tara' not in h and 'Obs.' not in h and 'Descontos' not in h and 'Taxa de entrega' not in h and '25,00' in h, 'desligados: nada disso sai, o item mostra o valor já com desconto (R$ 25,00)')
    print(er); b.close()
sys.exit(1 if F or er else 0)
