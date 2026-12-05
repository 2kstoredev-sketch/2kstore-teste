import sys, os
# Migração do RP Food lendo o backup do PostgreSQL no navegador. Precisa de um backup real do RP (NÃO vai para o repositório: tem dados de clientes):
#   RP_BACKUP=BKP_12_01_2026_13_10.zip python3 testes/t_rp_backup.py
# Opcionais: RP_CUSTOM (mesmo banco em pg_dump -Fc) e RP_RUIM (backup corrompido, para conferir o aviso).
RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
ZIP, CUSTOM, RUIM = os.environ.get('RP_BACKUP', ''), os.environ.get('RP_CUSTOM', ''), os.environ.get('RP_RUIM', '')
if not os.path.exists(ZIP): print('Informe RP_BACKUP'); sys.exit(0)
from playwright.sync_api import sync_playwright
falhas = []; erros = []
def confere(n, c, x=''):
    print(('OK   ' if c else 'FALHA'), n, x)
    if not c: falhas.append(n)
def entrar(pg):
    pg.goto('file://' + RAIZ + '/index.html'); pg.wait_for_function('window.armazemPronto === true')
    pg.evaluate("localStorage.clear(); armazem._mem.clear(); indexedDB.deleteDatabase('2kstore-dados'); sessionStorage.setItem(chaveSessao,'u-0'); localStorage.setItem('2kstore.abertura','off')"); pg.wait_for_timeout(400)
    pg.reload(); pg.wait_for_function('window.armazemPronto === true'); pg.wait_for_timeout(1200)
    pg.evaluate("document.body.classList.contains('sem-sessao') && entrarNoSistema()"); pg.wait_for_timeout(300)
    pg.evaluate("location.hash='#configuracoes/migracao'"); pg.wait_for_timeout(500)
    pg.click('[data-fonte=rp]'); pg.wait_for_timeout(300)
RESUMO = "({p:ksEstado.dados.produtos.length,c:ksEstado.dados.clientes.length,f:ksEstado.dados.fornecedores.length,sis:ksEstado.sistema,loja:ksEstado.dados.loja,est:Math.round(ksEstado.dados.produtos.reduce((s,x)=>s+x.estoque,0)*1000)/1000})"
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 1300, 'height': 900})
    pg.on('pageerror', lambda e: erros.append(str(e)))
    entrar(pg)
    pg.set_input_files('#ksArq', ZIP); pg.wait_for_selector('#ksImportar', timeout=180000)
    d = pg.evaluate(RESUMO); print(d)
    confere('zip do RP: 537 produtos + 52 tamanhos, 3 clientes, 2 fornecedores', d['p'] == 589 and d['c'] == 3 and d['f'] == 2 and d['sis'] == 'RP Food')
    confere('estoque somado igual ao banco', abs(d['est'] - (-98237.6)) < 0.01)
    confere('loja', d['loja']['nome'] == 'MOTO HALL' and d['loja']['cidade'] == 'FORTALEZA' and d['loja']['uf'] == 'CE')
    pz = pg.evaluate("ksEstado.dados.produtos.filter(x=>/^13(-|$)/.test(x.codigo)).map(x=>[x.codigo,x.descricao,x.precoVarejo,x.categoria,x.setor])"); print(pz)
    confere('pizza com tamanhos', ['13', 'PIZZA CALABRESA PICANTE', 65.9, 'MOTO PIZZA', 'Produção 1'] in pz and ['13-M', 'PIZZA CALABRESA PICANTE (Média)', 48.9, 'MOTO PIZZA', 'Produção 1'] in pz)
    cl = pg.evaluate("ksEstado.dados.clientes[0]"); print(cl)
    confere('cliente com endereço', cl['nome'] == 'GLEISON FORTE' and cl['cidade'] == 'FORTALEZA' and cl['ibge'] == '2304400' and cl['numero'] == '1501')
    pg.screenshot(path='/tmp/rp-previa.png', full_page=True)
    pg.click('#ksImportar'); pg.wait_for_timeout(300); pg.click('#confirmaOk'); pg.wait_for_timeout(4000)
    r = pg.evaluate("ksEstado.resultado"); print({k: {x: v[x] for x in ['criados', 'atualizados', 'pulados', 'avisos']} | {'erros': len(v['erros'])} for k, v in r.items()})
    confere('importou tudo sem erro', r['produtos']['criados'] == 589 and not any(v['erros'] for v in r.values()))
    conf = pg.evaluate("ksEstado.conferencia"); print(conf)
    confere('conferência bate', conf and all(l['bate'] for l in conf))
    confere('tela fala do RP Food', 'Conferência RP Food × 2kStore' in pg.inner_text('body'))
    pg.screenshot(path='/tmp/rp-resultado.png', full_page=True)
    if os.path.exists(CUSTOM):
        entrar(pg); pg.set_input_files('#ksArq', CUSTOM); pg.wait_for_selector('#ksImportar', timeout=180000)
        d2 = pg.evaluate(RESUMO); confere('backup custom (pg_dump -Fc) dá o mesmo resultado', d2 == d, d2)
    if os.path.exists(RUIM):
        entrar(pg); pg.set_input_files('#ksArq', RUIM)
        pg.wait_for_function("/danificado|incompleto/.test(document.getElementById('aviso').textContent)", timeout=60000)
        confere('backup corrompido avisa', True, pg.text_content('#aviso'))
    entrar(pg); pg.click('[data-fonte=kstore]'); pg.wait_for_timeout(300)
    confere('tela do KStore continua', 'Banco do KStore (.FDB)' in pg.inner_text('body'))
    print('erros', erros); b.close()
sys.exit(1 if falhas or erros else 0)
