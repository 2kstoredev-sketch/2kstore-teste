'use strict';
// Arquivos fiscais do ponto (Portaria MTP 671/2021): AFD (Arquivo Fonte de Dados, leiaute 004, registros 1, 7 e 9)
// e AEJ (Arquivo Eletrônico de Jornada, leiaute 002, registros 01 a 08 e 99), conforme os leiautes publicados em gov.br.
// Texto ISO 8859-1, uma linha por registro terminada em CR LF, sem linha em branco, última linha da assinatura digital.
// A assinatura em si (CAdES, arquivo .p7s destacado) é feita fora do navegador: pasta ponto-assinatura.

const pontoCfg = () => ({comprovante:false, inpi:'', certInpi:'', devCnpj:'53065669000128', devRazao:'K INFOR SITEMA PDV E DELIVERY LTDA', devEmail:'kinforservicos@gmail.com', respLegalNome:'GLEISON FORTE', respLegalCpf:'', respTecNome:'', respTecCpf:'', ...armazem.ler('2kstore.cfg.ponto', {})});
const LINHA_ASSINATURA = 'ASSINATURA_DIGITAL_EM_ARQUIVO_P7S'.padEnd(100, ' ');
// Campo de tamanho fixo: preenche a partir da esquerda e completa com espaço (regra do AFD). Corta o que passar.
const campoAfd = (v, n) => String(v ?? '').slice(0, n).padEnd(n, ' ');
// CRC-16/KERMIT (CCITT-TRUE): polinômio 0x1021 refletido, início 0. "123456789" → 2189.
function crc16Kermit(bytes) {
 let crc = 0;
 for (const b of bytes) { crc ^= b; for (let i = 0; i < 8; i++) crc = crc & 1 ? (crc >>> 1) ^ 0x8408 : crc >>> 1; }
 return crc.toString(16).toUpperCase().padStart(4, '0');
}
// ISO 8859-1: o que não existe nessa tabela vira "?" (aspas curvas, travessão etc.).
const bytesLatin1 = txt => Uint8Array.from([...String(txt)].map(c => { const k = c.charCodeAt(0); return k < 256 ? k : 63; }));
const comCrc = reg => reg + crc16Kermit(bytesLatin1(reg));
const docEmpregador = () => { const l = cfgLer('loja'), d = soDigitos(l.cnpj), cno = soDigitos(l.cno); return {tipo:d.length === 11 ? '2' : '1', doc:d, razao:limpaNfe(l.razao || l.fantasia || '').toUpperCase(), cnoCaepf:cno, cno:cno.length === 12 ? cno : '', caepf:cno.length === 14 ? cno : ''}; };
function baixarLatin1(linhas, nome) {
 const url = URL.createObjectURL(new Blob([bytesLatin1(linhas.join('\r\n') + '\r\n')], {type:'text/plain;charset=iso-8859-1'}));
 const a = document.createElement('a'); a.href = url; a.download = nome; document.body.append(a); a.click(); a.remove();
 setTimeout(() => URL.revokeObjectURL(url), 4000);
}
function conferirEmpregador() {
 const e = docEmpregador();
 if (![11, 14].includes(e.doc.length)) throw new ErroOperacao('Informe o CNPJ (ou CPF) do empregador em Configurações › Loja.');
 if (!e.razao) throw new ErroOperacao('Informe a razão social em Configurações › Loja.');
 return e;
}
const batidasDoPeriodo = (de, ate) => tabela('pontoBatidas').todos().filter(b => { const d = dataDeBatida(b.em); return d >= de && d <= ate; });
function conferirPeriodo(de, ate) {
 if (!/^\d{4}-\d{2}-\d{2}$/.test(de ?? '') || !/^\d{4}-\d{2}-\d{2}$/.test(ate ?? '') || de > ate) throw new ErroOperacao('Informe o período: data inicial e final, a final igual ou depois da inicial.');
 if (typeof selarAntigas === 'function') selarAntigas();
}

