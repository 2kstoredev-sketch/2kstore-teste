'use strict';
// Eventos e contingência da NF-e/NFC-e (0.20.0): carta de correção (CC-e), inutilização de numeração,
// NFC-e em contingência offline quando a SEFAZ não responde e transmissão automática das notas de contingência.
// Tudo passa pela ponte do ACBr, como a emissão. Testado contra o simulador (mock-acbr.js): valide em homologação.

// ---------- contingência offline da NFC-e ----------
// Sinais de que a SEFAZ (e não a ponte nem o ACBr) está fora: 108/109 (serviço paralisado) ou falha de comunicação no retorno do ACBr.
const SEFAZ_FORA = /(12002|12007|12029|12030|tempo limite|time ?out|n[aã]o foi poss[ií]vel (conectar|estabelecer|resolver)|falha (de|na) comunica|erro de conex|connection (refused|reset|timed)|servi[cç]o paralisado|host desconhecido|socket error|could not connect)/i;
const XJUST_CONT = 'SEFAZ sem resposta - emissao em contingencia offline';
const PRAZO_CONT_HORAS = 24; // prazo legal para transmitir a NFC-e emitida em contingência offline
function sefazForaDoAr(j, r) {
 if (['108', '109'].includes(r?.cstat)) return true;
 return !j?.ok && !r?.cstat && SEFAZ_FORA.test(String(j?.resposta ?? ''));
}
// Lê a resposta do NFe.CriarNFe: caminho do XML assinado, chave (44 números) e o XML, se vier.
function lerXmlCriado(texto) {
 const t = String(texto ?? ''), xml = (t.match(/<[\s\S]*$/) ?? [''])[0];
 const chave = (xml.match(/Id="NFe(\d{44})"/) ?? t.match(/(\d{44})/) ?? [, ''])[1];
 const arquivo = (t.match(/([A-Za-z]:\\[^\r\n<"]*?\.xml|\/[^\r\n<"\s]*?\.xml)/i) ?? [, ''])[1];
 return {chave, arquivo, xml};
}
async function emitirNfceContingencia(id, dados, motivoFalha = '') {
 const emitidaEm = new Date(), ini = montarIni({...dados, emitidaEm, contingencia:{dhCont:dataHoraNfe(emitidaEm), xJust:XJUST_CONT}});
 let j;
 try { j = await chamarPonte({acao:'criar', ini}); }
 catch (e) { tabela('notasFiscais').salvar({id, motivo:'SEFAZ fora do ar e a contingência falhou: ' + e.message}); throw new Error('A SEFAZ não respondeu e a contingência também falhou: ' + e.message + ' A nota ficou como "pendente".'); }
 const c = lerXmlCriado(j.resposta);
 if (!j.ok || !c.chave) {
  tabela('notasFiscais').salvar({id, motivo:'SEFAZ fora do ar e o ACBr não gerou a nota de contingência: ' + String(j.resposta ?? '').slice(0, 300)});
  throw new Error('A SEFAZ não respondeu e o ACBr não gerou a NFC-e de contingência:\n' + String(j.resposta ?? '').slice(0, 300) + '\nA nota ficou como "pendente".');
 }
 const n = tabela('notasFiscais').salvar({id, status:'contingencia', tpEmis:9, chave:c.chave, arquivo:c.arquivo, xml:c.xml, ini, emissao:emitidaEm.toISOString(), contingenciaEm:emitidaEm.toISOString(), cstat:'', protocolo:'',
  motivo:`Emitida em contingência offline (SEFAZ: ${motivoFalha || 'sem resposta'}). Transmitir em até ${PRAZO_CONT_HORAS} h.`, retorno:String(j.resposta ?? '').slice(0, 8000)});
 imprimirDanfeAcbr(n).catch(e => logErros.gravar('danfce-contingencia', e.message, e.stack));
 return n;
}
async function imprimirDanfeAcbr(n) {
 if (!n?.arquivo) throw new ErroOperacao('Esta nota não tem o arquivo XML no ACBr.', 'Reimprima pelo próprio ACBrMonitor.');
 const j = await chamarPonte({acao:'imprimir', arquivo:n.arquivo});
 if (!j.ok) throw new Error('O ACBr não imprimiu o DANFE: ' + String(j.resposta ?? '').slice(0, 200));
}
const notasEmContingencia = () => tabela('notasFiscais').todos().filter(n => n.status === 'contingencia').sort((a, b) => a.emissao.localeCompare(b.emissao));
const horasRestantesCont = n => PRAZO_CONT_HORAS - (Date.now() - Date.parse(n.contingenciaEm || n.emissao)) / 36e5;
let transmitindoCont = false;
// Transmite as NFC-e de contingência em ordem. Para no primeiro sinal de SEFAZ ainda fora.
async function transmitirContingencias() {
 if (transmitindoCont) return {autorizadas:0, rejeitadas:0, restantes:notasEmContingencia().length, foraDoAr:false, emAndamento:true};
 transmitindoCont = true;
 const res = {autorizadas:0, rejeitadas:0, restantes:0, foraDoAr:false, mensagens:[]};
 try {
  for (const n of notasEmContingencia()) {
   if (!n.arquivo) { res.mensagens.push(`NFC-e ${n.numero}: sem arquivo XML no ACBr.`); continue; }
   let j; try { j = await chamarPonte({acao:'enviarXml', arquivo:n.arquivo, lote:n.numero}); } catch (e) { res.mensagens.push(e.message); res.foraDoAr = true; break; }
   const r = lerRetorno(j.resposta ?? '');
   if (j.ok && AUTORIZADA.has(r.cstat)) {
    tabela('notasFiscais').salvar({id:n.id, status:'autorizada', cstat:r.cstat, motivo:r.motivo + ' (transmitida após contingência)', protocolo:r.protocolo, xml:r.xml || n.xml, transmitidaEm:new Date().toISOString()});
    for (const v of tabela('vendas').todos().filter(v => v.notaId === n.id)) tabela('vendas').salvar({id:v.id, fiscal:'autorizada'});
    res.autorizadas++;
   } else if (sefazForaDoAr(j, r)) { res.foraDoAr = true; break; }
   else {
    tabela('notasFiscais').salvar({id:n.id, status:'rejeitada', cstat:r.cstat, motivo:`Rejeitada ao transmitir a contingência: ${r.cstat} ${r.motivo}`.trim() + '. O consumidor já levou o DANFC-e: corrija e transmita de novo pelo ACBrMonitor ou fale com o contador.'});
    for (const v of tabela('vendas').todos().filter(v => v.notaId === n.id)) tabela('vendas').salvar({id:v.id, fiscal:'pendente'});
    res.rejeitadas++; res.mensagens.push(`NFC-e ${n.numero}: ${r.cstat} ${r.motivo}`);
   }
  }
 } finally { transmitindoCont = false; }
 res.restantes = notasEmContingencia().length;
 return res;
}
const textoTransmissao = r => [r.autorizadas ? `${r.autorizadas} autorizada(s)` : '', r.rejeitadas ? `${r.rejeitadas} rejeitada(s)` : '', r.restantes ? `${r.restantes} ainda em contingência${r.foraDoAr ? ' (SEFAZ continua fora do ar)' : ''}` : 'nenhuma em contingência'].filter(Boolean).join(' · ');
async function transmitirContingenciasTela(depois) {
 if (!notasEmContingencia().length) { aviso('Não há NFC-e em contingência.'); return; }
 const r = await transmitirContingencias(); aviso('Contingência: ' + textoTransmissao(r) + (r.mensagens?.length ? '\n' + r.mensagens.join('\n') : ''), r.rejeitadas > 0 || r.foraDoAr); depois?.();
}
// Tenta transmitir sozinho a cada 5 minutos enquanto houver nota em contingência (no caixa ou na retaguarda aberta).
setInterval(() => { if (notasEmContingencia().length) transmitirContingencias().then(r => { if (r.autorizadas) (location.hash.startsWith('#pdv') && typeof msgPdv === 'function' ? msgPdv : aviso)(`Contingência transmitida: ${textoTransmissao(r)}.`); }).catch(e => logErros.gravar('contingencia-auto', e.message, e.stack)); }, 5 * 60 * 1000);
function avisoContingencia() {
 const l = notasEmContingencia(); if (!l.length) return '';
 const menor = Math.min(...l.map(horasRestantesCont));
 return menor < 0 ? `${l.length} NFC-e em contingência passaram do prazo de ${PRAZO_CONT_HORAS} h. Transmita agora e avise o contador.` : `${l.length} NFC-e em contingência. Prazo para transmitir: ${Math.max(0, Math.floor(menor))} h.`;
}

