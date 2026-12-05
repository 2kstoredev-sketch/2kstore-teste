'use strict';
// Documentos impressos da 2kStore e da 2Kcloud (mesmo arquivo nos dois sistemas):
//  • fiscais: DANFE da NF-e (retrato, retrato com letra grande, paisagem), DANFE da NFC-e (80 mm, 80 mm letra grande, 58 mm),
//    DAMDFE com QR Code (retrato e letra grande) e DANFSe/espelho da NFS-e com QR Code;
//  • não fiscais: recibo (A4, meia folha, bobina) e cupom de conferência (clássico, moderno, letra grande, compacto).
// Todos levam a logo da loja (quando cadastrada) e a assinatura K'INFOR no rodapé. Nos fiscais a assinatura fica fora dos quadros
// obrigatórios do leiaute da SEFAZ (é a "mensagem de interesse do contribuinte" / rodapé, como o "Desenvolvido por" do ACBr).
// Nada aqui usa estilo embutido (style=""): só classes e atributos width/height, porque a 2Kcloud bloqueia estilo embutido (CSP).

// ---------- ligação com o sistema que usa o arquivo ----------
const KINFOR = {nome:"K'INFOR Sistema PDV e Delivery", tel:'(85) 98765-3651 | Financeiro (85) 98590-9766', site:'www.kinfor.com.br', insta:'@kinforsistema', lema:'Tecnologia que impulsiona seu negócio!'};
const DOC = {
 prefs:() => ({}),                    // a 2kStore e a 2Kcloud trocam por suas preferências gravadas
 loja:() => ({}),                     // {nome, razao, cnpj, ie, endereco, cidade, uf, fone, logo}
 sistema:() => (typeof versao !== 'undefined' ? (String(versao).startsWith('2K') ? versao : '2kStore ' + versao) : ''),
 marca:() => (typeof MARCA_JPG !== 'undefined' ? MARCA_JPG : '/kinfor-banner.jpg')
};
const MODELOS_DOC = {
 nfe:{nome:'DANFE da NF-e', lista:[['retrato', 'Retrato (padrão)'], ['retrato-grande', 'Retrato com letra grande'], ['paisagem', 'Paisagem (folha deitada)']]},
 nfce:{nome:'DANFE da NFC-e', lista:[['padrao', 'Bobina 80 mm (padrão)'], ['sans', 'Bobina 80 mm, letra Arial mais nítida'], ['grande', 'Bobina 80 mm com letra grande'], ['58', 'Bobina 58 mm (compacto)']]},
 mdfe:{nome:'DAMDFE (MDF-e)', lista:[['retrato', 'Retrato (padrão)'], ['retrato-grande', 'Retrato com letra grande']]},
 nfse:{nome:'NFS-e (DANFSe)', lista:[['padrao', 'A4 (padrão)'], ['grande', 'A4 com letra grande']]},
 recibo:{nome:'Recibo', lista:[['a4', 'Folha A4'], ['a4-2vias', 'Duas vias na mesma folha A4'], ['a5', 'Meia folha (A5)'], ['bobina', 'Bobina 80 mm']]},
 venda:{nome:'Pedido de venda / romaneio A4 (não fiscal)', lista:[['a4', 'Folha A4 (uma via)'], ['a4-2vias', 'Duas vias na mesma folha A4 (cliente e loja)']]},
 producao:{nome:'Via da cozinha / produção (sem preço)', lista:[['padrao', 'Padrão'], ['tabela', 'Tabela QTDE | DESCRIÇÃO'], ['grande', 'Letra grande'], ['gigante', 'Letra gigante com destaques'], ['faixa', 'Produto em faixa preta']]},
 fechamento:{nome:'Fechamento de caixa (conferência)', lista:[['simples', 'Simples: totais e conferência das formas (80 mm)'], ['kstore', 'Tradicional K\'INFOR / KStore (80 mm, letra de máquina)'], ['totalizador', 'Totalizador por forma, saldo e gaveta (80 mm)'],
  ['varejo', 'Varejo e atacado: canais, formas e gaveta (80 mm)'], ['restaurante', 'Restaurante e delivery: canais, formas, delivery, mesas em aberto e gaveta (80 mm)'],
  ['padrao', 'Moderno K\'INFOR (80 mm)'], ['blocos', 'Blocos com faixa preta (80 mm)'], ['grande', 'Letra grande (80 mm)'], ['completo', 'Completo: entradas, saídas, posição financeira, produtos, auditoria (80 mm)'], ['a4kinfor', 'Folha A4 K\'INFOR: canais, recebimentos e gaveta'], ['a4', 'Folha A4 com tabelas']]},
 cupom:{nome:'Cupom de conferência (não fiscal)', lista:[['classico', 'Clássico'], ['moderno', 'Moderno (faixa escura e total em caixa)'], ['destaque', 'Destaque (logo grande e total gigante)'], ['detalhado', 'Detalhado (colunas: código, qtd., unitário, total)'], ['elegante', 'Elegante (letra serifada, linhas duplas)'], ['grande', 'Letra grande'], ['compacto', 'Compacto (economiza papel)'], ['kstore', 'Tradicional K’INFOR (como o KStore; mostra o delivery)'], ['caixas', 'Em caixas com faixas pretas (estilo app de delivery)']]}
};
const DOC_PADRAO = {nfe:'retrato', nfce:'padrao', mdfe:'retrato', nfse:'padrao', recibo:'a4', venda:'a4', producao:'padrao', fechamento:'kstore', cupom:'classico', logoLoja:true, logoCupom:true, assinatura:'completa', qrNfe:false,
 cupCabecalho:'completo', cupCodigo:true, cupBarras:false, cupAgrupar:false, cupDescricao:'completa', cupPessoas:true,
 fechImprimir:'auto', fechCopias:1, fechSecoes:null, fechBloqPendentes:false};
// O que pode sair no fechamento de caixa (o cliente marca nas configurações). [chave, nome, marcado de fábrica]
const SECOES_FECHAMENTO = [['resumo', 'Totais (bruto, descontos, acréscimos, líquido)', true], ['formas', 'Formas de pagamento (sistema)', true], ['declarado', 'Valores informados pelo operador e diferença', true],
 ['movimentos', 'Fundo de caixa, reforços e sangrias', true], ['modulos', 'Vendas por módulo (balcão, mesa, comanda, delivery)', true], ['servico', 'Taxa de serviço e couvert por garçom', true],
 ['vendaforma', 'Total de vendas por forma de pagamento (valor e quantidade)', true], ['atendimentos', 'Quantidade de atendimentos (balcão, mesa, comanda, delivery) e média', true], ['entregadores', 'Entregadores (entregas e taxas)', false],
 ['vendedores', 'Vendas por vendedor', false], ['produtos', 'Produtos vendidos', false], ['categorias', 'Vendas por categoria (grupo)', false], ['cancelamentos', 'Cancelamentos por módulo: vendas, mesas, comandas e deliveries cancelados e itens cancelados (quantidade e valor)', true], ['cancelItens', 'Lista dos itens cancelados (quais itens, de qual mesa/comanda/venda, motivo e quem)', true],
 ['descontos', 'Vendas com desconto', false], ['auditoria', 'Auditoria do caixa (exclusões de produto com motivo, descontos, sangrias, reaberturas...)', false], ['pendentes', 'Atendimentos pendentes no fechamento (mesas, comandas, deliveries e vendas salvas em aberto, com o total)', true], ['estatisticas', 'Estatísticas (quantidade de vendas, itens, ticket médio, horário)', true], ['assinatura', 'Linhas para assinatura do operador e do conferente', true]];
const secoesFechamento = p => ({...Object.fromEntries(SECOES_FECHAMENTO.map(([k, , d]) => [k, d])), ...(p.fechSecoes || {})});
const docPrefs = () => ({...DOC_PADRAO, ...(DOC.prefs() || {})});
const modeloDoc = (tipo, m) => { const l = MODELOS_DOC[tipo].lista; return l.some(x => x[0] === m) ? m : (l.some(x => x[0] === docPrefs()[tipo]) ? docPrefs()[tipo] : l[0][0]); };

