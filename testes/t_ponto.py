# Ponto (0.20.0): NSR e hash encadeado, desconsiderar, conferência de integridade, banco de horas e fechamento do mês.
import sys
from playwright.sync_api import sync_playwright
RAIZ = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/2kstore'
erros=[]
def ok(cond, txt):
    print(('OK   ' if cond else 'FALHA'), txt)
    if not cond: erros.append(txt)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome'); pg=b.new_page(viewport={'width':1280,'height':900})
    pg.on('pageerror', lambda e: erros.append('pageerror: '+str(e)))
    pg.goto(f'file://{RAIZ}/index.html'); pg.wait_for_function('window.armazemPronto === true')
    pg.evaluate("sessionStorage.setItem(chaveSessao,'u-0'); localStorage.setItem('2kstore.abertura','off')"); pg.reload(); pg.wait_for_function('window.armazemPronto === true'); pg.wait_for_timeout(1500); pg.evaluate("document.body.classList.contains('sem-sessao') && entrarNoSistema()"); pg.wait_for_timeout(500)
    pg.evaluate("""()=>{ tabela('escalas').salvar({id:'E1', descricao:'COMERCIAL', entrada1:'08:00', saida1:'12:00', entrada2:'13:00', saida2:'17:00', tolAtraso:5, tolExtra:5, seg:true, ter:true, qua:true, qui:true, sex:true, sab:false, dom:false});
      tabela('funcionarios').salvar({id:'F1', nome:'ANA', cpf:'52998224725', escala:'COMERCIAL', ativo:true, admissao:'2026-01-01'});
      tabela('funcionarios').salvar({id:'F2', nome:'BIA', ativo:true}); }""")
    # batida antiga sem NSR (antes da 0.20.0) recebe selo ao abrir a tela
    pg.evaluate("tabela('pontoBatidas').salvar({funcionarioId:'F2', funcionario:'BIA', em:'2026-10-01T08:00:00', tipo:'Entrada', manual:true, motivo:'antiga'})")
    pg.evaluate("location.hash='#pessoas/ponto'"); pg.wait_for_timeout(600)
    ok(pg.evaluate("tabela('pontoBatidas').todos()[0].seqManual")==1, 'lançamento manual antigo recebeu a sequência M1')
    # outubro/2026: 22 dias úteis. Lança 2 dias completos de 8h, 1 dia com 1h extra; resto sem batida
    lanc = [('2026-10-01','08:00','12:00','13:00','17:00'), ('2026-10-02','08:00','12:00','13:00','18:00'), ('2026-10-05','08:03','12:00','13:00','17:00')]
    for d,a,b_,c,e in lanc:
        for t,h in zip(['Entrada','Saída para intervalo','Volta do intervalo','Saída'],[a,b_,c,e]):
            pg.evaluate(f"registrarBatida('F1','{t}',{{em:'{d}T{h}:00'}})")
    l=pg.evaluate("tabela('pontoBatidas').todos().sort((a,b)=>a.nsr-b.nsr).map(b=>[b.nsr,!!b.hash,b.hashAnterior?.length||0])")
    l=[x for x in l if x[0]]
    ok([x[0] for x in l]==list(range(1,13)) and all(x[1] for x in l), f'NSR 1..12 só nas batidas do relógio: {[x[0] for x in l]}')
    ok(all(x[2]==64 for x in l[1:]), 'cada batida ligada à anterior')
    ok(pg.evaluate("conferirIntegridade().ok"), 'integridade ok')
    s=pg.evaluate("saldoDoMes('F1','2026-10')")
    # previsto: 22 dias úteis * 480 = 10560; trabalhado 480+540+477=1497; dia 05 atraso 3 min dentro da tolerância
    ok(s['previsto']==22*480, f"previsto 22 dias × 8h: {s['previsto']}")
    ok(s['trabalhado']==1497, f"trabalhado: {s['trabalhado']}")
    ok(s['saldo']==(480-480)+(540-480)+0-19*480, f"saldo com tolerância de 10 min: {s['saldo']}")
    ok(s['semBatida']==19, f"19 dias de escala sem batida: {s['semBatida']}")
    # desconsiderar
    bid=pg.evaluate("tabela('pontoBatidas').todos().find(b=>b.funcionarioId==='F1' && b.em==='2026-10-02T18:00:00').id")
    pg.evaluate(f"desconsiderarBatida('{bid}','Batida errada')")
    ok(pg.evaluate("tabela('pontoBatidas').todos().length")==13, 'desconsiderar não apaga')
    ok(pg.evaluate("conferirIntegridade().ok"), 'desconsiderar mantém a integridade')
    ok(pg.evaluate("saldoDoMes('F1','2026-10').trabalhado")==1497-540+240, 'horas sem a batida desconsiderada (jornada aberta conta só até a volta)')
    e=pg.evaluate("(()=>{ try { fecharMesPonto('F1','2026-10'); return '' } catch(e){ return e.message } })()"); ok('jornada aberta' in e, 'não fecha com jornada aberta: '+e)
    pg.evaluate("registrarBatida('F1','Saída',{em:'2026-10-02T17:00:00', manual:true, motivo:'correção'})")
    f=pg.evaluate("fecharMesPonto('F1','2026-10')"); ok(f['saldoMes']==pg.evaluate("saldoDoMes('F1','2026-10').saldo") and f['acumulado']==f['saldoMes'], f"mês fechado saldo {f['saldoMes']}")
    e=pg.evaluate("(()=>{ try { registrarBatida('F1','Entrada',{em:'2026-10-20T08:00:00', manual:true, motivo:'x'}); return '' } catch(e){ return e.message } })()"); ok('fechado' in e, 'mês fechado bloqueia lançamento: '+e)
    e=pg.evaluate("(()=>{ try { fecharMesPonto('F1', hoje().slice(0,7)); return '' } catch(e){ return e.message } })()"); ok('já terminou' in e, 'não fecha mês corrente: '+e)
    pg.evaluate("registrarBatida('F1','Entrada',{em:'2026-11-03T08:00:00', manual:true, motivo:'x'}); registrarBatida('F1','Saída',{em:'2026-11-03T17:00:00', manual:true, motivo:'x'})")
    ok(pg.evaluate("saldoAcumuladoAntes('F1','2026-11')")==f['acumulado'], 'acumulado passa para o mês seguinte')
    pg.evaluate("reabrirMesPonto('F1','2026-10')"); ok(not pg.evaluate("mesFechado('F1','2026-10')"), 'reabrir o último mês')
    # adulteração
    pg.evaluate("(()=>{ const b = tabela('pontoBatidas').todos().find(b=>b.nsr===3); localStorage.setItem('x','1'); tabela('pontoBatidas').salvar({id:b.id, em:'2026-10-01T07:00:00'}); })()")
    r=pg.evaluate("conferirIntegridade()"); ok(not r['ok'] and any('NSR 3' in x for x in r['problemas']), f"alteração detectada: {r['problemas']}")
    pg.evaluate("(()=>{ const b = tabela('pontoBatidas').todos().find(b=>b.nsr===5); tabela('pontoBatidas').remover(b.id); })()")
    r=pg.evaluate("conferirIntegridade()"); ok(any('NSR 5' in x and 'apagada' in x for x in r['problemas']), f"batida apagada detectada: {r['problemas']}")
    # abono (feriado de 12/10) tira o dia do previsto
    antes=pg.evaluate("saldoDoMes('F1','2026-10')")
    pg.evaluate("abonarDia('F1','2026-10-12','Feriado nacional')")
    depois=pg.evaluate("saldoDoMes('F1','2026-10')")
    ok(depois['previsto']==antes['previsto']-480 and depois['saldo']==antes['saldo']+480, f"abono tira 8h do previsto: {antes['previsto']} → {depois['previsto']}")
    pg.evaluate("registrarBatida('F1','Entrada',{em:'2026-10-12T09:00:00', manual:true, motivo:'plantão'})")
    ok(pg.evaluate("diaAbonado('F1','2026-10-12')"), 'batida no dia abonado mantém o abono')
    # tela
    pg.evaluate("pontoEstado.func='F1'; pontoEstado.mes='2026-10'; pontoEstado.dia='2026-10-02'; location.hash='#pessoas/funcionarios'"); pg.wait_for_timeout(300); pg.evaluate("location.hash='#pessoas/ponto'"); pg.wait_for_timeout(700)
    t=pg.inner_text('body'); ok('Banco de horas' in t and 'Desconsiderada por' in t and 'NSR' in t and 'Conferir integridade' in t, 'tela mostra NSR, desconsiderada e banco de horas')
    pg.screenshot(path='/tmp/tst/ponto.png', full_page=True)
    rel=pg.evaluate("relatoriosCatalogo.find(r=>r.id==='banco-horas').gerar().colunas.length"); ok(rel==8, 'relatório de banco de horas')
    b.close()
print('\nERROS:', erros if erros else 'nenhum')
sys.exit(1 if erros else 0)