// ---------- AFD ----------
// Só entram as marcações do relógio (registro tipo 7). Lançamento manual e desconsideração são tratamento: vão no AEJ.
function gerarAfd(de, ate) {
 conferirPeriodo(de, ate);
 const e = conferirEmpregador(), c = pontoCfg(), inpi = soDigitos(c.inpi), dev = soDigitos(c.devCnpj);
 const marc = batidasDoPeriodo(de, ate).filter(b => b.nsr && !b.manual).sort((a, b) => a.nsr - b.nsr);
 if (!marc.length) throw new ErroOperacao('Não há marcação do relógio no período.', 'Lançamentos manuais não entram no AFD; eles saem no AEJ.');
 const semCpf = [...new Set(marc.filter(b => soDigitos(b.cpf).length !== 11).map(b => b.funcionario))];
 if (semCpf.length) throw new ErroOperacao(`Batidas sem CPF do funcionário: ${semCpf.join(', ')}.`, 'O AFD exige o CPF em cada marcação. Cadastre o CPF; as batidas já registradas sem CPF não podem ir para o AFD.');
 const primeira = dataDeBatida(marc[0].em), ultima = dataDeBatida(marc.at(-1).em);
 const cab = comCrc('000000000' + '1' + e.tipo + campoAfd(e.doc, 14) + campoAfd(e.cnoCaepf, 14) + campoAfd(e.razao, 150) + campoAfd(inpi, 17) + primeira + ultima + dhPortaria(isoLocal()) + '004' + (dev.length === 11 ? '2' : '1') + campoAfd(dev, 14) + campoAfd('', 30));
 const regs = marc.map(b => linha7SemHash(b) + b.hash);
 const trailer = '999999999' + [0, 0, 0, 0, 0, regs.length].map(n => String(n).padStart(9, '0')).join('') + '9';
 const linhas = [cab, ...regs, trailer, LINHA_ASSINATURA];
 const nome = `AFD${inpi || 'SEM_REGISTRO_INPI_'}${e.doc}REP_P.txt`;
 return {linhas, nome, marcacoes:regs.length, semInpi:!inpi, primeira, ultima};
}

