'use strict';
// Emissão de NF-e (modelo 55) e NFC-e (modelo 65) pelo ACBrMonitor, por meio da ponte local (pasta ponte-acbr).
// A 2kStore monta a nota (arquivo INI do ACBr), manda para a ponte e guarda o resultado. Certificado, assinatura e SEFAZ ficam no ACBrMonitor.
// O PDV usa a mesma função: emitirNota({modelo:65, itens, pagamentos, ...}) ou emitirNfceDeVenda(venda).

// ---------- configuração ----------
const fiscalPonte = () => ({url:'http://127.0.0.1:3535', token:'', serieNfe:'1', serieNfce:'1', ...armazem.ler('2kstore.cfg.fiscalPonte', {})});
const fiscalLoja = () => cfgLer('loja');
// Regimes tributários. CSOSN (ICMS do Simples) só vale para CRT 1 e 4; CRT 2 e 3 usam CST.
const REGIMES = {
 'MEI (Simples Nacional)':{crt:'4', csosn:true, pisCofins:'simples'},
 'Simples Nacional':{crt:'1', csosn:true, pisCofins:'simples'},
 'Simples Nacional - excesso de sublimite':{crt:'2', csosn:false, pisCofins:'cumulativo'},
 'Lucro Presumido':{crt:'3', csosn:false, pisCofins:'cumulativo'},
 'Lucro Real':{crt:'3', csosn:false, pisCofins:'naocumulativo'},
 'Regime normal':{crt:'3', csosn:false, pisCofins:'cumulativo'} // valor antigo, de versões anteriores
};
const regimeInfo = l => REGIMES[l.regime] ?? REGIMES['Simples Nacional'];
const crtDaLoja = l => regimeInfo(l).crt;
const usaCsosn = l => regimeInfo(l).csosn;
const ambienteDaLoja = l => (l.ambiente ?? 'Homologação') === 'Produção' ? 1 : 2;
// ---------- reforma tributária (IBS, CBS e Imposto Seletivo) ----------
// Alíquotas-teste de 2026 (LC 214/2025): CBS 0,9% e IBS 0,1% (UF); IBS municipal 0%. De 2027 em diante o governo define as alíquotas: informe em Configurações › Loja › Reforma tributária.
const RTC_TESTE_2026 = {cbs:0.9, ibsUf:0.1, ibsMun:0};
const pctCfg = (v, padrao) => { const s = String(v ?? '').trim(); if (s === '') return padrao; const n = numero(s); return Number.isFinite(n) ? n : padrao; };
function aliquotasRtc(l, ano) {
 const t = ano === 2026 ? RTC_TESTE_2026 : {cbs:null, ibsUf:null, ibsMun:null};
 return {cbs:pctCfg(l.rtcCbs, t.cbs), ibsUf:pctCfg(l.rtcIbsUf, t.ibsUf), ibsMun:pctCfg(l.rtcIbsMun, t.ibsMun)};
}
// Quando destacar IBS/CBS: Automático segue o calendário (regime normal desde 03/08/2026; Simples a partir de 01/03/2027, ou antes se a empresa optou pelo regime regular).
function destacarRtc(l, quando = new Date()) {
 const modo = l.rtcDestaque ?? 'Automático'; if (modo === 'Nunca') return false; if (modo === 'Sempre') return true;
 const d = quando.toISOString().slice(0, 10);
 if (crtDaLoja(l) === '3') return d >= '2026-08-03';
 return d >= '2027-03-01' || (l.rtcRegular === true && d >= '2026-01-01');
}
// Só a classificação 000001 (tributação integral) vai pronta. As demais (alíquota reduzida, zero, isenta etc.) mudam por produto: cadastre a partir da tabela oficial de cClassTrib.
const SEED_REFORMA = [['Tributação integral (CST 000 · 000001)', '000', '000001', 0, 0, 0]];
function semearFiscal() {
 if (armazem.ler('2kstore.cfg.fiscalSemeado', false)) return; // só na primeira vez: o que o cliente apagar não volta
 const marca = () => ({ativo:true, criadoEm:new Date().toISOString(), versao:1});
 const R = tabela('reforma'), temR = new Set(R.todos().map(x => x.cClassTrib));
 for (const [nome, cst, cClassTrib, aliqCbs, aliqIbs, aliqIs] of SEED_REFORMA) if (!temR.has(cClassTrib)) R.salvar({...marca(), id:'reforma-' + cClassTrib, nome, cst, cClassTrib, aliqCbs, aliqIbs, aliqIs});
 const E = tabela('tribEstadual'), temE = new Set(E.todos().map(x => x.codigo));
 for (const [codigo, nome] of [['00', 'Tributada integralmente'], ['10', 'Tributada e com cobrança do ICMS por substituição tributária'], ['20', 'Com redução de base de cálculo'], ['30', 'Isenta ou não tributada e com cobrança do ICMS por substituição tributária'], ['40', 'Isenta'], ['41', 'Não tributada'], ['50', 'Suspensão'], ['51', 'Diferimento'], ['60', 'ICMS cobrado anteriormente por substituição tributária'], ['70', 'Com redução de base e cobrança do ICMS por substituição tributária'], ['90', 'Outras']])
  if (!temE.has(codigo)) E.salvar({...marca(), id:'e-' + codigo, codigo, nome:'CST ' + codigo + ' · ' + nome, aliquota:0, cfop:''});
 armazem.gravar('2kstore.cfg.fiscalSemeado', true);
}
// Sugere PIS/COFINS pelo regime: cumulativo (Presumido) 0,65% e 3%; não cumulativo (Real) 1,65% e 7,6%; Simples não destaca (CST 49).
function aplicarPadraoRegime() {
 const l = fiscalLoja(), r = regimeInfo(l).pisCofins, T = tabela('tribFederal'); let n = 0;
 const alvo = {PIS:r === 'naocumulativo' ? 1.65 : 0.65, COFINS:r === 'naocumulativo' ? 7.6 : 3};
 if (r !== 'simples') for (const t of T.todos().filter(x => x.codigo === '01')) { T.salvar({id:t.id, aliquota:alvo[t.imposto]}); n++; }
 return n;
}
const formaParaTPag = f => { const n = norm(f); return /dinheiro/.test(n) ? '01' : /cheque/.test(n) ? '02' : /credito loja|crediario/.test(n) ? '05' : /credito/.test(n) ? '03' : /debito/.test(n) ? '04' : /refeicao/.test(n) ? '11' : /alimentacao/.test(n) ? '10' : /pix/.test(n) ? '17' : '99'; };
const dec = (n, c = 2) => (Math.round(n * 10 ** c) / 10 ** c).toFixed(c);
function dataHoraNfe(d = new Date()) {
 const p = n => String(n).padStart(2, '0'), off = -d.getTimezoneOffset(), s = off >= 0 ? '+' : '-';
 return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}${s}${p(Math.floor(Math.abs(off) / 60))}:${p(Math.abs(off) % 60)}`;
}
const limpaNfe = t => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[\r\n=\[\]]+/g, ' ').replace(/\s+/g, ' ').trim();

// ---------- validação ----------
// Devolve a lista de pendências que impediriam a emissão. Cada uma diz onde corrigir.
function pendenciasFiscais({modelo, itens, dest, pagamentos}) {
 const l = fiscalLoja(), e = [];
 if (!validaCnpj(l.cnpj) && !validaCpf(l.cnpj)) e.push('Configurações › Loja › Pessoal: CPF/CNPJ inválido ou vazio.');
 if (!soDigitos(l.ie)) e.push('Configurações › Loja › Pessoal: informe a inscrição estadual.');
 for (const [k, r] of [['razao', 'razão social'], ['endereco', 'endereço'], ['numero', 'número'], ['bairro', 'bairro'], ['cidade', 'cidade'], ['cep', 'CEP'], ['uf', 'estado']]) if (!String(l[k] ?? '').trim()) e.push(`Configurações › Loja › Geral: informe ${r}.`);
 if (!l.ibge || soDigitos(l.ibge).length !== 7) e.push('Configurações › Loja › Geral: falta o código IBGE do município (use Notas fiscais › Configuração fiscal › Buscar código IBGE).');
 if (modelo === 65 && (!l.idCsc || !l.csc)) e.push('Configurações › Loja › Documentos fiscais: NFC-e exige ID do CSC e CSC.');
 if (!itens?.length) e.push('Inclua ao menos um item.');
 (itens ?? []).forEach((i, n) => {
  const p = i.produto, id = `Item ${n + 1} (${p?.descricao ?? '?'})`;
  if (!p) { e.push(`${id}: produto não encontrado.`); return; }
  if (!(i.qtd > 0)) e.push(`${id}: quantidade inválida.`);
  if (!(i.preco >= 0)) e.push(`${id}: preço inválido.`);
  if (!/^\d{8}$/.test(p.ncm ?? '')) e.push(`${id}: NCM com 8 números no cadastro do produto.`);
  const est = tabela('tribEstadual').porId(p.estadualId);
  if (!est) e.push(`${id}: escolha a tributação estadual (ICMS) no cadastro do produto.`);
  else if (usaCsosn(l) && est.codigo.length !== 3) e.push(`${id}: o regime ${l.regime ?? 'Simples Nacional'} usa CSOSN (3 números, como 102 ou 400), mas o ICMS escolhido é CST ${est.codigo}.`);
  else if (!usaCsosn(l) && est.codigo.length !== 2) e.push(`${id}: o regime ${l.regime} usa CST de ICMS (2 números, como 00 ou 40), mas o escolhido é CSOSN ${est.codigo}.`);
  else if (['00', '10', '20'].includes(est.codigo) && !(est.aliquota > 0)) e.push(`${id}: o ICMS CST ${est.codigo} está com alíquota 0%. Informe a alíquota em Produtos › Impostos estaduais ou em Configurações › Loja › Documentos fiscais.`);
  else if (est.codigo === '101' || est.codigo === '201') e.push(`${id}: CSOSN ${est.codigo} exige alíquota de crédito do Simples, que esta versão ainda não preenche. Use 102, 400 ou 500, ou emita pelo ACBrMonitor.`);
  if (!tabela('tribFederal').porId(p.pisId) || !tabela('tribFederal').porId(p.cofinsId)) e.push(`${id}: escolha PIS e COFINS no cadastro do produto.`);
 });
 if (destacarRtc(l)) { const a = aliquotasRtc(l, new Date().getFullYear()); if ([a.cbs, a.ibsUf, a.ibsMun].some(x => x === null)) e.push(`Configurações › Loja › Reforma tributária: informe as alíquotas de CBS e IBS de ${new Date().getFullYear()}.`); }
 const total = somar(itens ?? [], i => liquidoNota(i)); // com desconto e acréscimo do item
 if (!pagamentos?.length) e.push('Informe ao menos uma forma de pagamento.');
 else if (somar(pagamentos, x => x.valor) < total) e.push(`Pagamentos (${brl(somar(pagamentos, x => x.valor))}) menores que o total (${brl(total)}).`);
 if (modelo === 55) {
  if (!dest?.nome) e.push('NF-e: informe o destinatário.');
  const d = soDigitos(dest?.documento); if (!(d.length === 14 ? validaCnpj(d) : d.length === 11 ? validaCpf(d) : false)) e.push('NF-e: CPF ou CNPJ do destinatário inválido.');
  for (const [k, r] of [['logradouro', 'logradouro'], ['numero', 'número'], ['bairro', 'bairro'], ['cidade', 'cidade'], ['uf', 'UF']]) if (!String(dest?.[k] ?? '').trim()) e.push(`NF-e: informe ${r} do destinatário.`);
  if (soDigitos(dest?.ibge).length !== 7) e.push('NF-e: código IBGE do município do destinatário (use o botão Buscar CEP).');
 } else if (dest?.documento) { const d = soDigitos(dest.documento); if (!(d.length === 11 ? validaCpf(d) : d.length === 14 ? validaCnpj(d) : false)) e.push('NFC-e: CPF/CNPJ na nota inválido.'); }
 return e;
}

// ---------- montagem do INI do ACBr ----------
function cfopDoItem(p, modelo, dest, l) {
 let c = /^\d{4}$/.test(p.cfop ?? '') ? p.cfop : (tabela('tribEstadual').porId(p.estadualId)?.cfop || '5102');
 if (modelo === 55 && dest?.uf && dest.uf !== l.uf && c[0] === '5') c = '6' + c.slice(1);
 if (modelo === 65 && c[0] !== '5') c = '5' + c.slice(1);
 return c;
}
// Nomes dos campos do grupo IBSCBS no INI do ACBr (NT 2025.002). Se a sua versão do ACBrMonitor usar outros nomes, ajuste só aqui.
const RTC = {cst:'CST', cClassTrib:'cClassTrib', vBC:'vBC', pIBSUF:'pIBSUF', vIBSUF:'vIBSUF', pIBSMun:'pIBSMun', vIBSMun:'vIBSMun', pCBS:'pCBS', vCBS:'vCBS', cstIS:'CSTIS', pIS:'pIS', vIS:'vIS'};
// Valor do item na nota: quantidade × preço − desconto + outros (taxa de entrega rateada), em centavos.
const liquidoNota = i => Math.round(i.qtd * i.preco) - Math.round(i.desconto || 0) + Math.round(i.outros || 0);
function montarIni({modelo, numero, serie, itens, dest, pagamentos, natOp = 'VENDA DE MERCADORIA', informacoes = '', emitidaEm = new Date(), contingencia = null}) {
 const l = fiscalLoja(), csosn = usaCsosn(l), rtc = destacarRtc(l, emitidaEm) ? aliquotasRtc(l, emitidaEm.getFullYear()) : null, cnpj = soDigitos(l.cnpj), out = [];
 const sec = (n, o) => { out.push(`[${n}]`); for (const [k, v] of Object.entries(o)) if (v !== '' && v != null) out.push(`${k}=${v}`); };
 const idDest = modelo === 55 && dest?.uf && dest.uf !== l.uf ? 2 : 1;
 sec('infNFe', {versao:'4.00'});
 sec('Identificacao', {natOp:limpaNfe(natOp), mod:modelo, serie, nNF:numero, dhEmi:dataHoraNfe(emitidaEm), tpNF:1, idDest, cMunFG:soDigitos(l.ibge), tpImp:modelo === 65 ? 4 : 1, tpEmis:contingencia ? 9 : 1, finNFe:1, indFinal:1, indPres:modelo === 65 ? 1 : 9, procEmi:0, verProc:'2kStore ' + versao, ...(contingencia ? {dhCont:contingencia.dhCont, xJust:limpaNfe(contingencia.xJust).slice(0, 256)} : {})});
 sec('Emitente', {CNPJ:cnpj, IE:soDigitos(l.ie), xNome:limpaNfe(l.razao).slice(0, 60), xFant:limpaNfe(l.fantasia).slice(0, 60), Fone:soDigitos(l.telefone), CEP:soDigitos(l.cep), xLgr:limpaNfe(l.endereco).slice(0, 60), nro:limpaNfe(l.numero).slice(0, 60), xCpl:limpaNfe(l.complemento).slice(0, 60), xBairro:limpaNfe(l.bairro).slice(0, 60), cMun:soDigitos(l.ibge), xMun:limpaNfe(l.cidade).slice(0, 60), UF:l.uf, CRT:crtDaLoja(l)});
 const dd = soDigitos(dest?.documento);
 if (modelo === 55) sec('Destinatario', {[dd.length === 14 ? 'CNPJ' : 'CPF']:dd, xNome:limpaNfe(dest.nome).slice(0, 60), indIEDest:soDigitos(dest.ie) ? 1 : 9, IE:soDigitos(dest.ie), CEP:soDigitos(dest.cep), xLgr:limpaNfe(dest.logradouro).slice(0, 60), nro:limpaNfe(dest.numero).slice(0, 60), xCpl:limpaNfe(dest.complemento).slice(0, 60), xBairro:limpaNfe(dest.bairro).slice(0, 60), cMun:soDigitos(dest.ibge), xMun:limpaNfe(dest.cidade).slice(0, 60), UF:dest.uf, Fone:soDigitos(dest.telefone), Email:dest.email});
 else if (dd) sec('Destinatario', {[dd.length === 14 ? 'CNPJ' : 'CPF']:dd, xNome:dest.nome ? limpaNfe(dest.nome).slice(0, 60) : '', indIEDest:9});
 let totalProd = 0; const trib = typeof mostrarTributos === 'function' && mostrarTributos(modelo, dest) ? {fed:0, est:0, mun:0, total:0, achou:0} : null;
 itens.forEach((i, n) => {
  const p = i.produto, k = String(n + 1).padStart(3, '0'), vProd = Math.round(i.qtd * i.preco) / 100, vDesc = Math.round(i.desconto || 0) / 100, vOutro = Math.round(i.outros || 0) / 100, vBase = vProd - vDesc + vOutro, un = (tabela('unidades').porId(p.unidadeId)?.sigla || 'UN').toUpperCase().slice(0, 6), est = tabela('tribEstadual').porId(p.estadualId), pis = tabela('tribFederal').porId(p.pisId), cof = tabela('tribFederal').porId(p.cofinsId);
  totalProd += liquidoNota(i);
  const ta = trib ? tributosItem(p, liquidoNota(i)) : null; if (ta) { for (const k of ['fed', 'est', 'mun', 'total']) trib[k] += ta[k]; trib.achou++; }
  sec('Produto' + k, {cProd:limpaNfe(p.codigo), cEAN:/^\d{8}$|^\d{12,14}$/.test(p.barras ?? '') ? p.barras : 'SEM GTIN', xProd:limpaNfe(p.descricao).slice(0, 120), NCM:p.ncm, CEST:p.cest, CFOP:cfopDoItem(p, modelo, dest, l), uCom:un, qCom:dec(i.qtd, 4), vUnCom:dec(i.preco / 100, 10), vProd:dec(vProd), cEANTrib:/^\d{8}$|^\d{12,14}$/.test(p.barras ?? '') ? p.barras : 'SEM GTIN', uTrib:un, qTrib:dec(i.qtd, 4), vUnTrib:dec(i.preco / 100, 10), ...(vDesc ? {vDesc:dec(vDesc)} : {}), ...(vOutro ? {vOutro:dec(vOutro)} : {}), indTot:1, ...(ta ? {vTotTrib:dec(ta.total / 100)} : {})});
  const icms = {orig:p.origem || '0'};
  if (csosn) icms.CSOSN = est.codigo;
  else { icms.CST = est.codigo; if (['00', '10', '20'].includes(est.codigo)) { icms.modBC = 3; icms.vBC = dec(vBase); icms.pICMS = dec(est.aliquota ?? 0); icms.vICMS = dec(vBase * (est.aliquota ?? 0) / 100); } }
  sec('ICMS' + k, icms);
  const imp = t => { const o = {CST:t.codigo}; if (['01', '02'].includes(t.codigo) || t.codigo === '99') { o.vBC = dec(vBase); o[t === pis ? 'pPIS' : 'pCOFINS'] = dec(t.aliquota ?? 0); o[t === pis ? 'vPIS' : 'vCOFINS'] = dec(vBase * (t.aliquota ?? 0) / 100); } return o; };
  sec('PIS' + k, imp(pis)); sec('COFINS' + k, imp(cof));
  if (rtc) {
   const rf = tabela('reforma').porId(p.reformaId) ?? tabela('reforma').todos().find(x => x.cClassTrib === '000001') ?? {cst:'000', cClassTrib:'000001'}, pc = rf.aliqCbs > 0 ? rf.aliqCbs : rtc.cbs, pu = rf.aliqIbs > 0 ? rf.aliqIbs : rtc.ibsUf;
   const semTributo = !['000', '200'].includes(rf.cst) && !(rf.aliqCbs > 0) ? 1 : 0, f = x => dec(semTributo ? 0 : x);
   sec('IBSCBS' + k, {[RTC.cst]:rf.cst, [RTC.cClassTrib]:rf.cClassTrib, [RTC.vBC]:dec(vBase), [RTC.pIBSUF]:f(pu), [RTC.vIBSUF]:f(vBase * pu / 100), [RTC.pIBSMun]:f(rtc.ibsMun), [RTC.vIBSMun]:f(vBase * rtc.ibsMun / 100), [RTC.pCBS]:f(pc), [RTC.vCBS]:f(vBase * pc / 100)});
   if (rf.aliqIs > 0) sec('IS' + k, {[RTC.cstIS]:'000', [RTC.pIS]:dec(rf.aliqIs), [RTC.vIS]:dec(vBase * rf.aliqIs / 100)});
  }
 });
 sec('Transp', {modFrete:9});
 let troco = Math.max(0, somar(pagamentos, x => x.valor) - totalProd), restante = totalProd;
 pagamentos.forEach((x, n) => { const v = Math.min(x.valor, restante > 0 ? restante : 0) || (n === 0 ? totalProd : 0); restante -= v; sec('pag' + String(n + 1).padStart(3, '0'), {tPag:formaParaTPag(x.forma), vPag:dec(v / 100)}); });
 if (troco > 0 && formaParaTPag(pagamentos[0].forma) === '01') out.push('', '[Pagamento]', `vTroco=${dec(troco / 100)}`);
 // Lei 12.741: três valores (federal, estadual, municipal) nas informações complementares, além do vTotTrib de cada item.
 if (trib?.achou) { sec('Total', {vTotTrib:dec(trib.total / 100)}); informacoes = [textoTributos(trib), informacoes].filter(Boolean).join(' · '); }
 if (informacoes) sec('DadosAdicionais', {infCpl:limpaNfe(informacoes).slice(0, 2000)});
 return out.join('\r\n') + '\r\n';
}

// ---------- ponte ----------
async function chamarPonte(corpo) {
 const c = fiscalPonte(), ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 130000);
 try {
  const r = await fetch(c.url.replace(/\/$/, '') + '/', {method:'POST', headers:{'Content-Type':'application/json', ...(c.token ? {'X-Token':c.token} : {})}, body:JSON.stringify(corpo), signal:ctl.signal});
  const j = await r.json();
  if (j.erro) throw new Error(j.erro);
  return j;
 } catch (e) {
  if (e.name === 'AbortError') throw new Error('A emissão demorou demais. Consulte a nota antes de tentar de novo, para não duplicar.');
  if (e instanceof TypeError) throw new Error('Não consegui falar com a ponte do ACBr em ' + c.url + '. Abra o iniciar-ponte.bat (pasta ponte-acbr) e o ACBrMonitor.');
  throw e;
 } finally { clearTimeout(t); }
}
// O ACBrMonitor responde em texto estilo INI. Pega a última seção da nota e as chaves que interessam.
function lerRetorno(texto) {
 const g = k => { const m = [...String(texto).matchAll(new RegExp('^\\s*' + k + '\\s*=(.*)$', 'gmi'))]; return m.length ? m[m.length - 1][1].trim() : ''; };
 const xml = (String(texto).match(/XML=(<[\s\S]*)$/m) ?? [, ''])[1];
 return {cstat:g('CStat'), motivo:g('XMotivo'), chave:g('ChNFe') || g('Chave'), protocolo:g('NProt'), arquivo:g('Arquivo'), ambiente:g('tpAmb'), xml};
}
const AUTORIZADA = new Set(['100', '150']);
// Situação que a venda guarda a partir da nota: autorizada, contingência (emitida offline, falta transmitir) ou pendente.
const situacaoFiscal = n => n?.status === 'autorizada' ? 'autorizada' : n?.status === 'contingencia' ? 'contingencia' : 'pendente';

async function statusSefaz() { const j = await chamarPonte({acao:'status'}), r = lerRetorno(j.resposta ?? ''); return {...r, ok:j.ok && r.cstat === '107', bruto:j.resposta}; }

// ---------- emissão ----------
const proximoNumero = (modelo, serie) => tabela('notasFiscais').todos().filter(n => n.modelo === modelo && String(n.serie) === String(serie)).reduce((m, n) => Math.max(m, Number(n.numero) || 0), Number(armazem.ler(`2kstore.cfg.fiscalInicio.${modelo}.${serie}`, 0))) + 1;
async function emitirNota({modelo, itens, dest = {}, pagamentos, natOp, informacoes = '', vendaId = '', imprimir = false, baixarEstoque = false, prevendaId = '', lancarVenda = false}) {
 // A venda já baixou o estoque no caixa: a nota dela nunca baixa de novo.
 if (vendaId && baixarEstoque) throw new Error('Esta venda já baixou o estoque no caixa. Emita a nota sem baixar o estoque.');
 const l = fiscalLoja(), c = fiscalPonte(), serie = modelo === 65 ? c.serieNfce : c.serieNfe;
 if (vendaId && tabela('notasFiscais').todos().some(n => n.vendaId === vendaId && ['autorizada', 'pendente', 'contingencia'].includes(n.status))) throw new Error('Esta venda já tem nota emitida ou em andamento.');
 const pend = pendenciasFiscais({modelo, itens, dest, pagamentos});
 if (pend.length) throw Object.assign(new Error('Faltam dados para emitir:\n• ' + pend.join('\n• ')), {pendencias:pend});
 const numero = proximoNumero(modelo, serie), emitidaEm = new Date(), ini = montarIni({modelo, numero, serie, itens, dest, pagamentos, natOp, informacoes, emitidaEm});
 const total = somar(itens, liquidoNota);
 const reg = tabela('notasFiscais').salvar({modelo, serie, numero, status:'pendente', ambiente:ambienteDaLoja(l) === 1 ? 'Produção' : 'Homologação', emissao:emitidaEm.toISOString(), destinatario:dest?.nome ?? '', documento:soDigitos(dest?.documento), total, vendaId, prevendaId, usuario:nomeUsuario(), ini,
  dest:modelo === 55 ? {uf:String(dest.uf || '').toUpperCase(), ibge:soDigitos(dest.ibge), cidade:dest.cidade || '', cep:soDigitos(dest.cep)} : null, natOp:natOp || 'VENDA DE MERCADORIA', baixarEstoque:!!baixarEstoque, lancarVenda:!!lancarVenda,
  itens:itens.map(i => ({produtoId:i.produto.id, codigo:i.produto.codigo, descricao:i.produto.descricao, qtd:i.qtd, preco:i.preco, desconto:i.desconto || 0, outros:i.outros || 0, custo:i.produto.custo || 0, categoriaId:i.produto.categoriaId || ''})), pagamentos});
 let j;
 try { j = await chamarPonte({acao:'emitir', ini, lote:numero, imprimir}); }
 catch (e) { tabela('notasFiscais').salvar({id:reg.id, motivo:e.message}); throw new Error(e.message + ' A nota ficou como "pendente": use Consultar antes de emitir outra.'); }
 const r = lerRetorno(j.resposta ?? j.erro ?? '');
 const autorizada = j.ok && AUTORIZADA.has(r.cstat) && r.chave;
 // SEFAZ fora do ar na NFC-e: emite em contingência offline (tpEmis 9) com o mesmo número, em vez de deixar o cliente esperando.
 if (modelo === 65 && !autorizada && typeof sefazForaDoAr === 'function' && sefazForaDoAr(j, r) && fiscalPonte().contingencia !== 'nao')
  return emitirNfceContingencia(reg.id, {modelo, numero, serie, itens, dest, pagamentos, natOp, informacoes}, `${r.cstat} ${r.motivo}`.trim() || String(j.resposta ?? '').slice(0, 200)).then(n => { aposAutorizar(n); return n; });
 const alertaXml = autorizada && r.xml && typeof verificarXmlNfe === 'function' ? verificarXmlNfe(r.xml, r.chave, total, l) : '';
 const final = tabela('notasFiscais').salvar({id:reg.id, status:autorizada ? 'autorizada' : /^(1|2|3)\d\d$/.test(r.cstat) && !['105', '103', '104'].includes(r.cstat) ? 'rejeitada' : 'pendente', chave:r.chave, protocolo:r.protocolo, cstat:r.cstat, motivo:(r.motivo + (alertaXml ? ' [Conferência do XML: ' + alertaXml + ']' : '')).trim(), alertaXml, xml:r.xml, arquivo:r.arquivo, retorno:String(j.resposta ?? '').slice(0, 8000)});
 aposAutorizar(final);
 return final;
}
// Depois da autorização (ou contingência): liga a nota à venda, baixa o estoque se pedido (uma vez só), registra a venda da pré-venda.
function aposAutorizar(n) {
 if (!n || !['autorizada', 'contingencia'].includes(n.status)) return;
 const t = tabela('notasFiscais'); n = t.porId(n.id) ?? n;
 if (n.vendaId) tabela('vendas').salvar({id:n.vendaId, notaId:n.id, fiscal:situacaoFiscal(n)});
 const nome = (n.modelo === 55 ? 'NF-e ' : 'NFC-e ') + n.numero;
 if (n.baixarEstoque && !n.estoqueBaixado) {
  for (const i of n.itens) { try { const p = porIdProduto(i.produtoId); if (!p) continue; if (p.flags?.estoqueComposto && p.componentes?.length) for (const c of p.componentes) movimentar(c.produtoId, 'venda', -Math.round(c.qtd * i.qtd * 1000) / 1000, nome, {permiteNegativo:true}); else movimentar(p, 'venda', -i.qtd, nome, {permiteNegativo:true}); } catch (e) { logErros.gravar('nota-estoque', e.message, e.stack); } }
  t.salvar({id:n.id, estoqueBaixado:true});
 }
 if (n.lancarVenda && !n.vendaGerada) {
  const total = somar(n.itens, liquidoNota), v = tabela('vendas').salvar({numero:typeof proximoNumeroVenda === 'function' ? proximoNumeroVenda() : undefined, data:n.emissao, status:'concluida', caixa:'', caixaSessao:'', operador:nomeUsuario(), vendedorId:'', vendedor:'', clienteNome:n.destinatario, clienteDoc:n.documento, canal:'nfe', entrega:null, desconto:somar(n.itens, i => i.desconto || 0), devolvido:0, total, troco:0,
   obs:nome + (n.prevendaId ? ' (pré-venda)' : ''), pagamentos:n.pagamentos, itens:n.itens.map(i => ({produtoId:i.produtoId, codigo:i.codigo, descricao:i.descricao, categoriaId:i.categoriaId, qtd:i.qtd, preco:i.preco, desconto:i.desconto, custo:i.custo})), cancelados:[], fiscal:situacaoFiscal(n), notaId:n.id, estoqueJaBaixado:true});
  t.salvar({id:n.id, vendaGerada:v.id, vendaId:v.id});
 }
 if (n.prevendaId && tabela('vendasSalvas').porId(n.prevendaId)) tabela('vendasSalvas').remover(n.prevendaId);
}
// Para o PDV: converte a venda (mesmo formato do relatórios-gestao) em NFC-e.
// Com CPF/CNPJ informado, o nome do cliente também sai na NFC-e.
function emitirNfceDeVenda(venda, cpf = '') {
 return emitirNota({modelo:65, itens:itensDaVenda(venda), dest:{documento:cpf, nome:cpf ? (venda.clienteNome || '') : ''}, pagamentos:venda.pagamentos.map(p => ({forma:p.forma, valor:p.valor})), vendaId:venda.id});
}
// Itens da venda para a nota: preço cheio com o desconto no próprio item e a taxa de entrega (ou desconto geral) rateada,
// para a soma da nota bater centavo a centavo com o total da venda.
function itensDaVenda(venda) {
 const l = (venda.itens ?? []).filter(i => !i.cancelado).map(i => ({produto:porIdProduto(i.produtoId), qtd:i.qtd, preco:i.preco, desconto:Math.round(i.desconto ?? 0), outros:0}));
 if (l.some(i => !i.produto)) throw new Error('Algum produto desta venda não existe mais no cadastro.');
 const dif = Math.round(venda.total ?? 0) - somar(l, liquidoNota);
 if (dif && l.length) { // taxa de entrega (+) ou desconto geral (−): rateado pelo valor de cada item, a sobra no último
  const base = somar(l, liquidoNota) || 1; let resto = dif;
  l.forEach((i, n) => { const parte = n === l.length - 1 ? resto : Math.round(dif * liquidoNota(i) / base); resto -= parte; if (parte > 0) i.outros += parte; else i.desconto -= parte; });
 }
 return l;
}
async function consultarNota(n) {
 if (!n.chave) throw new Error('Esta nota ainda não tem chave. Se ficou pendente, confira no ACBrMonitor ou na SEFAZ.');
 const j = await chamarPonte({acao:'consultar', chave:n.chave}), r = lerRetorno(j.resposta ?? '');
 const ok = AUTORIZADA.has(r.cstat);
 tabela('notasFiscais').salvar({id:n.id, cstat:r.cstat, motivo:r.motivo, ...(ok && n.status === 'pendente' ? {status:'autorizada'} : {})});
 return r;
}
async function cancelarNota(n, justificativa) {
 justificativa = String(justificativa ?? '').trim();
 if (n.status !== 'autorizada') throw new Error('Só nota autorizada pode ser cancelada.');
 if (justificativa.length < 15) throw new Error('A justificativa precisa ter pelo menos 15 caracteres.');
 const j = await chamarPonte({acao:'cancelar', chave:n.chave, justificativa, cnpj:soDigitos(fiscalLoja().cnpj), lote:1}), r = lerRetorno(j.resposta ?? '');
 if (!['135', '101', '151'].includes(r.cstat)) throw new Error(`A SEFAZ não aceitou o cancelamento: ${r.cstat} ${r.motivo}`.trim());
 return tabela('notasFiscais').salvar({id:n.id, status:'cancelada', motivoCancelamento:justificativa, protocoloCancelamento:r.protocolo, xmlCancelamento:r.xml || '', canceladaEm:new Date().toISOString()});
}

// ---------- telas ----------
document.body.insertAdjacentHTML('beforeend', `<dialog id="dlgNota"><form id="formNota" novalidate><h2 id="nfTitulo"></h2>
 <div id="nfImportar" class="nf-importar"><button type="button" class="btn-barra" id="nfImpVenda"><span>Importar venda</span></button> <button type="button" class="btn-barra" id="nfImpPre"><span>Importar pré-venda</span></button> <small class="muted" id="nfOrigemTxt"></small></div>

 <div class="campos" id="nfDest"></div>
 <h3>Itens</h3><div id="nfItens"></div><button type="button" class="btn-barra" id="nfAddItem">${bi.novo}<span>Adicionar item</span></button><datalist id="nfLista"></datalist>
 <div class="campos"><label>Forma de pagamento<select name="forma" id="nfForma"></select></label><label>Natureza da operação<input name="natOp" value="VENDA DE MERCADORIA" maxlength="60"></label><label class="larga">Informações complementares<input name="info" maxlength="300"></label>
 <div class="larga" id="nfEstoque"><label><span><input type="checkbox" id="nfBaixar" checked> Baixar do estoque quando a nota for autorizada</span></label> <label><span><input type="checkbox" id="nfLancar"> Registrar como venda (entra nos relatórios de vendas)</span></label></div></div>
 <p class="muted" id="nfTotal" role="status"></p><p class="erro" id="nfErro" role="alert" style="white-space:pre-line"></p>
 <div class="rodape-dlg"><button type="button" id="nfCancelar">Fechar</button><button class="primario" type="submit" id="nfOk">Emitir</button></div></form></dialog>`);
const camposDest = [['nome', 'Nome ou razão social'], ['documento', 'CPF ou CNPJ'], ['ie', 'Inscrição estadual (se houver)'], ['cep', 'CEP'], ['logradouro', 'Logradouro'], ['numero', 'Número'], ['complemento', 'Complemento'], ['bairro', 'Bairro'], ['cidade', 'Cidade'], ['uf', 'UF'], ['ibge', 'Código IBGE do município'], ['telefone', 'Telefone'], ['email', 'E-mail']];
let nfModelo = 55, nfRecarregar = null;
const listaNota = () => todosProdutos().filter(p => p.ativo && p.tipo !== 'insumo');
function linhaItem() {
 const d = document.createElement('div'); d.className = 'campos'; d.dataset.item = '1';
 d.innerHTML = `<label class="larga">Produto<input data-f="p" list="nfLista" autocomplete="off" maxlength="120"></label><label>Quantidade<input data-f="q" inputmode="decimal" value="1"></label><label>Preço unitário (R$)<input data-f="v" inputmode="decimal"></label><label>Desconto (R$)<input data-f="d" inputmode="decimal" value="0"></label><button type="button" class="btn-barra" data-f="x" title="Remover">×</button>`;
 d.querySelector('[data-f=x]').onclick = () => { d.remove(); totalNota(); };
 d.querySelector('[data-f=p]').onchange = e => { const p = acharProduto(e.target.value, listaNota()); if (p) d.querySelector('[data-f=v]').value = reais(p.precoVarejo).replace('.', ','); totalNota(); };
 d.oninput = totalNota; return d;
}
function lerItens() { return [...el('nfItens').querySelectorAll('[data-item]')].map(d => ({produto:acharProduto(d.querySelector('[data-f=p]').value, listaNota()), qtd:numero(d.querySelector('[data-f=q]').value), preco:centavos(d.querySelector('[data-f=v]').value || '0'), desconto:centavos(d.querySelector('[data-f=d]').value || '0'), outros:Number(d.dataset.outros) || 0})); }
function totalNota() { const t = somar(lerItens().filter(i => i.produto && i.qtd > 0 && i.preco >= 0), liquidoNota); el('nfTotal').textContent = 'Total da nota: ' + brl(t) + (nfOrigem ? ' · ' + nfOrigem.rotulo : ''); return t; }
// ---------- importar venda ou pré-venda para a nota ----------
let nfOrigem = null; // {tipo:'venda'|'prevenda', id, rotulo}
function preencherItensNota(itens) {
 el('nfItens').innerHTML = '';
 for (const i of itens) { const d = linhaItem(); d.querySelector('[data-f=p]').value = rotuloProduto(i.produto); d.querySelector('[data-f=q]').value = String(i.qtd).replace('.', ','); d.querySelector('[data-f=v]').value = reais(i.preco); d.querySelector('[data-f=d]').value = reais(i.desconto || 0); d.dataset.outros = i.outros || 0; el('nfItens').append(d); }
 if (!itens.length) el('nfItens').append(linhaItem());
}
// Destinatário pelo CPF/CNPJ (cadastro de clientes); sem cadastro, só nome e documento.
function preencherDestNota(nome, doc) {
 const f = el('formNota').elements, d = soDigitos(doc), c = d ? tabela('pessoas').todos().find(p => soDigitos(p.cpf || p.documento || p.cnpj) === d) : tabela('pessoas').todos().find(p => nome && norm(p.nome) === norm(nome));
 const val = {nome:c?.nome || nome || '', documento:d || soDigitos(c?.cpf || c?.documento || ''), ie:c?.ie || (c?.juridica ? c?.rg : '') || '', cep:c?.cep || '', logradouro:c?.endereco || '', numero:c?.numero || '', complemento:c?.complemento || '', bairro:c?.bairro || '', cidade:c?.cidade || '', uf:c?.uf || '', ibge:c?.ibge || '', telefone:c?.tel1 || c?.telefone || '', email:c?.email || ''};
 for (const [k, v] of Object.entries(val)) if (f['d_' + k] && v) f['d_' + k].value = v;
 return !!c;
}
function marcarOrigem(o) {
 nfOrigem = o; const b = el('nfBaixar'), lv = el('nfLancar');
 // Venda: o caixa já baixou o estoque e já registrou a venda → nota não baixa e não lança de novo (travado).
 b.checked = o?.tipo !== 'venda'; b.disabled = o?.tipo === 'venda';
 lv.checked = o?.tipo === 'prevenda'; lv.disabled = o?.tipo === 'venda';
 el('nfOrigemTxt').textContent = o ? o.rotulo + (o.tipo === 'venda' ? ' · o estoque já foi baixado no caixa' : '') : '';
 totalNota();
}
function escolherVendaNota() {
 const notas = tabela('notasFiscais').todos(), comNota = new Set(notas.filter(n => ['autorizada', 'pendente', 'contingencia'].includes(n.status)).map(n => n.vendaId).filter(Boolean));
 const l = tabela('vendas').todos().filter(v => v.status === 'concluida').sort((a, b) => b.data.localeCompare(a.data)).slice(0, 300);
 abrirForm({titulo:'Importar venda para a nota', aviso:'Escolha a venda. Os itens, os descontos, a forma de pagamento e o cliente vêm junto. Venda que já tem nota autorizada (NFC-e ou NF-e) não pode ter outra: cancele a anterior primeiro.', ok:'Importar',
  campos:[{n:'v', r:'Venda', t:'sel', op:l.map(v => [v.id, `${v.numero} · ${dataHoraBr(v.data)} · ${v.clienteNome || 'Consumidor'} · ${brl(v.total)}${comNota.has(v.id) ? ' · JÁ TEM NOTA' : ''}`]), larga:true}],
  salvar:v => { const venda = tabela('vendas').porId(v.v); if (!venda) throw new Error('Venda não encontrada.'); if (comNota.has(venda.id)) throw new Error(`A venda ${venda.numero} já tem nota autorizada ou em andamento. Para emitir NF-e no lugar da NFC-e, cancele a NFC-e primeiro (Notas fiscais › Cancelar nota).`);
   preencherItensNota(itensDaVenda(venda)); const cad = preencherDestNota(venda.clienteNome, venda.clienteDoc); el('nfForma').value = formaTexto(venda.pagamentos?.[0]?.forma) || el('nfForma').value;
   marcarOrigem({tipo:'venda', id:venda.id, rotulo:`Venda ${venda.numero}`}); return cad || !(venda.clienteNome || venda.clienteDoc) ? 'Venda importada.' : 'Venda importada. O cliente não está no cadastro: complete o endereço do destinatário.'; }});
}
const formaTexto = f => typeof f === 'object' ? f?.descricao : f;
function escolherPrevendaNota() {
 const l = tabela('vendasSalvas').todos().sort((a, b) => b.data.localeCompare(a.data));
 if (!l.length) { aviso('Nenhuma pré-venda (venda salva) em aberto.', true); return; }
 abrirForm({titulo:'Importar pré-venda para a nota', aviso:'A pré-venda vira a NF-e: o estoque é baixado e a venda é registrada quando a nota for autorizada, e a pré-venda sai da lista do caixa.', ok:'Importar',
  campos:[{n:'v', r:'Pré-venda', t:'sel', op:l.map(s => [s.id, `${dataHoraBr(s.data)} · ${s.venda?.cliente?.nome || 'Consumidor'} · ${brl(s.total)} · ${s.operador || ''}`]), larga:true}],
  salvar:v => { const s = tabela('vendasSalvas').porId(v.v), it = (s?.venda?.itens ?? []).map(i => ({produto:porIdProduto(i.produtoId), qtd:i.qtd, preco:i.preco, desconto:Math.round(i.desconto || 0)}));
   if (it.some(i => !i.produto)) throw new Error('Algum produto desta pré-venda não existe mais no cadastro.');
   preencherItensNota(it); preencherDestNota(s.venda?.cliente?.nome, s.venda?.cliente?.doc); marcarOrigem({tipo:'prevenda', id:s.id, rotulo:'Pré-venda de ' + dataHoraBr(s.data)}); return 'Pré-venda importada.'; }});
}
// Duplicar: abre uma nota nova já carregada com os itens da nota escolhida (e, na NF-e, com o destinatário,
// a natureza da operação e a forma de pagamento), pronta para ajustar e emitir. A cópia não herda venda nem
// pré-venda da original: é uma emissão nova, com número novo.
function duplicarNota(n, depois) {
 if (!n) return;
 abrirEmissao(n.modelo, depois);
 const itens = (n.itens ?? []).map(i => ({produto:porIdProduto(i.produtoId), qtd:i.qtd, preco:i.preco, desconto:i.desconto || 0, outros:i.outros || 0})), prontos = itens.filter(i => i.produto);
 preencherItensNota(prontos);
 const f = el('formNota').elements;
 if (n.modelo === 55) {
  preencherDestNota(n.destinatario, n.documento);
  // O que a nota original guardou completa o que o cadastro do cliente não tem.
  if (n.dest) for (const campo of ['cep', 'cidade', 'uf', 'ibge']) if (!f['d_' + campo].value && n.dest[campo]) f['d_' + campo].value = n.dest[campo];
  if (n.natOp) f.natOp.value = n.natOp;
 } else if (n.documento) { f.d_documento.value = n.documento; if (n.destinatario) f.d_nome.value = n.destinatario; }
 const forma = formaTexto(n.pagamentos?.[0]?.forma);
 if (forma && [...el('nfForma').options].some(o => o.text === forma || o.value === forma)) el('nfForma').value = forma;
 totalNota();
 if (itens.length !== prontos.length) aviso(`${itens.length - prontos.length} produto(s) da nota ${n.numero} não estão mais no cadastro e ficaram de fora. Confira os itens antes de emitir.`, true);
}
function abrirEmissao(modelo, depois) {
 nfModelo = modelo; nfRecarregar = depois; const f = el('formNota');
 el('nfTitulo').textContent = modelo === 55 ? 'Emitir NF-e (modelo 55)' : 'Emitir NFC-e (modelo 65)';
 el('nfDest').innerHTML = (modelo === 55 ? camposDest : camposDest.slice(0, 2)).map(([n, r]) => `<label class="${n === 'nome' || n === 'logradouro' ? 'larga' : ''}">${r}${modelo === 65 && n === 'documento' ? ' (opcional)' : ''}<input name="d_${n}" maxlength="120" autocomplete="off"></label>`).join('') +
  (modelo === 55 ? `<div class="larga"><button type="button" class="btn-barra" id="nfCnpj"><span>Buscar CNPJ</span></button> <button type="button" class="btn-barra" id="nfCep"><span>Buscar CEP e código IBGE</span></button></div>` : '');
 el('nfLista').innerHTML = listaNota().map(p => `<option value="${esc(rotuloProduto(p))}"></option>`).join('');
 el('nfItens').innerHTML = ''; el('nfItens').append(linhaItem()); nfOrigem = null;
 el('nfImportar').hidden = modelo !== 55; el('nfEstoque').hidden = false; el('nfBaixar').checked = true; el('nfBaixar').disabled = false; el('nfLancar').checked = false; el('nfLancar').disabled = false; el('nfOrigemTxt').textContent = '';
 el('nfForma').innerHTML = tabela('formasPagamento').todos().map(x => `<option>${esc(x.descricao)}</option>`).join('') || '<option>DINHEIRO</option>';
 el('nfErro').textContent = ''; totalNota();
 if (modelo === 55) {
  const dest = n => f.elements['d_' + n];
  el('nfCnpj').onclick = () => seguro('cnpj', async () => { try { const d = await consultarCnpj(dest('documento').value); preencherForm(f, Object.fromEntries(['nome:razao', 'cep:cep', 'logradouro:logradouro', 'numero:numero', 'complemento:complemento', 'bairro:bairro', 'cidade:cidade', 'uf:uf', 'ibge:ibge', 'telefone:telefone', 'email:email'].map(x => { const [a, b] = x.split(':'); return ['d_' + a, b]; })), d); if (!dest('ibge').value && dest('cidade').value) dest('ibge').value = await codigoIbge(dest('cidade').value, dest('uf').value).catch(() => ''); aviso(`Dados preenchidos${d.situacao ? ' · situação: ' + d.situacao : ''}. Confira antes de emitir.`); } catch (e) { aviso(e.message, true); } });
  el('nfCep').onclick = () => seguro('cep', async () => { try { const d = await consultarCep(dest('cep').value); preencherForm(f, {d_logradouro:'logradouro', d_bairro:'bairro', d_cidade:'cidade', d_uf:'uf', d_ibge:'ibge'}, d); if (!dest('ibge').value) dest('ibge').value = await codigoIbge(d.cidade, d.uf).catch(() => ''); aviso('Endereço preenchido.'); } catch (e) { aviso(e.message, true); } });
 }
 abrirDialogo(el('dlgNota')); f.elements[modelo === 55 ? 'd_nome' : 'd_documento'].focus();
}
el('nfAddItem').onclick = () => el('nfItens').append(linhaItem());
el('nfImpVenda').onclick = escolherVendaNota; el('nfImpPre').onclick = escolherPrevendaNota;
el('nfCancelar').onclick = () => el('dlgNota').close();
el('formNota').onsubmit = e => { e.preventDefault(); seguro('emitir-nota', async () => {
 const f = el('formNota').elements, dest = {}; for (const [n] of camposDest) if (f['d_' + n]) dest[n] = f['d_' + n].value.trim();
 const itens = lerItens(), total = totalNota(); el('nfErro').textContent = ''; el('nfOk').disabled = true; el('nfOk').textContent = 'Emitindo…';
 try {
  const o = nfOrigem, venda = o?.tipo === 'venda' ? tabela('vendas').porId(o.id) : null;
  const pags = venda?.pagamentos?.length && somar(venda.pagamentos, x => x.valor) === total ? venda.pagamentos.map(x => ({forma:formaTexto(x.forma), valor:x.valor})) : [{forma:f.forma.value, valor:total}];
  const r = await emitirNota({modelo:nfModelo, itens, dest, pagamentos:pags, natOp:f.natOp.value, informacoes:f.info.value, vendaId:venda?.id || '', prevendaId:o?.tipo === 'prevenda' ? o.id : '', baixarEstoque:el('nfBaixar').checked && !el('nfBaixar').disabled, lancarVenda:el('nfLancar').checked && !el('nfLancar').disabled});
  el('dlgNota').close(); aviso(r.status === 'autorizada' ? `Nota ${r.numero} autorizada. Protocolo ${r.protocolo}.` : `Nota ${r.numero}: ${r.cstat} ${r.motivo}`, r.status !== 'autorizada'); nfRecarregar?.();
 } catch (err) { el('nfErro').textContent = err.message; } finally { el('nfOk').disabled = false; el('nfOk').textContent = 'Emitir'; }
}); };

const rotuloStatus = {autorizada:'Autorizada', rejeitada:'Rejeitada', cancelada:'Cancelada', pendente:'Pendente', contingencia:'Contingência (a transmitir)', inutilizada:'Inutilizada'};
function telaNotasFiscais() {
 const l = fiscalLoja();
 telaTab({icone:'notas', trilha:[['Notas fiscais', '#notas-fiscais'], ['Emissão']], aviso:`Ambiente: ${ambienteDaLoja(l) === 1 ? 'PRODUÇÃO (valem de verdade)' : 'Homologação (teste, sem valor fiscal)'}. A emissão usa o ACBrMonitor pela ponte local (pasta ponte-acbr).${typeof avisoContingencia === 'function' && avisoContingencia() ? ' ⚠ ' + avisoContingencia() : ''}`,
  cabec:['Data', 'Modelo', 'Série/Número', 'Destinatário', 'Total', 'Situação', 'Retorno'], vazio:'Nenhuma nota emitida ainda. Use “Emitir NF-e” ou “Emitir NFC-e”.',
  linhas:() => tabela('notasFiscais').todos().sort((a, b) => b.emissao.localeCompare(a.emissao)).slice(0, 500).map(n => ({id:n.id, alerta:n.status === 'rejeitada', cells:[dataHoraBr(n.emissao), n.modelo === 55 ? 'NF-e' : 'NFC-e', `${esc(n.serie)}/${esc(n.numero)}`, esc(n.destinatario || 'Consumidor'), brl(n.total), rotuloStatus[n.status] ?? n.status, esc(`${n.cstat ?? ''} ${n.motivo ?? ''}`.trim())]})),
  resumo:l2 => `${l2.length} nota(s)`,
  botoes:[{id:'nfe', rotulo:'Emitir NF-e', icone:'novo', primario:true, fn:(id, rec) => abrirEmissao(55, rec)}, {id:'nfce', rotulo:'Emitir NFC-e', icone:'novo', fn:(id, rec) => abrirEmissao(65, rec)},
   {id:'cons', rotulo:'Consultar', icone:'alterar', selecao:true, fn:async (id, rec) => { try { const r = await consultarNota(tabela('notasFiscais').porId(id)); aviso(`${r.cstat} ${r.motivo}`); rec(); } catch (e) { aviso(e.message, true); } }},
   {id:'dup', rotulo:'Duplicar', icone:'duplicar', selecao:true, fn:(id, rec) => duplicarNota(tabela('notasFiscais').porId(id), rec)},
   {id:'canc', rotulo:'Cancelar nota', icone:'cancelar', selecao:true, fn:(id, rec) => abrirCancelamento(tabela('notasFiscais').porId(id), rec)},
   {id:'cce', rotulo:'Carta de correção', icone:'alterar', selecao:true, fn:(id, rec) => abrirCartaCorrecao(tabela('notasFiscais').porId(id), rec)},
   {id:'inut', rotulo:'Inutilizar números', icone:'cancelar', fn:(id, rec) => abrirInutilizacao(rec)},
   {id:'cont', rotulo:'Transmitir contingência', icone:'exportar', fn:(id, rec) => transmitirContingenciasTela(rec)},
   {id:'cloud', rotulo:`Pedidos da 2Kcloud (${typeof solicitacoesPendentes === 'function' ? solicitacoesPendentes().length : 0})`, icone:'exportar', fn:async (id, rec) => { const l = solicitacoesPendentes(); if (!l.length) { aviso('Nenhum pedido de NF-e ou MDF-e da 2Kcloud esperando.'); return; } if (!confirm(`Emitir agora ${l.length} pedido(s) feitos na 2Kcloud?\n` + l.map(x => `• ${x.tipo === 'nfe' ? 'NF-e' : 'MDF-e'} pedida por ${x.por || '?'} em ${dataHoraBr(x.pedidoEm)}`).join('\n'))) return; await processarSolicitacoes(); aviso('Pedidos processados: confira a situação de cada nota.'); rec(); }},
   {id:'ver', rotulo:'Visualizar', icone:'listagem', selecao:true, fn:id => verDocumentoFiscal(tabela('notasFiscais').porId(id))},
   {id:'mdfe', rotulo:'Emitir MDF-e', icone:'exportar', selecao:true, fn:id => seguro('mdfe-da-nota', () => { const n = tabela('notasFiscais').porId(id); formMdfe(mdfeDasNotas([n])); })},
   {id:'recibo', rotulo:'Recibo', icone:'imprimir', selecao:true, fn:id => imprimirReciboNota(tabela('notasFiscais').porId(id))},
   {id:'danfe', rotulo:'Reimprimir DANFE', icone:'imprimir', selecao:true, fn:async id => { try { await imprimirDanfeAcbr(tabela('notasFiscais').porId(id)); aviso('DANFE enviado à impressora do ACBr.'); } catch (e) { aviso(textoOperacao(e), true); } }},
   {id:'xml', rotulo:'Baixar XML', icone:'exportar', selecao:true, fn:id => { const n = tabela('notasFiscais').porId(id); if (!n.xml) { aviso(n.arquivo ? 'O XML está no ACBrMonitor: ' + n.arquivo : 'Esta nota não tem XML.', true); return; } baixarArquivo(n.xml, `${n.chave || 'nota-' + n.numero}-nfe.xml`, 'application/xml'); }},
   {id:'ret', rotulo:'Ver retorno', icone:'listagem', selecao:true, fn:id => { const n = tabela('notasFiscais').porId(id); abrirForm({titulo:`Retorno da nota ${n.numero}`, aviso:'Texto bruto do ACBrMonitor (para conferir ou mandar ao suporte).', campos:[{n:'r', r:'Retorno', t:'area', padrao:n.retorno || n.motivo || '(vazio)', obrig:false, larga:true}], ok:'Fechar', salvar:() => 'Ok.'}); }},
   {id:'cfg', rotulo:'Configuração fiscal', icone:'config', fn:() => { location.hash = '#notas-fiscais/configuracao'; }}]});
}
function abrirCancelamento(n, depois) {
 abrirForm({titulo:`Cancelar nota ${n.numero}`, aviso:'O cancelamento tem prazo definido pela SEFAZ do estado. A justificativa precisa de pelo menos 15 caracteres.', ok:'Cancelar nota', campos:[{n:'just', r:'Justificativa', t:'texto', max:255}],
  salvar:async v => { await cancelarNota(n, v.just); return 'Nota cancelada.'; }, depois});
}

function telaConfigFiscal() {
 const c = fiscalPonte(), l = fiscalLoja();
 tela.innerHTML = cabecalho(ic.config, [['Notas fiscais', '#notas-fiscais'], ['Configuração fiscal']]) + `<p class="muted">Dados da empresa (CNPJ, IE, regime, CSC, ambiente) ficam em Configurações › Loja. Aqui ficam a ponte do ACBr, as séries e o teste de conexão.</p>
 <form id="fCfg" class="campos" novalidate><label>Endereço da ponte<input name="url" value="${esc(c.url)}"></label><label>Token da ponte (se definido)<input name="token" type="password" value="${esc(c.token)}" autocomplete="off"></label>
 <label>Série da NF-e<input name="serieNfe" value="${esc(c.serieNfe)}" maxlength="3"></label><label>Série da NFC-e<input name="serieNfce" value="${esc(c.serieNfce)}" maxlength="3"></label>
 <label class="larga"><span><input type="checkbox" name="processarCloud" ${c.processarCloud ? 'checked' : ''}> Este computador emite sozinho as NF-e e os MDF-e pedidos na 2Kcloud (marque em um só computador da loja)</span></label>
 <label>Contingência da NFC-e (SEFAZ fora do ar)<select name="contingencia"><option value="sim" ${c.contingencia !== 'nao' ? 'selected' : ''}>Emitir offline e transmitir depois</option><option value="nao" ${c.contingencia === 'nao' ? 'selected' : ''}>Não usar (a nota fica pendente)</option></select></label>
 <label>Próximo número da NF-e<input name="nNfe" inputmode="numeric" value="${proximoNumero(55, c.serieNfe)}"></label><label>Próximo número da NFC-e<input name="nNfce" inputmode="numeric" value="${proximoNumero(65, c.serieNfce)}"></label>
 <div class="larga"><button class="btn-barra primario" type="submit">${bi.salvar}<span>Salvar</span></button> <button class="btn-barra" type="button" id="cfTestar"><span>Testar conexão (status da SEFAZ)</span></button> <button class="btn-barra" type="button" id="cfPadrao"><span>Aplicar PIS/COFINS padrão do regime</span></button> <button class="btn-barra" type="button" id="cfIbge"><span>Buscar código IBGE da loja</span></button></div></form>
 <p id="cfResp" class="muted" style="white-space:pre-line"></p>
 ${typeof blocoTributosHtml === 'function' ? blocoTributosHtml() : ''}
 <div class="bloco"><h3>Conferência dos dados da empresa</h3><ul>${(() => { const p = pendenciasFiscais({modelo:65, itens:[], pagamentos:[]}).filter(x => x.startsWith('Configurações')); return p.length ? p.map(x => `<li class="erro">${esc(x)}</li>`).join('') : '<li>Dados da empresa completos.</li>'; })()}</ul>
 <p class="muted">IBS/CBS: Automático = regime normal destaca desde 03/08/2026; Simples e MEI a partir de 01/03/2027 (ou antes, se optou pelo regime regular). Alíquotas-teste de 2026: CBS 0,9% e IBS 0,1%; de 2027 em diante informe as oficiais em Configurações › Loja › Reforma tributária. Datas e alíquotas mudam por lei: confirme com o seu contador.</p><p class="muted">Regime: ${esc(l.regime ?? 'Simples Nacional')} (CRT ${crtDaLoja(l)}, ICMS por ${usaCsosn(l) ? 'CSOSN' : 'CST'}) · IBS/CBS na nota: ${destacarRtc(l) ? 'sim' : 'ainda não obrigatório'} · UF ${esc(l.uf ?? '')} · ambiente ${ambienteDaLoja(l) === 1 ? 'Produção' : 'Homologação'}. O ambiente de verdade é o do ACBrMonitor: deixe os dois iguais.</p></div>`;
 const f = el('fCfg');
 f.onsubmit = e => { e.preventDefault(); seguro('cfg-fiscal', () => { const v = n => f.elements[n].value.trim(); if (!/^https?:\/\//.test(v('url'))) { aviso('O endereço da ponte começa com http://', true); return; }
  armazem.gravar('2kstore.cfg.fiscalPonte', {url:v('url'), token:v('token'), serieNfe:v('serieNfe') || '1', serieNfce:v('serieNfce') || '1', contingencia:v('contingencia') || 'sim', processarCloud:f.elements.processarCloud.checked});
  for (const [m, n, s] of [[55, 'nNfe', v('serieNfe') || '1'], [65, 'nNfce', v('serieNfce') || '1']]) { const q = Math.floor(numero(v(n))); if (Number.isFinite(q) && q > 0) armazem.gravar(`2kstore.cfg.fiscalInicio.${m}.${s}`, q - 1); }
  aviso('Configuração salva.'); telaConfigFiscal(); }); };
 el('cfTestar').onclick = () => seguro('teste-ponte', async () => { el('cfResp').textContent = 'Consultando…'; try { const r = await statusSefaz(); const amb = ambienteDaLoja(l) === 1 ? '1' : '2'; el('cfResp').textContent = `${r.ok ? '✔ Conectado' : '✖ Sem serviço'}: ${r.cstat} ${r.motivo}` + (r.ambiente && r.ambiente !== amb ? `\n⚠ O ACBrMonitor está em ambiente ${r.ambiente === '1' ? 'Produção' : 'Homologação'} e a 2kStore em ${amb === '1' ? 'Produção' : 'Homologação'}. Deixe os dois iguais.` : ''); } catch (e) { el('cfResp').textContent = '✖ ' + e.message; } });
 el('cfPadrao').onclick = () => seguro('padrao-regime', async () => { const r = regimeInfo(l).pisCofins; if (r === 'simples') { aviso('No Simples Nacional o PIS e a COFINS não são destacados: use CST 49 nos produtos.'); return; } if (await confirmar(`Ajustar as alíquotas do CST 01 de PIS e COFINS para ${r === 'naocumulativo' ? 'não cumulativo (1,65% e 7,6%)' : 'cumulativo (0,65% e 3%)'}? Confira com o seu contador.`, {titulo:'Padrão do regime', ok:'Aplicar'})) aviso(`${aplicarPadraoRegime()} alíquota(s) ajustada(s).`); });
 el('cfIbge').onclick = () => seguro('ibge-loja', async () => { try { const cod = await codigoIbge(l.cidade, l.uf); if (!cod) { aviso('Não achei o município. Confira cidade e UF em Configurações › Loja.', true); return; } armazem.gravar('2kstore.cfg.loja', {...l, ibge:cod}); aviso('Código IBGE salvo: ' + cod); telaConfigFiscal(); } catch (e) { aviso(e.message, true); } });
 if (el('blTrib')) ligarBlocoTributos(telaConfigFiscal);
 definirBusca('Procurando algo?', () => {});
}

// ---------- relatório e rotas ----------
relatoriosCatalogo.push({id:'notas-emitidas', grupo:'Notas fiscais', nome:'Notas fiscais emitidas', desc:'NF-e e NFC-e do período, com situação e protocolo.', icone:'notas', gerar() {
 const l = tabela('notasFiscais').todos().filter(n => noPeriodo(n.emissao)).sort((a, b) => a.emissao.localeCompare(b.emissao)), aut = l.filter(n => n.status === 'autorizada');
 return {titulo:'Notas fiscais emitidas', arquivo:'notas-fiscais-emitidas', subtitulo:periodoTxt() + (l.length ? '' : SEM), colunas:[C('Data'), C('Modelo'), C('Série'), C('Número'), C('Destinatário'), C('Total', 'moeda'), C('Situação'), C('Chave'), C('Protocolo')],
  linhas:l.map(n => [dataHoraBr(n.emissao), n.modelo === 55 ? 'NF-e' : 'NFC-e', n.serie, n.numero, n.destinatario || 'Consumidor', n.total, rotuloStatus[n.status] ?? n.status, n.chave ?? '', n.protocolo ?? '']),
  resumo:[['Notas', String(l.length)], ['Autorizadas', String(aut.length)], ['Valor autorizado', brl(somar(aut, n => n.total))], ['Rejeitadas ou pendentes', String(l.filter(n => ['rejeitada', 'pendente'].includes(n.status)).length)]]};
}});
rota('notas-fiscais/notas', {nome:'Emissão de notas', icone:'notas', tipo:'custom', pai:'notas-fiscais', tela:telaNotasFiscais});
rota('notas-fiscais/configuracao', {nome:'Configuração fiscal', icone:'config', tipo:'custom', pai:'notas-fiscais', tela:telaConfigFiscal});
if (!rotas['notas-fiscais'].itens.includes('notas-fiscais/configuracao')) rotas['notas-fiscais'].itens.push('notas-fiscais/configuracao');

// ---------- Configurações › Loja: regimes e reforma tributária ----------
(function () {
 const loja = cfgSpecs.loja, pessoal = loja.tabs.find(t => t.n === 'Pessoal'), reg = pessoal.campos.find(c => c.n === 'regime');
 reg.op = ['MEI (Simples Nacional)', 'Simples Nacional', 'Simples Nacional - excesso de sublimite', 'Lucro Presumido', 'Lucro Real']; reg.p = 'Simples Nacional';
 // Documento da loja: CPF ou CNPJ (tem cliente que não emite nota e cadastra a loja com CPF), com máscara dos dois
 // tamanhos e o botão Buscar, que usa a mesma consulta de CNPJ dos cadastros de clientes e fornecedores
 // (razão social, nome fantasia, endereço, IBGE, telefone, e-mail e a inscrição estadual).
 const docLoja = pessoal.campos.find(c => c.n === 'cnpj');
 if (docLoja && !docLoja.busca) {
  docLoja.r = 'CPF/CNPJ'; docLoja.doc = true; docLoja.busca = true;
  docLoja.buscar = async form => {
   if (soDigitos(form.elements.cnpj.value).length === 11) { aviso('A busca automática é só para CNPJ. Para CPF, preencha os dados à mão.', true); return; }
   try {
    const d = await consultarCnpj(form.elements.cnpj.value);
    preencherForm(form, {razao:'razao', fantasia:'fantasia', ie:'ie', cep:'cep', endereco:'logradouro', numero:'numero', complemento:'complemento', bairro:'bairro', cidade:'cidade', uf:'uf', ibge:'ibge', codMunicipio:'ibge', telefone:'telefone', email:'email'}, d);
    const ibgeEl = form.elements.ibge;
    if (ibgeEl && !ibgeEl.value && d.cidade) { const cod = await codigoIbge(d.cidade, d.uf).catch(() => ''); if (cod) { ibgeEl.value = cod; if (form.elements.codMunicipio) form.elements.codMunicipio.value = cod; } }
    if (form.elements.juridica) form.elements.juridica.checked = true;
    aviso(`Dados da Receita preenchidos${d.ie ? ' · IE ' + d.ie : ' · a consulta não trouxe a inscrição estadual: confira o campo da IE'}${d.situacao ? ' · situação: ' + d.situacao : ''}. Confira antes de salvar.`);
   } catch (e) { aviso(e.message, true); }
  };
 }
 if (!loja.tabs.some(t => t.n === 'Reforma tributária')) {
  const fiscal = loja.tabs.find(t => t.n === 'Documentos fiscais');
  if (!fiscal.campos.some(c => c.n === 'ibge')) fiscal.campos.push(CF.txt('ibge', 'Código IBGE do município (7 números)'));
  if (!fiscal.campos.some(c => c.n === 'icmsAliq')) fiscal.campos.push(CF.txt('icmsAliq', 'Alíquota interna do ICMS do estado (%) · usada no CST 00 (regime normal)'));
  loja.tabs.push({n:'Reforma tributária', campos:[CF.sel('rtcDestaque', 'Destacar IBS e CBS na nota', ['Automático', 'Sempre', 'Nunca'], 'Automático'), CF.chk('rtcRegular', 'Optante pelo regime regular de IBS/CBS (empresas do Simples)'),
   CF.txt('rtcCbs', 'Alíquota da CBS (%) · 2026: 0,9'), CF.txt('rtcIbsUf', 'Alíquota do IBS estadual (%) · 2026: 0,1'), CF.txt('rtcIbsMun', 'Alíquota do IBS municipal (%) · 2026: 0')]});
 }
})();
const semearModulosFiscal = semearModulos;
semearModulos = function () { semearModulosFiscal(); semearFiscal(); };