// ---------- carta de correção (CC-e) ----------
const CCE_PROIBIDO = 'A CC-e NÃO pode corrigir: valores e quantidades, base de cálculo, alíquota e imposto; dados que mudem o emitente ou o destinatário; a data de emissão ou de saída. Para esses casos, cancele a nota (dentro do prazo) e emita outra.';
async function cartaCorrecao(n, texto) {
 if (n.modelo !== 55) throw new ErroOperacao('Carta de correção só existe para NF-e (modelo 55).', 'Na NFC-e, cancele e emita de novo.');
 if (n.status !== 'autorizada' || !n.chave) throw new ErroOperacao('Só NF-e autorizada recebe carta de correção.');
 texto = limpaNfe(texto);
 if (texto.length < 15) throw new ErroOperacao('A correção precisa ter pelo menos 15 caracteres.', 'Escreva o campo errado e o valor certo, ex.: "Onde se lê placa ABC1234, leia-se ABC1D34".');
 if (texto.length > 1000) throw new ErroOperacao('A correção pode ter no máximo 1000 caracteres.');
 const seq = (n.cces?.length ?? 0) + 1; if (seq > 20) throw new ErroOperacao('A NF-e já tem 20 cartas de correção, o limite da SEFAZ.');
 const j = await chamarPonte({acao:'cce', chave:n.chave, cnpj:soDigitos(fiscalLoja().cnpj), orgao:n.chave.slice(0, 2), seq, texto}), r = lerRetorno(j.resposta ?? '');
 if (!['135', '136'].includes(r.cstat)) throw new Error(`A SEFAZ não registrou a carta de correção: ${r.cstat} ${r.motivo || String(j.resposta ?? '').slice(0, 200)}`.trim());
 // Cada CC-e substitui a anterior: a última vale pelo texto completo.
 return tabela('notasFiscais').salvar({id:n.id, cces:[...(n.cces ?? []), {seq, texto, protocolo:r.protocolo, cstat:r.cstat, em:new Date().toISOString(), usuario:nomeUsuario()}]});
}
function abrirCartaCorrecao(n, depois) {
 if (!n) return;
 const ant = n.cces?.at(-1);
 abrirForm({titulo:`Carta de correção · NF-e ${n.numero}`, ok:'Enviar CC-e',
  aviso:CCE_PROIBIDO + (ant ? ` Esta nota já tem ${n.cces.length} CC-e: a nova substitui a anterior, então repita tudo o que continua valendo.` : ''),
  campos:[{n:'texto', r:'Texto da correção (15 a 1000 caracteres)', t:'area', larga:true, padrao:ant?.texto ?? ''}],
  salvar:async v => { const r = await cartaCorrecao(n, v.texto); return `CC-e nº ${r.cces.at(-1).seq} registrada. Protocolo ${r.cces.at(-1).protocolo}.`; }, depois});
}

