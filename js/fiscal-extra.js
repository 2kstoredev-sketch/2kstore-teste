'use strict';
// Complementos fiscais: validade do certificado, conferência do XML da NFC-e, distribuição de NF-e (com manifestação) e MDF-e.
// Tudo passa pela ponte do ACBr, como a emissão. Os comandos de distribuição e MDF-e foram escritos conforme o manual do ACBrMonitor
// e testados só contra o simulador: confirme em homologação antes de usar em produção.
const nfeData = d => { const m = String(d).match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
function lerSecoes(texto) { const r = []; let atual = null; for (const l of String(texto).split(/\r?\n/)) { const s = l.match(/^\s*\[([^\]]+)\]\s*$/); if (s) { atual = {nome:s[1], campos:{}}; r.push(atual); continue; } const k = l.match(/^\s*([\w.]+)\s*=(.*)$/); if (k && atual) atual.campos[k[1]] = k[2].trim(); } return r; }
// ---------- certificado ----------
const diasCertificado = () => { const v = fiscalLoja().certificadoValidade; if (!/^\d{4}-\d{2}-\d{2}$/.test(v ?? '')) return null; return Math.ceil((Date.parse(v + 'T23:59:59') - Date.now()) / 86400000); };
function avisoCertificado() { const d = diasCertificado(); if (d === null || d > 5) return ''; return d < 0 ? `O certificado digital venceu há ${-d} dia(s). Renove para continuar emitindo notas.` : d === 0 ? 'O certificado digital vence HOJE. Renove para não parar de emitir notas.' : `O certificado digital vence em ${d} dia(s). Providencie a renovação.`; }
async function lerValidadeCertificado() {
 const j = await chamarPonte({acao:'certificado'}), m = String(j.resposta ?? '').match(/(\d{2})\/(\d{2})\/(\d{4})/); if (!m) throw new Error('O ACBrMonitor não informou a validade: ' + (j.resposta ?? j.erro ?? ''));
 const v = `${m[3]}-${m[2]}-${m[1]}`; armazem.gravar('2kstore.cfg.loja', {...cfgLer('loja'), certificadoValidade:v}); return v;
}
function verificarXmlNfe(xml, chave, total, loja) {
 const p = [];
 try {
  const doc = new DOMParser().parseFromString(xml, 'text/xml'); if (doc.querySelector('parsererror')) return 'o XML devolvido está mal formado';
  const t = n => doc.getElementsByTagName(n)[0]?.textContent ?? '';
  const ch = t('chNFe') || (doc.querySelector('infNFe')?.getAttribute('Id') ?? '').replace(/\D/g, ''); if (chave && ch && ch !== chave) p.push('a chave do XML difere da chave retornada');
  const cnpj = doc.getElementsByTagName('emit')[0]?.getElementsByTagName('CNPJ')[0]?.textContent ?? ''; if (cnpj && soDigitos(loja.cnpj) && cnpj !== soDigitos(loja.cnpj)) p.push('o CNPJ do emitente difere do cadastro');
  const v = Math.round(Number(t('vNF')) * 100); if (t('vNF') && v !== total) p.push(`o total do XML (${brl(v)}) difere do total da venda (${brl(total)})`);
 } catch (e) { return 'não consegui ler o XML: ' + e.message; }
 return p.join('; ');
}
function mostrarAvisoCertificado(destino) { const m = avisoCertificado(); if (!m) return; const k = '2kstore.avisoCert.' + hoje(); if (destino === 'app') { if (localStorage.getItem(k)) return; try { localStorage.setItem(k, '1'); } catch { /* sem espaço */ } aviso(m, true); } else if (destino === 'pdv') msgPdv(m, true); }
// ---------- distribuição de NF-e ----------
const tabDist = () => tabela('distribuicaoNfe'), TIPOS_MANIF = {'210210':'Ciência da operação', '210200':'Confirmação da operação', '210220':'Desconhecimento', '210240':'Operação não realizada'};
const ufCodigo = {AC:12, AL:27, AP:16, AM:13, BA:29, CE:23, DF:53, ES:32, GO:52, MA:21, MT:51, MS:50, MG:31, PA:15, PB:25, PR:41, PE:26, PI:22, RJ:33, RN:24, RS:43, RO:11, RR:14, SC:42, SP:35, SE:28, TO:17};
async function buscarDistribuicao(porChave = '') {
 const l = fiscalLoja(), cnpj = soDigitos(l.cnpj); if (cnpj.length !== 14) throw new Error('Informe o CNPJ da loja em Configurações › Loja.');
 const est = armazem.ler('2kstore.cfg.distribuicao', {ultNsu:'0'}); let novos = 0, nsu = est.ultNsu ?? '0', voltas = 0;
 for (;;) {
  const j = await chamarPonte(porChave ? {acao:'distribuicao', uf:ufCodigo[l.uf] ?? 23, cnpj, chave:porChave} : {acao:'distribuicao', uf:ufCodigo[l.uf] ?? 23, cnpj, nsu}), sec = lerSecoes(j.resposta ?? ''), cab = sec.find(s => /^DistribuicaoDFe$/i.test(s.nome))?.campos ?? {};
  if (!j.ok && !cab.CStat) throw new Error(j.resposta ?? j.erro ?? 'Sem resposta do ACBr.');
  if (!['137', '138'].includes(cab.CStat)) throw new Error(`SEFAZ: ${cab.CStat} ${cab.XMotivo ?? ''}`.trim());
  for (const s of sec) { const c = s.campos, ch = c.chNFe; if (!ch || !/^(ResNFe|ProcNFe)/i.test(s.nome)) continue;
   const ja = tabDist().todos().find(x => x.chave === ch), completa = /^ProcNFe/i.test(s.nome);
   tabDist().salvar({...(ja ? {id:ja.id} : {}), chave:ch, nsu:c.NSU ?? '', cnpjEmitente:c.CNPJCPF ?? c.CNPJ ?? '', emitente:c.xNome ?? ja?.emitente ?? '', emissao:(c.dhEmi ?? '').slice(0, 10), valor:Math.round(Number(c.vNF ?? 0) * 100), situacao:c.cSitNFe ?? '', tipo:completa ? 'completa' : (ja?.tipo ?? 'resumo'), manifestacao:ja?.manifestacao ?? '', xmlArquivo:c.Arquivo ?? ja?.xmlArquivo ?? '', ...(c.XML ? {xml:c.XML} : {})}); if (!ja) novos++; }
  if (porChave) break; nsu = cab.ultNSU ?? nsu; armazem.gravar('2kstore.cfg.distribuicao', {ultNsu:nsu}); if (cab.CStat === '137' || !cab.maxNSU || cab.ultNSU === cab.maxNSU || ++voltas >= 10) break;
 }
 return novos;
}
async function manifestarNfe(reg, tipo, justificativa = '') {
 const l = fiscalLoja(), r = await chamarPonte({acao:'manifestar', cnpj:soDigitos(l.cnpj), chave:reg.chave, tipo, justificativa}), c = lerSecoes(r.resposta ?? '').find(s => /^EVENTO/i.test(s.nome))?.campos ?? lerRetorno(r.resposta ?? '');
 const cs = c.CStat ?? c.cstat; if (!['135', '136', '573'].includes(cs)) throw new Error(`SEFAZ: ${cs} ${c.XMotivo ?? c.motivo ?? r.resposta ?? ''}`.trim());
 tabDist().salvar({id:reg.id, manifestacao:TIPOS_MANIF[tipo], manifestadaEm:new Date().toISOString()});
}
function telaDistribuicao() {
 const d = diasCertificado(), est = armazem.ler('2kstore.cfg.distribuicao', {ultNsu:'0'}), l = tabDist().todos().sort((a, b) => (b.emissao ?? '').localeCompare(a.emissao ?? ''));
 tela.innerHTML = cabecalho(ic.notas ?? ic.config, [['Notas fiscais', '#notas-fiscais'], ['Distribuição de NF-e']]) + `<p class="muted">Notas emitidas contra o CNPJ da loja. Último NSU consultado: ${esc(est.ultNsu)}. A SEFAZ só libera o XML completo depois da <b>manifestação</b> (ciência ou confirmação).</p>
 ${avisoCertificado() ? `<p class="erro">⚠ ${esc(avisoCertificado())}</p>` : ''}<div class="acoes"><button class="primario" id="dsBuscar">Buscar novas notas</button><button id="dsCert">Ler validade do certificado${d === null ? '' : ` (${d} dia(s))`}</button></div><p id="dsMsg" class="muted"></p>
 <div class="tabela-rolagem"><table><thead><tr><th>Emissão</th><th>Emitente</th><th class="n">Valor</th><th>XML</th><th>Manifestação</th><th></th></tr></thead><tbody>${l.map(x => `<tr><td>${dataBr(x.emissao)}</td><td>${esc(x.emitente)}<br><small>${esc(x.cnpjEmitente)}</small></td><td class="n">${brl(x.valor)}</td><td>${x.tipo === 'completa' ? 'completo' : 'resumo'}</td><td>${esc(x.manifestacao || '—')}</td><td><select data-m="${esc(x.id)}"><option value="">Manifestar…</option>${Object.entries(TIPOS_MANIF).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select> ${tabela('notasEntrada').todos().some(n => n.chave === x.chave) ? '<small class="ok">✔ entrada feita</small>' : `<button type="button" data-ent="${esc(x.id)}">Dar entrada</button>`}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">Nenhuma nota recebida ainda. Use Buscar novas notas.</td></tr>'}</tbody></table></div>`;
 const msg = t => { el('dsMsg').textContent = t; };
 el('dsBuscar').onclick = () => seguro('distribuicao', async () => { msg('Consultando a SEFAZ…'); const n = await buscarDistribuicao(); aviso(n ? `${n} nota(s) nova(s).` : 'Nenhuma nota nova.'); telaDistribuicao(); });
 el('dsCert').onclick = () => seguro('certificado', async () => { msg('Lendo o certificado…'); const v = await lerValidadeCertificado(); aviso('Certificado válido até ' + nfeData(v) + '.'); telaDistribuicao(); });
 for (const b of tela.querySelectorAll('[data-ent]')) b.onclick = () => seguro('entrada-distribuicao', () => entradaDaDistribuicao(tabDist().porId(b.dataset.ent)));
 for (const s of tela.querySelectorAll('[data-m]')) s.onchange = () => seguro('manifestar', async () => { if (!s.value) return; let j = ''; if (s.value === '210240') { j = prompt('Justificativa (mínimo 15 caracteres):', '') ?? ''; if (j.trim().length < 15) { aviso('Justificativa curta demais.', true); s.value = ''; return; } } if (!confirm(TIPOS_MANIF[s.value] + ' desta nota? A manifestação não pode ser desfeita.')) { s.value = ''; return; } await manifestarNfe(tabDist().porId(s.dataset.m), s.value, j); aviso('Manifestação registrada.'); telaDistribuicao(); });
}
// Entrada da nota a partir da distribuição: precisa do XML completo, que a SEFAZ libera depois da ciência (ou confirmação).
async function entradaDaDistribuicao(reg) {
 if (tabela('notasEntrada').todos().some(n => n.chave === reg.chave)) throw new Error('Esta nota já deu entrada.');
 let xml = reg.xml || '';
 if (!xml && reg.tipo !== 'completa') {
  if (!confirm(`A SEFAZ só libera o XML completo depois da ciência da operação.\nDar ciência agora na nota de ${reg.emitente} (${brl(reg.valor)}) e buscar o XML?`)) return;
  if (!reg.manifestacao) await manifestarNfe(reg, '210210');
  await buscarDistribuicao(reg.chave); reg = tabDist().porId(reg.id); xml = reg.xml || '';
  if (!xml && reg.tipo !== 'completa') throw new Error('A SEFAZ ainda não liberou o XML completo. Tente de novo em alguns minutos (Buscar novas notas).');
 }
 if (!xml && reg.xmlArquivo) { const j = await chamarPonte({acao:'lerXml', arquivo:reg.xmlArquivo}); if (!j.ok) throw new Error(j.erro || 'Não consegui ler o XML.'); xml = j.xml; tabDist().salvar({id:reg.id, xml}); }
 if (!xml) throw new Error('O ACBr não devolveu o XML desta nota. Confira a pasta de XML no ACBrMonitor.');
 abrirEntradaXml(); carregarXmlsEntrada([xml]);
}
rota('notas-fiscais/distribuicao', {nome:'Distribuição de NF-e', icone:'notas', tipo:'custom', pai:'notas-fiscais', tela:telaDistribuicao});
if (!rotas['notas-fiscais'].itens.includes('notas-fiscais/distribuicao')) rotas['notas-fiscais'].itens.push('notas-fiscais/distribuicao');
// ---------- MDF-e ----------
const tabVeic = () => tabela('mdfeVeiculos'), tabMdfe = () => tabela('mdfe');
// Tabelas do MDF-e: tipo de rodado (só o veículo de tração) e tipo de carroceria.
const TP_ROD = [['01', 'Truck'], ['02', 'Toco'], ['03', 'Cavalo mecânico'], ['04', 'VAN'], ['05', 'Utilitário'], ['06', 'Outros']];
const TP_CAR = [['00', 'Não aplicável (cavalo mecânico)'], ['01', 'Aberta'], ['02', 'Fechada / baú'], ['03', 'Graneleira'], ['04', 'Porta-contêiner'], ['05', 'Sider']];
// Veículo de terceiro (arrendado, agregado): o MDF-e leva o proprietário.
const propIni = v => v?.terceiro ? ['[prop]', `CPFCNPJ=${soDigitos(v.propDoc)}`, `RNTRC=${soDigitos(v.propRntrc)}`, `xNome=${v.propNome ?? ''}`, `IE=${soDigitos(v.propIe) || (soDigitos(v.propDoc).length === 11 ? '' : 'ISENTO')}`, `UF=${v.propUf || v.uf || ''}`, `tpProp=${v.propTipo || '2'}`] : [];
function iniMdfe(m) {
 const l = fiscalLoja(), cnpj = soDigitos(l.cnpj), trac = tabVeic().porId(m.tracaoId), rebs = (m.reboques ?? []).map(id => tabVeic().porId(id)).filter(Boolean), nfes = (m.chaves ?? '').split(/[\s,;]+/).filter(x => /^\d{44}$/.test(x));
 // Descargas: cada município com as suas NF-e (manifesto montado a partir das notas). Sem isso, um município com todas as chaves.
 const descargas = m.descargas?.length ? m.descargas : [{ibge:m.munDescarga, cidade:m.nomeMunDescarga ?? '', chaves:nfes}];
 const L = ['[ide]', 'mod=58', `serie=${m.serie || 1}`, `nMDF=${m.numero}`, `tpEmis=1`, `tpAmb=${ambienteDaLoja(l) === 1 ? 1 : 2}`, `modal=1`, `UFIni=${m.ufIni}`, `UFFim=${m.ufFim}`, `dhEmi=${typeof dataHoraNfe === 'function' ? dataHoraNfe(new Date()) : new Date().toISOString()}`, `tpEmit=2`, '', '[emit]', `CNPJCPF=${cnpj}`, `IE=${soDigitos(l.ie)}`, `xNome=${l.razao ?? ''}`, `xFant=${l.fantasia ?? ''}`, `xLgr=${l.endereco ?? ''}`, `nro=${l.numero ?? ''}`, `xBairro=${l.bairro ?? ''}`, `xMun=${l.cidade ?? ''}`, `UF=${l.uf ?? ''}`, '',
  ...(m.percurso ?? []).flatMap((uf, i) => [`[infPercurso${String(i + 1).padStart(3, '0')}]`, `UFPer=${uf}`, '']),
  '[Rodo]', `RNTRC=${trac?.rntrc ?? ''}`, '', '[veicTracao]', `placa=${trac?.placa ?? ''}`, ...(trac?.renavam ? [`RENAVAM=${trac.renavam}`] : []), `tara=${trac?.tara ?? 0}`, `capKG=${trac?.capacidade ?? 0}`, ...(trac?.capM3 ? [`capM3=${trac.capM3}`] : []), `tpRod=${trac?.tpRod || (rebs.length ? '03' : '01')}`, `tpCar=${trac?.tpCar ?? '00'}`, `UF=${trac?.uf ?? ''}`, '', ...propIni(trac).map(x => x.replace('[prop]', '[veicTracao.prop]')), ...(trac?.terceiro ? [''] : []), ...(m.condutores?.length ? m.condutores : [{nome:m.condutor, cpf:m.condutorCpf}]).flatMap((c, i) => [`[condutor${String(i + 1).padStart(3, '0')}]`, `xNome=${c.nome}`, `CPF=${soDigitos(c.cpf)}`, ''])];
 // Carretas (reboque / semirreboque): até 3, cada uma com a sua placa.
 rebs.forEach((r, i) => { const k = String(i + 1).padStart(3, '0'); L.push(`[veicReboque${k}]`, `placa=${r.placa}`, ...(r.renavam ? [`RENAVAM=${r.renavam}`] : []), `tara=${r.tara ?? 0}`, `capKG=${r.capacidade ?? 0}`, ...(r.capM3 ? [`capM3=${r.capM3}`] : []), `tpCar=${r.tpCar && r.tpCar !== '00' ? r.tpCar : '02'}`, `UF=${r.uf}`, ''); if (r.terceiro) L.push(...propIni(r).map(x => x.replace('[prop]', `[veicReboque${k}.prop]`)), ''); });
 L.push('[infMunCarrega001]', `cMunCarrega=${m.munCarga}`, `xMunCarrega=${m.nomeMunCarga ?? l.cidade ?? ''}`, '');
 let qNFe = 0;
 descargas.forEach((d, i) => { const k = String(i + 1).padStart(3, '0'); L.push(`[infMunDescarga${k}]`, `cMunDescarga=${d.ibge}`, `xMunDescarga=${d.cidade ?? ''}`, ''); d.chaves.forEach((c, j) => { qNFe++; L.push(`[infNFe${k}${String(j + 1).padStart(3, '0')}]`, `chNFe=${c}`, ''); }); });
 // Produto predominante (obrigatório) e, com um só carregamento e uma só descarga, a lotação com os CEPs.
 L.push('[prodPred]', `tpCarga=${m.tpCarga || '05'}`, `xProd=${String(m.produtoPredominante || 'MERCADORIAS EM GERAL').slice(0, 120)}`, ...(m.ncmPred ? [`NCM=${m.ncmPred}`] : []), '');
 if (descargas.length === 1 && m.cepCarga && m.cepDescarga) L.push('[infLocalCarrega]', `CEP=${m.cepCarga}`, '', '[infLocalDescarrega]', `CEP=${m.cepDescarga}`, '');
 L.push('[tot]', `qNFe=${qNFe}`, `vCarga=${reais(m.valorCarga).replace(',', '.')}`, 'cUnid=01', `qCarga=${String(m.peso).replace(',', '.')}`);
 return L.join('\r\n');
}
const proximoMdfe = () => tabMdfe().todos().reduce((m, x) => Math.max(m, Number(x.numero) || 0), 0) + 1;
async function emitirMdfe(m) {
 const ini = iniMdfe(m); if (!/\[infNFe\d{3}001\]/.test(ini)) throw new Error('Informe ao menos uma chave de NF-e (44 números) no manifesto.');
 const j = await chamarPonte({acao:'mdfe', ini, lote:m.numero}), r = lerRetorno(j.resposta ?? j.erro ?? ''), ok = j.ok && AUTORIZADA.has(r.cstat) && r.chave;
 return tabMdfe().salvar({id:m.id, status:ok ? 'autorizado' : 'rejeitado', chave:r.chave, protocolo:r.protocolo, cstat:r.cstat, motivo:r.motivo, ini, xml:r.xml || '', emitidoEm:new Date().toISOString()});
}
function formVeiculo(reg = null) {
 abrirForm({titulo:reg ? 'Editar veículo' : 'Novo veículo / carreta', ok:'Salvar', aviso:'Carreta: cadastre o cavalo mecânico como "Tração" e cada carreta (reboque ou semirreboque) com a placa dela como "Reboque". No MDF-e você escolhe o cavalo e até 3 carretas.',
  campos:[{n:'tipo', r:'Tipo', t:'sel', op:[['Tração', 'Tração (caminhão ou cavalo mecânico)'], ['Reboque', 'Reboque / semirreboque (carreta)']], padrao:reg?.tipo ?? 'Tração'}, {n:'placa', r:'Placa', t:'texto', max:8, padrao:reg?.placa ?? ''}, {n:'uf', r:'UF da placa', t:'texto', max:2, padrao:reg?.uf ?? (fiscalLoja().uf || 'CE')},
   {n:'renavam', r:'RENAVAM', t:'texto', max:11, obrig:false, padrao:reg?.renavam ?? ''}, {n:'rntrc', r:'RNTRC (ANTT) da tração', t:'texto', max:8, obrig:false, padrao:reg?.rntrc ?? ''},
   {n:'tpRod', r:'Tipo de rodado (só tração)', t:'sel', op:TP_ROD, padrao:reg?.tpRod ?? '03'}, {n:'tpCar', r:'Carroceria', t:'sel', op:TP_CAR, padrao:reg?.tpCar ?? '00'},
   {n:'tara', r:'Tara (kg)', t:'num', padrao:reg?.tara ?? 0, obrig:false}, {n:'capacidade', r:'Capacidade (kg)', t:'num', padrao:reg?.capacidade ?? 0, obrig:false}, {n:'capM3', r:'Capacidade (m³)', t:'num', padrao:reg?.capM3 ?? 0, obrig:false},
   {n:'terceiro', r:'Veículo de terceiro (arrendado ou agregado)', t:'chk', padrao:!!reg?.terceiro}, {n:'propNome', r:'Proprietário: nome ou razão social', t:'texto', max:60, obrig:false, padrao:reg?.propNome ?? ''}, {n:'propDoc', r:'Proprietário: CPF ou CNPJ', t:'texto', max:18, obrig:false, padrao:reg?.propDoc ?? ''},
   {n:'propRntrc', r:'Proprietário: RNTRC', t:'texto', max:8, obrig:false, padrao:reg?.propRntrc ?? ''}, {n:'propIe', r:'Proprietário: IE (se houver)', t:'texto', max:14, obrig:false, padrao:reg?.propIe ?? ''}, {n:'propUf', r:'Proprietário: UF', t:'texto', max:2, obrig:false, padrao:reg?.propUf ?? ''},
   {n:'propTipo', r:'Tipo de proprietário', t:'sel', op:[['0', 'TAC agregado'], ['1', 'TAC independente'], ['2', 'Outros']], padrao:reg?.propTipo ?? '2'}],
  salvar:async v => { const placa = v.placa.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (!/^[A-Z]{3}\d[A-Z0-9]\d{2}$/.test(placa)) throw new Error('Placa inválida: use o padrão ABC1234 ou o Mercosul ABC1D23.');
   if (v.tipo === 'Reboque' && v.tpCar === '00') v.tpCar = '02';
   if (v.terceiro && (!v.propNome.trim() || ![11, 14].includes(soDigitos(v.propDoc).length))) throw new Error('Veículo de terceiro: informe o nome e o CPF ou CNPJ do proprietário.');
   tabVeic().salvar({...(reg ? {id:reg.id} : {}), ...v, placa, uf:v.uf.toUpperCase(), propUf:String(v.propUf || '').toUpperCase()}); return 'Veículo salvo.'; }, depois:telaMdfe});
}
// ---------- MDF-e a partir das NF-e ----------
// Divisas entre os estados (fronteira terrestre). O percurso é o caminho com menos estados entre a origem e o destino;
// confira se a rota real do caminhão passa por outro estado e ajuste antes de emitir.
const DIVISAS = {AC:'AM RO', AL:'PE SE BA', AP:'PA', AM:'AC RO MT PA RR', BA:'SE AL PE PI TO GO MG ES', CE:'PI PE PB RN', DF:'GO MG', ES:'BA MG RJ', GO:'TO BA MG MS MT DF', MA:'PI TO PA', MT:'RO AM PA TO GO MS',
 MS:'MT GO MG SP PR', MG:'BA ES RJ SP MS GO DF', PA:'AP RR AM MT TO MA', PB:'RN CE PE', PR:'SP MS SC', PE:'PB CE PI BA AL', PI:'MA TO BA PE CE', RJ:'ES MG SP', RN:'CE PB', RS:'SC', RO:'AC AM MT', RR:'AM PA', SC:'PR RS', SP:'MG RJ PR MS', SE:'AL BA', TO:'MA PI BA GO MT PA'};
function percursoUF(de, ate) {
 de = String(de).toUpperCase(); ate = String(ate).toUpperCase();
 if (!DIVISAS[de] || !DIVISAS[ate]) throw new Error('UF inválida no percurso: ' + (DIVISAS[de] ? ate : de));
 if (de === ate) return [];
 const ant = {[de]:null}, fila = [de];
 while (fila.length) { const u = fila.shift(); if (u === ate) break; for (const v of DIVISAS[u].split(' ')) if (!(v in ant)) { ant[v] = u; fila.push(v); } }
 const cam = []; for (let u = ant[ate]; u && u !== de; u = ant[u]) cam.unshift(u);
 return cam; // só os estados do meio (sem a origem e o destino)
}
// Destino da NF-e: gravado na emissão (dest) ou lido das linhas do INI enviado ao ACBr (notas antigas).
function destinoDaNota(n) {
 if (n.dest?.uf) return n.dest;
 const sec = String(n.ini || '').split(/\[Destinatario\]/)[1]?.split(/\r?\n\[/)[0] || '', g = k => (new RegExp('^' + k + '=(.*)$', 'm').exec(sec)?.[1] || '').trim();
 return {uf:g('UF'), ibge:g('cMun'), cidade:g('xMun'), cep:g('CEP')};
}
function pesoDaNota(n) { return Math.round(somar(n.itens ?? [], i => (Number(porIdProduto(i.produtoId)?.peso) || 0) * (Number(i.qtd) || 0)) * 1000) / 1000; }
// Monta o manifesto a partir das NF-e escolhidas: carregamento = a loja; descargas = municípios dos destinatários; percurso calculado.
function mdfeDasNotas(notas) {
 const l = fiscalLoja();
 if (!notas.length) throw new Error('Escolha pelo menos uma NF-e autorizada.');
 const ruins = notas.filter(n => n.modelo !== 55 || n.status !== 'autorizada' || !/^\d{44}$/.test(n.chave || ''));
 if (ruins.length) throw new Error('Só NF-e autorizada entra no MDF-e: ' + ruins.map(n => n.numero).join(', '));
 const dests = notas.map(n => ({n, d:destinoDaNota(n)}));
 const semDest = dests.filter(x => !x.d.uf || !/^\d{7}$/.test(x.d.ibge || ''));
 if (semDest.length) throw new Error(`A NF-e ${semDest.map(x => x.n.numero).join(', ')} não tem UF e código IBGE do destinatário. Informe no manifesto.`);
 const ufs = [...new Set(dests.map(x => x.d.uf.toUpperCase()))];
 if (ufs.length > 1) throw new Error(`As notas vão para estados diferentes (${ufs.join(', ')}). O MDF-e tem um só estado de descarga: faça um manifesto por estado.`);
 const por = new Map(); for (const {n, d} of dests) { const x = por.get(d.ibge) || {ibge:d.ibge, cidade:d.cidade, cep:d.cep, chaves:[]}; x.chaves.push(n.chave); por.set(d.ibge, x); }
 const descargas = [...por.values()], itens = notas.flatMap(n => n.itens ?? []), maior = itens.slice().sort((a, b) => b.qtd * b.preco - a.qtd * a.preco)[0];
 return {ufIni:(l.uf || 'CE').toUpperCase(), ufFim:ufs[0], munCarga:soDigitos(l.ibge), nomeMunCarga:l.cidade || '', cepCarga:soDigitos(l.cep), descargas, munDescarga:descargas[0].ibge, nomeMunDescarga:descargas[0].cidade, cepDescarga:descargas.length === 1 ? soDigitos(descargas[0].cep) : '',
  percurso:percursoUF(l.uf || 'CE', ufs[0]), valorCarga:somar(notas, n => n.total), peso:somar(notas, pesoDaNota), chaves:notas.map(n => n.chave).join(' '), notaIds:notas.map(n => n.id), produtoPredominante:maior?.descricao || 'MERCADORIAS EM GERAL', ncmPred:porIdProduto(maior?.produtoId)?.ncm || ''};
}
// NF-e que ainda não estão num MDF-e ativo.
const notasLivresMdfe = () => { const usadas = new Set(tabMdfe().todos().filter(m => !['cancelado', 'rejeitado'].includes(m.status)).flatMap(m => m.notaIds ?? String(m.chaves || '').split(/[\s,;]+/)));
 return tabela('notasFiscais').todos().filter(n => n.modelo === 55 && n.status === 'autorizada' && !usadas.has(n.id) && !usadas.has(n.chave)).sort((a, b) => b.emissao.localeCompare(a.emissao)).slice(0, 40); };
function escolherNotasMdfe() {
 const l = notasLivresMdfe();
 if (!l.length) { aviso('Nenhuma NF-e autorizada sem manifesto. Emita a NF-e primeiro ou use "MDF-e manual".', true); return; }
 abrirForm({titulo:'MDF-e a partir das NF-e', aviso:'Marque as notas que vão no caminhão. Carregamento, descarga, percurso, valor e peso vêm das notas; depois é só escolher o veículo e o motorista.', ok:'Continuar',
  campos:l.map(n => ({n:'n_' + n.id, r:`NF-e ${n.numero} · ${n.destinatario || ''} · ${destinoDaNota(n).cidade || '?'}/${destinoDaNota(n).uf || '?'} · ${brl(n.total)}`, t:'chk', padrao:false, larga:true})),
  salvar:v => { const pre = mdfeDasNotas(l.filter(n => v['n_' + n.id])); setTimeout(() => formMdfe(pre), 0); return 'Agora escolha o veículo e o motorista.'; }});
}
function formMdfe(pre = null) {
 const veic = tabVeic().todos(), trac = veic.filter(v => v.tipo !== 'Reboque'), reb = veic.filter(v => v.tipo === 'Reboque'), mot = tabela('funcionarios').todos().filter(f => f.ativo !== false);
 if (!trac.length) { aviso('Cadastre o veículo de tração primeiro (Novo veículo).', true); return; }
 abrirForm({titulo:'Novo MDF-e', ok:'Emitir MDF-e', aviso:'Confira tudo: o MDF-e vai para a SEFAZ ao confirmar.', campos:[{n:'tracaoId', r:'Veículo de tração (caminhão ou cavalo mecânico)', t:'sel', op:trac.map(v => [v.id, `${v.placa}${v.tpRod === '03' ? ' · cavalo' : ''}`])}, ...(reb.length ? [1, 2, 3].map(k => ({n:'reb' + k, r:`Carreta ${k} (reboque)`, t:'sel', op:[['', '(nenhuma)'], ...reb.map(v => [v.id, v.placa])], obrig:false})) : []),
  {n:'condutor', r:'Condutor (motorista)', t:'sel', op:mot.map(f => f.nome)}, {n:'condutor2', r:'2º condutor (revezamento, opcional)', t:'sel', op:[['', '(nenhum)'], ...mot.map(f => [f.nome, f.nome])], obrig:false}, {n:'condutor3', r:'3º condutor (opcional)', t:'sel', op:[['', '(nenhum)'], ...mot.map(f => [f.nome, f.nome])], obrig:false}, {n:'ufIni', r:'UF de carregamento', t:'texto', max:2, padrao:pre?.ufIni ?? (fiscalLoja().uf || 'CE')}, {n:'ufFim', r:'UF de descarregamento', t:'texto', max:2, padrao:pre?.ufFim ?? (fiscalLoja().uf || 'CE')},
  {n:'percurso', r:'Estados no caminho (calculado; ajuste se a rota for outra)', t:'texto', max:60, obrig:false, padrao:(pre?.percurso ?? []).join(' ')}, {n:'munCarga', r:'Código IBGE do município de carregamento', t:'texto', max:7, padrao:pre?.munCarga ?? soDigitos(fiscalLoja().ibge)},
  ...(pre?.descargas?.length > 1 ? [] : [{n:'munDescarga', r:'Código IBGE do município de descarregamento' + (pre?.nomeMunDescarga ? ` (${pre.nomeMunDescarga})` : ''), t:'texto', max:7, padrao:pre?.munDescarga ?? ''}]),
  {n:'valorCarga', r:'Valor da carga', t:'din', padrao:pre ? reais(pre.valorCarga) : ''}, {n:'peso', r:'Peso bruto (kg)' + (pre && !pre.peso ? ' · os produtos não têm peso no cadastro' : ''), t:'num', positivo:true, padrao:pre?.peso ? String(pre.peso).replace('.', ',') : ''},
  {n:'produto', r:'Produto predominante', t:'texto', max:120, padrao:pre?.produtoPredominante ?? 'MERCADORIAS EM GERAL'},
  {n:'chaves', r:pre?.descargas?.length > 1 ? `Chaves das NF-e (${pre.descargas.length} municípios de descarga: ${pre.descargas.map(d => d.cidade).join(', ')})` : 'Chaves das NF-e (44 números, separadas por espaço)', t:'area', larga:true, padrao:pre?.chaves ?? ''}],
  salvar:async v => { const rs = [v.reb1, v.reb2, v.reb3].filter(Boolean); if (new Set(rs).size !== rs.length) throw new Error('A mesma carreta foi escolhida duas vezes.'); const nomesC = [v.condutor, v.condutor2, v.condutor3].filter(Boolean); if (new Set(nomesC).size !== nomesC.length) throw new Error('O mesmo motorista foi escolhido duas vezes.');
   const condutores = nomesC.map(nm => { const x = mot.find(y => y.nome === nm); return {nome:nm, cpf:soDigitos(x?.cpf)}; }); const semCpf = condutores.filter(c => c.cpf.length !== 11);
   if (semCpf.length) throw new Error(`Motorista sem CPF no cadastro de funcionários: ${semCpf.map(c => c.nome).join(', ')}.`);
   const f = mot.find(x => x.nome === v.condutor), m = tabMdfe().salvar({condutores,numero:proximoMdfe(), serie:1, status:'pendente', tracaoId:v.tracaoId, reboques:[v.reb1, v.reb2, v.reb3].filter(Boolean), condutor:v.condutor, condutorCpf:f?.cpf ?? '', ufIni:v.ufIni.toUpperCase(), ufFim:v.ufFim.toUpperCase(), munCarga:soDigitos(v.munCarga), munDescarga:soDigitos(v.munDescarga ?? pre?.munDescarga), valorCarga:v.valorCarga, peso:v.peso, chaves:v.chaves, emitidoEm:new Date().toISOString(),
   percurso:String(v.percurso || '').toUpperCase().split(/[^A-Z]+/).filter(u => DIVISAS[u]), produtoPredominante:v.produto, ncmPred:pre?.ncmPred || '', nomeMunCarga:pre?.nomeMunCarga || fiscalLoja().cidade || '', nomeMunDescarga:pre?.nomeMunDescarga || '',
   cepCarga:pre?.cepCarga || '', cepDescarga:pre?.cepDescarga || '', descargas:pre?.descargas?.length > 1 ? pre.descargas : null, notaIds:pre?.notaIds || []}); if (!f?.cpf) { tabMdfe().salvar({id:m.id, motivo:'Condutor sem CPF no cadastro.'}); throw new Error('O condutor precisa ter CPF no cadastro de funcionários.'); } const r = await emitirMdfe(m); return r.status === 'autorizado' ? 'MDF-e autorizado.' : `MDF-e rejeitado: ${r.cstat} ${r.motivo}`; }, depois:telaMdfe});
}
// Troca ou revezamento de motorista durante a viagem: evento de inclusão de condutor (110114) no MDF-e autorizado.
async function incluirCondutorMdfe(m, nome, cpf) {
 cpf = soDigitos(cpf); if (cpf.length !== 11 || !validaCpf(cpf)) throw new Error('CPF do condutor inválido.');
 const atuais = [...(m.condutores ?? [{nome:m.condutor, cpf:m.condutorCpf}]), ...(m.condutoresIncluidos ?? [])];
 if (atuais.some(c => soDigitos(c.cpf) === cpf)) throw new Error('Este motorista já está no manifesto.');
 if (atuais.length >= 10) throw new Error('O MDF-e aceita no máximo 10 condutores.');
 const l = fiscalLoja(), seq = (m.condutoresIncluidos?.length ?? 0) + 1;
 const j = await chamarPonte({acao:'mdfeIncluirCondutor', chave:m.chave, cnpj:soDigitos(l.cnpj), orgao:ufCodigo[m.ufIni] ?? 23, seq, nome, cpf}), r = lerRetorno(j.resposta ?? j.erro ?? '');
 if (!['135', '136'].includes(r.cstat)) throw new Error(`SEFAZ: ${r.cstat} ${r.motivo}`.trim());
 tabMdfe().salvar({id:m.id, condutoresIncluidos:[...(m.condutoresIncluidos ?? []), {nome, cpf, em:new Date().toISOString(), protocolo:r.protocolo, usuario:nomeUsuario()}]});
 if (typeof auditar === 'function') auditar('fiscal', 'Condutor incluído no MDF-e', `MDF-e ${m.numero}: ${nome} (${cpf})`);
}
function formIncluirCondutor(m) {
 const mot = tabela('funcionarios').todos().filter(f => f.ativo !== false && soDigitos(f.cpf).length === 11);
 abrirForm({titulo:`Incluir condutor no MDF-e ${m.numero}`, ok:'Incluir', aviso:'Use quando outro motorista assume ou reveza na viagem. O evento vai para a SEFAZ e não dá para desfazer; o MDF-e aceita até 10 condutores.',
  campos:[{n:'mot', r:'Motorista cadastrado', t:'sel', op:[['', '(digitar abaixo)'], ...mot.map(f => [f.id, `${f.nome} · ${f.cpf}`])], obrig:false}, {n:'nome', r:'Nome (se não estiver cadastrado)', t:'texto', max:60, obrig:false}, {n:'cpf', r:'CPF (se não estiver cadastrado)', t:'texto', max:14, obrig:false}],
  salvar:async v => { const f = mot.find(x => x.id === v.mot), nome = f?.nome || v.nome.trim(), cpf = f?.cpf || v.cpf; if (!nome) throw new Error('Escolha o motorista ou digite o nome e o CPF.'); await incluirCondutorMdfe(m, nome, cpf); return 'Condutor incluído no MDF-e.'; }, depois:telaMdfe});
}
async function encerrarMdfe(m) { const l = fiscalLoja(), j = await chamarPonte({acao:'mdfeEncerrar', chave:m.chave, data:hoje(), uf:ufCodigo[m.ufFim] ?? 23, mun:m.munDescarga, cnpj:soDigitos(l.cnpj)}), r = lerRetorno(j.resposta ?? j.erro ?? ''); if (!['135', '136'].includes(r.cstat)) throw new Error(`SEFAZ: ${r.cstat} ${r.motivo}`); tabMdfe().salvar({id:m.id, status:'encerrado'}); }
async function cancelarMdfe(m, just) { const l = fiscalLoja(), j = await chamarPonte({acao:'mdfeCancelar', chave:m.chave, justificativa:just, cnpj:soDigitos(l.cnpj), lote:1}), r = lerRetorno(j.resposta ?? j.erro ?? ''); if (!['135', '136'].includes(r.cstat)) throw new Error(`SEFAZ: ${r.cstat} ${r.motivo}`); tabMdfe().salvar({id:m.id, status:'cancelado'}); }
function telaMdfe() {
 const l = tabMdfe().todos().sort((a, b) => b.numero - a.numero), v = tabVeic().todos();
 tela.innerHTML = cabecalho(ic.notas ?? ic.config, [['Notas fiscais', '#notas-fiscais'], ['MDF-e']]) + `<p class="muted">Manifesto de transporte. O veículo de tração e os reboques são cadastrados abaixo e atribuídos a cada manifesto.</p><div class="acoes"><button class="primario" id="mdNovo">Novo MDF-e a partir das NF-e</button><button id="mdManual">MDF-e manual</button><button id="mdVeic">Novo veículo / carreta</button></div>
 <h3>Manifestos</h3><div class="tabela-rolagem"><table><thead><tr><th>Nº</th><th>Percurso</th><th>Condutor</th><th class="n">Carga</th><th>Situação</th><th></th></tr></thead><tbody>${l.map(m => `<tr><td>${m.numero}</td><td>${esc(m.ufIni)} → ${esc(m.ufFim)}</td><td>${esc(m.condutor)}</td><td class="n">${brl(m.valorCarga)}</td><td>${esc(m.status)}${m.motivo ? `<br><small>${esc(m.cstat ?? '')} ${esc(m.motivo)}</small>` : ''}</td><td>${m.ini ? `<button data-vd="${esc(m.id)}">DAMDFE</button> ` : ''}${m.status === 'autorizado' ? `<button data-ic="${esc(m.id)}">Incluir condutor</button> <button data-en="${esc(m.id)}">Encerrar</button> <button data-ca="${esc(m.id)}">Cancelar</button>` : m.status !== 'encerrado' && m.status !== 'cancelado' ? `<button data-re="${esc(m.id)}">Reenviar</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">Nenhum MDF-e.</td></tr>'}</tbody></table></div>
 <h3>Veículos e reboques</h3><div class="tabela-rolagem"><table><thead><tr><th>Placa</th><th>Tipo</th><th>Rodado / carroceria</th><th>UF</th><th>RNTRC</th><th class="n">Tara</th><th class="n">Capacidade</th><th></th></tr></thead><tbody>${v.map(x => `<tr><td>${esc(x.placa)}</td><td>${esc(x.tipo === 'Reboque' ? 'Carreta (reboque)' : 'Tração')}${x.terceiro ? ' · terceiro' : ''}</td><td>${esc([x.tipo !== 'Reboque' ? (TP_ROD.find(t => t[0] === x.tpRod) ?? [])[1] : '', (TP_CAR.find(t => t[0] === x.tpCar) ?? [])[1]].filter(Boolean).join(' / '))}</td><td>${esc(x.uf)}</td><td>${esc(x.rntrc ?? '')}</td><td class="n">${x.tara ?? 0}</td><td class="n">${x.capacidade ?? 0}</td><td><button data-ve="${esc(x.id)}">Editar</button></td></tr>`).join('') || '<tr><td colspan="8" class="muted">Nenhum veículo.</td></tr>'}</tbody></table></div>`;
 el('mdNovo').onclick = () => escolherNotasMdfe(); el('mdManual').onclick = () => formMdfe(); el('mdVeic').onclick = () => formVeiculo();
 for (const b of tela.querySelectorAll('[data-ve]')) b.onclick = () => formVeiculo(tabVeic().porId(b.dataset.ve));
 for (const b of tela.querySelectorAll('[data-vd]')) b.onclick = () => verDamdfe(tabMdfe().porId(b.dataset.vd));
 for (const b of tela.querySelectorAll('[data-ic]')) b.onclick = () => formIncluirCondutor(tabMdfe().porId(b.dataset.ic));
 for (const b of tela.querySelectorAll('[data-en]')) b.onclick = () => seguro('mdfe-encerrar', async () => { if (!confirm('Encerrar este MDF-e? A viagem foi concluída?')) return; await encerrarMdfe(tabMdfe().porId(b.dataset.en)); aviso('MDF-e encerrado.'); telaMdfe(); });
 for (const b of tela.querySelectorAll('[data-ca]')) b.onclick = () => seguro('mdfe-cancelar', async () => { const j = prompt('Justificativa do cancelamento (mínimo 15 caracteres):', '') ?? ''; if (j.trim().length < 15) { aviso('Justificativa curta demais.', true); return; } await cancelarMdfe(tabMdfe().porId(b.dataset.ca), j.trim()); aviso('MDF-e cancelado.'); telaMdfe(); });
 for (const b of tela.querySelectorAll('[data-re]')) b.onclick = () => seguro('mdfe-reenviar', async () => { const r = await emitirMdfe(tabMdfe().porId(b.dataset.re)); aviso(r.status === 'autorizado' ? 'MDF-e autorizado.' : `Rejeitado: ${r.cstat} ${r.motivo}`, r.status !== 'autorizado'); telaMdfe(); });
}
rota('notas-fiscais/mdfe', {nome:'MDF-e', icone:'veiculo', tipo:'custom', pai:'notas-fiscais', tela:telaMdfe});

setTimeout(() => mostrarAvisoCertificado('app'), 3000);
