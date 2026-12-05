import os
import json
from playwright.sync_api import sync_playwright
erros=[]
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1280,'height':900}); pg.on('pageerror',lambda e:erros.append(str(e)))
    pg.goto('file://' + os.path.abspath(os.path.join(os.path.dirname(__file__), '..')) + '/index.html'); pg.wait_for_function('window.armazemPronto === true')
    pg.evaluate("sessionStorage.setItem(chaveSessao,'u-0'); localStorage.setItem('2kstore.abertura','off')"); pg.reload(); pg.wait_for_function('window.armazemPronto === true'); pg.wait_for_timeout(1500); pg.evaluate("document.body.classList.contains('sem-sessao') && entrarNoSistema()")
    pg.evaluate("""()=>{ const h=hoje(); armazem.gravar('2kstore.cfg.fiscalPonte',{});
     const mk=(n,tec,st,val,ent,def,tipo,marca,extra={})=>tabela('ordensServico').salvar({numero:n,entradaDia:h,status:st,cliente:'Cliente '+n,fone:'859999900'+n,tecnico:tec,defeito:def,equipamento:{tipo,marca,modelo:'X'},garantiaDias:90,itens:[{tipo:'servico',descricao:'Mão de obra',qtd:1,preco:val},{tipo:'peca',descricao:'Tela',qtd:1,preco:val,custo:Math.round(val/2)}],historico:[{em:new Date().toISOString(),status:'orcamento'}],...extra});
     mk(1,'João','entregue',8000,0,'Tela quebrada','Celular','Samsung',{entregueEm:new Date().toISOString(),vendaId:'v1'}); mk(2,'João','em-reparo',5000,0,'Não liga','Celular','Samsung'); mk(3,'Maria','orcamento',12000,0,'Tela quebrada','Notebook','Dell',{previsao:'2026-11-01'}); mk(4,'Maria','reprovado',3000,0,'Lento','Notebook','Dell'); mk(5,'Maria','entregue',7000,0,'Não liga','TV','LG',{entregueEm:new Date().toISOString(),vendaId:'v2'});
     const nf=(n,m,st,tot,dest)=>tabela('notasFiscais').salvar({modelo:m,serie:1,numero:n,status:st,emissao:new Date().toISOString(),total:tot,destinatario:dest,documento:'12345678900',ambiente:'Produção',motivo:st==='rejeitada'?'Rejeição 539':'',cstat:st==='rejeitada'?'539':'',vendaId:'vx'+n});
     nf(1,65,'autorizada',5000,''); nf(2,65,'autorizada',7000,''); nf(5,65,'autorizada',3000,''); nf(6,55,'autorizada',20000,'Empresa X'); nf(7,65,'rejeitada',900,''); nf(8,65,'cancelada',1500,'');
     tabela('nfse').salvar({osId:'o1',numeroRps:1,status:'emitida',numeroNota:'10',tomador:'Cliente 1',tomadorDoc:'111',valor:8000,aliquota:2,emDia:h,osNumero:1});
     tabela('nfse').salvar({osId:'o9',numeroRps:2,status:'erro',motivo:'Falha',tomador:'Cliente 9',valor:3000,aliquota:2,emDia:h});
     tabela('vendas').salvar({id:'v1',status:'concluida',data:new Date().toISOString(),total:16000,numero:1,itens:[]}); }""")
    ids=pg.evaluate("relatoriosServicos.map(r=>r.id)"); print(len(ids),'relatórios')
    for i in ids:
        r=pg.evaluate("(i)=>{const r=relatoriosServicos.find(x=>x.id===i).gerar(); return {t:r.titulo,n:r.linhas.length,g:!!(r.grafico||r.graficos), cols:r.colunas.length, w:r.linhas.every(l=>l.length===r.colunas.length)}}",i); print(i, r)
    pg.evaluate("abrirRelatorio(relatoriosServicos.find(x=>x.id==='os-defeitos').gerar())"); pg.wait_for_timeout(400); pg.screenshot(path='/tmp/rel_os.png')
    pg.evaluate("abrirRelatorio(relatoriosServicos.find(x=>x.id==='fis-resumo').gerar())"); pg.wait_for_timeout(400); pg.screenshot(path='/tmp/rel_fis.png')
    # PDFs
    import base64
    for i in ['os-painel','os-faturamento','fis-dia','nfse-iss','fis-resumo']:
        d=pg.evaluate("async(i)=>{const b=relatorioPdf(relatoriosServicos.find(x=>x.id===i).gerar()); const a=new Uint8Array(await b.arrayBuffer()); let s=''; for(const x of a) s+=String.fromCharCode(x); return btoa(s)}",i)
        open(f'/tmp/{i}.pdf','wb').write(base64.b64decode(d))
    print('erros', erros); b.close()