// ---------- inutilização de numeração ----------
const tabInut = () => tabela('inutilizacoes');
async function inutilizarNumeros({modelo, serie, inicio, fim, justificativa}) {
 modelo = Number(modelo); inicio = Math.floor(numero(inicio)); fim = Math.floor(numero(fim)); justificativa = limpaNfe(justificativa); serie = String(serie || '1').trim();
 if (![55, 65].includes(modelo)) throw new ErroOperacao('Escolha o modelo: NF-e (55) ou NFC-e (65).');
 if (!(inicio > 0) || !(fim >= inicio)) throw new ErroOperacao('Informe o número inicial e o final (o final igual ou maior que o inicial).');
 if (fim - inicio >= 10000) throw new ErroOperacao('Inutilize no máximo 10.000 números por vez.');
 if (justificativa.length < 15) throw new ErroOperacao('A justificativa precisa ter pelo menos 15 caracteres.', 'Ex.: "Numeracao pulada por falha no sistema".');
 const usada = tabela('notasFiscais').todos().find(x => x.modelo === modelo && String(x.serie) === serie && Number(x.numero) >= inicio && Number(x.numero) <= fim && ['autorizada', 'contingencia', 'cancelada'].includes(x.status));
 if (usada) throw new ErroOperacao(`O número ${usada.numero} já foi usado por uma nota ${rotuloStatus[usada.status].toLowerCase()}.`, 'Inutilize só números que nunca foram autorizados.');
 const ano = String(new Date().getFullYear()).slice(2);
 const j = await chamarPonte({acao:'inutilizar', cnpj:soDigitos(fiscalLoja().cnpj), justificativa, ano, modelo, serie, inicio, fim}), r = lerRetorno(j.resposta ?? '');
 if (r.cstat !== '102') throw new Error(`A SEFAZ não inutilizou: ${r.cstat} ${r.motivo || String(j.resposta ?? '').slice(0, 200)}`.trim());
 for (const x of tabela('notasFiscais').todos().filter(x => x.modelo === modelo && String(x.serie) === serie && Number(x.numero) >= inicio && Number(x.numero) <= fim && ['pendente', 'rejeitada'].includes(x.status))) tabela('notasFiscais').salvar({id:x.id, status:'inutilizada', motivo:`Número inutilizado (protocolo ${r.protocolo})`});
 // Se a faixa passou do próximo número, a numeração continua depois dela.
 const chaveIni = `2kstore.cfg.fiscalInicio.${modelo}.${serie}`; if (fim >= proximoNumero(modelo, serie) - 1) armazem.gravar(chaveIni, Math.max(Number(armazem.ler(chaveIni, 0)), fim));
 return tabInut().salvar({modelo, serie, inicio, fim, justificativa, protocolo:r.protocolo, em:new Date().toISOString(), usuario:nomeUsuario()});
}
function abrirInutilizacao(depois) {
 const c = fiscalPonte();
 abrirForm({titulo:'Inutilizar numeração', ok:'Inutilizar', aviso:'Use quando um número foi pulado e nunca vai ser emitido (falha, travamento, nota rejeitada que não será reenviada). Isso é comunicado à SEFAZ e não pode ser desfeito. Fazer até o dia 10 do mês seguinte.',
  campos:[{n:'modelo', r:'Modelo', t:'sel', op:[['65', 'NFC-e (65)'], ['55', 'NF-e (55)']], padrao:'65'}, {n:'serie', r:'Série', t:'texto', max:3, padrao:c.serieNfce || '1'}, {n:'inicio', r:'Número inicial', t:'num', positivo:true}, {n:'fim', r:'Número final', t:'num', positivo:true}, {n:'justificativa', r:'Justificativa (mínimo 15 caracteres)', t:'texto', max:255, larga:true}],
  salvar:async v => { if (!await confirmar(`Inutilizar os números ${v.inicio} a ${v.fim} da série ${v.serie} (modelo ${v.modelo})? Não dá para desfazer.`, {titulo:'Inutilizar numeração', ok:'Inutilizar', perigo:true})) throw new ErroOperacao('Inutilização não enviada.'); const r = await inutilizarNumeros(v); return `Números ${r.inicio} a ${r.fim} inutilizados. Protocolo ${r.protocolo}.`; }, depois});
}
// Números que ficaram para trás sem nota autorizada (candidatos a inutilização).
function numerosPulados(modelo, serie) {
 const usados = new Set(tabela('notasFiscais').todos().filter(x => x.modelo === modelo && String(x.serie) === String(serie) && ['autorizada', 'contingencia', 'cancelada', 'inutilizada'].includes(x.status)).map(x => Number(x.numero)));
 for (const i of tabInut().todos().filter(i => i.modelo === modelo && String(i.serie) === String(serie))) for (let k = i.inicio; k <= i.fim; k++) usados.add(k);
 const ini = Number(armazem.ler(`2kstore.cfg.fiscalInicio.${modelo}.${serie}`, 0)), max = Math.max(0, ...usados), faltam = [];
 for (let k = ini + 1; k < max && faltam.length < 200; k++) if (!usados.has(k)) faltam.push(k);
 return faltam;
}

