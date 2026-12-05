# AFD (leiaute 004) e AEJ (leiaute 002) da Portaria 671: posições, CRC-16/KERMIT, hash SHA-256 encadeado,
# contagens do trailer, ISO 8859-1 e linha da assinatura. A conferência é feita aqui em Python, sem usar o código do sistema.
import sys, hashlib
from playwright.sync_api import sync_playwright
RAIZ = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/2kstore'
erros=[]
def ok(cond, txt):
    print(('OK   ' if cond else 'FALHA'), txt)
    if not cond: erros.append(txt)
def crc_kermit(b):
    crc=0
    for x in b:
        crc^=x
        for _ in range(8): crc=(crc>>1)^0x8408 if crc&1 else crc>>1
    return format(crc,'04X')
ok(crc_kermit(b'123456789')=='2189', 'CRC de referência da Portaria (123456789 → 2189) no conferidor')
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome'); pg=b.new_page()
    pg.on('pageerror', lambda e: erros.append('pageerror: '+str(e)))
    pg.goto(f'file://{RAIZ}/index.html'); pg.wait_for_function('window.armazemPronto === true')
    pg.evaluate("sessionStorage.setItem(chaveSessao,'u-0'); localStorage.setItem('2kstore.abertura','off')"); pg.reload(); pg.wait_for_function('window.armazemPronto === true'); pg.wait_for_timeout(1500); pg.evaluate("document.body.classList.contains('sem-sessao') && entrarNoSistema()"); pg.wait_for_timeout(500)
    ok(pg.evaluate("crc16Kermit(bytesLatin1('123456789'))")=='2189', 'CRC-16/KERMIT do sistema: 123456789 → 2189')
    pg.evaluate("""()=>{ armazem.gravar('2kstore.cfg.loja',{...cfgLer('loja'), razao:'Padaria São João LTDA', cnpj:'11.222.333/0001-81'});
      armazem.gravar('2kstore.cfg.ponto',{inpi:'512026001234', devCnpj:'53065669000128', devRazao:'K INFOR SITEMA PDV E DELIVERY LTDA', devEmail:'kinforservicos@gmail.com'});
      tabela('escalas').salvar({id:'E1', codigo:'1', descricao:'COMERCIAL', entrada1:'08:00', saida1:'12:00', entrada2:'13:00', saida2:'17:00', tolAtraso:5, tolExtra:5, seg:true, ter:true, qua:true, qui:true, sex:true});
      tabela('funcionarios').salvar({id:'F1', nome:'JOÃO DA SILVA', cpf:'52998224725', escala:'COMERCIAL', ativo:true, admissao:'2026-10-01'});
      tabela('funcionarios').salvar({id:'F2', nome:'MARIA SOUZA', cpf:'11144477735', escala:'COMERCIAL', ativo:true, admissao:'2026-10-01'});
      const R = (f,t,em,o={}) => registrarBatida(f,t,{em,...o});
      R('F1','Entrada','2026-10-01T08:00:00'); R('F2','Entrada','2026-10-01T08:02:00'); R('F1','Saída para intervalo','2026-10-01T12:00:00'); R('F1','Volta do intervalo','2026-10-01T13:00:00');
      R('F1','Saída','2026-10-01T17:00:00', {manual:true, motivo:'Esqueceu de bater'}); R('F2','Saída','2026-10-01T18:00:00');
      R('F2','Entrada','2026-10-02T08:00:00'); R('F2','Saída','2026-10-02T09:00:00');
      desconsiderarBatida(tabela('pontoBatidas').todos().find(b=>b.em==='2026-10-02T09:00:00').id, 'Bateu sem querer');
      lancarFalta('F1','2026-10-02'); }""")
    afd=pg.evaluate("gerarAfd('2026-10-01','2026-10-31')")
    L=afd['linhas']; print('AFD:', afd['nome'])
    ok(afd['nome']=='AFD51202600123411222333000181REP_P.txt', 'nome do AFD: AFD + INPI + CNPJ + REP_P')
    h=L[0]
    ok(len(h)==302, f'cabeçalho com 302 posições ({len(h)})')
    ok(h[0:9]=='000000000' and h[9]=='1' and h[10]=='1' and h[11:25]=='11222333000181', 'cabeçalho: zeros, tipo 1, CNPJ')
    ok(h[25:39]==' '*14 and h[39:189].rstrip()=='PADARIA SÃO JOÃO LTDA'.replace('Ã','A').replace('ã','a') or h[39:189].rstrip().startswith('PADARIA'), 'cabeçalho: CNO vazio e razão social')
    ok(h[189:206]=='512026001234'.ljust(17), 'cabeçalho: número do INPI (17)')
    ok(h[206:216]=='2026-10-01' and h[216:226]=='2026-10-02', f'cabeçalho: primeira e última data ({h[206:216]} {h[216:226]})')
    ok(len(h[226:250])==24 and h[226:250][10]=='T' and h[226:250][17:19]=='00', f'cabeçalho: data/hora de geração DH ({h[226:250]})')
    ok(h[250:253]=='004' and h[253]=='1' and h[254:268]=='53065669000128' and h[268:298]==' '*30, 'cabeçalho: leiaute 004, CNPJ do desenvolvedor, modelo vazio')
    ok(crc_kermit(h[:298].encode('latin-1'))==h[298:302], f'cabeçalho: CRC-16 confere ({h[298:302]})')
    regs=L[1:-2]
    ok(all(len(r)==137 and r[9]=='7' for r in regs), f'{len(regs)} registros tipo 7 com 137 posições')
    ok(len(regs)==7, 'só as marcações do relógio (o lançamento manual fica fora do AFD; a desconsiderada fica, é marcação original)')
    ok([int(r[0:9]) for r in regs]==list(range(1,8)), 'NSR em sequência 1..7')
    ok(regs[0][10:34]=='2026-10-01T08:00:00-0300', f'DH da marcação ({regs[0][10:34]})')
    ok(regs[0][34:46]=='052998224725', f'CPF em 12 posições com zero à esquerda ({regs[0][34:46]})')
    ok(regs[0][70:72]=='02' and regs[0][72]=='0', 'coletor 02 (navegador) e on-line')
    ant=''; cadeia=True
    for r in regs:
        if hashlib.sha256((r[:73]+ant).encode()).hexdigest()!=r[73:137]: cadeia=False
        ant=r[73:137]
    ok(cadeia, 'hash SHA-256 de cada marcação = campos 1 a 7 + hash da anterior (conferido em Python)')
    t=L[-2]; ok(len(t)==64 and t[:9]=='999999999' and int(t[45:54])==0 and int(t[54:63])==7 and t[63]=='9', f'trailer com 64 posições e 7 registros tipo 7 ({t})')
    ok(L[-1]=='ASSINATURA_DIGITAL_EM_ARQUIVO_P7S'.ljust(100), 'última linha: assinatura digital (100 posições)')
    ok(all(len(x.encode('latin-1', 'strict'))==len(x) for x in L), 'tudo cabe em ISO 8859-1')
    aej=pg.evaluate("gerarAej('2026-10-01','2026-10-31')"); A=aej['linhas']; print('AEJ:', aej['nome']); print('\n'.join(A[:12]))
    tipos=[x.split('|')[0] for x in A[:-1]]
    ok(A[0].split('|')[0]=='01' and A[0].split('|')[-1]=='002' and A[0].split('|')[2]=='11222333000181', 'AEJ 01: empregador e versão 002')
    ok(A[1]=='02|1|3|512026001234', 'AEJ 02: REP-P com o número do INPI')
    r3=[x for x in A if x.startswith('03|')]; ok(r3==['03|1|52998224725|JOAO DA SILVA','03|2|11144477735|MARIA SOUZA'], f'AEJ 03: vínculos {r3}')
    ok([x for x in A if x.startswith('04|')]==['04|1-COMERCIAL|480|0800|1200|1300|1700'], 'AEJ 04: horário contratual')
    r5=[x.split('|') for x in A if x.startswith('05|')]
    ok(len(r5)==8, f'AEJ 05: 8 marcações (incluídas, originais e desconsideradas): {len(r5)}')
    m=[x for x in r5 if x[1]=='1' and x[2].startswith('2026-10-01T17')][0]
    ok(m[3]=='' and m[4]=='S' and m[5]=='002' and m[6]=='I' and m[8]=='Esqueceu de bater', f'lançamento manual vai como I com motivo: {m}')
    d=[x for x in r5 if x[4]=='D'][0]; ok(d[6]=='O' and d[8]=='Bateu sem querer', f'desconsiderada vai como D com motivo: {d}')
    e1=[x for x in r5 if x[1]=='1' and x[2].startswith('2026-10-01T08')][0]; ok(e1[4]=='E' and e1[5]=='001' and e1[7]=='1-COMERCIAL' and e1[3]=='1', f'1ª entrada leva o código do horário: {e1}')
    r7=[x.split('|') for x in A if x.startswith('07|')]
    ok(['07','1','2','2026-10-02','',''] in r7, 'AEJ 07: falta injustificada')
    ok(any(x[2]=='3' and x[4] and x[5] in ('1','2') for x in r7), 'AEJ 07: movimentos do banco de horas com minutos e tipo')
    ok(not any(x[1]=='1' and x[2]=='3' and x[3]=='2026-10-02' for x in r7), 'dia de falta não vai também como débito no banco')
    ok([x for x in A if x.startswith('08|')][0].startswith('08|2kStore|'), 'AEJ 08: programa e desenvolvedor')
    t9=A[-2].split('|'); cont=[str(tipos.count(k)) for k in ['01','02','03','04','05','06','07','08']]
    ok(t9[0]=='99' and t9[1:]==cont, f'AEJ 99: contagens conferem {t9[1:]}')
    ok(A[-1]=='ASSINATURA_DIGITAL_EM_ARQUIVO_P7S'.ljust(100), 'AEJ: última linha de assinatura')
    # erros orientados
    e=pg.evaluate("(()=>{ tabela('funcionarios').salvar({id:'F2', cpf:''}); try { gerarAej('2026-10-01','2026-10-31'); return '' } catch(e) { return e.message } })()"); ok('sem CPF' in e, 'AEJ recusa funcionário sem CPF: '+e)
    # comprovante (art. 79) e atestado (art. 89)
    pg.evaluate("tabela('funcionarios').salvar({id:'F2', cpf:'11144477735'}); armazem.gravar('2kstore.cfg.loja',{...cfgLer('loja'), endereco:'Rua A', numero:'10', bairro:'Centro', cidade:'Fortaleza', uf:'CE'})")
    c=pg.evaluate("htmlComprovantePonto(tabela('pontoBatidas').todos().find(b=>b.nsr===1))")
    itens=['Comprovante de Registro de Ponto do Trabalhador','NSR:</b> 000000001','Empregador','CNPJ','Local:</b> Rua A, 10','Trabalhador:</b> JOÃO DA SILVA','CPF:</b> 52998224725','Data e hora:</b> 01/10/2026 08:00','Registro no INPI:</b> 512026001234','Hash SHA-256']
    ok(all(i in c for i in itens), 'comprovante tem os itens I a VIII do art. 79: '+str([i for i in itens if i not in c]))
    h=pg.evaluate("tabela('pontoBatidas').todos().find(b=>b.nsr===1).hash"); ok(h in c, 'comprovante traz o hash completo')
    m=pg.evaluate("htmlComprovantePonto(tabela('pontoBatidas').todos().find(b=>b.manual))"); ok('LANÇAMENTO MANUAL' in m and 'Comprovante de Registro' not in m, 'lançamento manual não sai como comprovante')
    e=pg.evaluate("(()=>{ try { gerarAtestadoPonto(); return '' } catch(e) { return e.message } })()"); ok('responsável técnico' in e, 'atestado pede os responsáveis: '+e)
    pg.evaluate("armazem.gravar('2kstore.cfg.ponto',{...pontoCfg(), respLegalNome:'GLEISON FORTE', respLegalCpf:'52998224725', respTecNome:'TECNICO TESTE', respTecCpf:'11144477735'}); window._imp=[]; window.imprimirHtml=function(h,t){ window._imp.push([String(t),String(h)]) }; 0")
    pg.evaluate("gerarAtestadoPonto()"); a=pg.evaluate("window._imp[0]")
    ok(a and a[0].startswith('Atestado') and 'Tipo do REP/PTRP' in a[1] and 'REP-P' in a[1] and 'PTRP' in a[1] and '512026001234' in a[1] and 'PADARIA' in a[1] and 'MINUTA' not in a[1], 'atestado REP-P e PTRP com INPI e destinatária, sem marca de minuta')
    pg.evaluate("armazem.gravar('2kstore.cfg.ponto',{...pontoCfg(), inpi:''}); window._imp=[]"); pg.evaluate("gerarAtestadoPonto()")
    ok('MINUTA' in pg.evaluate("window._imp[0][1]"), 'sem INPI o atestado sai como MINUTA')
    pg.evaluate("armazem.gravar('2kstore.cfg.ponto',{...pontoCfg(), inpi:'512026001234'})")
    pg.evaluate("location.hash='#pessoas/ponto'"); pg.wait_for_timeout(700)
    ok(all(x in pg.inner_text('body') for x in ['Gerar AFD','Gerar AEJ','Atestado técnico']), 'botões na tela do ponto')
    b.close()
print('\nERROS:', erros if erros else 'nenhum')
sys.exit(1 if erros else 0)