// Na loja os dados fiscais vêm da configuração fiscal; na 2Kcloud, do próprio INI enviado (Emitente).
const lojaDoc = () => (typeof fiscalLoja === 'function' ? fiscalLoja() : {});
// INI do ACBr → {secao:{chave:valor}}
function lerIniDoc(txt) {
 const o = {}; let s = null;
 for (const l of String(txt || '').split(/\r?\n/)) { const m = /^\[(.+)\]$/.exec(l.trim()); if (m) { s = o[m[1]] = {}; continue; } const i = l.indexOf('='); if (s && i > 0) s[l.slice(0, i).trim()] = l.slice(i + 1).trim(); }
 return o;
}
// Código de barras Code 128 (conjunto C, só dígitos), usado na chave de acesso do DANFE e do DAMDFE.
const C128 = '212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232'.split(' ');
function code128cSvg(digitos, altura = 40) {
 const d = soDigitos(digitos); if (!d || d.length % 2) return '';
 const cod = [105]; for (let i = 0; i < d.length; i += 2) cod.push(Number(d.slice(i, i + 2)));
 cod.push(cod.reduce((s, c, i) => s + c * (i || 1), 0) % 103);
 const padrao = cod.map(c => C128[c]).join('') + '2331112';
 let x = 10, barras = ''; [...padrao].forEach((w, i) => { const l = Number(w); if (i % 2 === 0) barras += `<rect x="${x}" y="0" width="${l}" height="${altura}"/>`; x += l; });
 return `<svg class="barras128" viewBox="0 0 ${x + 10} ${altura}" preserveAspectRatio="none" width="100%" height="${altura}" aria-hidden="true">${barras}</svg>`;
}
const qrImg = (txt, cls = 'qr') => txt && typeof QR !== 'undefined' ? `<img class="${cls}" src="${QR.png(txt, 300)}" alt="QR Code">` : '';
const chaveFmt = c => String(c || '').replace(/(\d{4})/g, '$1 ').trim();
const docFmt = d => { d = soDigitos(d); return d.length === 11 ? d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : d.length === 14 ? d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5') : d; };
const num2 = v => (Number(v) || 0).toLocaleString('pt-BR', {minimumFractionDigits:2, maximumFractionDigits:2});
const num4 = v => (Number(v) || 0).toLocaleString('pt-BR', {minimumFractionDigits:0, maximumFractionDigits:4});
const dinDoc = c => 'R$ ' + num2((Number(c) || 0) / 100);
const quandoDoc = d => d ? new Date(d).toLocaleString('pt-BR', {timeZone:'America/Fortaleza'}) : '';
const homolog = amb => amb && amb !== 'Produção' && amb !== '1' ? '<div class="homolog">EMITIDA EM AMBIENTE DE HOMOLOGAÇÃO — SEM VALOR FISCAL</div>' : '';
const itensIni = I => Object.keys(I).filter(k => /^Produto\d{3}$/.test(k)).sort().map(k => ({...I[k], icms:I['ICMS' + k.slice(7)] ?? {}, ipi:I['IPI' + k.slice(7)] ?? {}}));

// ---------- logo da loja e assinatura K'INFOR ----------
// Logo da loja no cabeçalho; sem logo cadastrada, os documentos não fiscais usam a da K'INFOR.
function logoDoc(comReserva = false, cls = 'logo-loja', termica = false) {
 const p = docPrefs(), l = DOC.loja() || {}, img = termica ? l.logoTermica || l.logo : l.logo;
 if (p.logoLoja && img) return `<img class="${cls}" src="${esc(img)}" alt="">`;
 return comReserva ? `<img class="${cls} reserva" src="${esc(DOC.marca())}" alt="K'INFOR">` : '';
}
// Assinatura K'INFOR (quem fez o sistema e o telefone do suporte): uma linha discreta no fim do documento.
// A4: logo pequena ao lado do texto. Bobina (80/58 mm): só texto, sem imagem, para não gastar papel.
function assinaturaKinfor(extra = '', estreito = false) {
 const p = docPrefs(), ex = extra ? `<div class="ass-extra">${esc(extra)}</div>` : '';
 if (estreito) return `<div class="ass-k estreito" data-kinfor="1">${ex}<div>Sistema ${esc(DOC.sistema())} · K'INFOR</div><div>${esc(KINFOR.tel.split(' | ')[0])} · ${esc(KINFOR.site)}</div></div>`;
 return `<div class="ass-k" data-kinfor="1">${ex}<div class="ass-linha">${p.assinatura === 'texto' ? '' : `<img src="${esc(DOC.marca())}" alt="K'INFOR Sistema PDV e Delivery">`}<div class="ass-txt">Sistema ${esc(DOC.sistema())} · ${esc(KINFOR.nome)}<br>${esc(KINFOR.tel)} · ${esc(KINFOR.site)} · ${esc(KINFOR.insta)}</div></div></div>`;
}
const CSS_ASS = `.ass-k{margin-top:6px;padding-top:3px;border-top:1px dotted #999;text-align:center;font:7px/1.3 Arial,Helvetica,sans-serif;color:#555;page-break-inside:avoid}
.ass-k .ass-linha{display:flex;align-items:center;justify-content:center;gap:6px}.ass-k img{height:22px;width:auto;object-fit:contain}.ass-k .ass-txt{text-align:left}
.ass-k.estreito{font-size:7.5px;border-top:1px dashed #000;color:#000}.ass-k .ass-extra{font-weight:bold;margin-bottom:2px;font-size:8px}
.logo-loja{max-height:52px;max-width:120px;object-fit:contain}`;

// ---------- quadros do DANFE/DAMDFE (tabelas com width, sem estilo embutido) ----------
const cel = (r, v, w = '', cls = '') => `<td${w ? ` width="${w}%"` : ''}${cls ? ` class="${cls}"` : ''}><span class="r">${esc(r)}</span><span class="v">${v}</span></td>`;
const linha = (...cels) => `<table class="g"><tr>${cels.join('')}</tr></table>`;
const tituloDoc = t => `<h4>${esc(t)}</h4>`;
const CSS_DANFE = `.danfe{font:9px Arial,Helvetica,sans-serif;color:#000}.danfe table{width:100%;border-collapse:collapse;table-layout:auto}
.danfe td,.danfe th{border:1px solid #000;padding:2px 3px;vertical-align:top}.danfe .r{font-size:6.5px;text-transform:uppercase;display:block;color:#222}
.danfe .v{font-size:9.5px;font-weight:bold;display:block;min-height:11px;word-break:break-word}.danfe h4{font-size:7.5px;margin:5px 0 1px;text-transform:uppercase}
.danfe .g{margin-top:-1px}.danfe .itens th{font-size:6.5px;background:#eee}.danfe .itens td{font-size:7.5px}.danfe .n{text-align:right}.danfe .c{text-align:center}
.danfe .tit{font-size:12px;font-weight:bold}.danfe .grande-tit{font-size:14px;font-weight:bold}.danfe .emit{display:flex;gap:6px;align-items:center}.danfe .emit .logo-loja{max-height:48px;max-width:90px}
.danfe .qr{width:96px;height:96px;display:block;margin:2px auto}.danfe .qr-peq{width:64px;height:64px;float:right;margin-left:4px}.danfe .alto{height:56px}.danfe .alto2{height:36px}
.danfe .mono{font-family:"Courier New",monospace}.danfe .sel{border:1px solid #000;padding:0 4px}.danfe .barras128{display:block}
.homolog{border:2px solid #000;text-align:center;font-weight:bold;font-size:11px;padding:3px;margin:4px 0}
.danfe.m-retrato-grande{font-size:11px}.danfe.m-retrato-grande .r{font-size:8px}.danfe.m-retrato-grande .v{font-size:12px;min-height:14px}.danfe.m-retrato-grande h4{font-size:9px}
.danfe.m-retrato-grande .itens th{font-size:8px}.danfe.m-retrato-grande .itens td{font-size:10px}.danfe.m-retrato-grande .tit{font-size:14px}
.danfe.m-paisagem .pais{display:flex;gap:2mm;align-items:stretch}.danfe.m-paisagem .canhoto-v{width:17mm;border:1px solid #000;writing-mode:vertical-rl;transform:rotate(180deg);padding:2px;font-size:7px;display:flex;justify-content:space-between}
.danfe.m-paisagem .corpo{flex:1;min-width:0}.danfe.m-paisagem .itens td{font-size:8px}.danfe.m-paisagem .itens th{font-size:7px}`;
const paginaDoc = (tipo, modelo) => tipo === 'nfe' && modelo === 'paisagem' ? '@page{size:A4 landscape;margin:6mm}' : tipo === 'nfce' || tipo === 'cupom' || tipo === 'producao' || (tipo === 'fechamento' && !modelo.startsWith('a4')) || (tipo === 'recibo' && modelo === 'bobina') ? `@page{size:${modelo === '58' ? 58 : 80}mm auto;margin:3mm}` : tipo === 'recibo' && modelo === 'a5' ? '@page{size:A5 landscape;margin:8mm}' : '@page{size:A4;margin:7mm}';

// ---------- DANFE da NF-e (modelo 55) ----------
function danfeNfeHtml(n, modelo) {
 modelo = modeloDoc('nfe', modelo);
 const I = lerIniDoc(n.ini), id = I.Identificacao ?? {}, e = I.Emitente ?? {}, d = I.Destinatario ?? {}, itens = itensIni(I), l = lojaDoc(), T = I.Total ?? {}, tr = I.Transportador ?? {}, p = docPrefs();
 const soma = k => itens.reduce((s, i) => s + Number(i[k] || 0), 0), somaI = (g, k) => itens.reduce((s, i) => s + Number(i[g][k] || 0), 0);
 const vProd = soma('vProd'), vDesc = soma('vDesc'), vOutro = soma('vOutro'), vFrete = Number(T.vFrete || soma('vFrete')), vSeg = Number(T.vSeg || soma('vSeg')), vIPI = somaI('ipi', 'vIPI');
 const vBC = somaI('icms', 'vBC'), vICMS = somaI('icms', 'vICMS'), vBCST = somaI('icms', 'vBCST'), vST = somaI('icms', 'vICMSST'), total = Number(T.vNF) || vProd - vDesc + vOutro + vFrete + vSeg + vIPI + vST;
 const emitDt = quandoDoc(n.emissao), numero = String(n.numero).padStart(9, '0').replace(/(\d{3})(?=\d)/g, '$1.');
 const csosn = e.CRT === '1' || itens[0]?.icms.CSOSN, mod = {0:'0 - Por conta do emitente', 1:'1 - Por conta do destinatário', 2:'2 - Por conta de terceiros', 9:'9 - Sem ocorrência de transporte'}[tr.modFrete ?? '9'] ?? tr.modFrete;
 const recebemos = `Recebemos de ${esc(e.xNome || l.razao || '')} os produtos e/ou serviços constantes da nota fiscal eletrônica indicada ${modelo === 'paisagem' ? 'abaixo' : 'ao lado'}. Emissão: ${esc(emitDt.slice(0, 10))} · Valor total: R$ ${num2(total)} · Destinatário: ${esc(d.xNome || n.destinatario || '')}`;
 const canhoto = modelo === 'paisagem'
  ? `<div class="canhoto-v"><span>Recebemos os produtos e/ou serviços da NF-e indicada ao lado · Valor R$ ${num2(total)}</span><span>DATA DE RECEBIMENTO ____/____/______ · IDENTIFICAÇÃO E ASSINATURA DO RECEBEDOR ______________________</span><b>NF-e Nº ${esc(numero)} · SÉRIE ${esc(n.serie)}</b></div>`
  : `<table><tr><td width="80%"><span class="r">${recebemos}</span>${linha(cel('Data de recebimento', '&nbsp;', 25), cel('Identificação e assinatura do recebedor', '&nbsp;'))}</td><td class="c"><span class="tit">NF-e</span><br>Nº ${esc(numero)}<br>SÉRIE ${esc(n.serie)}</td></tr></table><div class="corte">✂ - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -</div>`;
 const qrChave = p.qrNfe && n.chave ? qrImg(n.chave, 'qr-peq') : '';
 const corpo = `${homolog(n.ambiente)}
 <table><tr>
  <td width="38%"><div class="emit">${logoDoc()}<div><span class="tit">${esc(e.xNome || l.razao || '')}</span><br>${esc([e.xLgr, e.nro, e.xCpl, e.xBairro].filter(Boolean).join(', '))}<br>${esc([e.xMun || l.cidade, e.UF || l.uf].filter(Boolean).join(' - '))} · CEP ${esc(e.CEP || '')}<br>Fone ${esc(e.Fone || '')}</div></div></td>
  <td width="17%" class="c"><span class="grande-tit">DANFE</span><br>Documento Auxiliar da Nota Fiscal Eletrônica<br><br>0 - ENTRADA<br>1 - SAÍDA <b class="sel">${esc(id.tpNF || '1')}</b><br><br><b>Nº ${esc(numero)}</b><br>SÉRIE ${esc(n.serie)}<br>FOLHA 1/1</td>
  <td width="45%">${code128cSvg(n.chave)}<span class="r">Chave de acesso</span><span class="v mono">${esc(chaveFmt(n.chave))}</span><br>Consulta de autenticidade no portal nacional da NF-e www.nfe.fazenda.gov.br/portal ou no site da SEFAZ autorizadora</td></tr></table>
 ${linha(cel('Natureza da operação', esc(id.natOp || n.natOp || ''), 60), cel('Protocolo de autorização de uso', esc((n.protocolo || '') + (n.status === 'autorizada' ? ' · ' + emitDt : ' · ' + (n.status || '')))))}
 ${linha(cel('Inscrição estadual', esc(e.IE || l.ie || ''), 33), cel('Insc. estadual do subst. tributário', esc(e.IEST || ''), 34), cel('CNPJ', esc(docFmt(e.CNPJCPF || e.CNPJ || l.cnpj))))}
 ${tituloDoc('Destinatário / remetente')}
 ${linha(cel('Nome / razão social', esc(d.xNome || n.destinatario || ''), 55), cel('CNPJ / CPF', esc(docFmt(d.CNPJCPF || d.CNPJ || d.CPF || n.documento)), 27), cel('Data da emissão', esc(emitDt.slice(0, 10))))}
 ${linha(cel('Endereço', esc([d.xLgr, d.nro, d.xCpl].filter(Boolean).join(', ')), 45), cel('Bairro / distrito', esc(d.xBairro || ''), 25), cel('CEP', esc(d.CEP || ''), 12), cel('Data da saída', esc(emitDt.slice(0, 10))))}
 ${linha(cel('Município', esc(d.xMun || n.dest?.cidade || ''), 40), cel('UF', esc(d.UF || n.dest?.uf || ''), 8), cel('Fone / fax', esc(d.Fone || ''), 25), cel('Inscrição estadual', esc(d.IE || '')))}
 ${tituloDoc('Cálculo do imposto')}
 ${linha(cel('Base de cálculo do ICMS', num2(vBC), 17), cel('Valor do ICMS', num2(vICMS), 16), cel('Base cálc. ICMS ST', num2(vBCST), 17), cel('Valor do ICMS ST', num2(vST), 16), cel('V. aprox. tributos', num2(soma('vTotTrib') || T.vTotTrib), 16), cel('Valor total dos produtos', num2(vProd)))}
 ${linha(cel('Valor do frete', num2(vFrete), 16), cel('Valor do seguro', num2(vSeg), 16), cel('Desconto', num2(vDesc), 16), cel('Outras despesas', num2(vOutro), 16), cel('Valor total do IPI', num2(vIPI), 16), cel('Valor total da nota', num2(total), '', 'total'))}
 ${tituloDoc('Transportador / volumes transportados')}
 ${linha(cel('Razão social', esc(tr.xNome || ''), 40), cel('Frete por conta', esc(mod), 25), cel('Placa do veículo', esc(tr.Placa || ''), 15), cel('CNPJ / CPF', esc(docFmt(tr.CNPJCPF || ''))))}
 ${tituloDoc('Dados dos produtos / serviços')}
 <table class="itens"><thead><tr><th>Código</th><th>Descrição do produto / serviço</th><th>NCM/SH</th><th>${csosn ? 'CSOSN' : 'CST'}</th><th>CFOP</th><th>UN</th><th class="n">Qtd.</th><th class="n">V. unit.</th><th class="n">V. desc.</th><th class="n">V. total</th><th class="n">BC ICMS</th><th class="n">V. ICMS</th><th class="n">V. IPI</th><th class="n">Alíq. ICMS</th><th class="n">Alíq. IPI</th></tr></thead>
  <tbody>${itens.map(i => `<tr><td>${esc(i.cProd)}</td><td>${esc(i.xProd)}${i.infAdProd ? `<br><i>${esc(i.infAdProd)}</i>` : ''}</td><td>${esc(i.NCM || '')}</td><td>${esc((i.icms.orig ?? '0') + (i.icms.CSOSN || i.icms.CST || ''))}</td><td>${esc(i.CFOP)}</td><td>${esc(i.uCom)}</td><td class="n">${num4(i.qCom)}</td><td class="n">${num2(i.vUnCom)}</td><td class="n">${num2(i.vDesc)}</td><td class="n">${num2(i.vProd)}</td><td class="n">${num2(i.icms.vBC)}</td><td class="n">${num2(i.icms.vICMS)}</td><td class="n">${num2(i.ipi.vIPI)}</td><td class="n">${num2(i.icms.pICMS)}</td><td class="n">${num2(i.ipi.pIPI)}</td></tr>`).join('')}</tbody></table>
 ${tituloDoc('Dados adicionais')}
 <table><tr><td width="65%" class="alto"><span class="r">Informações complementares</span>${qrChave}${esc(I.DadosAdicionais?.infCpl || '')}${n.ambiente && n.ambiente !== 'Produção' ? '<br><b>EMITIDA EM AMBIENTE DE HOMOLOGAÇÃO - SEM VALOR FISCAL</b>' : ''}${qrChave ? '<br><i>QR Code com a chave de acesso, para conferência.</i>' : ''}</td><td><span class="r">Reservado ao fisco</span></td></tr></table>
 ${assinaturaKinfor()}`;
 return `<div class="danfe m-${modelo}">${modelo === 'paisagem' ? `<div class="pais">${canhoto}<div class="corpo">${corpo}</div></div>` : canhoto + corpo}</div>`;
}

// ---------- DANFE da NFC-e (modelo 65) ----------
const FORMA_PAG = {'01':'Dinheiro', '02':'Cheque', '03':'Cartão de crédito', '04':'Cartão de débito', '05':'Crédito loja', '10':'Vale alimentação', '11':'Vale refeição', '15':'Boleto', '16':'Depósito', '17':'Pix', '99':'Outros'};
function danfeNfceHtml(n, modelo) {
 modelo = modeloDoc('nfce', modelo);
 const I = lerIniDoc(n.ini), e = I.Emitente ?? {}, d = I.Destinatario ?? {}, itens = itensIni(I), l = lojaDoc(), duas = modelo === 'grande' || modelo === '58';
 const pags = Object.keys(I).filter(k => /^pag\d{3}$/.test(k)).sort().map(k => I[k]), soma = k => itens.reduce((s, i) => s + Number(i[k] || 0), 0);
 const total = soma('vProd') - soma('vDesc') + soma('vOutro');
 const qr = (/<qrCode>\s*(?:<!\[CDATA\[)?([^<\]]+)/.exec(String(n.xml || '')) ?? [])[1]?.trim() || n.qr || '';
 const urlCons = (/<urlChave>\s*([^<]+)/.exec(String(n.xml || '')) ?? [])[1]?.trim() || (qr ? qr.split('?')[0] : 'www.sefaz.' + String(e.UF || l.uf || 'ce').toLowerCase() + '.gov.br/nfce/consulta');
 const lin = (a, b, cls = '') => `<div class="l ${cls}"><span>${a}</span><span>${b}</span></div>`;
 const tribs = soma('vTotTrib');
 return `<div class="nfce m-${modelo}">${homolog(n.ambiente)}
  <div class="c cab">${logoDoc(false, 'logo-loja', true)}<b>${esc(e.xNome || l.razao || '')}</b><br>CNPJ ${esc(docFmt(e.CNPJCPF || e.CNPJ || l.cnpj))} · IE ${esc(e.IE || l.ie || '')}<br>${esc([e.xLgr, e.nro, e.xBairro, e.xMun, e.UF].filter(Boolean).join(', '))}</div><hr>
  <div class="c"><b>DANFE NFC-e — Documento Auxiliar da Nota Fiscal de Consumidor Eletrônica</b></div><hr>
  ${duas ? `<div class="l cabit"><span>CÓD · DESCRIÇÃO</span><span>QTD UN × VL UNIT = TOTAL</span></div>${itens.map((i, k) => `<div class="it"><div>${String(k + 1).padStart(3, '0')} ${esc(i.cProd)} ${esc(i.xProd)}</div>${lin(`${num4(i.qCom)} ${esc(i.uCom)} × ${num2(i.vUnCom)}`, num2(i.vProd))}${Number(i.vDesc) ? lin('desconto', '-' + num2(i.vDesc)) : ''}</div>`).join('')}`
   : `<table><thead><tr><th>Cód.</th><th>Descrição</th><th class="n">Qtd</th><th>UN</th><th class="n">V.unit</th><th class="n">Total</th></tr></thead><tbody>${itens.map(i => `<tr><td>${esc(i.cProd)}</td><td>${esc(i.xProd)}</td><td class="n">${num4(i.qCom)}</td><td>${esc(i.uCom)}</td><td class="n">${num2(i.vUnCom)}</td><td class="n">${num2(i.vProd)}</td></tr>`).join('')}</tbody></table>`}<hr>
  ${lin('Qtd. total de itens', itens.length)}${lin('Valor total R$', num2(soma('vProd')))}${soma('vDesc') ? lin('Descontos R$', num2(soma('vDesc'))) : ''}${soma('vOutro') ? lin('Acréscimos R$', num2(soma('vOutro'))) : ''}
  ${lin('<b>Valor a pagar R$</b>', `<b>${num2(total)}</b>`, 'pagar')}${lin('FORMA DE PAGAMENTO', 'VALOR PAGO R$')}${pags.map(p => lin(esc(FORMA_PAG[p.tPag] || p.tPag), num2(p.vPag))).join('')}${I.Pagamento?.vTroco && Number(I.Pagamento.vTroco) ? lin('Troco R$', num2(I.Pagamento.vTroco)) : ''}<hr>
  <div class="c">Consulte pela chave de acesso em<br>${esc(urlCons)}<br><b class="chave">${esc(chaveFmt(n.chave))}</b></div><hr>
  <div class="c">${d.CNPJCPF || d.CPF || d.CNPJ ? `CONSUMIDOR ${soDigitos(d.CNPJCPF || d.CNPJ || d.CPF).length === 14 ? 'CNPJ' : 'CPF'}: ${esc(docFmt(d.CNPJCPF || d.CPF || d.CNPJ))}${d.xNome ? ' · ' + esc(d.xNome) : ''}` : 'CONSUMIDOR NÃO IDENTIFICADO'}</div><hr>
  <div class="c"><b>NFC-e nº ${esc(n.numero)} Série ${esc(n.serie)} ${esc(quandoDoc(n.emissao))}</b><br>Protocolo de autorização: ${esc(n.protocolo || '—')}${n.status && n.status !== 'autorizada' ? '<br><b>SITUAÇÃO: ' + esc(String(n.status).toUpperCase()) + '</b>' : ''}</div>
  <div class="c">${qr ? qrImg(qr) : '<i>QR Code disponível depois da autorização.</i>'}</div>
  ${tribs ? `<div class="c peq"><b>Tributos totais incidentes (Lei Federal 12.741/2012): R$ ${num2(tribs)}</b></div>` : ''}${I.DadosAdicionais?.infCpl ? `<div class="c peq">${esc(I.DadosAdicionais.infCpl)}</div>` : ''}
  ${assinaturaKinfor('', true)}</div>`;
}
const CSS_NFCE = `.nfce{width:74mm;font:10px/1.3 "Courier New",monospace;color:#000}.nfce .c{text-align:center;word-break:break-word}.nfce .l{display:flex;justify-content:space-between;gap:4px}.nfce hr{border:0;border-top:1px dashed #000;margin:3px 0}
.nfce table{width:100%;border-collapse:collapse}.nfce th,.nfce td{border:0;padding:1px;font-size:9px;text-align:left}.nfce .n{text-align:right}.nfce .qr{width:34mm;height:34mm;display:block;margin:3px auto}.nfce .peq{font-size:8.5px}
.nfce .cab .logo-loja{display:block;margin:0 auto 3px;max-height:20mm;max-width:50mm}.nfce .chave{word-spacing:-1px}.nfce .it{margin-bottom:2px}.nfce .cabit{font-size:8.5px;font-weight:bold}
.nfce.m-sans{font:10.5px/1.3 Arial,Helvetica,sans-serif}.nfce.m-sans th,.nfce.m-sans td{font-size:9.5px}.nfce.m-grande{font:12.5px/1.35 Arial,Helvetica,sans-serif}.nfce.m-grande .pagar{font-size:15px}.nfce.m-grande .qr{width:40mm;height:40mm}.nfce.m-grande .peq,.nfce.m-grande .cabit{font-size:10.5px}
.nfce.m-58{width:50mm;font-size:8.5px}.nfce.m-58 .qr{width:30mm;height:30mm}.nfce.m-58 .peq,.nfce.m-58 .cabit{font-size:7.5px}.nfce.m-58 .logo-loja{max-width:40mm}
.homolog{border:2px solid #000;text-align:center;font-weight:bold;font-size:10px;padding:2px;margin:2px 0}`;

// ---------- DAMDFE (MDF-e), com QR Code de consulta ----------
const qrMdfe = m => { const x = (/<qrCodMDFe>\s*(?:<!\[CDATA\[)?([^<\]]+)/.exec(String(m.xml || '')) ?? [])[1]?.trim(); if (x) return x; if (!m.chave) return ''; const I = lerIniDoc(m.ini); return `https://dfe-portal.svrs.rs.gov.br/mdfe/qrCode?chMDFe=${soDigitos(m.chave)}&tpAmb=${I.ide?.tpAmb || (m.ambiente === 'Produção' ? 1 : 2)}`; };
function damdfeHtml(m, modelo) {
 modelo = modeloDoc('mdfe', modelo);
 const I = lerIniDoc(m.ini), id = I.ide ?? {}, e = I.emit ?? {}, t = I.veicTracao ?? {}, l = lojaDoc(), qr = qrMdfe(m);
 const rebs = Object.keys(I).filter(k => /^veicReboque\d{3}$/.test(k)).sort().map(k => I[k]), conds = Object.keys(I).filter(k => /^condutor\d{3}$/.test(k)).sort().map(k => I[k]);
 const desc = Object.keys(I).filter(k => /^infMunDescarga\d{3}$/.test(k)).sort().map(k => ({...I[k], chaves:Object.keys(I).filter(x => x.startsWith('infNFe' + k.slice(14))).sort().map(x => I[x].chNFe)}));
 const perc = Object.keys(I).filter(k => /^infPercurso\d{3}$/.test(k)).sort().map(k => I[k].UFPer), tot = I.tot ?? {}, amb = m.ambiente || (id.tpAmb === '1' ? 'Produção' : 'Homologação');
 return `<div class="danfe m-${modelo}">${homolog(amb)}
 <table><tr><td width="58%"><div class="emit">${logoDoc()}<div><span class="tit">${esc(e.xNome || l.razao || '')}</span><br>CNPJ ${esc(docFmt(e.CNPJCPF || l.cnpj))} · IE ${esc(e.IE || l.ie || '')}<br>${esc([e.xLgr, e.nro, e.xBairro, e.xMun, e.UF].filter(Boolean).join(', '))}</div></div></td>
  <td class="c"><span class="grande-tit">DAMDFE</span><br>Documento Auxiliar de Manifesto Eletrônico de Documentos Fiscais</td>
  <td width="20%" class="c">${qr ? qrImg(qr) + '<span class="r">Consulta pelo QR Code</span>' : '<span class="r">QR Code após a autorização</span>'}</td></tr></table>
 ${linha(cel('Modelo', '58', 10), cel('Série', esc(id.serie || m.serie || 1), 10), cel('Número', esc(id.nMDF || m.numero), 14), cel('FL', '1/1', 8), cel('Data e hora de emissão', esc(quandoDoc(m.emitidoEm)), 30), cel('UF carreg. → descarreg.', esc(`${id.UFIni || m.ufIni} → ${id.UFFim || m.ufFim}`)))}
 <table><tr><td>${code128cSvg(m.chave)}<span class="r">Chave de acesso</span><span class="v mono">${esc(chaveFmt(m.chave))}</span><span class="r">Protocolo de autorização</span><span class="v">${esc(m.protocolo || m.status || '')}</span></td></tr></table>
 ${tituloDoc('Modal rodoviário de carga')}
 ${linha(cel('Qtd. NF-e', esc(tot.qNFe || ''), 12), cel('Peso total (kg)', esc(String(tot.qCarga || '').replace('.', ',')), 16), cel('Valor total da carga', num2(tot.vCarga), 18), cel('RNTRC', esc(I.Rodo?.RNTRC || ''), 16), cel('Percurso', esc([id.UFIni || m.ufIni, ...perc, id.UFFim || m.ufFim].join(' → '))))}
 <table><thead><tr><th>Veículo</th><th>Placa</th><th>UF</th><th>RENAVAM</th><th class="n">Tara (kg)</th><th class="n">Cap. (kg)</th></tr></thead><tbody>
  <tr><td>Tração${t.tpRod === '03' ? ' (cavalo mecânico)' : ''}</td><td>${esc(t.placa)}</td><td>${esc(t.UF)}</td><td>${esc(t.RENAVAM || '')}</td><td class="n">${esc(t.tara)}</td><td class="n">${esc(t.capKG)}</td></tr>
  ${rebs.map((r, i) => `<tr><td>Carreta ${i + 1}</td><td>${esc(r.placa)}</td><td>${esc(r.UF)}</td><td>${esc(r.RENAVAM || '')}</td><td class="n">${esc(r.tara)}</td><td class="n">${esc(r.capKG)}</td></tr>`).join('')}</tbody></table>
 <table><thead><tr><th>Condutor</th><th>CPF</th></tr></thead><tbody>${conds.map(c => `<tr><td>${esc(c.xNome)}</td><td>${esc(docFmt(c.CPF))}</td></tr>`).join('')}${(m.condutoresIncluidos ?? []).map(c => `<tr><td>${esc(c.nome)} <i>(incluído na viagem)</i></td><td>${esc(docFmt(c.cpf))}</td></tr>`).join('')}</tbody></table>
 ${tituloDoc('Carregamento e descarregamento')}
 ${linha(cel('Município de carregamento', esc(`${I.infMunCarrega001?.xMunCarrega || ''} (${I.infMunCarrega001?.cMunCarrega || ''})`), 50), cel('Produto predominante', esc(I.prodPred?.xProd || '')))}
 <table><thead><tr><th>Município de descarregamento</th><th>Chaves das NF-e</th></tr></thead><tbody>${desc.map(x => `<tr><td>${esc(x.xMunDescarga)} (${esc(x.cMunDescarga)})</td><td class="mono">${x.chaves.map(c => esc(chaveFmt(c))).join('<br>')}</td></tr>`).join('')}</tbody></table>
 <table><tr><td class="alto2"><span class="r">Observações</span>${m.status === 'encerrado' ? 'MDF-e encerrado. ' : ''}${m.status === 'cancelado' ? '<b>MDF-e CANCELADO.</b> ' : ''}${esc(I.infAdic?.infCpl || '')}</td></tr></table>
 ${assinaturaKinfor()}</div>`;
}

// ---------- NFS-e: DANFSe (padrão nacional) com QR Code; antes de emitida, é só o espelho para conferência ----------
// r = registro da NFS-e {status, numeroNota, numeroRps, codigoVerificacao, link, chave, tomador, tomadorDoc, discriminacao, valor, aliquota, emDia, osNumero}
const qrNfse = r => { const ch = soDigitos(r.chave || r.codigoVerificacao); if (r.link && /^https?:/i.test(r.link)) return r.link; return ch.length >= 44 ? `https://www.nfse.gov.br/ConsultaPublica/?tpc=1&chave=${ch}` : ''; };
function danfseHtml(r, {loja = {}, cfg = {}, modelo} = {}) {
 modelo = modeloDoc('nfse', modelo);
 const emitida = r.status === 'emitida', iss = Math.round((r.valor || 0) * (Number(r.aliquota) || 0) / 100), qr = emitida ? qrNfse(r) : '';
 return `<div class="danfe nfse m-${modelo}">${emitida ? '' : '<div class="homolog">ESPELHO PARA CONFERÊNCIA — NÃO É DOCUMENTO FISCAL</div>'}
 <table><tr><td width="58%"><div class="emit">${logoDoc()}<div><span class="tit">${esc(loja.razao || loja.nome || '')}</span><br>CNPJ ${esc(docFmt(loja.cnpj))} · IM ${esc(loja.im || '-')}<br>${esc([loja.endereco, loja.cidade, loja.uf].filter(Boolean).join(', '))}${loja.fone ? '<br>Fone ' + esc(loja.fone) : ''}</div></div></td>
  <td class="c"><span class="grande-tit">${emitida ? 'DANFSe' : 'NFS-e'}</span><br>${emitida ? 'Documento Auxiliar da Nota Fiscal de Serviço Eletrônica' : 'Dados para a emissão'}<br><br><b>Nº ${esc(r.numeroNota || '—')}</b><br>RPS ${esc(r.numeroRps || '')}</td>
  <td width="20%" class="c">${qr ? qrImg(qr) + '<span class="r">Consulta da autenticidade</span>' : `<span class="r">${emitida ? 'Sem chave para o QR Code' : 'QR Code depois da emissão'}</span>`}</td></tr></table>
 ${linha(cel('Data da emissão', esc(r.emDia ? r.emDia.split('-').reverse().join('/') : ''), 20), cel('Código de verificação / chave de acesso', `<span class="mono">${esc(r.chave || r.codigoVerificacao || '—')}</span>`, 55), cel('OS', esc(r.osNumero || '—')))}
 ${tituloDoc('Tomador do serviço')}
 ${linha(cel('Nome / razão social', esc(r.tomador || ''), 60), cel('CPF / CNPJ', esc(docFmt(r.tomadorDoc) || 'não informado')))}
 ${tituloDoc('Discriminação do serviço')}
 <table><tr><td class="alto">${esc(r.discriminacao || '')}</td></tr></table>
 ${tituloDoc('Valores e tributação')}
 ${linha(cel('Valor do serviço', dinDoc(r.valor), 20), cel('Item da lista (LC 116)', esc(cfg.itemLista || '-'), 18), cel('CNAE', esc(cfg.cnae || '-'), 18), cel('Alíquota do ISS', esc(num2(r.aliquota)) + '%', 14), cel('Valor do ISS', dinDoc(iss), 15), cel('Valor líquido', dinDoc(r.valor)))}
 ${linha(cel('Cód. tributação do município', esc(cfg.codTribMunicipio || '-'), 40), cel('Optante pelo Simples Nacional', cfg.optanteSimples === false ? 'Não' : 'Sim', 30), cel('ISS retido', 'Não'))}
 ${emitida && r.link ? `<p>Consulte a nota em: ${esc(r.link)}</p>` : ''}${assinaturaKinfor(emitida ? '' : 'Espelho para conferência: não é documento fiscal.')}</div>`;
}
const CSS_NFSE = `.danfe.nfse.m-grande{font-size:11.5px}.danfe.nfse.m-grande .r{font-size:8px}.danfe.nfse.m-grande .v{font-size:12.5px}.danfe.nfse.m-grande h4{font-size:9.5px}.danfe.nfse .alto{height:70px;font-size:1.1em}`;

// ---------- recibo (A4, meia folha ou bobina) ----------
// {valor (centavos), cliente, doc, referente, data, formas:[{forma, valor}], cidade}
function reciboHtml(dados, modelo) {
 modelo = modeloDoc('recibo', modelo);
 if (modelo === 'a4-2vias') return `<div class="duas-vias">${reciboHtml({...dados, via:'1ª VIA'}, 'a5')}<div class="corte-vias">✂ - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -</div>${reciboHtml({...dados, via:'2ª VIA'}, 'a5')}</div>`;
 const {valor, cliente = '', doc = '', referente = '', data, formas = [], via = ''} = dados;
 const l = DOC.loja() || {}, d = docFmt(doc), fp = formas.filter(f => f && f.valor).map(f => `${esc(typeof f.forma === 'object' ? f.forma?.descricao : f.forma)} ${dinDoc(f.valor)}`).join(', ');
 const hojeExt = new Date().toLocaleDateString('pt-BR', {day:'numeric', month:'long', year:'numeric', timeZone:'America/Fortaleza'}), ext = typeof CALC !== 'undefined' ? CALC.extenso(valor) : '';
 const cab = `<div class="cab-rec">${logoDoc(true)}<div class="rec-loja"><b>${esc(l.nome || l.razao || '')}</b>${l.razao && l.razao !== l.nome ? '<br>' + esc(l.razao) : ''}${l.cnpj ? '<br>CNPJ ' + esc(docFmt(l.cnpj)) : ''}${l.endereco ? '<br>' + esc(l.endereco) : ''}${l.cidade ? '<br>' + esc([l.cidade, l.uf].filter(Boolean).join('/')) : ''}${l.fone ? ' · ' + esc(l.fone) : ''}</div><div class="valor">${dinDoc(valor)}</div></div>`;
 return `<div class="recibo m-${modelo}">${cab}<h1>RECIBO${via ? ` <small class="via">${esc(via)}</small>` : ''}</h1>
  <p>Recebemos de <b>${esc(cliente || 'consumidor')}</b>${d ? `, CPF/CNPJ ${esc(d)},` : ''} a importância de <b>${dinDoc(valor)}</b>${ext ? ` (${esc(ext)})` : ''}, referente a ${esc(referente)}${data ? `, de ${esc(quandoDoc(data))}` : ''}.</p>
  ${fp ? `<p>Forma de pagamento: ${fp}.</p>` : ''}<p>Para clareza, firmamos o presente.</p><p>${esc(l.cidade || '')}${l.cidade ? ', ' : ''}${esc(hojeExt)}.</p>
  <div class="ass"><div>${esc(l.razao || l.nome || '')}${l.cnpj ? '<br>CNPJ ' + esc(docFmt(l.cnpj)) : ''}</div></div>${assinaturaKinfor('', modelo === 'bobina')}</div>`;
}
const CSS_RECIBO = `.recibo{box-sizing:border-box;border:1px solid #000;padding:10mm;max-width:180mm;margin:0 auto;font:14px/1.6 Arial,Helvetica,sans-serif;color:#000}.recibo h1{text-align:center;margin:4mm 0 6mm;font-size:22px;letter-spacing:.1em}
.recibo .cab-rec{display:flex;gap:4mm;align-items:center;border-bottom:1px solid #000;padding-bottom:3mm}.recibo .cab-rec .rec-loja{flex:1;font-size:11px;line-height:1.35}.recibo .logo-loja{max-height:20mm;max-width:45mm}
.recibo .valor{border:2px solid #000;padding:2mm 4mm;font-weight:700;font-size:16px;white-space:nowrap}.recibo .ass{margin-top:16mm;text-align:center}.recibo .ass div{border-top:1px solid #000;width:70%;margin:0 auto;padding-top:2mm;font-size:12px}
.recibo.m-a5{padding:6mm;font-size:12px;line-height:1.45;max-width:190mm}.recibo.m-a5 h1{margin:2mm 0 3mm;font-size:18px}.recibo.m-a5 .ass{margin-top:10mm}
.recibo.m-bobina{border:0;padding:0;width:72mm;font:11px/1.4 Arial,Helvetica,sans-serif}.recibo.m-bobina .cab-rec{flex-direction:column;text-align:center}.recibo.m-bobina .logo-loja{max-width:50mm}
.recibo.m-bobina h1{font-size:15px;margin:2mm 0}.recibo.m-bobina .valor{font-size:14px}.recibo.m-bobina .ass{margin-top:12mm}.recibo.m-bobina .ass div{width:90%}`;

// ---------- pedido de venda / romaneio em A4 (não fiscal), uma ou duas vias na mesma folha ----------
// v = venda (mesmo formato do cupom); extra.cliente = {nome, doc, endereco, bairro, cidade, uf, fone}; extra.parcelas = [{valor, vencimento}]
function vendaA4Html(v, extra = {}, modelo) {
 modelo = modeloDoc('venda', modelo);
 const umaVia = via => vendaA4Via(v, extra, via, modelo === 'a4-2vias');
 // Duas vias cabem numa folha até uns 12 itens; com mais, cada via vai numa folha (para não cortar a lista).
 if (modelo === 'a4-2vias') return (v.itens || []).length <= 12 ? `<div class="duas-vias">${umaVia('1ª VIA — CLIENTE')}<div class="corte-vias">✂ - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -</div>${umaVia('2ª VIA — LOJA')}</div>`
  : `${umaVia('1ª VIA — CLIENTE')}<div class="quebra-folha"></div>${umaVia('2ª VIA — LOJA')}`;
 return umaVia('');
}
function vendaA4Via(v, extra, via, meia) {
 const l = DOC.loja() || {}, c = extra.cliente || {}, totItem = i => Math.round(i.qtd * i.preco) - (i.desconto || 0), sub = (v.itens || []).reduce((t, i) => t + totItem(i), 0);
 const e = v.entrega, end = c.endereco || (e ? [[e.endereco || e.logradouro, e.numero].filter(Boolean).join(', '), e.bairro].filter(Boolean).join(' - ') : '');
 return `<div class="venda-a4${meia ? ' meia' : ''}"><div class="cab-va">${logoDoc(true)}<div class="loja-va"><b>${esc(l.nome || l.razao || '')}</b>${l.razao && l.razao !== l.nome ? '<br>' + esc(l.razao) : ''}${l.cnpj ? '<br>CNPJ ' + esc(docFmt(l.cnpj)) : ''}${l.endereco ? '<br>' + esc(l.endereco) : ''}${l.cidade ? ' · ' + esc([l.cidade, l.uf].filter(Boolean).join('/')) : ''}${l.fone ? '<br>' + esc(l.fone) : ''}</div>
  <div class="num-va"><b>${e || v.canal === 'delivery' ? 'ROMANEIO DE ENTREGA' : 'PEDIDO DE VENDA'}</b><br>Nº ${esc(v.numero)}<br>${esc(quandoDoc(v.data))}${via ? `<br><span class="via">${esc(via)}</span>` : ''}</div></div>
  <table class="g-va"><tr><td width="55%"><span class="r">Cliente</span><b>${esc(c.nome || v.clienteNome || e?.nome || 'Consumidor')}</b>${c.doc || v.clienteDoc ? ' · ' + esc(docFmt(c.doc || v.clienteDoc)) : ''}</td><td><span class="r">Telefone</span>${esc(c.fone || e?.tel1 || '')}</td><td><span class="r">Vendedor</span>${esc(v.vendedor || '')}</td></tr>
   ${end || c.cidade ? `<tr><td colspan="3"><span class="r">Endereço${e ? ' de entrega' : ''}</span>${esc([end, c.cidade && !end.includes(c.cidade) ? [c.cidade, c.uf].filter(Boolean).join('/') : ''].filter(Boolean).join(' · '))}${e?.referencia ? ' · Ref.: ' + esc(e.referencia) : ''}</td></tr>` : ''}</table>
  <table class="it-va"><thead><tr><th>Cód.</th><th>Descrição</th><th>UN</th><th class="n">Qtd.</th><th class="n">Unit.</th><th class="n">Desc.</th><th class="n">Total</th></tr></thead><tbody>
   ${(v.itens || []).map(i => `<tr><td>${esc(i.codigo || '')}</td><td>${esc(i.descricao)}${subitensDoc(i).length ? `<br><small>${subitensDoc(i).map(esc).join(' · ')}</small>` : ''}${i.obs ? `<br><small>Obs.: ${esc(i.obs)}</small>` : ''}</td><td>${esc(i.un || 'UN')}</td><td class="n">${num4(i.qtd)}</td><td class="n">${num2(i.preco / 100)}</td><td class="n">${i.desconto ? num2(i.desconto / 100) : ''}</td><td class="n">${num2(totItem(i) / 100)}</td></tr>`).join('')}</tbody></table>
  <div class="rod-va"><div class="pag-va"><span class="r">Pagamento</span>${(v.pagamentos || []).map(x => `${formaDoc(x)}${x.parcelas > 1 ? ` (${x.parcelas}x)` : ''}: ${dinDoc(x.valor)}`).join(' · ') || '—'}${v.troco ? ` · troco ${dinDoc(v.troco)}` : ''}
   ${extra.parcelas?.length ? `<br><span class="r">Parcelas</span>${extra.parcelas.map((x, k) => `${k + 1}) ${dinDoc(x.valor)} vence ${esc(String(x.vencimento || '').split('-').reverse().join('/'))}`).join(' · ')}` : ''}${v.obs ? `<br><span class="r">Observação</span>${esc(v.obs)}` : ''}</div>
   <div class="tot-va"><div><span>Itens</span><span>${(v.itens || []).length}</span></div><div><span>Produtos</span><span>${dinDoc(sub)}</span></div>${v.desconto ? `<div><span>Desconto</span><span>- ${dinDoc(v.desconto)}</span></div>` : ''}${acrescimosDoc(v).map(a => `<div><span>${esc(a.nome)}</span><span>${dinDoc(a.valor)}</span></div>`).join('')}<div class="total"><span>TOTAL</span><span>${dinDoc(v.total)}</span></div></div></div>
  <div class="ass-va"><div>Recebi as mercadorias acima em perfeito estado.<br><br>____/____/______ &nbsp; _______________________________________<br>Assinatura do cliente</div><div class="nf">NÃO É DOCUMENTO FISCAL</div></div>
  ${assinaturaKinfor()}</div>`;
}
const CSS_VENDA = `.venda-a4{font:11px/1.35 Arial,Helvetica,sans-serif;color:#000;box-sizing:border-box}.venda-a4 .cab-va{display:flex;gap:8px;align-items:center;border:1px solid #000;padding:6px}.venda-a4 .loja-va{flex:1;font-size:10.5px}
.venda-a4 .num-va{text-align:right;font-size:12px}.venda-a4 .num-va b{font-size:14px}.venda-a4 .via{display:inline-block;border:1px solid #000;padding:1px 6px;margin-top:3px;font-weight:bold;font-size:10px}
.venda-a4 .r{display:block;font-size:7.5px;text-transform:uppercase;color:#333}.venda-a4 table{width:100%;border-collapse:collapse;margin-top:-1px}.venda-a4 td,.venda-a4 th{border:1px solid #000;padding:3px 4px;vertical-align:top;text-align:left}
.venda-a4 .it-va{margin-top:6px}.venda-a4 .it-va th{background:#eee;font-size:9px;-webkit-print-color-adjust:exact;print-color-adjust:exact}.venda-a4 .n{text-align:right;white-space:nowrap}.venda-a4 small{color:#333}
.venda-a4 .rod-va{display:flex;gap:8px;margin-top:6px}.venda-a4 .pag-va{flex:1;border:1px solid #000;padding:4px 6px}.venda-a4 .tot-va{width:42%;border:1px solid #000;padding:4px 6px}.venda-a4 .tot-va div{display:flex;justify-content:space-between}
.venda-a4 .tot-va .total{font-size:15px;font-weight:bold;border-top:1px solid #000;margin-top:2px;padding-top:2px}.venda-a4 .ass-va{display:flex;justify-content:space-between;align-items:flex-end;margin-top:10px;font-size:10px}.venda-a4 .ass-va .nf{font-weight:bold;border:1px solid #000;padding:2px 6px}
.venda-a4.meia{height:136mm;overflow:hidden;font-size:9.5px}.venda-a4.meia .ass-va{margin-top:6px}.venda-a4.meia .ass-k img{height:16px}
.duas-vias .corte-vias{text-align:center;color:#666;font-size:9px;margin:2mm 0;overflow:hidden;white-space:nowrap}.quebra-folha{page-break-after:always;break-after:page}
.duas-vias .recibo.m-a5{height:135mm;overflow:hidden}.recibo .via{font-size:11px;border:1px solid #000;padding:1px 6px;letter-spacing:0;vertical-align:middle}`;

// ---------- cupom de conferência (venda sem nota) ----------
// v = venda {numero, data, operador, vendedor, itens:[{codigo, descricao, qtd, preco, desconto}], desconto, total, pagamentos, troco, clienteNome, clienteDoc}
// opc = {modelo, segundaVia, nota:{status, modelo, chave}, barras:(item)=>'', rodape:'mensagem da loja'}
// Opções do cupom de conferência (só no não fiscal): cabeçalho da loja, código interno, código de barras, itens iguais somados,
// descrição reduzida e cliente/vendedor/operador. Ajusta a venda antes de montar qualquer modelo.
function ajustarCupom(v, opc, p) {
 let itens = (v.itens || []).map(i => ({...i, descricao:p.cupDescricao === 'reduzida' ? (i.descReduzida || String(i.descricao || '').slice(0, 26)) : i.descricao, codigo:p.cupCodigo ? i.codigo : ''}));
 if (p.cupAgrupar) { const m = new Map(); for (const i of itens) { const sub = (i.sub || i.adicionais || i.complementos || []).length; const k = sub || i.obs ? Symbol() : `${i.produtoId || i.codigo || i.descricao}|${i.preco}`; const ja = m.get(k);
  if (ja) { ja.qtd = Math.round((ja.qtd + i.qtd) * 1000) / 1000; ja.desconto = (ja.desconto || 0) + (i.desconto || 0); } else m.set(k, {...i}); } itens = [...m.values()]; }
 // O que sai no cupom do cliente (Configurações do PDV › Cupom); na tela do PDV tudo continua aparecendo.
 const cp = typeof cfgLer === 'function' ? cfgLer('pdv') : {}, ver = k => cp[k] !== false;
 itens = itens.map(i => { const x = {...i}; if (!ver('cupDesconto') && x.desconto) { x.preco = (Math.round(x.qtd * x.preco) - x.desconto) / x.qtd; x.desconto = 0; } if (!ver('cupTara')) delete x.tara; x.obsCupom = ver('cupObs') ? (x.obs || '') : ''; return x; });
 const ext = {...(ver('cupDesconto') ? {} : {desconto:0}), ...(ver('cupAcrescimo') ? {} : {acrescimos:[]})};
 const pes = p.cupPessoas ? {} : {clienteNome:'', clienteDoc:'', vendedor:'', operador:''};
 return [{...v, ...ext, ...pes, itens}, {...opc, barras:p.cupBarras ? opc.barras : null}];
}
function lojaCupom(p) { const l = DOC.loja() || {}; return p.cupCabecalho === 'nenhum' ? {logo:l.logo, logoTermica:l.logoTermica} : p.cupCabecalho === 'nome' ? {nome:l.nome || l.razao, logo:l.logo, logoTermica:l.logoTermica} : l; }
// Acréscimos da venda (taxa de entrega, taxa de serviço, couvert artístico): v.acrescimos = [{nome, valor}];
// sem a lista, vale a taxa de entrega (v.taxaEntrega ou entrega.taxa) com o nome v.taxaNome.
const acrescimosDoc = v => Array.isArray(v.acrescimos) ? v.acrescimos.filter(a => a && a.valor) : (v.taxaEntrega || v.entrega?.taxa) ? [{nome:v.taxaNome || 'Taxa de entrega', valor:v.taxaEntrega || v.entrega.taxa}] : [];
function cupomHtml(v0, opc0 = {}) {
 const p = docPrefs(), [v, opc] = ajustarCupom(v0, opc0, p);
 const modelo = modeloDoc('cupom', opc.modelo), l = lojaCupom(p), compacto = modelo === 'compacto', detalhado = modelo === 'detalhado';
 const nota = opc.nota, fiscal = nota?.status === 'autorizada', lin = (a, b, cls = '') => `<div class="l ${cls}"><span>${a}</span><span>${b}</span></div>`;
 const totItem = i => Math.round(i.qtd * i.preco) - (i.desconto || 0);
 const itens = detalhado
  ? `<table class="tab"><thead><tr><th>Cód</th><th>Descrição</th><th class="n">Qtd</th><th class="n">Unit.</th><th class="n">Total</th></tr></thead><tbody>${(v.itens || []).map(i => `<tr><td>${esc(i.codigo || '')}</td><td>${esc(i.descricao)}${typeof taraDoc === 'function' ? taraDoc(i) : ''}${opc.barras?.(i) ? `<br><small>${esc(opc.barras(i))}</small>` : ''}${i.desconto ? `<br><small>desc. −${num2(i.desconto / 100)}</small>` : ''}</td><td class="n">${num4(i.qtd)}</td><td class="n">${num2(i.preco / 100)}</td><td class="n">${num2(totItem(i) / 100)}</td></tr>`).join('')}</tbody></table>`
  : (v.itens || []).map((i, n) => { const b = opc.barras?.(i) || '', q = num4(i.qtd);
   return compacto ? lin(`${esc(i.descricao)}${typeof taraDoc === 'function' ? taraDoc(i) : ''} ${q}×${num2(i.preco / 100)}`, num2(totItem(i) / 100))
    : `<div class="it"><div>${String(n + 1).padStart(3, '0')} ${i.codigo ? esc(i.codigo) + ' ' : ''}${esc(i.descricao)}${typeof taraDoc === 'function' ? taraDoc(i) : ''}${b ? `<br><small>${esc(b)}</small>` : ''}</div>${lin(`${q} × ${dinDoc(i.preco)}${i.desconto ? ' − ' + dinDoc(i.desconto) : ''}`, dinDoc(totItem(i)))}</div>`; }).join('');
 const titulo = fiscal ? `${opc.segundaVia ? 'SEGUNDA VIA' : 'CONFERÊNCIA'} — ${nota.modelo === 55 ? 'NF-e' : 'NFC-e'} nº ${esc(nota.numero || '')}` : `CUPOM DE CONFERÊNCIA${opc.segundaVia ? ' — SEGUNDA VIA' : ''}`;
 // Logo da loja no topo, acima do nome (opcional). Na bobina vai a versão preto e branco preparada para impressora térmica.
 const logo = p.logoCupom && (l.logoTermica || l.logo) ? `<img class="logo-cupom" src="${esc(l.logoTermica || l.logo)}" alt="">` : '';
 if (modelo === 'kstore' || modelo === 'caixas') return cupomEspecial(modelo, v, opc, {l, logo, fiscal, nota, totItem});
 return `<div class="cupom m-${modelo}"><div class="c cab">${logo}<b class="fant">${esc(l.nome || l.razao || '')}</b>${!compacto && l.cnpj ? '<br>CNPJ ' + esc(docFmt(l.cnpj)) : ''}${!compacto && l.endereco ? '<br>' + esc(l.endereco) : ''}${!compacto && l.fone ? '<br>' + esc(l.fone) : ''}</div><hr>
  <div class="c tit">${titulo}</div><div class="c">Venda ${esc(v.numero)} · ${esc(quandoDoc(v.data))}</div>${v.local ? `<div class="c local">${esc(v.local)}</div>` : ''}<hr>${itens}<hr>
  ${lin('Itens', (v.itens || []).length, 'qtd-it')}${v.desconto ? lin('Descontos', dinDoc(v.desconto)) : ''}${acrescimosDoc(v).map(a => lin(esc(a.nome), dinDoc(a.valor))).join('')}${lin('<b>TOTAL</b>', `<b>${dinDoc(v.total)}</b>`, 'total')}
  ${(v.pagamentos || []).map(x => lin(esc(typeof x.forma === 'object' ? x.forma?.descricao : x.forma) + (x.parcelas > 1 ? ` (${x.parcelas}x)` : ''), dinDoc(x.valor))).join('')}${v.troco ? lin('Troco', dinDoc(v.troco)) : ''}<hr>
  ${v.clienteNome || v.clienteDoc ? `<div>Cliente: ${esc(v.clienteNome || '')} ${esc(docFmt(v.clienteDoc))}</div>` : ''}${v.vendedor ? `<div>Vendedor: ${esc(v.vendedor)}</div>` : ''}${v.operador ? `<div>Operador: ${esc(v.operador)}</div>` : ''}
  ${fiscal && nota.chave ? `<hr><div class="c">Chave de acesso<br>${esc(chaveFmt(nota.chave))}</div>` : ''}${opc.tributos ? `<hr><div class="c peq">Tributos aproximados (Lei 12.741/2012): Federal ${dinDoc(opc.tributos.fed)} · Estadual ${dinDoc(opc.tributos.est)} · Municipal ${dinDoc(opc.tributos.mun)} · Total ${dinDoc(opc.tributos.total)}. Fonte: IBPT</div>` : ''}${opc.rodape ? `<hr><div class="c">${esc(opc.rodape)}</div>` : ''}
  ${fiscal ? '' : '<div class="c aviso">NÃO É DOCUMENTO FISCAL</div>'}${opc.segundaVia ? `<div class="c peq">Reimpresso em ${esc(quandoDoc(new Date().toISOString()))}</div>` : ''}${typeof fidelidadeDoc === 'function' ? fidelidadeDoc(v) : ''}${assinaturaKinfor('', true)}</div>`;
}
const CSS_CUPOM = `.cupom{font:11px/1.3 Arial,Helvetica,sans-serif;color:#000}.cupom .c{text-align:center}.cupom .l{display:flex;justify-content:space-between;gap:4px}.cupom hr{border:0;border-top:1px dashed #000;margin:3px 0}
.cupom .logo-cupom{display:block;margin:0 auto 4px;max-height:26mm;max-width:62mm;object-fit:contain;image-rendering:pixelated}.cupom .fant{font-size:13px}.cupom .tit{font-weight:bold}.cupom .it{margin-bottom:2px}.cupom .aviso{font-weight:bold;margin-top:4px}.cupom .peq{font-size:9px}
.cupom .local{background:#000;color:#fff;font:bold 15px Arial,sans-serif;padding:2px 0;margin:3px 0;-webkit-print-color-adjust:exact;print-color-adjust:exact}.cupom .tab{width:100%;border-collapse:collapse}.cupom .tab th{font-size:9px;text-align:left;border-bottom:1px solid #000}.cupom .tab td{font-size:9.5px;vertical-align:top;padding:1px 0}.cupom .n{text-align:right;white-space:nowrap;padding-left:3px}
.cupom.m-moderno .fant{font-size:15px;letter-spacing:.03em}.cupom.m-moderno .tit{background:#000;color:#fff;padding:2px 0;margin:2px 0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.cupom.m-moderno .total{font-size:16px;border:2px solid #000;padding:3px 4px;margin:3px 0}.cupom.m-moderno hr{border-top-style:solid}
.cupom.m-destaque .logo-cupom{max-height:34mm;max-width:68mm}.cupom.m-destaque .fant{font-size:17px;text-transform:uppercase}.cupom.m-destaque .total{font-size:22px;background:#000;color:#fff;padding:4px 6px;margin:4px 0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.cupom.m-destaque .it>div:first-child{font-weight:bold}
.cupom.m-elegante{font:11.5px/1.35 Georgia,"Times New Roman",serif}.cupom.m-elegante hr{border-top:3px double #000}.cupom.m-elegante .fant{font-size:16px;letter-spacing:.12em;text-transform:uppercase}.cupom.m-elegante .tit{letter-spacing:.2em;font-weight:normal}.cupom.m-elegante .total{font-size:14px;letter-spacing:.05em}
.cupom.m-grande{font:14px/1.35 Arial,Helvetica,sans-serif}.cupom.m-grande .total{font-size:18px}.cupom.m-grande .fant{font-size:16px}
.cupom.m-compacto{font:9.5px/1.15 Arial,Helvetica,sans-serif}.cupom.m-compacto hr{margin:1px 0}.cupom.m-compacto .logo-cupom{max-height:14mm}.cupom.m-compacto .qtd-it{display:none}`;

// Subitens do item (combo, sabores, adicionais): -> 1x REFRI GUARANA 1L
const subitensDoc = i => (i.sub || i.adicionais || i.complementos || []).map(a => typeof a === 'string' ? a : `${num4(a.qtd || 1)}x ${a.descricao || a.nome || ''}${a.preco ? ' = ' + dinDoc(a.preco) : ''}`);
const formaDoc = x => esc(typeof x.forma === 'object' ? x.forma?.descricao : x.forma);
function cupomEspecial(modelo, v, opc, {l, logo, fiscal, nota, totItem}) {
 const e = v.entrega, delivery = !!e || v.canal === 'delivery', sub = (v.itens || []).reduce((t, i) => t + totItem(i), 0), taxa = v.taxaEntrega || e?.taxa || 0;
 const endereco = e ? [[e.endereco || e.logradouro, e.numero].filter(Boolean).join(', '), e.complemento, e.bairro].filter(Boolean).join(' - ') : '';
 const dir = (a, b) => `<div class="dir">${a} ${b}</div>`, rod = `${opc.tributos ? `<div class="c peq">Tributos aproximados (Lei 12.741/2012): Federal ${dinDoc(opc.tributos.fed)} · Estadual ${dinDoc(opc.tributos.est)} · Municipal ${dinDoc(opc.tributos.mun)}. Fonte: IBPT</div>` : ''}${opc.rodape ? `<div class="c">${esc(opc.rodape)}</div>` : ''}`;
 if (modelo === 'kstore') {
  const itens = (v.itens || []).map((i, n) => `<div class="it">${String(n + 1).padStart(3, '0')} ${esc(i.descricao)}${typeof taraDoc === 'function' ? taraDoc(i) : ''}${i.codigo ? `<br>Cod.: ${esc(i.codigo)}` : ''}${subitensDoc(i).map(x => `<br>&nbsp;-&gt; ${esc(x)}`).join('')}${i.obs ? `<br>&nbsp;OBS: ${esc(i.obs)}` : ''}
   <div class="dir sub">${num4(i.qtd)} ${esc(i.un || 'UN')} x ${dinDoc(i.preco)}${i.desconto ? ' - ' + dinDoc(i.desconto) : ''} = ${dinDoc(totItem(i))}</div></div>`).join('<hr class="fina">');
  return `<div class="cupom m-kstore">${logo ? `<div class="c">${logo}</div>` : ''}
   ${fiscal ? `<div class="c">*** ${opc.segundaVia ? 'SEGUNDA VIA' : 'CONFERÊNCIA'} — ${nota.modelo === 55 ? 'NF-e' : 'NFC-e'} Nº ${esc(nota.numero || '')} ***</div>` : '<div class="c">** CUPOM PARA SIMPLES CONFERÊNCIA ***<br>*** NÃO É DOCUMENTO FISCAL ***</div>'}
   <div class="esq">${l.razao && l.razao !== l.nome ? esc(l.razao) + '<br>' : ''}${esc(l.nome || '')}${l.cnpj ? '<br>' + esc(docFmt(l.cnpj)) : ''}${l.endereco ? '<br>' + esc(l.endereco) : ''}${l.fone ? '<br>' + esc(l.fone) : ''}</div><hr>
   ${v.local ? `<div class="c local">${esc(v.local)}</div><hr>` : ''}${delivery ? `<div class="c">DELIVERY<br>Nº: ${esc(v.numero)}${e?.pedidoExterno ? '<br>' + esc(e.pedidoExterno) : ''}</div><hr>` : ''}
   <div class="esq">${delivery ? '' : `Caixa: ${esc(v.caixa || 1)} - Sequencial: ${esc(v.numero)}<br>`}Data: ${esc(quandoDoc(v.data))}<br>${delivery ? '' : `Pedido: ${esc(v.pedido || '')} - Vendedor: ${esc(v.vendedor || '')}<br>Operador: ${esc(v.operador || '')}<br>`}${v.clienteNome || e?.nome ? `Cliente: ${esc(v.clienteNome || e?.nome)}<br>` : ''}${delivery ? `Endereço: ${esc(endereco)}${e?.referencia ? '<br>Ref.: ' + esc(e.referencia) : ''}<br>Contato: ${esc(e?.tel1 || v.clienteFone || '')}` : ''}</div>
   <hr><div class="cabcol"><span>DESCRIÇÃO</span><span>| QUANT. | PREÇO | TOTAL |</span></div><hr>${itens}<hr>
   ${dir('QUANTIDADE DE ITENS:', (v.itens || []).length)}<div class="dir grandao">SUBTOTAL PEDIDO: ${dinDoc(sub)}</div>${v.desconto ? dir('DESCONTO:', dinDoc(v.desconto)) : ''}<div class="dir grandao">TOTAL PEDIDO: ${dinDoc(v.total)}</div><hr>
   <div class="c">FORMAS DE PAGAMENTO</div>${(v.pagamentos || []).map(x => dir(formaDoc(x), dinDoc(x.valor))).join('')}<hr>
   ${dir('TOTAL PAGO:', dinDoc((v.pagamentos || []).reduce((t, x) => t + (x.valor || 0), 0)))}${dir('TROCO:', dinDoc(v.troco || 0))}
   ${opc.parcelas?.length ? `<hr><div class="c">PARCELAS</div><hr>${opc.parcelas.map((x, k) => `<div>${k + 1} - VALOR: ${dinDoc(x.valor)} - VENCIMENTO: ${esc(String(x.vencimento || '').split('-').reverse().join('/'))}</div>`).join('')}` : ''}
   ${v.obs ? `<div class="dir">OBSERVAÇÕES</div><div>${esc(v.obs)}</div>` : ''}${acrescimosDoc(v).length ? '<hr>' + acrescimosDoc(v).map(a => `<div class="taxa">${esc(a.nome.toUpperCase())}: ${dinDoc(a.valor)}</div>`).join('') : ''}${e?.origem ? `<div>---- ${esc(e.origem)}${e.pedidoExterno ? ' - PEDIDO #' + esc(e.pedidoExterno) : ''}</div>` : ''}
   <hr><div class="dir">${esc(DOC.sistema())}</div>${rod}${assinaturaKinfor('', true)}</div>`;
 }
 // Em caixas: faixas pretas com o título de cada bloco.
 const faixa = (t, d = '') => `<div class="faixa"><span>${t}</span><span>${d}</span></div>`;
 return `<div class="cupom m-caixas"><div class="c cab">${logo}<b class="fant">${esc(l.nome || l.razao || '')}</b>${l.endereco ? '<br>' + esc(l.endereco) : ''}${l.cidade ? '<br>' + esc([l.cidade, l.uf].filter(Boolean).join('/')) : ''}${l.fone ? '<br>' + esc(l.fone) : ''}</div>
  ${v.local ? `<div class="c local">${esc(v.local)}</div>` : ''}<div class="caixa">${faixa(delivery ? 'DELIVERY' : fiscal ? (nota.modelo === 55 ? 'NF-e ' : 'NFC-e ') + esc(nota.numero || '') : 'CONFERÊNCIA', esc(v.numero))}<div class="dentro"><div class="l"><span>Data</span><span>${esc(quandoDoc(v.data))}</span></div>${v.operador ? `<div class="l"><span>Operador</span><span>${esc(v.operador)}</span></div>` : ''}${v.vendedor ? `<div class="l"><span>Vendedor</span><span>${esc(v.vendedor)}</span></div>` : ''}</div></div>
  ${v.clienteNome || e ? `<div class="caixa">${faixa(esc(v.clienteNome || e?.nome || 'Cliente'), esc(e?.tel1 || docFmt(v.clienteDoc) || ''))}${delivery ? `<div class="dentro">${esc(endereco) || 'Retirada no balcão'}${e?.referencia ? '<br>' + esc(e.referencia) : ''}</div>` : ''}</div>` : ''}
  <div class="caixa"><div class="dentro">${(v.itens || []).map(i => `<div class="it2"><div class="l"><b>${num4(i.qtd)} x ${esc(i.descricao)}${typeof taraDoc === 'function' ? taraDoc(i) : ''}</b><b>${dinDoc(totItem(i))}</b></div>${subitensDoc(i).map(x => `<div class="subi">${esc(x)}</div>`).join('')}${i.obs ? `<div class="subi">Obs.: ${esc(i.obs)}</div>` : ''}</div>`).join('')}</div></div>
  <div class="caixa">${faixa((v.pagamentos || []).map(formaDoc).join(' + ') || 'Pagamento')}<div class="dentro"><div class="l"><span>Sub total</span><span>${dinDoc(sub)}</span></div>${v.desconto ? `<div class="l"><span>Desconto</span><span>- ${dinDoc(v.desconto)}</span></div>` : ''}${acrescimosDoc(v).map(a => `<div class="l"><span>${esc(a.nome)}</span><span>${dinDoc(a.valor)}</span></div>`).join('')}<div class="l total"><span>Total</span><span>${dinDoc(v.total)}</span></div>${v.troco ? `<div class="l"><span>Troco</span><span>${dinDoc(v.troco)}</span></div>` : ''}</div></div>
  ${v.obs ? `<div class="caixa">${faixa('Observações')}<div class="dentro">${esc(v.obs)}</div></div>` : ''}${fiscal ? '' : '<div class="c aviso">NÃO É DOCUMENTO FISCAL</div>'}${rod}${assinaturaKinfor('', true)}</div>`;
}
const CSS_CUPOM2 = `.cupom.m-kstore{font:11px/1.3 "Courier New",monospace}.cupom.m-kstore .esq{text-align:left}.cupom.m-kstore .dir{text-align:right}.cupom.m-kstore .sub{margin-top:1px}.cupom.m-kstore hr.fina{border-top:1px dotted #777}
.cupom.m-kstore .cabcol{display:flex;justify-content:space-between;font-size:10px}.cupom.m-kstore .grandao{font:bold 19px/1.1 "Arial Narrow",Arial,sans-serif;letter-spacing:-.5px;margin:2px 0}.cupom.m-kstore .taxa{font-size:13px;font-weight:bold}
.cupom.m-caixas .caixa{border:2px solid #000;margin:5px 0}.cupom.m-caixas .faixa{background:#000;color:#fff;display:flex;justify-content:space-between;gap:6px;padding:3px 5px;font-weight:bold;font-size:13px;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.cupom.m-caixas .dentro{padding:4px 6px}.cupom.m-caixas .it2{margin:3px 0}.cupom.m-caixas .subi{font-style:italic;padding-left:12px}.cupom.m-caixas .total{font-weight:bold;font-size:14px}.cupom.m-caixas .fant{font-size:15px}`;

// ---------- via da cozinha / produção (sem preço), mesmos modelos da comanda ESC/POS do 2K Service ----------
// t = {numero, origem, setor, cliente, atendente, em, itens:[{qtd, descricao, sub:[], obs}]}
function producaoHtml(t, modelo) {
 modelo = modeloDoc('producao', modelo);
 const q = n => num4(n), quando = quandoDoc(t.em || new Date().toISOString());
 const itens = (t.itens || []).map(i => `<div class="pd-it"><div class="pd-l"><span class="pd-q">${q(i.qtd)}${modelo === 'padrao' ? ' x' : ''}</span><span class="pd-d">${esc(i.descricao)}</span></div>
  ${(i.sub || []).map(x => `<div class="pd-sub">${esc(x)}</div>`).join('')}${i.obs ? `<div class="pd-obs">${modelo === 'padrao' ? '&gt;&gt; ' : 'OBS.: '}${esc(i.obs)}</div>` : ''}</div>`).join('');
 return `<div class="producao m-${modelo}">${['gigante', 'faixa'].includes(modelo) && t.setor ? `<div class="pd-setor">${esc(t.setor)}</div>` : modelo === 'padrao' && t.setor ? `<div class="pd-c pd-big">${esc(t.setor)}</div>` : ''}
  ${modelo === 'padrao' ? `<div class="pd-c pd-big">${esc(t.origem || '')}</div>${t.cliente ? `<div class="pd-c">${esc(t.cliente)}</div>` : ''}<div>${esc(quando.slice(-8, -3))} ${esc(t.atendente || '')}</div>`
   : `<div class="pd-cab">${esc(t.numero ? t.numero + ' - ' : '')}${esc(t.origem || '')}</div><div>EMISSÃO: ${esc(quando)}</div>${t.atendente ? `<div>ATENDENTE: ${esc(t.atendente)}</div>` : ''}${t.cliente ? `<div class="pd-cli">CLIENTE: ${esc(t.cliente)}</div>` : ''}<hr><div class="pd-l pd-th"><span class="pd-q">QTDE</span><span>DESCRIÇÃO</span></div>`}
  <hr>${itens}<hr>${modelo === 'padrao' ? `<div>Pedido ${esc(t.numero || '')}</div>` : `${t.setor ? `<div>SETOR: ${esc(t.setor)}</div>` : ''}<div>${esc(quando)}${t.numero ? ' · Pedido ' + esc(t.numero) : ''}</div>`}
  ${assinaturaKinfor('', true)}</div>`;
}
const CSS_PRODUCAO = `.producao{font:12px/1.3 "Courier New",monospace;color:#000}.producao hr{border:0;border-top:1px dashed #000;margin:3px 0}.producao .pd-c{text-align:center}.producao .pd-big{font-size:17px;font-weight:bold}
.producao .pd-l{display:flex;gap:8px}.producao .pd-q{min-width:2.4em;font-weight:bold}.producao .pd-d{flex:1;font-weight:bold}.producao .pd-sub{padding-left:3em}.producao .pd-obs{padding-left:3em;font-weight:bold}.producao .pd-it{margin:3px 0;padding-bottom:3px;border-bottom:1px solid #000}
.producao .pd-cab{font-weight:bold}.producao .pd-cli{font-weight:bold}.producao .pd-th{font-weight:bold}
.producao.m-padrao .pd-it{border:0}.producao.m-padrao .pd-d{font:bold 15px/1.2 "Arial Narrow",Arial,sans-serif}
.producao.m-tabela .pd-d{font:bold 15px/1.2 "Arial Narrow",Arial,sans-serif}
.producao.m-grande .pd-d,.producao.m-grande .pd-q{font-size:22px}.producao.m-grande .pd-sub,.producao.m-grande .pd-obs{font-size:15px}.producao.m-grande .pd-cab,.producao.m-grande .pd-cli{font-size:15px}
.producao.m-gigante .pd-d,.producao.m-gigante .pd-q{font-size:30px;line-height:1.1}.producao.m-gigante .pd-sub{font-size:20px;font-weight:bold}.producao.m-gigante .pd-obs{font-size:20px;background:#000;color:#fff;padding:2px 6px;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.producao .pd-setor{text-align:center;margin:0 auto 4px;background:#000;color:#fff;font:bold 20px Arial,sans-serif;padding:2px 10px;width:max-content;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.producao.m-faixa .pd-l{background:#000;color:#fff;padding:2px 4px;-webkit-print-color-adjust:exact;print-color-adjust:exact}.producao.m-faixa .pd-th{background:none;color:#000;padding:0}.producao.m-faixa .pd-d,.producao.m-faixa .pd-l .pd-q{font-size:20px}.producao.m-faixa .pd-sub,.producao.m-faixa .pd-obs{font-size:15px}`;

// ---------- fechamento de caixa (conferência) ----------
// d = {caixa, operador, turno, abertura, fechamento, fechadoPor, resumo:{bruto, descontos, acrescimos:[{nome, valor}], cancelados, devolucoes, fundo, reforco, sangria, liquido},
//  formas:[{forma, calculado, informado}], movs:[{tipo, forma, valor, motivo, hora, por}], modulos:[{nome, q, t}], vendedores:[{nome, q, t}], garcons:[{nome, contas, servico, couvert}],
//  produtos:[{descricao, qtd, total}], categorias:[{nome, qtd, total}], cancelamentos:{vendas:[{numero, total, motivo, por}], itens:[{venda, descricao, qtd, valor, por}]}, descontos:[{numero, valor, por}],
//  estat:{vendas, itens, ticket, primeira, ultima, pessoas}}
function fechamentoHtml(d, modelo, secoes) {
 modelo = modeloDoc('fechamento', modelo); const s = secoes || secoesFechamento(docPrefs()), l = DOC.loja() || {}, p = docPrefs(), a4 = modelo === 'a4', R = d.resumo || {};
 if (['simples', 'kstore', 'completo', 'totalizador', 'varejo', 'restaurante'].includes(modelo)) return fechamentoTexto(d, modelo, s);
 if (modelo === 'a4kinfor') return fechamentoA4Kinfor(d, s);
 const hm = x => x ? new Date(x).toLocaleString('pt-BR', {timeZone:'America/Fortaleza', day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit'}) : '—';
 const lin = (a, b, cls = '') => `<div class="fl ${cls}"><span>${a}</span><span>${b}</span></div>`;
 const tit = t => modelo === 'blocos' ? `<div class="fx">${t}</div>` : modelo === 'kstore' ? `<div class="ft">${'-'.repeat(4)} ${t} ${'-'.repeat(4)}</div>` : a4 ? `<h3>${t}</h3>` : `<div class="ft">${t}</div>`;
 const tab = (cab, linhas, nums = []) => a4 ? `<table class="ftab"><thead><tr>${cab.map((c, k) => `<th class="${nums.includes(k) ? 'n' : ''}">${c}</th>`).join('')}</tr></thead><tbody>${linhas.map(r => `<tr>${r.map((c, k) => `<td class="${nums.includes(k) ? 'n' : ''}">${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`
  : linhas.map(r => lin(r.slice(0, -1).filter(x => x !== '').join(' · '), r[r.length - 1])).join('');
 const vazio = '<div class="fv">Nenhum</div>', bloco = (k, t, corpo) => s[k] ? `<section class="fs">${tit(t)}${corpo}</section>` : '';
 const difs = (d.formas || []).filter(f => f.informado != null);
 const corpo = [
  bloco('resumo', 'RESUMO', lin('Valor bruto (produtos)', dinDoc(R.bruto)) + (R.descontos ? lin('Descontos', '- ' + dinDoc(R.descontos)) : '') + (R.acrescimos || []).filter(x => x.valor).map(x => lin(esc(x.nome), dinDoc(x.valor))).join('') + (R.devolucoes ? lin('Devoluções', '- ' + dinDoc(R.devolucoes)) : '') + lin('<b>TOTAL VENDIDO</b>', `<b>${dinDoc(R.liquido)}</b>`, 'fg') + (R.cancelados ? lin('Vendas canceladas (fora do total)', dinDoc(R.cancelados)) : '')),
  bloco('formas', 'FORMAS DE PAGAMENTO', tab(['Forma', 'Valor'], (d.formas || []).filter(f => f.calculado || f.informado).map(f => [esc(f.forma), dinDoc(f.calculado)]), [1]) + lin('<b>Total</b>', `<b>${dinDoc((d.formas || []).reduce((t, f) => t + (f.calculado || 0), 0))}</b>`)),
  difs.length ? bloco('declarado', 'CONFERÊNCIA (INFORMADO × SISTEMA)', a4 ? tab(['Forma', 'Sistema', 'Informado', 'Diferença'], difs.map(f => [esc(f.forma), dinDoc(f.calculado), dinDoc(f.informado), dinDoc(f.informado - f.calculado)]), [1, 2, 3])
   : difs.map(f => lin(`<b>${esc(f.forma)}</b>`, `<b>${f.informado === f.calculado ? 'OK' : dinDoc(f.informado - f.calculado)}</b>`) + `<div class="fsub">sistema ${dinDoc(f.calculado)} · informado ${dinDoc(f.informado)}</div>`).join('') + lin('<b>Diferença total</b>', `<b>${dinDoc(difs.reduce((t, f) => t + f.informado - f.calculado, 0))}</b>`, 'fg')) : '',
  bloco('movimentos', 'FUNDO, REFORÇOS E SANGRIAS', lin(`Fundo de caixa (abertura)${R.fundoSoma === false ? ' · não soma no saldo' : ''}`, dinDoc(R.fundo)) + ((d.movs || []).length ? (a4 ? tab(['Hora', 'Tipo', 'Forma', 'Motivo', 'Valor'], d.movs.map(m => [esc(m.hora || ''), m.tipo === 'reforco' ? 'Reforço' : m.tipo === 'sangria' ? 'Sangria' : 'Pagamento', esc(m.forma || ''), esc(m.motivo || ''), (m.tipo === 'reforco' ? '' : '- ') + dinDoc(m.valor)]), [4])
   : d.movs.map(m => lin(`${esc(m.hora || '')} ${m.tipo === 'reforco' ? 'Reforço' : m.tipo === 'sangria' ? 'Sangria' : 'Pagamento'}`, (m.tipo === 'reforco' ? '' : '- ') + dinDoc(m.valor)) + (m.motivo || m.forma ? `<div class="fsub">${esc([m.forma, m.motivo].filter(Boolean).join(' · '))}</div>` : '')).join('')) : '') + lin('Total de sangrias', dinDoc(R.sangria)) + (R.reforco ? lin('Total de reforços', dinDoc(R.reforco)) : '')),
  bloco('modulos', 'VENDAS POR MÓDULO', (d.modulos || []).length ? tab(['Módulo', 'Vendas', 'Total'], d.modulos.map(m => [esc(m.nome), String(m.q), dinDoc(m.t)]), [1, 2]) : vazio),
  bloco('vendaforma', 'VENDAS POR FORMA DE PAGAMENTO', (d.vendaForma || []).length ? tab(['Forma', 'Qtd.', 'Total'], d.vendaForma.map(f => [esc(f.forma), String(f.q), dinDoc(f.total)]), [1, 2]) + lin('<b>Total vendido</b>', `<b>${dinDoc(d.vendaForma.reduce((t, f) => t + f.total, 0))}</b>`) : vazio),
  bloco('atendimentos', 'ATENDIMENTOS ENCERRADOS', (d.atendimentos || []).length ? tab(['Tipo', 'Qtd.', 'Média', 'Total'], d.atendimentos.map(x => [esc(x.tipo), String(x.q), dinDoc(x.media), dinDoc(x.total)]), [1, 2, 3]) + lin('<b>Total</b>', `<b>${d.atendimentos.reduce((t, x) => t + x.q, 0)} · ${dinDoc(d.atendimentos.reduce((t, x) => t + x.total, 0))}</b>`) : vazio),
  bloco('entregadores', 'ENTREGADORES', (d.entregadores || []).length ? tab(['Entregador', 'Entregas', 'Taxas'], d.entregadores.map(x => [esc(x.nome), String(x.q), dinDoc(x.taxa)]), [1, 2]) : vazio),
  bloco('servico', 'TAXA DE SERVIÇO E COUVERT', (d.garcons || []).length ? (a4 ? tab(['Garçom', 'Contas', 'Serviço', 'Couvert', 'Total'], d.garcons.map(g => [esc(g.nome), String(g.contas), dinDoc(g.servico), dinDoc(g.couvert), dinDoc(g.servico + g.couvert)]), [1, 2, 3, 4])
   : d.garcons.map(g => lin(`<b>${esc(g.nome)}</b>`, `<b>${dinDoc(g.servico + g.couvert)}</b>`) + `<div class="fsub">${g.contas} conta(s) · serviço ${dinDoc(g.servico)} · couvert ${dinDoc(g.couvert)}</div>`).join('')) + lin('<b>Taxa de serviço</b>', `<b>${dinDoc(d.garcons.reduce((t, g) => t + g.servico, 0))}</b>`) + lin('<b>Couvert artístico</b>', `<b>${dinDoc(d.garcons.reduce((t, g) => t + g.couvert, 0))}</b>`) : vazio),
  bloco('vendedores', 'VENDAS POR VENDEDOR', (d.vendedores || []).length ? tab(['Vendedor', 'Vendas', 'Total'], d.vendedores.map(v => [esc(v.nome), String(v.q), dinDoc(v.t)]), [1, 2]) : vazio),
  bloco('produtos', 'PRODUTOS VENDIDOS', (d.produtos || []).length ? tab(['Qtd.', 'Produto', 'Total'], d.produtos.map(x => [num4(x.qtd) + (a4 ? '' : 'x'), esc(x.descricao), dinDoc(x.total)]), [0, 2]) : vazio),
  bloco('categorias', 'VENDAS POR CATEGORIA', (d.categorias || []).length ? tab(['Categoria', 'Qtd.', 'Total'], d.categorias.map(x => [esc(x.nome), num4(x.qtd), dinDoc(x.total)]), [1, 2]) : vazio),
  bloco('cancelamentos', 'CANCELAMENTOS', (() => { const C = d.cancelamentos || {}, pm = C.porModulo || [], at = C.atendimentos || [], it = C.itens || [];
   let h = pm.length ? (a4 ? tab(['Módulo', 'Atendimentos cancelados', 'Valor', 'Itens cancelados', 'Valor'], pm.map(m => [esc(m.modulo), String(m.atendimentos), dinDoc(m.valorAtendimentos), num4(m.itens), dinDoc(m.valorItens)]), [1, 2, 3, 4])
    : pm.map(m => lin(`<b>${esc(m.modulo)}</b>`, '') + (m.atendimentos ? lin('&nbsp;&nbsp;Atendimentos cancelados: ' + m.atendimentos, dinDoc(m.valorAtendimentos)) : '') + (m.itens ? lin('&nbsp;&nbsp;Itens cancelados: ' + num4(m.itens), dinDoc(m.valorItens)) : '')).join('')) : vazio;
   if (at.length) h += (a4 ? '<h4>Atendimentos cancelados</h4>' + tab(['Módulo', 'Nº', 'Nome', 'Motivo', 'Quem', 'Valor'], at.map(a => [esc(a.modulo), esc(a.numero), esc(a.nome), esc(a.motivo), esc(a.por), dinDoc(a.valor)]), [5])
    : '<div class="fsub"><b>Atendimentos cancelados</b></div>' + at.map(a => lin(`${esc(a.modulo)} ${esc(a.numero)}${a.nome ? ' · ' + esc(a.nome) : ''}`, dinDoc(a.valor)) + (a.motivo || a.por ? `<div class="fsub">${esc([a.motivo, a.por].filter(Boolean).join(' · '))}</div>` : '')).join(''));
   if (s.cancelItens && it.length) h += (a4 ? '<h4>Itens cancelados</h4>' + tab(['Módulo', 'Nº', 'Item', 'Motivo', 'Quem', 'Valor'], it.map(i => [esc(i.modulo || 'Balcão'), esc(i.venda || ''), `${num4(i.qtd)}x ${esc(i.descricao)}`, esc(i.motivo || ''), esc(i.por || ''), dinDoc(i.valor)]), [5])
    : '<div class="fsub"><b>Itens cancelados</b></div>' + it.map(i => lin(`${num4(i.qtd)}x ${esc(i.descricao)}`, dinDoc(i.valor)) + `<div class="fsub">${esc([`${i.modulo || 'Balcão'} ${i.venda || ''}`.trim(), i.motivo, i.por].filter(Boolean).join(' · '))}</div>`).join(''));
   if (pm.length) h += lin('<b>Total de vendas/atendimentos cancelados: ' + at.length + '</b>', '<b>' + dinDoc(at.reduce((t, a) => t + (a.valor || 0), 0)) + '</b>') + lin('<b>Total de itens cancelados: ' + num4(it.reduce((t, x) => t + (Number(x.qtd) || 0), 0)) + '</b>', '<b>' + dinDoc(it.reduce((t, x) => t + (x.valor || 0), 0)) + '</b>');
   return h; })()),
  bloco('descontos', 'VENDAS COM DESCONTO', (d.descontos || []).length ? tab(['Venda', 'Quem', 'Desconto'], d.descontos.map(x => ['Venda ' + esc(x.numero), esc(x.por || ''), dinDoc(x.valor)]), [2]) : vazio),
  bloco('auditoria', 'AUDITORIA', (d.auditoria || []).length ? (a4 ? tab(['Quando', 'O quê', 'Detalhe', 'Usuário', 'Autorizado'], d.auditoria.map(a => [esc(a.hora), esc(a.acao), esc(a.detalhe), esc(a.usuario), esc(a.autorizadoPor)]))
   : d.auditoria.map(a => lin(`${esc(a.hora)} ${esc(a.acao)}`, '') + `<div class="fsub">${esc([a.detalhe, a.usuario, a.autorizadoPor && a.autorizadoPor !== a.usuario ? 'aut. ' + a.autorizadoPor : ''].filter(Boolean).join(' · '))}</div>`).join('')) : vazio),
  d.pendentes?.q ? bloco('pendentes', 'ATENDIMENTOS PENDENTES', (a4 ? tab(['Atendimento', 'Nº', 'Cliente / nome', 'Situação', 'A receber'], d.pendentes.grupos.flatMap(g => [[`<b>${esc(g.nome)} (${g.q})</b>`, '', '', '', `<b>${dinDoc(g.total)}</b>`], ...g.lista.map(x => ['', esc(x.numero || ''), esc(x.nome || ''), esc(x.status || ''), dinDoc(x.total)])]), [4])
   : d.pendentes.grupos.map(g => lin(`<b>${esc(g.nome)} (${g.q})</b>`, `<b>${dinDoc(g.total)}</b>`) + g.lista.slice(0, 30).map(x => lin(`&nbsp;&nbsp;${esc([x.numero, x.nome].filter(Boolean).join(' · ') || '—')}`, dinDoc(x.total))).join('')).join('')) + lin('<b>Total pendente</b>', `<b>${d.pendentes.q} · ${dinDoc(d.pendentes.total)}</b>`)) : '',
  bloco('estatisticas', 'ESTATÍSTICAS', lin('Vendas', d.estat?.vendas ?? 0) + lin('Itens vendidos', num4(d.estat?.itens ?? 0)) + lin('Ticket médio', dinDoc(d.estat?.ticket)) + (d.estat?.pessoas ? lin('Pessoas (couvert)', d.estat.pessoas) : '') + (d.estat?.primeira ? lin('Primeira / última venda', `${new Date(d.estat.primeira).toLocaleTimeString('pt-BR', {timeZone:'America/Fortaleza', hour:'2-digit', minute:'2-digit'})} / ${new Date(d.estat.ultima).toLocaleTimeString('pt-BR', {timeZone:'America/Fortaleza', hour:'2-digit', minute:'2-digit'})}`) : '')),
  s.assinatura ? `<section class="fs fass"><div><span></span>${esc(d.operador || 'Operador')}</div><div><span></span>Conferido por</div></section>` : ''].join('');
 const logo = p.logoLoja && (a4 ? l.logo : (l.logoTermica || l.logo)) ? `<img class="flogo" src="${esc(a4 ? l.logo : (l.logoTermica || l.logo))}" alt="">` : '';
 const cab = `<div class="fcab">${logo}<b class="fnome">${esc(l.nome || l.razao || '')}</b>${l.cnpj && a4 ? `<br>CNPJ ${esc(docFmt(l.cnpj))}` : ''}<div class="ftitulo">${modelo === 'kstore' ? '*** ' : ''}FECHAMENTO DE CAIXA${modelo === 'kstore' ? ' ***' : ''}</div>
  ${a4 ? `<div class="fdados"><span>Caixa: <b>${esc(d.caixa)}</b></span><span>Operador: <b>${esc(d.operador || '')}</b></span><span>Turno: <b>${esc(d.turno || '1')}</b></span><span>Abertura: <b>${hm(d.abertura)}</b></span><span>Fechamento: <b>${hm(d.fechamento)}</b></span>${d.fechadoPor ? `<span>Fechado por: <b>${esc(d.fechadoPor)}</b></span>` : ''}</div>`
   : `<div class="fdados">${lin('Caixa', esc(d.caixa))}${lin('Operador', esc(d.operador || ''))}${lin('Turno', esc(d.turno || '1'))}${lin('Abertura', hm(d.abertura))}${lin('Fechamento', d.fechamento ? hm(d.fechamento) : 'caixa aberto (parcial)')}</div>`}</div>`;
 return `<div class="fechamento m-${modelo}">${cab}${corpo}<div class="fimp">Impresso em ${hm(new Date().toISOString())}</div>${assinaturaKinfor('', !a4)}</div>`;
}
// Gaveta (dinheiro): abertura + vendas em dinheiro + reforços − sangrias = esperado; contado = o que o operador informou.
function gavetaFech(d) {
 const R = d.resumo || {}, din = (d.formas || []).find(f => /dinheiro/i.test(f.forma)) || {calculado:0, informado:null};
 const vendas = (d.vendaForma || []).filter(f => /dinheiro/i.test(f.forma)).reduce((t, f) => t + f.total, 0);
 return {abertura:R.fundoSoma === false ? 0 : (R.fundo || 0), vendas, reforco:R.reforco || 0, sangria:R.sangria || 0, esperado:din.calculado || 0, contado:din.informado};
}
// A4 K'INFOR: canais de venda, recebido no turno e a prazo, recebimentos por forma e a gaveta (esperado, contado, diferença).
function fechamentoA4Kinfor(d, s) {
 const G = gavetaFech(d), l = DOC.loja() || {}, n = c => num2((Number(c) || 0) / 100), vf = d.vendaForma || [], tot = (d.canais || []).reduce((t, c) => t + c.valor, 0), rec = vf.reduce((t, f) => t + f.total, 0) - (d.aPrazo || 0);
 const tab = (titulo, linhas, total) => `<table class="ka"><thead><tr><th>${titulo}</th><th class="n">Valor (R$)</th></tr></thead><tbody>${linhas.map(([a, b]) => `<tr><td>${a}</td><td class="n">${b}</td></tr>`).join('')}${total ? `<tr class="kt"><td>${total[0]}</td><td class="n">${total[1]}</td></tr>` : ''}</tbody></table>`;
 const sist = (d.sistema || (typeof DOC.sistema === 'function' ? DOC.sistema() : '2kStore')).split(' ')[0];
 return `<div class="fechamento m-a4kinfor"><div class="kmarca">${l.logo && docPrefs().logoLoja ? `<img src="${esc(l.logo)}" alt="">` : `<img src="${esc(DOC.marca())}" alt="K'INFOR">`}<span><b>${esc(l.nome || l.razao || "K'Infor Sistemas")}</b> | ${esc(sist)}</span></div>
  <div class="kfaixa">FECHAMENTO DE CAIXA</div><div class="kdados"><span><b>Caixa:</b> ${esc(String(d.caixa).padStart(2, '0'))}</span><span><b>Operador(a):</b> ${esc(d.operador || '')}</span><span><b>Data:</b> ${esc(new Date(d.abertura).toLocaleDateString('pt-BR', {timeZone:'America/Fortaleza'}))}</span></div>
  ${tab('Canais de Venda', (d.canais || []).filter(c => c.valor).map(c => [esc(c.nome), n(c.valor)]), ['Total de vendas', n(tot)])}
  <table class="ka sem"><tbody><tr><td><b>Recebido no turno</b></td><td class="n">${n(rec)}</td></tr><tr><td><b>Faturado a prazo</b></td><td class="n">${n(d.aPrazo || 0)}</td></tr></tbody></table>
  ${tab('Recebimentos', vf.map(f => [`${esc(f.forma)} <small>(${f.q})</small>`, n(f.total)]))}
  ${tab('Gaveta (Dinheiro)', [['Abertura', n(G.abertura)], ['+ Vendas em dinheiro', n(G.vendas)], ...(G.reforco ? [['+ Reforço', n(G.reforco)]] : []), ['− Sangria', n(G.sangria)]], ['= Esperado', n(G.esperado)])}
  <table class="ka sem"><tbody><tr><td><b>Contado</b></td><td class="n">${G.contado == null ? '—' : n(G.contado)}</td></tr><tr class="kt"><td>Diferença</td><td class="n">${G.contado == null ? '—' : n(G.contado - G.esperado)}</td></tr></tbody></table>
  ${s.cancelamentos && (d.cancelamentos?.porModulo || []).length ? tab('Cancelamentos', d.cancelamentos.porModulo.flatMap(m => [[`${esc(m.modulo)}: atendimentos cancelados <small>(${m.atendimentos})</small>`, n(m.valorAtendimentos)], [`${esc(m.modulo)}: itens cancelados <small>(${num4(m.itens)})</small>`, n(m.valorItens)]]).concat([[`<b>Total de vendas/atendimentos cancelados (${(d.cancelamentos.atendimentos || []).length})</b>`, n((d.cancelamentos.atendimentos || []).reduce((t, a) => t + (a.valor || 0), 0))], [`<b>Total de itens cancelados (${num4((d.cancelamentos.itens || []).reduce((t, x) => t + (Number(x.qtd) || 0), 0))})</b>`, n((d.cancelamentos.itens || []).reduce((t, x) => t + (x.valor || 0), 0))]])) : ''}
  ${s.pendentes && d.pendentes?.q ? tab('Atendimentos pendentes', [...d.pendentes.grupos.map(g => [`${esc(g.nome)} <small>(${g.q})</small>`, n(g.total)])], [`Total pendente (${d.pendentes.q})`, n(d.pendentes.total)]) : ''}
  <div class="kass"><span></span>Assinatura do(a) operador(a)</div>${assinaturaKinfor('', false)}</div>`;
}
// Modelos em letra de máquina (colunas fixas), iguais aos da K'INFOR/KStore, do totalizador e do relatório completo de restaurante.
function fechamentoTexto(d, modelo, s) {
 const W = 48, l = DOC.loja() || {}, R = d.resumo || {}, out = [], v = c => num2((Number(c) || 0) / 100), r$ = c => 'R$' + v(c);
 const dt = x => x ? new Date(x).toLocaleString('pt-BR', {timeZone:'America/Fortaleza', day:'2-digit', month:'2-digit', year:'numeric'}) : '';
 const dh = x => x ? new Date(x).toLocaleString('pt-BR', {timeZone:'America/Fortaleza', day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit'}) : '';
 const cort = (t, n) => String(t ?? '').slice(0, n), dir = (t, n) => String(t ?? '').slice(-n).padStart(n), esq = (t, n) => cort(t, n).padEnd(n);
 const L = t => out.push(String(t ?? '')), C = t => L(' '.repeat(Math.max(0, Math.floor((W - String(t).length) / 2))) + t), T = (a, b) => L(esq(a, W - String(b).length - 1) + ' ' + b);
 const tr = (c = '-') => L(c.repeat(W)), B = () => L(''), tit = t => modelo === 'completo' ? (L(('-'.repeat(Math.max(0, Math.floor((W - t.length) / 2))) + t).padEnd(W, '-'))) : (tr(), C(t), tr());
 const acres = (R.acrescimos || []).filter(x => x.valor && !/entrega/i.test(x.nome)), entrega = (R.acrescimos || []).find(x => /entrega/i.test(x.nome))?.valor || 0, totAcres = acres.reduce((t, x) => t + x.valor, 0);
 const totForma = (d.formas || []).reduce((t, f) => t + (f.calculado || 0), 0), totInf = (d.formas || []).reduce((t, f) => t + (f.informado || 0), 0), formasV = (d.formas || []).filter(f => f.calculado || f.informado);
 const vf = d.vendaForma || [], totV = vf.reduce((t, f) => t + f.total, 0), qEnt = (d.atendimentos || []).find(x => /deliv/i.test(x.tipo))?.q || 0;
 const fim = () => { B(); C('KINFOR SISTEMA DE PDV E DELIVERY'); C('(85) 98765-3651'); B(); L(d.sistema || (typeof DOC.sistema === 'function' ? DOC.sistema() : 'K\'INFOR')); L('https://www.kinfor.com.br'); B(); L(new Date().toLocaleString('pt-BR', {timeZone:'America/Fortaleza'}).replace(',', '')); };
 const pend = () => { if (!s.pendentes || !d.pendentes?.q) return; tit('ATENDIMENTOS PENDENTES'); for (const g of d.pendentes.grupos) { T(`${cort(g.nome.toUpperCase(), 30)} (${g.q})`, r$(g.total)); for (const x of g.lista.slice(0, 30)) T('  ' + cort([x.numero, x.nome].filter(Boolean).join(' ') || '-', 32), v(x.total)); } tr(); T(`TOTAL PENDENTE (${d.pendentes.q}):`, r$(d.pendentes.total)); };
 const canc = () => { if (!s.cancelamentos || modelo === 'completo') return; const C = d.cancelamentos || {}, pm = C.porModulo || [], at = C.atendimentos || [], ci = C.itens || []; tit('CANCELAMENTOS');
   if (!pm.length) C('NENHUM CANCELAMENTO');
   for (const m of pm) { L(m.modulo.toUpperCase()); if (m.atendimentos) T(`  ${({'Balcão':'VENDAS', Mesa:'MESAS', Comanda:'COMANDAS', Delivery:'DELIVERIES'})[m.modulo] ?? 'ATENDIMENTOS'} CANCELADAS: ${m.atendimentos}`, v(m.valorAtendimentos)); if (m.itens) T(`  ITENS CANCELADOS: ${num4(m.itens)}`, v(m.valorItens)); }
   if (at.length) { tr(); L('ATENDIMENTOS CANCELADOS'); for (const a of at) { T(`${a.modulo.toUpperCase()} ${cort(a.numero, 8)} ${cort(a.nome, 16)}`, v(a.valor)); if (a.motivo || a.por) L('  ' + cort([a.motivo, a.por].filter(Boolean).join(' - '), W - 2)); } }
   if (s.cancelItens && ci.length) { tr(); L('ITENS CANCELADOS'); for (const x of ci) { T(`${num4(x.qtd)}x ${cort(x.descricao, 30)}`, v(x.valor)); L('  ' + cort([`${x.modulo || 'BALCÃO'} ${x.venda || ''}`.trim().toUpperCase(), x.por, x.motivo].filter(Boolean).join(' - '), W - 2)); } }
   tr(); T(`VENDAS/ATENDIMENTOS CANCELADOS: ${at.length}`, r$(at.reduce((t, a) => t + (a.valor || 0), 0))); T(`ITENS CANCELADOS: ${num4(ci.reduce((t, x) => t + (Number(x.qtd) || 0), 0))}`, r$(ci.reduce((t, x) => t + (x.valor || 0), 0))); };
 const extras = () => { // seções opcionais comuns aos modelos de texto
  pend();
  if (s.movimentos && (d.movs || []).length) { tit('FUNDO, REFORÇOS E SANGRIAS'); for (const m of d.movs) { T(`${m.hora} ${m.tipo === 'reforco' ? 'REFORÇO' : m.tipo === 'sangria' ? 'SANGRIA' : 'PAGAMENTO'} ${cort(m.forma, 12)}`, (m.tipo === 'reforco' ? '' : '-') + v(m.valor)); if (m.motivo) L('  ' + cort(m.motivo, W - 2)); } }
  if (s.servico && (d.garcons || []).length) { tit('TAXA DE SERVIÇO E COUVERT'); L(esq('GARÇOM', 14) + dir('QTD', 5) + dir('T.PROD', 10) + dir('TX SERV', 9) + dir('COUVERT', 10)); for (const g of d.garcons) L(esq(g.nome, 14) + dir(g.itens ?? g.contas, 5) + dir(v(g.produtos ?? 0), 10) + dir(v(g.servico), 9) + dir(v(g.couvert), 10));
   T('TOTAL TAXA DE SERVIÇO:', r$(d.garcons.reduce((t, g) => t + g.servico, 0))); T('TOTAL COUVERT:', r$(d.garcons.reduce((t, g) => t + g.couvert, 0))); }
  if (s.entregadores && (d.entregadores || []).length) { tit('ENTREGADORES'); L(esq('ENTREGADOR', 30) + dir('QTDE.', 8) + dir('TAXA', 10)); for (const x of d.entregadores) L(esq(x.nome, 30) + dir(x.q, 8) + dir(v(x.taxa), 10)); }
  if (s.vendedores && (d.vendedores || []).length) { tit('VENDAS POR VENDEDOR'); for (const x of d.vendedores) T(`${cort(x.nome, 26)} (${x.q})`, v(x.t)); }
  if (s.produtos && (d.produtos || []).length && modelo !== 'completo') { tit('PRODUTOS VENDIDOS'); L(esq('PRODUTO', 28) + dir('QTDE.', 8) + dir('TOTAL', 12)); for (const x of d.produtos) L(esq(x.descricao, 28) + dir(num4(x.qtd), 8) + dir(v(x.total), 12)); }
  if (s.categorias && (d.categorias || []).length && modelo !== 'completo') { tit('VENDAS POR CATEGORIA'); for (const x of d.categorias) L(esq(x.nome, 28) + dir(num4(x.qtd), 8) + dir(v(x.total), 12)); }
  canc();
  if (s.descontos && (d.descontos || []).length) { tit('VENDAS COM DESCONTO'); for (const x of d.descontos) T(`VENDA ${x.numero} ${cort(x.por, 20)}`, v(x.valor)); }
  if (s.auditoria && (d.auditoria || []).length && modelo !== 'completo') { tit('AUDITORIA'); for (const a of d.auditoria) { L(`${a.hora} ${cort(a.acao, W - 6)}`); if (a.detalhe) L('  ' + cort(a.detalhe, W - 2)); L('  ' + cort([a.usuario, a.autorizadoPor && a.autorizadoPor !== a.usuario ? 'AUT. ' + a.autorizadoPor : ''].filter(Boolean).join(' - '), W - 2)); } }
  if (s.estatisticas) { tit('ESTATÍSTICAS'); T('VENDAS:', d.estat?.vendas ?? 0); T('ITENS VENDIDOS:', num4(d.estat?.itens ?? 0)); T('TICKET MÉDIO:', r$(d.estat?.ticket)); if (d.estat?.pessoas) T('PESSOAS (COUVERT):', d.estat.pessoas); }
  if (s.assinatura) { B(); B(); L(esq('-'.repeat(21), 24) + '-'.repeat(21)); L(esq(cort(d.operador || 'OPERADOR', 21), 24) + 'CONFERIDO POR'); }
 };
 const G = gavetaFech(d);
 if (modelo === 'varejo' || modelo === 'restaurante') {
  const rest = modelo === 'restaurante', eq = () => tr(rest ? '=' : '-');
  C(`K'INFOR SISTEMAS | ${(d.sistema || (typeof DOC.sistema === 'function' ? DOC.sistema() : '2kStore')).split(' ')[0]}`); if (rest) C('RESTAURANTE E DELIVERY'); if (l.nome || l.razao) C(cort(l.nome || l.razao, W)); eq(); C('FECHAMENTO DE CAIXA'); eq();
  L(`Caixa: ${String(d.caixa).padStart(2, '0')}`); L(`Operador(a): ${d.operador || ''}`); L(`Data: ${dt(d.abertura)}`); tr();
  if (!rest) { C('VAREJO E ATACADO'); tr(); }
  L(rest ? 'RECEBIMENTOS POR CANAL' : 'VENDAS POR CANAL'); for (const c of (d.canais || []).filter(c => c.valor)) T(`${c.nome}:`, v(c.valor)); tr(); T(rest ? 'Total recebido:' : 'Total vendido:', v((d.canais || []).reduce((t, c) => t + c.valor, 0))); eq();
  L(esq('FORMAS', 26) + dir('QTD', 6) + dir('VALOR', 16)); tr(); for (const f of vf) L(esq(f.forma, 26) + dir(f.q, 6) + dir(v(f.total), 16));
  if (!rest) { tr(); T('Total recebido:', v(vf.reduce((t, f) => t + f.total, 0) - (d.aPrazo || 0))); if (d.aPrazo) T('Faturado a prazo:', v(d.aPrazo)); }
  eq();
  if (rest) { L('CONTROLE DO DELIVERY'); T('Pagos online:', v(d.deliveryOnline || 0)); T('Recebidos na entrega:', v(d.deliveryEntrega || 0)); eq(); L('MESAS EM ABERTO'); T('Saldo a receber:', v(d.mesasAbertas || 0)); eq(); }
  L('GAVETA'); if (!rest) tr(); T(rest ? 'Abertura:' : 'Fundo inicial:', v(G.abertura)); T(rest ? 'Recebido em dinheiro:' : 'Entradas em dinheiro:', v(G.vendas)); if (G.reforco) T('Reforço:', v(G.reforco)); if (G.sangria || !rest) T('Sangria:', v(G.sangria)); T('Esperado:', v(G.esperado)); T('Contado:', G.contado == null ? '-' : v(G.contado)); T('Diferença:', G.contado == null ? '-' : v(G.contado - G.esperado)); eq();
  s = {...s, formas:false, declarado:false, modulos:false, vendaforma:false, atendimentos:false, resumo:false}; extras();
  if (!s.assinatura) { B(); B(); C('_'.repeat(30)); C('Assinatura'); }
  fim();
 } else if (modelo === 'simples' || modelo === 'kstore') {
  B(); C('FECHAMENTO DE CAIXA'); B(); tr();
  L(`Caixa: ${d.caixa}`); L(`Data do caixa: ${dt(d.abertura)}`); L(`Turno: ${d.turno || 1}`); L(`Operador: ${d.operador || ''}`); tr(); C('TOTAIS'); B();
  L(`+ VENDA BRUTA : ${r$(R.bruto)}`); L(`+ ACRÉSCIMOS : ${r$(totAcres)}`); for (const x of acres) L(`    ${cort(x.nome, 26)}: ${r$(x.valor)}`); L(`- DESCONTOS : ${r$(R.descontos)}`); L(`- VALOR CANCELADO: ${r$(R.cancelados)}`);
  if (modelo === 'kstore') { L(`+ FUNDO DE CAIXA: ${r$(R.fundo)}`); L(`+ RECEBIMENTO DE CONTAS: ${r$(R.recebimentos)}`); L(`- PAGAMENTOS: ${r$(R.pagamentos)}`); L(`- SANGRIAS: ${r$(R.sangria)}`); if (R.reforco) L(`+ REFORÇOS: ${r$(R.reforco)}`); L(`- DEVOLUÇÕES: ${r$(R.devolucoes)}`); }
  B(); L(`= TOTAL: ${r$(R.liquido)}`); L(`+ ENTREGAS: ${r$(entrega)} (${qEnt} ENTREGA(S))`); B(); tr('=');
  if (modelo === 'kstore' && s.vendaforma && vf.length) { C('TOTAL DE VENDAS POR FORMA DE PAGAMENTO'); B(); L(dir('|   TOTAL      | QTD |', W)); for (const f of vf) L(dir(`${cort(f.forma, 20)} | ${r$(f.total).padStart(12)} | ${String(f.q).padStart(3)}`, W)); B(); L(dir(`TOTAL VENDIDO: ${r$(totV)}`, W)); tr('='); }
  if (s.formas || s.declarado) { C('VALORES APURADOS'); B(); L(dir('|CALCULADO| INFOR. | DIFER. |', W)); for (const f of formasV) { L(f.forma); L(dir(`${r$(f.calculado)} | ${r$(f.informado ?? 0)} | ${r$((f.informado ?? 0) - f.calculado)}`, W)); } tr(); }
  if (modelo === 'kstore' && s.modulos && (d.modulos || []).length) { C('VENDAS POR MÓDULO'); B(); L(dir('| TOTAL | QTD. |', W)); for (const m of d.modulos) L(dir(`${String(m.nome).toUpperCase()} - ${r$(m.t)} - ${m.q}`, W)); tr(); }
  if (modelo === 'kstore') { if (s.atendimentos && (d.atendimentos || []).length) { C('ATENDIMENTOS'); for (const x of d.atendimentos) T(`${x.tipo.toUpperCase()} (${x.q}) MÉDIA ${v(x.media)}`, v(x.total)); tr(); } extras(); }
  else { canc(); pend(); if (s.assinatura) { B(); B(); L(esq('-'.repeat(21), 24) + '-'.repeat(21)); L(esq(cort(d.operador || 'OPERADOR', 21), 24) + 'CONFERIDO POR'); } }
  fim();
 } else if (modelo === 'totalizador') {
  tr(); C('FECHAMENTO DE CAIXA'); tr(); L(`Razão Social:${l.razao || l.nome || ''}`); if (l.cnpj) L(`CNPJ:${soDigitos(l.cnpj)}`); L(`DATA/HORA ABERTURA: ${dh(d.abertura)}`); L(`USUÁRIO ABERTURA:  ${d.operador || ''}`); L(`USUÁRIO FECHAMENTO: ${d.fechadoPor || d.operador || ''}`); L(`TERMINAL:          ${d.terminal || 'CAIXA ' + d.caixa}`);
  tr(); C('VALOR INFORMADO'); tr(); for (const f of formasV.filter(f => f.informado != null)) T(`${f.forma}:`, v(f.informado)); if (!formasV.some(f => f.informado != null)) T('DINHEIRO:', '0,00'); tr(); L('OBSERVAÇÕES'); L(cort(d.observacoes || '', W)); B(); tr();
  C('TOTALIZADOR - FORMA DE PAGAMENTO'); tr(); L(esq('FORMA', 26) + dir('QTDE', 8) + dir('VALOR', 14)); L(esq('-'.repeat(22), 26) + dir('-----', 8) + dir('----------', 14)); for (const f of vf) L(esq(f.forma, 26) + dir(f.q, 8) + dir(v(f.total), 14));
  L(dir('------- ----------', W)); L(esq('TOTAL FORMAS:', 26) + dir(vf.reduce((t, f) => t + f.q, 0), 8) + dir(v(totV), 14)); tr(); C('RESUMO'); tr(); T('QTDE CLIENTES:', d.estat?.vendas ?? 0); T('QTDE PRODUTOS:', num2(d.estat?.itens ?? 0)); tr();
  const cv = d.cancelamentos?.vendas || [], ci = d.cancelamentos?.itens || []; L(esq('CANCELAMENTOS', 26) + dir('QTDE', 8) + dir('VALOR', 14)); tr(); L(esq('CANC PRODUTOS:', 26) + dir(num2(ci.reduce((t, x) => t + (x.qtd || 0), 0)), 8) + dir(v(ci.reduce((t, x) => t + (x.valor || 0), 0)), 14)); L(esq('CANC CUPOM...:', 26) + dir(cv.length, 8) + dir(v(cv.reduce((t, x) => t + (x.total || 0), 0)), 14)); tr();
  const din = formasV.find(f => /dinheiro/i.test(f.forma)) || {calculado:0}, saldo = totForma;
  T('CAIXA INICIAL:', v(R.fundo)); L(esq('SUPRIMENTO:', 26) + dir((d.movs || []).filter(m => m.tipo === 'reforco').length, 8) + dir(v(R.reforco), 14)); L(esq('RETIRADA:', 26) + dir((d.movs || []).filter(m => m.tipo === 'sangria').length, 8) + dir(v(R.sangria), 14));
  T('SALDO ATUAL:', v(saldo)); T('SALDO INFORMADO:', v(totInf)); T('DIFERENÇA:', v(totInf - saldo)); tr(); T('GAVETA (DINHEIRO):', v(din.calculado)); tr();
  extras(); L(`DATA: ${dh(d.fechamento || new Date().toISOString())}`); fim();
 } else { // completo
  const pc = (a, b) => b ? num2(a / b * 100) + '%' : '0,00%', ln = (a, b) => (L(esq(a, W - b.length - 1) + ' ' + b), tr());
  C('FECHAMENTO DE CAIXA'); L(`${'*'.repeat(9)} INFORMAÇÕES CAIXA ${d.caixa} ${'*'.repeat(Math.max(1, W - 29 - String(d.caixa).length))}`); L(` RESPONSÁVEL CAIXA:${d.operador || ''}`); L(` DATA ABERTURA:     ${dh(d.abertura).replace(', ', ' HRS:')}`); L(` DATA FECHAMENTO:   ${d.fechamento ? dh(d.fechamento).replace(', ', ' HRS:') : '(caixa aberto)'}`); tr();
  C('ENTRADAS(+)'); tr(); ln('Produtos:', r$(R.bruto)); ln('Tx Serv/Entrega:', r$((R.acrescimos || []).filter(x => !/couvert/i.test(x.nome)).reduce((t, x) => t + (x.valor || 0), 0))); ln('Couvert:', r$((R.acrescimos || []).find(x => /couvert/i.test(x.nome))?.valor || 0)); ln('Reforços:', r$(R.reforco)); ln('Abertura:', r$(R.fundo));
  C('SAÍDAS(-)'); tr(); ln('Descontos:', r$(R.descontos)); ln('Sangrias:', r$(R.sangria)); ln('Devoluções:', r$(R.devolucoes)); C('RESULTADO(=)'); tr(); ln('Faturamento Líquido:', r$(R.liquido)); B();
  L('POSIÇÃO FINANCEIRA'.padStart(29, '-').padEnd(W, '-')); L(esq('DESCRIÇÃO', 26) + dir('VALOR', 12) + dir('PERC.', 10)); tr(); T('     Valor Abertura:', r$(R.fundo)); B(); C('VENDA LÍQUIDA'); for (const f of vf) L(esq(f.forma, 26) + dir(v(f.total), 12) + dir(pc(f.total, totV), 10)); L(dir('------------', 38)); T('     TOTAL VENDA LÍQUIDA:', r$(totV)); B();
  if (s.produtos && (d.produtos || []).length) { const tp = d.produtos.reduce((t, x) => t + x.total, 0); tit(' PRODUTOS VENDIDOS POR FATURAMENTO '); L(esq('PROD/SERV.', 22) + dir('QTDE.', 8) + dir('VL.TOTAL', 10) + dir('PERC.', 8)); tr(); for (const x of d.produtos) L(esq(x.descricao, 22) + dir(num2(x.qtd), 8) + dir(v(x.total), 10) + dir(num2(tp ? x.total / tp * 100 : 0), 8)); B(); }
  if (s.categorias && (d.categorias || []).length) { tit('VENDAS POR CATEGORIA'); L(esq('PRODUTO', 24) + dir('QTDE.', 8) + dir('VALOR TOTAL', 16)); tr(); for (const x of d.categorias) L(esq(x.nome, 24) + dir(num2(x.qtd).replace(/,00$/, ',0'), 8) + dir(v(x.total), 16)); L(dir('------- ---------------', W)); L(esq('TOTAL PRODUTOS:', 24) + dir(num2(d.categorias.reduce((t, x) => t + x.qtd, 0)).replace(/,00$/, ',0'), 8) + dir(v(d.categorias.reduce((t, x) => t + x.total, 0)), 16)); B(); }
  if (s.auditoria || s.cancelamentos) { tr(); C('AUDITORIA'); tr(); B(); tit('EXCLUSÃO DE PRODUTOS'); B(); for (const x of d.cancelamentos?.itens || []) { L(`VENDA.....: ${x.modulo ? x.modulo.toUpperCase() + ' - ' : ''}CUPOM: ${x.venda || ''}`); L(`PRODUTO...: ${cort(x.descricao, W - 12)}`); L(`QUANTIDADE: ${num2(x.qtd)} - VALOR: ${r$(x.valor)}`); L(`DATA CANC.: ${dh(x.em)}`); L(`USUÁRIO...: ${x.por || ''}`); L(`MOTIVO....: ${cort(x.motivo || '', W - 12)}`); tr(); }
   for (const x of d.cancelamentos?.vendas || []) { L(`VENDA CANCELADA: ${x.numero} - ${r$(x.total)}`); L(`USUÁRIO...: ${x.por || ''}`); L(`MOTIVO....: ${cort(x.motivo || '', W - 12)}`); tr(); }
   if (s.auditoria) for (const a of (d.auditoria || []).filter(a => !/cancelad/i.test(a.acao))) { L(`${a.hora} ${cort(a.acao, W - 6)}`); if (a.detalhe) L('  ' + cort(a.detalhe, W - 2)); L('  ' + cort([a.usuario, a.autorizadoPor && a.autorizadoPor !== a.usuario ? 'AUT. ' + a.autorizadoPor : ''].filter(Boolean).join(' - '), W - 2)); tr(); } }
  if (s.formas || s.declarado) { tit('VALORES DE CONFERÊNCIA'); L(esq('FORMA PAG.', 15) + dir('VL SIST.', 11) + dir('VL. INFO', 11) + dir('DIFEREN.', 11)); tr(); for (const f of formasV) L(esq(f.forma, 15) + dir(v(f.calculado), 11) + dir(v(f.informado ?? 0), 11) + dir(v((f.informado ?? 0) - f.calculado), 11));
   L(dir('--------- --------- ---------', W)); L(esq('TOTAL GERAL', 15) + dir(v(totForma), 11) + dir(v(totInf), 11) + dir(v(totInf - totForma), 11)); tr(); B(); }
  if (s.atendimentos && (d.atendimentos || []).length) { tit('ATENDIMENTOS ENCERRADOS'); L(esq('TIPO ATEND.', 15) + dir('QTDE.', 7) + dir('MÉDIA', 12) + dir('TOTAL', 14)); tr(); for (const x of d.atendimentos) L(esq(x.tipo.toUpperCase(), 15) + dir(x.q, 7) + dir(v(x.media), 12) + dir(v(x.total), 14));
   const qa = d.atendimentos.reduce((t, x) => t + x.q, 0), ta = d.atendimentos.reduce((t, x) => t + x.total, 0); L(dir('---- --------- ----------', W)); L(esq('TOTAL ENCERRADOS:', 18) + dir(qa, 4) + dir(v(qa ? Math.round(ta / qa) : 0), 12) + dir(v(ta), 14)); tr(); }
  s = {...s, produtos:false, categorias:false, cancelamentos:false, auditoria:false}; extras(); fim();
 }
 return `<div class="fechamento fmono m-${modelo}" data-kinfor="1"><pre>${esc(out.join('\n'))}</pre></div>`;
}
const CSS_FECHAMENTO = `.fechamento{font:11px/1.3 Arial,Helvetica,sans-serif;color:#000}.fechamento .fcab{text-align:center}.fechamento .flogo{display:block;margin:0 auto 3px;max-height:22mm;max-width:60mm;object-fit:contain}.fechamento .fnome{font-size:13px}
.fechamento .ftitulo{font-weight:bold;font-size:14px;margin:3px 0;border-top:1px dashed #000;border-bottom:1px dashed #000;padding:2px 0}.fechamento .fdados{text-align:left}
.fechamento .fl{display:flex;justify-content:space-between;gap:6px}.fechamento .fl span:last-child{text-align:right;white-space:nowrap}.fechamento .fg{font-size:13px}
.fechamento .fs{margin-top:5px;padding-top:3px;border-top:1px dashed #000}.fechamento .ft{font-weight:bold;text-align:center;margin-bottom:2px}.fechamento .fv{color:#000;font-style:italic}
.fechamento .fass{display:flex;gap:10px;border:0;margin-top:16px}.fechamento .fass div{flex:1;text-align:center;font-size:10px}.fechamento .fass span{display:block;border-top:1px solid #000;margin-top:18px}
.fechamento.fmono pre{font:9.4px/1.3 "Courier New",Courier,monospace;margin:0;white-space:pre;overflow:hidden}.fechamento.fmono.m-a4 pre{font-size:12px}.fechamento.m-a4kinfor{font:13px/1.35 Arial,Helvetica,sans-serif;border:2px solid #0b2a5b;padding:14px 22px}.fechamento.m-a4kinfor .kmarca{display:flex;align-items:center;justify-content:center;gap:10px;font-size:22px;color:#0b2a5b;margin-bottom:8px}.fechamento.m-a4kinfor .kmarca img{height:42px}
.fechamento.m-a4kinfor .kfaixa{background:#0b2a5b;color:#fff;text-align:center;font:bold 30px Arial,sans-serif;letter-spacing:.04em;padding:8px;-webkit-print-color-adjust:exact;print-color-adjust:exact}.fechamento.m-a4kinfor .kdados{display:flex;justify-content:space-between;background:#e8edf4;padding:7px 18px;margin:8px 0 14px;font-size:15px;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.fechamento.m-a4kinfor .ka{width:100%;border-collapse:collapse;margin-bottom:14px;font-size:15px}.fechamento.m-a4kinfor .ka th{background:#0b2a5b;color:#fff;text-align:left;padding:6px 18px;-webkit-print-color-adjust:exact;print-color-adjust:exact}.fechamento.m-a4kinfor .ka td{border:1px solid #0b2a5b;padding:5px 18px}.fechamento.m-a4kinfor .ka .n{text-align:right;width:32%}
.fechamento.m-a4kinfor .ka .kt td{background:#c9dcf3;font-weight:bold;font-size:16px;-webkit-print-color-adjust:exact;print-color-adjust:exact}.fechamento.m-a4kinfor .kass{width:55%;margin:40px auto 10px;text-align:center;font-size:13px}.fechamento.m-a4kinfor .kass span{display:block;border-top:1.5px solid #000;margin-bottom:3px}
.fechamento .fimp{text-align:center;font-size:9px;margin-top:6px}.fechamento .fsub{font-size:.85em;padding-left:8px;margin-bottom:2px}
.fechamento.m-kstore{font:11px/1.3 "Courier New",Courier,monospace}.fechamento.m-kstore .ftitulo{border-style:dashed}.fechamento.m-kstore .fs{border-top-style:dashed}
.fechamento.m-blocos .fs{border:1.5px solid #000;border-radius:3px;padding:0 4px 3px;margin-top:6px}.fechamento.m-blocos .fx{background:#000;color:#fff;font-weight:bold;margin:0 -4px 3px;padding:2px 4px;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.fechamento.m-blocos .ftitulo{background:#000;color:#fff;border:0;padding:3px 0;-webkit-print-color-adjust:exact;print-color-adjust:exact}.fechamento.m-blocos .fass{border:0}
.fechamento.m-grande{font-size:14px}.fechamento.m-grande .ftitulo{font-size:18px}.fechamento.m-grande .fg{font-size:17px}.fechamento.m-grande .fnome{font-size:16px}
.fechamento.m-a4{font-size:12px}.fechamento.m-a4 .fcab{display:block}.fechamento.m-a4 .ftitulo{font-size:17px;border:0;border-bottom:2px solid #000;margin:6px 0}.fechamento.m-a4 .fdados{display:flex;flex-wrap:wrap;gap:4px 18px;margin-bottom:6px}
.fechamento.m-a4 .fs{border:0;margin-top:10px;break-inside:avoid}.fechamento.m-a4 h3{font-size:13px;margin:0 0 4px;padding:3px 6px;background:#eee;border-left:4px solid #000;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.fechamento.m-a4 .ftab{width:100%;border-collapse:collapse;margin-bottom:4px}.fechamento.m-a4 .ftab th,.fechamento.m-a4 .ftab td{border-bottom:1px solid #bbb;padding:3px 5px;text-align:left}.fechamento.m-a4 .ftab .n{text-align:right;white-space:nowrap}
.fechamento.m-a4 .fl{max-width:420px;margin-left:auto}.fechamento.m-a4 .fass{max-width:520px;margin:30px auto 0}.fechamento.m-a4 .flogo{max-height:18mm;max-width:50mm}`;

// ---------- logo para impressora térmica ----------
// A térmica só imprime preto: a logo colorida vira cinza borrado pelo driver. Aqui ela vira preto e branco puro (1 bit),
// na largura certa em pontos da cabeça térmica (203 dpi: 384 pontos ≈ 48 mm), com fundo transparente tratado como branco.
// modo 'limiar' = corte automático (Otsu), bom para logo de traço; 'pontilhado' = Floyd–Steinberg, bom para foto/degradê.
function logoMonocromatica(dataUrl, {largura = 384, alturaMax = 200, modo = 'limiar'} = {}) {
 return new Promise((ok, falha) => {
  const im = new Image(); im.onerror = () => falha(new Error('Não consegui ler a imagem da logo.'));
  im.onload = () => {
   const k = Math.min(largura / im.width, alturaMax / im.height, 1e9), w = Math.max(8, Math.round(im.width * k)), h = Math.max(8, Math.round(im.height * k));
   const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d');
   g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(im, 0, 0, w, h);
   const d = g.getImageData(0, 0, w, h), px = d.data, lum = new Float32Array(w * h);
   for (let i = 0; i < w * h; i++) lum[i] = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2];
   let corte = 128;
   if (modo !== 'pontilhado') { const hist = new Array(256).fill(0); for (const v of lum) hist[Math.min(255, v | 0)]++; let tot = w * h, soma = 0, sB = 0, wB = 0, melhor = 0; for (let t = 0; t < 256; t++) soma += t * hist[t];
    for (let t = 0; t < 256; t++) { wB += hist[t]; if (!wB) continue; const wF = tot - wB; if (!wF) break; sB += t * hist[t]; const mB = sB / wB, mF = (soma - sB) / wF, v = wB * wF * (mB - mF) ** 2; if (v > melhor) { melhor = v; corte = t; } }
    corte = Math.min(230, Math.max(60, corte)); }
   for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, velho = lum[i], novo = velho < corte ? 0 : 255, erro = velho - novo; lum[i] = novo;
    if (modo === 'pontilhado') { if (x + 1 < w) lum[i + 1] += erro * 7 / 16; if (y + 1 < h) { if (x) lum[i + w - 1] += erro * 3 / 16; lum[i + w] += erro * 5 / 16; if (x + 1 < w) lum[i + w + 1] += erro / 16; } }
    px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = novo; px[i * 4 + 3] = 255;
   }
   g.putImageData(d, 0, 0); ok(cv.toDataURL('image/png'));
  };
  im.src = dataUrl;
 });
}

// Folha de estilo de todos os documentos (a 2Kcloud aplica de uma vez; a 2kStore manda junto na impressão).
const CSS_DOCUMENTOS = CSS_ASS + CSS_DANFE + CSS_NFSE + CSS_NFCE + CSS_RECIBO + CSS_VENDA + CSS_CUPOM + CSS_CUPOM2 + CSS_PRODUCAO + CSS_FECHAMENTO;
// Documento pronto para imprimir/visualizar: {html, css, pagina, titulo}
function documentoImpressao(tipo, dado, modelo, extra = {}) {
 modelo = modeloDoc(tipo, modelo);
 const html = tipo === 'fechamento' ? fechamentoHtml(dado, modelo, extra.secoes) : tipo === 'producao' ? producaoHtml(dado, modelo) : tipo === 'venda' ? vendaA4Html(dado, extra, modelo) : tipo === 'nfe' ? danfeNfeHtml(dado, modelo) : tipo === 'nfce' ? danfeNfceHtml(dado, modelo) : tipo === 'mdfe' ? damdfeHtml(dado, modelo) : tipo === 'nfse' ? danfseHtml(dado, {...extra, modelo}) : tipo === 'recibo' ? reciboHtml(dado, modelo) : cupomHtml(dado, {...extra, modelo});
 const larg = tipo === 'cupom' ? `.cupom{width:${extra.largura || 72}mm}` : tipo === 'producao' ? `.producao{width:${extra.largura || 72}mm}` : tipo === 'fechamento' && !modelo.startsWith('a4') ? `.fechamento{width:${extra.largura || 72}mm}` : '';
 return {html, css:CSS_DOCUMENTOS + larg, pagina:paginaDoc(tipo, modelo), titulo:{nfe:'DANFE NF-e', nfce:'DANFE NFC-e', mdfe:'DAMDFE', nfse:'NFS-e', recibo:'Recibo', venda:'Pedido de venda', producao:'Via da cozinha', fechamento:'Fechamento de caixa', cupom:'Cupom'}[tipo] + (dado?.numero ? ' ' + dado.numero : ''), tipo, modelo};
}

// ---------- amostras (tela "Modelos de documentos"): documentos de teste, sem valor fiscal ----------
function amostrasDoc() {
 const l = DOC.loja() || {}, cnpj = soDigitos(l.cnpj) || '11222333000181', razao = l.razao || l.nome || 'LOJA DE EXEMPLO LTDA', uf = l.uf || 'CE', cid = l.cidade || 'Fortaleza', agora = new Date().toISOString();
 const emit = ['[Emitente]', `CNPJCPF=${cnpj}`, `IE=${soDigitos(l.ie) || '061234567'}`, `xNome=${razao}`, `xLgr=${l.endereco || 'Rua Antônio Acioli'}`, `nro=${l.endereco ? '' : '1047'}`, 'xBairro=Serrinha', `xMun=${cid}`, `UF=${uf}`, 'CEP=60741000', `Fone=${soDigitos(l.fone) || '85999990000'}`, 'CRT=1'];
 const prod = (k, c, x, q, u, ex = '') => [`[Produto${k}]`, `cProd=${c}`, `xProd=${x}`, 'NCM=63014000', 'CFOP=5102', 'uCom=UN', `qCom=${q}`, `vUnCom=${u}`, `vProd=${(q * u).toFixed(2)}`, `vTotTrib=${(q * u * 0.3145).toFixed(2)}`, ex, `[ICMS${k}]`, 'orig=0', 'CSOSN=102'].filter(Boolean);
 const nfeIni = ['[Identificacao]', 'natOp=VENDA DE MERCADORIA', 'tpNF=1', ...emit, '[Destinatario]', 'CNPJCPF=45723174000110', 'xNome=CLIENTE DE EXEMPLO LTDA', 'xLgr=Av. Epitácio Pessoa', 'nro=100', 'xBairro=Centro', 'xMun=João Pessoa', 'UF=PB', 'CEP=58000000', 'IE=163334441',
  ...prod('001', '100', 'COBERTOR MICROFIBRA CASAL', 20, 18, 'vDesc=18.00'), ...prod('002', '200', 'TAPETE VINIL ESTAMPADO', 10, 27.48), ...prod('003', '300', 'TOALHA SOCIAL', 30, 20.40), '[DadosAdicionais]', 'infCpl=Trib aprox R$ 165,22 Federal, R$ 221,12 Estadual e R$ 0,00 Municipal. Fonte: IBPT/empresometro.com.br 26.2.A · Pedido 1234 · Vendedor Ana'].join('\n');
 const nfceIni = ['[Identificacao]', ...emit, '[Destinatario]', 'CNPJCPF=52998224725', ...prod('001', '100', 'COBERTOR MICROFIBRA CASAL', 2, 18, 'vDesc=1.00'), ...prod('002', '300', 'TOALHA SOCIAL', 1, 20.40), '[pag001]', 'tPag=17', 'vPag=35.40', '[pag002]', 'tPag=01', 'vPag=20.00', '[Pagamento]', 'vTroco=0.00', '[DadosAdicionais]', 'infCpl=Trib aprox R$ 7,57 Federal, R$ 10,13 Estadual e R$ 0,00 Municipal. Fonte: IBPT/empresometro.com.br 26.2.A'].join('\n');
 const ch = n => `${uf === 'CE' ? 23 : 23}2611${cnpj.padStart(14, '0')}${n}`.padEnd(44, '0').slice(0, 44);
 const chNfce = ch('650010000000011000000019'), chNfe = ch('550010000000021000000025'), chMdfe = ch('580010000000011000000017');
 const mdfeIni = ['[ide]', 'serie=1', 'nMDF=1', 'tpAmb=2', `UFIni=${uf}`, 'UFFim=PB', '[emit]', `CNPJCPF=${cnpj}`, `IE=${soDigitos(l.ie) || '061234567'}`, `xNome=${razao}`, `xMun=${cid}`, `UF=${uf}`, '[infMunCarrega001]', 'cMunCarrega=2304400', `xMunCarrega=${cid}`, '[infPercurso001]', 'UFPer=RN',
  '[infMunDescarga001]', 'cMunDescarga=2507507', 'xMunDescarga=João Pessoa', '[infNFe001001]', `chNFe=${chNfe}`, '[prodPred]', 'xProd=ARTIGOS DE CAMA, MESA E BANHO', '[tot]', 'qNFe=1', 'vCarga=1238.80', 'qCarga=30.0000', '[Rodo]', 'RNTRC=12345678',
  '[veicTracao]', 'placa=PMX1D23', 'UF=CE', 'RENAVAM=01234567890', 'tara=8500', 'capKG=0', 'tpRod=03', '[veicReboque001]', 'placa=CAR1A11', 'UF=CE', 'tara=7000', 'capKG=30000', '[condutor001]', 'xNome=JOSÉ MOTORISTA DA SILVA', 'CPF=52998224725', '[condutor002]', 'xNome=PEDRO REVEZAMENTO SOUSA', 'CPF=11144477735'].join('\n');
 const venda = {numero:1532, caixa:1, data:agora, operador:'Caixa 01 · Maria', vendedor:'Ana', itens:[{codigo:'100', descricao:'COBERTOR MICROFIBRA CASAL', qtd:2, preco:1800, desconto:100}, {codigo:'2', descricao:'COMBO 2 - 10 ESFIHAS + REFRI 1L', qtd:1, preco:2040, sub:['10x ESFIHA DE CARNE', '1x REFRI GUARANÁ 1L']}], desconto:100, total:5540, pagamentos:[{forma:'Pix', valor:3540}, {forma:'Dinheiro', valor:2000}], troco:0, clienteNome:'JHONNY', clienteDoc:'52998224725'};
 return {
  nfe:{numero:21, serie:1, chave:chNfe, protocolo:'123260000012345', status:'autorizada', ambiente:'Homologação', emissao:agora, ini:nfeIni},
  nfce:{numero:11, serie:1, chave:chNfce, protocolo:'123260000012346', status:'autorizada', ambiente:'Homologação', emissao:agora, ini:nfceIni, qr:`https://nfceh.sefaz.ce.gov.br/pages/ShowNFCe.html?p=${chNfce}|2|2|1|0A1B2C3D4E5F6A7B8C9D0E1F2A3B4C5D6E7F8A9B`},
  mdfe:{numero:1, serie:1, chave:chMdfe, protocolo:'923260000001234', status:'autorizado', ambiente:'Homologação', emitidoEm:agora, ini:mdfeIni},
  nfse:{status:'emitida', numeroNota:'202600000000045', numeroRps:45, chave:'2304400211222333000181000000000004526110000000001', tomador:'CLIENTE DE EXEMPLO LTDA', tomadorDoc:'45723174000110', discriminacao:'Instalação e configuração do sistema em 3 caixas e treinamento da equipe (OS 15).', valor:15000, aliquota:5, emDia:new Date().toLocaleDateString('sv-SE', {timeZone:'America/Fortaleza'}), osNumero:'15'},
  recibo:{valor:5540, cliente:'JHONNY', doc:'52998224725', referente:'venda nº 1532', data:agora, formas:venda.pagamentos},
  venda,
  fechamento:{caixa:1, operador:'MARIA', turno:'1', abertura:new Date(Date.now() - 9 * 3600e3).toISOString(), fechamento:agora, fechadoPor:'MARIA',
   resumo:{bruto:285640, descontos:3250, acrescimos:[{nome:'Taxa de serviço', valor:12480}, {nome:'Couvert artístico', valor:9600}, {nome:'Taxa de entrega', valor:4500}], cancelados:4590, devolucoes:0, fundo:20000, reforco:5000, sangria:80000, liquido:308970},
   formas:[{forma:'DINHEIRO', calculado:59870, informado:59500}, {forma:'PIX', calculado:96400, informado:96400}, {forma:'CARTÃO DE CRÉDITO', calculado:88300, informado:88300}, {forma:'CARTÃO DE DÉBITO', calculado:39400, informado:39400}],
   movs:[{tipo:'reforco', forma:'DINHEIRO', valor:5000, motivo:'Troco', hora:'15:10'}, {tipo:'sangria', forma:'DINHEIRO', valor:50000, motivo:'Depósito', hora:'18:30'}, {tipo:'sangria', forma:'DINHEIRO', valor:30000, motivo:'Fornecedor gelo', hora:'21:05'}],
   modulos:[{nome:'Balcão', q:41, t:98320}, {nome:'Mesa', q:23, t:161250}, {nome:'Comanda', q:6, t:24900}, {nome:'Delivery', q:9, t:24500}],
   vendedores:[{nome:'ANA', q:38, t:150320}, {nome:'JOÃO', q:41, t:158650}], garcons:[{nome:'CARLOS', contas:14, servico:7280, couvert:5600}, {nome:'BIA', contas:15, servico:5200, couvert:4000}],
   produtos:[{descricao:'PICANHA NA CHAPA', qtd:18, total:161820}, {descricao:'CERVEJA LONG NECK', qtd:96, total:115200}, {descricao:'REFRIGERANTE LATA', qtd:31, total:21700}],
   categorias:[{nome:'PRATOS', qtd:29, total:198700}, {nome:'BEBIDAS', qtd:140, total:146900}],
   cancelamentos:{vendas:[{numero:1528, modulo:'Balcão', total:4590, motivo:'Cliente desistiu', por:'GERENTE'}], itens:[{venda:1533, modulo:'Balcão', descricao:'CERVEJA LONG NECK', qtd:2, valor:2400, por:'GERENTE'}, {venda:'12', modulo:'Mesa', descricao:'PIZZA CALABRESA (Grande)', qtd:1, valor:6590, motivo:'Saiu errado', por:'MARIA'}],
    atendimentos:[{modulo:'Balcão', numero:1528, nome:'', valor:4590, motivo:'Cliente desistiu', por:'GERENTE'}, {modulo:'Mesa', numero:'12', nome:'JOÃO', valor:6590, motivo:'Saiu errado', por:'MARIA'}, {modulo:'Delivery', numero:'D45', nome:'ANA', valor:5290, motivo:'Endereço errado', por:'CAIXA'}],
    porModulo:[{modulo:'Balcão', atendimentos:1, valorAtendimentos:4590, itens:2, valorItens:2400}, {modulo:'Mesa', atendimentos:1, valorAtendimentos:6590, itens:1, valorItens:6590}, {modulo:'Delivery', atendimentos:1, valorAtendimentos:5290, itens:0, valorItens:0}]},
   pendentes:{q:5, total:41270, grupos:[{k:'mesa', nome:'Mesas em aberto', q:3, total:25480, lista:[{numero:'4', nome:'LEAL', total:4890}, {numero:'7', nome:'', total:12900}, {numero:'15', nome:'RITA', total:7690}]}, {k:'delivery', nome:'Deliveries pendentes', q:2, total:15790, lista:[{numero:'D51', nome:'CARLOS', total:7900, status:'saiu para entrega'}, {numero:'D52', nome:'BIA', total:7890, status:'em preparo'}]}]},
   descontos:[{numero:1530, valor:2000, por:'GERENTE'}, {numero:1541, valor:1250, por:'MARIA'}], canais:[{nome:'Varejo', valor:40000}, {nome:'Atacado', valor:60000}, {nome:'Restaurante', valor:186150}, {nome:'Delivery', valor:24500}], aPrazo:20000, deliveryOnline:18000, deliveryEntrega:6500, mesasAbertas:8000,
   vendaForma:[{forma:'DINHEIRO', q:31, total:39870}, {forma:'PIX', q:28, total:96400}, {forma:'CARTÃO DE CRÉDITO', q:19, total:88300}, {forma:'CARTÃO DE DÉBITO', q:12, total:39400}, {forma:'A PRAZO', q:1, total:20000}],
   atendimentos:[{tipo:'Balcão', q:41, media:2398, total:98320}, {tipo:'Mesa', q:23, media:7011, total:161250}, {tipo:'Comanda', q:6, media:4150, total:24900}, {tipo:'Delivery', q:9, media:2722, total:24500}], estat:{vendas:79, itens:412, ticket:3911, primeira:new Date(Date.now() - 8.5 * 3600e3).toISOString(), ultima:agora, pessoas:24}},
  producao:{numero:246, origem:'MESA 5', setor:'COZINHA', cliente:'ANA', atendente:'Autoatendimento', em:agora, itens:[{qtd:1, descricao:'PIZZA GRANDE ½ CALABRESA ½ QUATRO QUEIJOS', sub:['Borda de catupiry'], obs:'SEM CEBOLA'}, {qtd:2, descricao:'PASTEL DE FRANGO'}]},
  cupom:venda
 };
}