// ---------- relatório ----------
relatoriosCatalogo.push({id:'inutilizacoes', grupo:'Notas fiscais', nome:'Inutilizações e cartas de correção', desc:'Faixas inutilizadas e CC-e enviadas no período, com protocolo.', icone:'notas', gerar() {
 const inut = tabInut().todos().filter(i => noPeriodo(i.em)).map(i => [dataHoraBr(i.em), 'Inutilização', i.modelo === 55 ? 'NF-e' : 'NFC-e', `${i.serie} · ${i.inicio} a ${i.fim}`, i.justificativa, i.protocolo ?? '']);
 const cce = tabela('notasFiscais').todos().flatMap(n => (n.cces ?? []).filter(c => noPeriodo(c.em)).map(c => [dataHoraBr(c.em), `CC-e nº ${c.seq}`, 'NF-e', `${n.serie} · ${n.numero}`, c.texto, c.protocolo ?? '']));
 const l = [...inut, ...cce].sort((a, b) => String(a[0]).localeCompare(String(b[0])));
 return {titulo:'Inutilizações e cartas de correção', arquivo:'inutilizacoes-cce', subtitulo:periodoTxt() + (l.length ? '' : SEM), colunas:[C('Data'), C('Evento'), C('Modelo'), C('Série · número(s)'), C('Texto / justificativa'), C('Protocolo')], linhas:l, resumo:[['Inutilizações', String(inut.length)], ['Cartas de correção', String(cce.length)]]};
}});

// ---------- caixa ----------
if (typeof FUNCOES_PDV !== 'undefined') FUNCOES_PDV.push([206, 'TRANSMITIR NFC-E EM CONTINGÊNCIA', async () => {
 if (!notasEmContingencia().length) { msgPdv('Não há NFC-e em contingência.'); return; }
 msgPdv('Transmitindo as NFC-e de contingência…'); const r = await transmitirContingencias(); msgPdv('Contingência: ' + textoTransmissao(r), r.rejeitadas > 0 || r.foraDoAr);
}]);
setTimeout(() => { const m = avisoContingencia(); if (m) (location.hash.startsWith('#pdv') && typeof msgPdv === 'function' ? msgPdv : aviso)(m, true); }, 4000);
