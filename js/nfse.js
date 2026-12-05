'use strict';
// NFS-e (nota fiscal de serviço) para as OS e para serviços avulsos.
// Dois modos, porque cada prefeitura é diferente e o Simples Nacional está migrando para o Emissor Nacional (gov.br/nfse):
//  • Portal / Emissor Nacional (padrão): o sistema monta o espelho com todos os dados prontos para copiar, e você registra aqui o número emitido.
//  • ACBr: envia o RPS pela ponte (ACBrMonitor configurado com o provedor do município). O layout do INI precisa ser confirmado na homologação de cada município.
const tabNfse = () => tabela('nfse');
const NFSE_PADRAO = {modo:'portal', itemLista:'', cnae:'', codTribMunicipio:'', aliquota:2, exigibilidade:'1', optanteSimples:true, serieRps:'1'};
const nfseCfg = () => ({...NFSE_PADRAO, ...cfgLer('nfse')});
const nfseSt = {rascunho:['Rascunho', '#6b7280'], emitida:['Emitida', '#1b5e20'], cancelada:['Cancelada', '#6d6d6d'], erro:['Erro', '#b3261e']};
function nfseDados(o, extra = {}) {
 const c = nfseCfg(), serv = (o.itens ?? []).filter(i => i.tipo === 'servico'), bruto = serv.reduce((t, i) => t + Math.round(i.qtd * i.preco), 0), t = osTotais(o);
 const desc = t.servicos + t.pecas > 0 ? Math.round((o.desconto ?? 0) * t.servicos / (t.servicos + t.pecas)) : 0, valor = Math.max(0, bruto - desc);
 return {valor, discriminacao:serv.map(i => `${i.descricao} (${i.qtd}x ${brl(i.preco)})`).join('; ') || ('Serviços da OS ' + osNum(o)), tomador:o.cliente, tomadorDoc:o.doc ?? '', tomadorFone:o.fone ?? '', aliquota:c.aliquota, ...extra};
}
function iniNfse(r) {
 const l = cfgLer('loja'), c = nfseCfg(), iss = Math.round(r.valor * (Number(r.aliquota) || 0) / 100), dt = hoje(), doc = soDigitos(r.tomadorDoc);
 const t = (r.tomadorId ? tabela('pessoas').porId(r.tomadorId) : null) ?? {};
 return ['[IdentificacaoRps]', `Numero=${r.numeroRps}`, `Serie=${c.serieRps}`, 'Tipo=1', `DataEmissao=${dt}`, 'Status=1', '', '[Prestador]', `CNPJ=${soDigitos(l.cnpj)}`, `InscricaoMunicipal=${l.im ?? ''}`, `CodigoMunicipio=${l.codMunicipio ?? ''}`, '',
  '[Tomador]', `CNPJCPF=${doc}`, `RazaoSocial=${r.tomador}`, `Endereco=${t.endereco ?? ''}`, `Numero=${t.numero ?? ''}`, `Bairro=${t.bairro ?? ''}`, `UF=${t.uf ?? l.uf ?? ''}`, `Telefone=${soDigitos(r.tomadorFone)}`, `Email=${t.email ?? ''}`, '',
  '[Servico]', `ItemListaServico=${c.itemLista}`, `CodigoCnae=${c.cnae}`, `CodigoTributacaoMunicipio=${c.codTribMunicipio}`, `Discriminacao=${r.discriminacao}`, `CodigoMunicipio=${l.codMunicipio ?? ''}`, `ExigibilidadeISS=${c.exigibilidade}`,
  `ValorServicos=${(r.valor / 100).toFixed(2)}`, `Aliquota=${(Number(r.aliquota) / 100).toFixed(4)}`, `ValorIss=${(iss / 100).toFixed(2)}`, `IssRetido=2`, `OptanteSimplesNacional=${c.optanteSimples ? 1 : 2}`, 'IncentivoFiscal=2'].join('\n');
}
// DANFSe (emitida, com QR Code de consulta) ou espelho para conferência (rascunho), no modelo escolhido em Modelos de documentos.
function espelhoNfse(r) { return danfseHtml(r, {loja:DOC.loja(), cfg:nfseCfg()}); }
const verNfse = r => abrirDocumento('nfse', r, {loja:DOC.loja(), cfg:nfseCfg()});
function textoEspelho(r) { const l = cfgLer('loja'); return [`NFS-e · valor ${brl(r.valor)} · ISS ${r.aliquota}%`, `Prestador: ${l.razao || l.fantasia} CNPJ ${l.cnpj} IM ${l.im || '-'}`, `Tomador: ${r.tomador} ${r.tomadorDoc || ''}`, `Discriminação: ${r.discriminacao}`].join('\n'); }
function emitirNfseDaOS(osId) {
 const o = tabOS().porId(osId); if (!o) return;
 const ja = tabNfse().todos().find(n => n.osId === o.id && n.status !== 'cancelada' && n.status !== 'erro');
 if (ja) { aviso(`Esta OS já tem NFS-e (${nfseSt[ja.status][0]}${ja.numeroNota ? ' nº ' + ja.numeroNota : ''}). Veja em Ordem de serviço › NFS-e.`, true); location.hash = '#os/nfse'; return; }
 const d = nfseDados(o); if (!(d.valor > 0)) throw new ErroOperacao('A OS não tem serviço com valor para a NFS-e.', 'NFS-e é só dos serviços; peças vão em nota de produto (NF-e/NFC-e).');
 const c = nfseCfg(), pend = [!cfgLer('loja').im && 'Inscrição municipal da loja (Configurações › Loja)', !c.itemLista && 'Item da lista de serviços (Ordem de serviço › NFS-e › Configurar)'].filter(Boolean);
 abrirForm({titulo:`NFS-e da OS ${osNum(o)}`, aviso:(pend.length ? 'Faltam dados fiscais: ' + pend.join(' e ') + '. ' : '') + (c.modo === 'acbr' ? 'Envio pela ponte (ACBr).' : 'Modo portal: você emite no Emissor Nacional/prefeitura e registra o número aqui.'), ok:c.modo === 'acbr' ? 'Enviar NFS-e' : 'Gerar espelho',
  campos:[{n:'tomador', r:'Tomador', t:'texto', padrao:d.tomador}, {n:'tomadorDoc', r:'CPF/CNPJ do tomador', t:'texto', padrao:d.tomadorDoc, obrig:false}, {n:'discriminacao', r:'Discriminação do serviço', t:'area', padrao:d.discriminacao}, {n:'valor', r:'Valor do serviço', t:'din', padrao:reais(d.valor).replace('.', ',')}, {n:'aliquota', r:'Alíquota do ISS (%)', t:'num', padrao:d.aliquota}],
  async salvar(v) {
   const reg = tabNfse().salvar({osId:o.id, vendaId:o.vendaId ?? '', numeroRps:tabNfse().todos().reduce((m, n) => Math.max(m, Number(n.numeroRps) || 0), 0) + 1, status:'rascunho', modo:c.modo, tomador:v.tomador, tomadorDoc:v.tomadorDoc, tomadorId:o.clienteId ?? '', tomadorFone:o.fone ?? '', discriminacao:v.discriminacao, valor:v.valor, aliquota:v.aliquota, emDia:hoje(), osNumero:osNum(o)});
   if (c.modo === 'acbr') await enviarNfseAcbr(reg); else verNfse(reg);
  }, depois() { telaNfse(); location.hash = '#os/nfse'; }});
}
async function enviarNfseAcbr(reg) {
 try {
  const j = await chamarPonte({acao:'nfseEmitir', ini:iniNfse(reg), lote:reg.numeroRps}), txt = j.resposta ?? '', g = k => (txt.match(new RegExp('^\\s*' + k + '\\s*=(.*)$', 'mi')) ?? [, ''])[1].trim();
  if (!j.ok || /^ERRO/i.test(txt) || /\[Erro\d*\]/i.test(txt)) { tabNfse().salvar({id:reg.id, status:'erro', motivo:txt.slice(0, 500)}); throw new ErroOperacao('A prefeitura recusou ou o envio falhou: ' + (txt.match(/Descricao=(.*)/i)?.[1] ?? txt.slice(0, 200)), 'Corrija o dado indicado e tente de novo. Se o erro for de layout, copie o erro e envie ao suporte.'); }
  tabNfse().salvar({id:reg.id, status:'emitida', numeroNota:g('NumeroNFSe'), codigoVerificacao:g('CodigoVerificacao'), link:g('Link'), resposta:txt.slice(0, 1500)}); aviso('NFS-e emitida' + (g('NumeroNFSe') ? ' nº ' + g('NumeroNFSe') : '') + '.');
 } catch (e) { if (e instanceof ErroOperacao) throw e; tabNfse().salvar({id:reg.id, status:'erro', motivo:e.message}); throw new ErroOperacao(e.message); }
}
// Duplicar: cria um rascunho novo com tomador, discriminação, valor e alíquota da NFS-e escolhida,
// sem o vínculo com a OS original — é uma nota nova, pronta para conferir e enviar.
function duplicarNfse(r) {
 const novo = tabNfse().salvar({osId:'', vendaId:'', numeroRps:tabNfse().todos().reduce((m, n) => Math.max(m, Number(n.numeroRps) || 0), 0) + 1, status:'rascunho', modo:r.modo, tomador:r.tomador, tomadorDoc:r.tomadorDoc, tomadorId:r.tomadorId ?? '', tomadorFone:r.tomadorFone ?? '', discriminacao:r.discriminacao, valor:r.valor, aliquota:r.aliquota, emDia:hoje(), osNumero:''});
 aviso(`NFS-e duplicada como RPS ${novo.numeroRps} (rascunho). Confira os dados e envie quando estiver pronta.`);
 telaNfse();
}
function registrarNfseManual(id) {
 const r = tabNfse().porId(id);
 abrirForm({titulo:'Registrar NFS-e emitida no portal', aviso:'Depois de emitir no Emissor Nacional (nfse.gov.br) ou no portal da prefeitura, informe os dados da nota.', ok:'Registrar',
  campos:[{n:'numeroNota', r:'Número da NFS-e', t:'texto', padrao:r.numeroNota ?? ''}, {n:'codigoVerificacao', r:'Código de verificação / chave de acesso', t:'texto', padrao:r.codigoVerificacao ?? '', obrig:false}, {n:'link', r:'Link da nota (opcional)', t:'texto', padrao:r.link ?? '', obrig:false}],
  salvar(v) { tabNfse().salvar({id, status:'emitida', ...v}); }, depois() { telaNfse(); }});
}
async function cancelarNfse(id) {
 const r = tabNfse().porId(id); const ok = await confirmar(`Cancelar a NFS-e ${r.numeroNota || '(rascunho)'}? ${r.modo === 'portal' && r.status === 'emitida' ? 'Faça antes o cancelamento no portal; aqui só registra.' : ''}`, {titulo:'Cancelar NFS-e', ok:'Cancelar', perigo:true}); if (!ok) return;
 try { if (r.modo === 'acbr' && r.status === 'emitida') { const j = await chamarPonte({acao:'nfseCancelar', numero:r.numeroNota, motivo:'Cancelamento solicitado pelo prestador', verificacao:r.codigoVerificacao, serie:nfseCfg().serieRps, lote:r.numeroRps}); if (!j.ok) throw new ErroOperacao('O cancelamento foi recusado: ' + (j.resposta ?? '').slice(0, 200)); }
  tabNfse().salvar({id, status:'cancelada', canceladaEm:new Date().toISOString()}); aviso('NFS-e cancelada.'); telaNfse(); } catch (e) { tratarErro('nfse', e); }
}
function telaNfse() {
 const l = tabNfse().todos().sort((a, b) => (b.numeroRps || 0) - (a.numeroRps || 0));
 tela.innerHTML = cabecalho(ic.notas, [['Ordem de serviço', '#os'], ['NFS-e']]) + `<div class="acoes" style="margin-bottom:10px"><a class="botao" href="#os/nfse-config">Configurar NFS-e</a></div><p class="muted">NFS-e é a nota dos <b>serviços</b>. Peças vendidas saem em nota de produto. Município e Simples Nacional definem se a emissão é pelo Emissor Nacional ou pelo portal da prefeitura.</p>
 <div class="tabela-area"><table><thead><tr><th>RPS</th><th>OS</th><th>Tomador</th><th class="num">Valor</th><th>Situação</th><th>Nota</th><th></th></tr></thead><tbody>${l.map(r => `<tr><td>${esc(r.numeroRps)}</td><td>${esc(r.osNumero || '')}</td><td>${esc(r.tomador)}</td><td class="num">${brl(r.valor)}</td><td><span style="background:${nfseSt[r.status][1]};color:#fff;border-radius:99px;padding:2px 10px">${nfseSt[r.status][0]}</span></td><td>${esc(r.numeroNota || '')}</td>
  <td class="acoes"><button class="botao" data-a="esp" data-i="${esc(r.id)}">${r.status === 'emitida' ? 'Ver NFS-e' : 'Espelho'}</button><button class="botao" data-a="dup" data-i="${esc(r.id)}">Duplicar</button>${r.status === 'rascunho' && r.modo === 'portal' ? `<button class="botao" data-a="reg" data-i="${esc(r.id)}">Registrar nota emitida</button>` : ''}${r.status === 'rascunho' && r.modo === 'acbr' || r.status === 'erro' ? `<button class="botao" data-a="env" data-i="${esc(r.id)}">Enviar</button>` : ''}${r.status !== 'cancelada' ? `<button class="botao" data-a="can" data-i="${esc(r.id)}">Cancelar</button>` : ''}${r.status === 'erro' ? `<button class="botao" data-a="cp" data-i="${esc(r.id)}">Copiar erro</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="7" class="vazio">Nenhuma NFS-e ainda. Abra uma OS entregue e use o botão NFS-e.</td></tr>'}</tbody></table></div>`;
 tela.onclick = async e => { const b = e.target.closest('[data-a]'); if (!b || !tela.contains(b)) return; const r = tabNfse().porId(b.dataset.i);
  try { if (b.dataset.a === 'esp') verNfse(r); else if (b.dataset.a === 'dup') duplicarNfse(r); else if (b.dataset.a === 'reg') registrarNfseManual(r.id); else if (b.dataset.a === 'can') await cancelarNfse(r.id);
   else if (b.dataset.a === 'env') { await enviarNfseAcbr(r); telaNfse(); } else if (b.dataset.a === 'cp') copiarTexto(`${dadosSistema()}\n\nErro NFS-e RPS ${r.numeroRps}:\n${r.motivo}\n\nDados:\n${textoEspelho(r)}`, 'Erro copiado.'); } catch (x) { tratarErro('nfse', x); if (!(x instanceof ErroOperacao)) telaNfse(); } };
}
function telaNfseConfig() {
 const c = nfseCfg(), l = cfgLer('loja');
 tela.innerHTML = cabecalho(ic.config, [['Ordem de serviço', '#os'], ['NFS-e', '#os/nfse'], ['Configurar']]) + `<p class="muted">Dados que a prefeitura pede. Inscrição municipal e código IBGE do município ficam em Configurações › Loja (hoje: IM ${esc(l.im || 'não informada')} · IBGE ${esc(l.codMunicipio || 'não informado')}).</p>
 <form id="fNf" class="campos" novalidate><label>Modo de emissão<select name="modo"><option value="portal" ${c.modo === 'portal' ? 'selected' : ''}>Portal / Emissor Nacional (espelho + registrar número)</option><option value="acbr" ${c.modo === 'acbr' ? 'selected' : ''}>ACBr (envio automático pela ponte)</option></select></label>
 <label>Item da lista de serviços (LC 116)<input name="itemLista" value="${esc(c.itemLista)}" placeholder="Ex.: 14.01"></label><label>CNAE do serviço<input name="cnae" value="${esc(c.cnae)}"></label><label>Código de tributação do município<input name="codTribMunicipio" value="${esc(c.codTribMunicipio)}"></label>
 <label>Alíquota do ISS (%)<input name="aliquota" value="${esc(c.aliquota)}"></label><label>Exigibilidade do ISS<select name="exigibilidade"><option value="1" ${c.exigibilidade === '1' ? 'selected' : ''}>1 · Exigível</option><option value="2" ${c.exigibilidade === '2' ? 'selected' : ''}>2 · Não incidência</option><option value="3" ${c.exigibilidade === '3' ? 'selected' : ''}>3 · Isenção</option></select></label>
 <label class="chave"><input type="checkbox" name="optanteSimples" ${c.optanteSimples ? 'checked' : ''}> Optante pelo Simples Nacional</label><label>Série do RPS<input name="serieRps" value="${esc(c.serieRps)}"></label><div class="acoes"><button class="botao primario">Salvar</button></div></form>
 <p class="muted">Simples Nacional: a Resolução CGSN nº 189/2026 manda emitir pelo Emissor Nacional; confirme a data de início no seu município. O modo ACBr exige o ACBrMonitor com o provedor do município configurado e a homologação do layout.</p>`;
 el('fNf').onsubmit = e => { e.preventDefault(); const f = e.target.elements; armazem.gravar('2kstore.cfg.nfse', {modo:f.modo.value, itemLista:f.itemLista.value.trim(), cnae:f.cnae.value.trim(), codTribMunicipio:f.codTribMunicipio.value.trim(), aliquota:numero(f.aliquota.value) || 0, exigibilidade:f.exigibilidade.value, optanteSimples:f.optanteSimples.checked, serieRps:f.serieRps.value.trim() || '1'}); aviso('Configuração de NFS-e salva.'); };
}
rota('os/nfse', {nome:'NFS-e (nota de serviço)', icone:'notas', tipo:'custom', pai:'os', tela:telaNfse});
rota('os/nfse-config', {nome:'Configurar NFS-e', icone:'config', tipo:'custom', pai:'os', tela:telaNfseConfig});
if (typeof registrarModulo === 'function') registrarModulo('nfse', 'NFS-e', versao);