// ---------- AEJ ----------
const ENTRADA_PONTO = new Set(['Entrada', 'Volta do intervalo']);
const codHorario = esc_ => limpaNfe(esc_.codigo ? `${esc_.codigo}-${esc_.descricao}` : esc_.descricao).slice(0, 30);
const hhmmAej = h => String(h ?? '').replace(':', '');
function gerarAej(de, ate) {
 conferirPeriodo(de, ate);
 const e = conferirEmpregador(), c = pontoCfg(), inpi = soDigitos(c.inpi), dev = soDigitos(c.devCnpj);
 const bats = batidasDoPeriodo(de, ate), dias = tabela('ponto').todos().filter(x => x.data >= de && x.data <= ate);
 const ids = [...new Set([...bats.map(b => b.funcionarioId), ...dias.map(x => x.funcionarioId)])];
 const funcs = ids.map(id => tabela('funcionarios').porId(id)).filter(Boolean).sort((a, b) => String(a.nome).localeCompare(String(b.nome)));
 if (!funcs.length) throw new ErroOperacao('Não há ponto no período.');
 const semCpf = funcs.filter(f => soDigitos(f.cpf).length !== 11).map(f => f.nome), semEscala = funcs.filter(f => !escalaDe(f)).map(f => f.nome);
 if (semCpf.length) throw new ErroOperacao(`Funcionários sem CPF: ${semCpf.join(', ')}.`, 'Cadastre o CPF em Pessoas › Funcionários.');
 if (semEscala.length) throw new ErroOperacao(`Funcionários sem escala de trabalho: ${semEscala.join(', ')}.`, 'O AEJ exige o horário contratual. Cadastre a escala em Pessoas › Escalas e informe no funcionário.');
 const L = [], cont = {}, reg = (tipo, ...f) => { cont[tipo] = (cont[tipo] ?? 0) + 1; L.push([tipo, ...f].join('|')); };
 reg('01', e.tipo, e.doc, e.caepf, e.cno, e.razao.slice(0, 150), de, ate, dhPortaria(isoLocal()), '002');
 reg('02', '1', '3', inpi);
 const idt = new Map(funcs.map((f, i) => [f.id, String(i + 1)]));
 for (const f of funcs) reg('03', idt.get(f.id), soDigitos(f.cpf), limpaNfe(f.nome).slice(0, 150));
 const escalas = [...new Map(funcs.map(f => { const x = escalaDe(f); return [x.id, x]; })).values()];
 for (const x of escalas) {
  const pares = [[x.entrada1, x.saida1], [x.entrada2, x.saida2]].filter(([a, b]) => horaValida(a) && horaValida(b));
  if (!pares.length) throw new ErroOperacao(`A escala "${x.descricao}" não tem horário de entrada e saída.`);
  reg('04', codHorario(x), String(Math.round(jornadaDaEscala(x) * 60)), ...pares.flat().map(hhmmAej));
 }
 // Marcações: originais do relógio (O), incluídas à mão (I) e desconsideradas (D), por funcionário e hora.
 for (const f of funcs) {
  const doFunc = bats.filter(b => b.funcionarioId === f.id).sort((a, b) => a.em.localeCompare(b.em)), cod = codHorario(escalaDe(f));
  for (const dia of [...new Set(doFunc.map(b => dataDeBatida(b.em)))].sort()) {
   // Par de entrada/saída da jornada: Entrada e Saída para intervalo = 1º par; Volta do intervalo = 2º; a Saída fecha o último par aberto.
   const doDia = doFunc.filter(b => dataDeBatida(b.em) === dia), temVolta = doDia.some(b => b.tipo === 'Volta do intervalo' && !b.desconsiderada);
   for (const b of doDia) {
    const ent = ENTRADA_PONTO.has(b.tipo), n = b.tipo === 'Volta do intervalo' || (b.tipo === 'Saída' && temVolta) ? 2 : 1;
    const seq = String(n).padStart(3, '0');
    const tp = b.desconsiderada ? 'D' : ent ? 'E' : 'S', fonte = b.manual ? 'I' : 'O';
    const motivo = b.desconsiderada ? b.desconsiderada.motivo : b.manual ? (b.motivo || 'Lançamento manual') : '';
    reg('05', idt.get(f.id), dhPortaria(b.em), b.manual ? '' : '1', tp, seq, fonte, tp === 'E' && seq === '001' ? cod : '', limpaNfe(motivo).slice(0, 150));
   }
  }
 }
 // Ausências (falta injustificada) e movimentos do banco de horas por dia.
 for (const f of funcs) {
  for (const x of dias.filter(x => x.funcionarioId === f.id && x.situacao === 'falta').sort((a, b) => a.data.localeCompare(b.data))) reg('07', idt.get(f.id), '2', x.data, '', '');
  const meses = [...new Set(Array.from({length:1 + Math.round((Date.parse(ate) - Date.parse(de)) / 864e5)}, (_, i) => somaDias(de, i).slice(0, 7)))];
  for (const m of meses) for (const d of saldoDoMes(f.id, m).dias.filter(d => d.saldo && d.dia >= de && d.dia <= ate)) reg('07', idt.get(f.id), '3', d.dia, String(Math.abs(d.saldo)), d.saldo > 0 ? '1' : '2');
 }
 reg('08', '2kStore', versao.slice(0, 8), dev.length === 11 ? '2' : '1', dev, limpaNfe(c.devRazao).slice(0, 150), String(c.devEmail ?? '').slice(0, 50));
 L.push(['99', ...['01', '02', '03', '04', '05', '06', '07', '08'].map(t => String(cont[t] ?? 0))].join('|'));
 L.push(LINHA_ASSINATURA);
 return {linhas:L, nome:`AEJ_${e.doc}_${de}_${ate}.txt`, funcionarios:funcs.length, marcacoes:cont['05'] ?? 0, semInpi:!inpi};
}

// ---------- tela (dentro de Pessoas › Ponto, só para quem configura o sistema) ----------
function desenharArquivosPonto(alvo, estado) {
 if (!alvo) return;
 alvo.dataset.mes = estado.mes;
 const mes = estado.mes || hoje().slice(0, 7), [a, m] = mes.split('-').map(Number), c = pontoCfg();
 alvo.innerHTML = `<div class="bloco"><h3>Arquivos fiscais do ponto (AFD e AEJ)</h3>
  <p class="muted">Gerados no leiaute da Portaria 671/2021. O AFD traz as marcações do relógio; o AEJ traz a jornada tratada (lançamentos manuais, desconsiderações, faltas e banco de horas). Os dois precisam ser assinados (arquivo .p7s) com o certificado do desenvolvedor: veja a pasta ponto-assinatura.</p>
  ${soDigitos(c.inpi) ? '' : '<p class="erro">Sem o número de registro no INPI, os arquivos servem só para conferência (o nome sai com SEM_REGISTRO_INPI).</p>'}
  <div class="barra-ferramentas"><label class="busca-local">De<input type="date" id="paDe" value="${mes}-01"></label><label class="busca-local">Até<input type="date" id="paAte" value="${mes}-${p2(new Date(a, m, 0).getDate())}"></label>
  <button class="btn-barra" id="paAfd" type="button">${bi.exportar}<span>Gerar AFD</span></button><button class="btn-barra" id="paAej" type="button">${bi.exportar}<span>Gerar AEJ</span></button><button class="btn-barra" id="paCfg" type="button">${bi.config ?? ''}<span>Dados do registro e do desenvolvedor</span></button><button class="btn-barra" id="paAtt" type="button">${bi.imprimir ?? ''}<span>Atestado técnico (PDF)</span></button></div></div>`;
 const periodo = () => [el('paDe').value, el('paAte').value];
 el('paAfd').onclick = () => seguro('ponto-afd', () => { try { const r = gerarAfd(...periodo()); baixarLatin1(r.linhas, r.nome); aviso(`AFD gerado: ${r.marcacoes} marcação(ões), ${dataBr(r.primeira)} a ${dataBr(r.ultima)}.${r.semInpi ? ' Sem registro no INPI: só para conferência.' : ''}`, r.semInpi); } catch (e) { aviso(textoOperacao(e), true); } });
 el('paAej').onclick = () => seguro('ponto-aej', () => { try { const r = gerarAej(...periodo()); baixarLatin1(r.linhas, r.nome); aviso(`AEJ gerado: ${r.funcionarios} funcionário(s), ${r.marcacoes} marcação(ões).${r.semInpi ? ' Sem registro no INPI: só para conferência.' : ''}`, r.semInpi); } catch (e) { aviso(textoOperacao(e), true); } });
 el('paAtt').onclick = () => seguro('ponto-atestado', async () => {
  if (!(await confirmar('O atestado declara, sob as penas da lei, que o 2kStore atende à Portaria 671. Assine somente quando o registro no INPI estiver concluído e todos os requisitos estiverem cumpridos (veja o README). Gerar agora?', {titulo:'Atestado técnico e termo de responsabilidade', ok:'Gerar'}))) return;
  try { const minuta = gerarAtestadoPonto(); if (minuta) aviso('Atestado gerado como MINUTA: falta o número do registro no INPI.', true); } catch (e) { aviso(textoOperacao(e), true); } });
 el('paCfg').onclick = () => abrirForm({titulo:'Registro do ponto e desenvolvedor', ok:'Salvar', aviso:'O número do INPI é o do registro do programa 2kStore (REP-P). O desenvolvedor é quem assina os arquivos: a K’INFOR.',
  campos:[{n:'inpi', r:'Número do registro no INPI (só números)', t:'texto', max:20, padrao:c.inpi, obrig:false}, {n:'devCnpj', r:'CNPJ do desenvolvedor', t:'texto', max:18, padrao:c.devCnpj}, {n:'devRazao', r:'Razão social do desenvolvedor', t:'texto', max:150, padrao:c.devRazao, larga:true}, {n:'devEmail', r:'E-mail do desenvolvedor', t:'texto', max:50, padrao:c.devEmail},
   {n:'certInpi', r:'Nº do certificado de registro no INPI (se diferente)', t:'texto', max:30, padrao:c.certInpi, obrig:false}, {n:'respLegalNome', r:'Responsável legal (nome)', t:'texto', max:80, padrao:c.respLegalNome, obrig:false}, {n:'respLegalCpf', r:'Responsável legal (CPF)', t:'texto', max:14, padrao:c.respLegalCpf, obrig:false},
   {n:'respTecNome', r:'Responsável técnico (nome)', t:'texto', max:80, padrao:c.respTecNome, obrig:false}, {n:'respTecCpf', r:'Responsável técnico (CPF)', t:'texto', max:14, padrao:c.respTecCpf, obrig:false}],
  salvar:v => { const d = soDigitos(v.devCnpj); if (![11, 14].includes(d.length)) throw new ErroOperacao('CNPJ (ou CPF) do desenvolvedor inválido.'); if (soDigitos(v.inpi).length > 17) throw new ErroOperacao('O número do INPI tem no máximo 17 números.'); for (const k of ['respLegalCpf', 'respTecCpf']) if (soDigitos(v[k]) && soDigitos(v[k]).length !== 11) throw new ErroOperacao('CPF do responsável inválido: use os 11 números.');
   armazem.gravar('2kstore.cfg.ponto', {...pontoCfg(), inpi:soDigitos(v.inpi), devCnpj:d, devRazao:v.devRazao.trim(), devEmail:v.devEmail.trim(), certInpi:v.certInpi.trim(), respLegalNome:v.respLegalNome.trim().toUpperCase(), respLegalCpf:soDigitos(v.respLegalCpf), respTecNome:v.respTecNome.trim().toUpperCase(), respTecCpf:soDigitos(v.respTecCpf)}); return 'Dados salvos.'; },
  depois:() => desenharArquivosPonto(alvo, estado)});
}

// ---------- Atestado Técnico e Termo de Responsabilidade (art. 89; modelo publicado em gov.br) ----------
// Um por empresa usuária, assinado pelo responsável legal e pelo responsável técnico da K'INFOR com certificado
// ICP-Brasil de pessoa física (PDF com assinatura PAdES). O sistema monta o documento; a assinatura é feita depois.
const MODELO_ATESTADO_URL = 'https://www.gov.br/trabalho-e-emprego/pt-br/assuntos/inspecao-do-trabalho/fiscalizacao-do-trabalho/modelo-do-atestado-tecnico-e-termo-de-responsabilidade.pdf';
function htmlAtestadoPonto(tipo) {
 const c = pontoCfg(), e = docEmpregador(), dev = soDigitos(c.devCnpj), minuta = !soDigitos(c.inpi);
 const fmtDoc = d => d.length === 14 ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') : d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
 const NA = 'N/A', l = (r, v) => `<tr><td style="padding:4px 8px;border:1px solid #999;width:45%"><b>${r}</b></td><td style="padding:4px 8px;border:1px solid #999">${esc(v)}</td></tr>`;
 return `<div style="font:12pt Arial,sans-serif;max-width:170mm;margin:auto;position:relative">${minuta ? '<div style="position:absolute;top:35%;left:0;right:0;text-align:center;font:bold 48pt Arial;color:rgba(200,0,0,.18);transform:rotate(-25deg)">MINUTA · NÃO ASSINAR</div>' : ''}
  <img src="assets/mascote.png" alt="" style="height:48px;float:right"><h2 style="text-align:center;margin-top:24px">ATESTADO TÉCNICO E TERMO DE RESPONSABILIDADE</h2>
  <p style="text-align:justify">Na qualidade de responsável técnico e de responsável legal da empresa ${esc(c.devRazao)}, CNPJ nº ${esc(fmtDoc(dev))}, os signatários abaixo, em atenção ao art. 89 da Portaria MTP nº 671, de 8 de novembro de 2021, atestam e declaram que o programa identificado abaixo atende às determinações da Portaria MTP nº 671/2021.</p>
  <table style="border-collapse:collapse;width:100%;margin:12px 0">${l('Tipo do REP/PTRP', tipo)}${l('Marca Equipamento', NA)}${l('Modelo Equipamento', NA)}${l('Certificado de conformidade', NA)}${l('Número de fabricação', NA)}
   ${l('Número de registro no INPI', tipo === 'REP-P' ? (c.inpi || '(aguardando registro)') : NA)}${l('Certificado de registro de programa de computador no INPI', c.certInpi || c.inpi || '(aguardando registro)')}${l('Identificador do Programa', '2kStore')}${l('Versão do Programa', versao)}
   ${l('Assinatura Eletrônica', NA)}${l('Chave pública', NA)}${l('Algoritmo de criptografia assimétrica', NA)}${l('Algoritmo de hash', NA)}</table>
  <h3>Empresa/Pessoa Destinatária</h3><table style="border-collapse:collapse;width:100%">${l('Razão Social', e.razao)}${l('CNPJ/CPF', fmtDoc(e.doc))}</table>
  <p style="text-align:justify;margin-top:16px">Declaram ainda estar cientes das consequências legais, cíveis e criminais quanto à falsa declaração, falso atestado e falsidade ideológica.</p>
  <p style="text-align:justify">Reiteramos ao usuário que este documento deve ficar disponível para pronta apresentação à Inspeção do Trabalho.</p>
  <p style="text-align:right">${esc(cfgLer('loja').cidade || '')}, ${new Date().toLocaleDateString('pt-BR', {day:'numeric', month:'long', year:'numeric'})}.</p>
  <table style="width:100%;margin-top:40px;text-align:center"><tr><td style="width:50%;padding:0 12px"><div style="border-top:1px solid #000;padding-top:4px">${esc(c.respLegalNome)}<br>CPF ${esc(fmtDoc(soDigitos(c.respLegalCpf)))}<br><b>Responsável Legal</b></div></td>
   <td style="padding:0 12px"><div style="border-top:1px solid #000;padding-top:4px">${esc(c.respTecNome)}<br>CPF ${esc(fmtDoc(soDigitos(c.respTecCpf)))}<br><b>Responsável Técnico</b></div></td></tr></table>
  <p style="font-size:9pt;color:#555;margin-top:24px">Documento eletrônico: assinar com certificado ICP-Brasil de pessoa física (e-CPF) de cada signatário, em PDF com assinatura PAdES (art. 89, §§ 2º e 3º). Modelo oficial: ${MODELO_ATESTADO_URL}</p></div>`;
}
function gerarAtestadoPonto() {
 const c = pontoCfg(); conferirEmpregador();
 const falta = [['respLegalNome', 'nome do responsável legal'], ['respLegalCpf', 'CPF do responsável legal'], ['respTecNome', 'nome do responsável técnico'], ['respTecCpf', 'CPF do responsável técnico']].filter(([k]) => !String(c[k] ?? '').trim()).map(x => x[1]);
 if (falta.length) throw new ErroOperacao('Faltam no atestado: ' + falta.join(', ') + '.', 'Preencha em "Dados do registro e do desenvolvedor".');
 imprimirHtml(htmlAtestadoPonto('REP-P') + '<div style="page-break-before:always"></div>' + htmlAtestadoPonto('PTRP'), 'Atestado técnico e termo de responsabilidade', '', '@page{size:A4;margin:15mm}');
 return !soDigitos(c.inpi);
}
// CNO/CAEPF da loja (cabeçalho do AFD, registro 01 do AEJ e comprovante).
(function () {
 const fiscal = cfgSpecs?.loja?.tabs?.find(t => t.n === 'Documentos fiscais');
 if (fiscal && !fiscal.campos.some(x => x.n === 'cno')) fiscal.campos.push(CF.txt('cno', 'CNO (obra, 12 números) ou CAEPF (14 números), se houver · usado no ponto'));
})();
