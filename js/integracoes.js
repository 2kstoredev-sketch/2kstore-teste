'use strict';
// Integrações (WhatsApp, Telegram, e-mail, Gmail e IA), fila de envios e central de diagnóstico.
// Nesta versão os envios abrem o aplicativo do canal já com a mensagem pronta (e baixam o arquivo para anexar).
// Quando o serviço local/nuvem existir, basta informar o endereço dele aqui: o mesmo botão passa a enviar direto.
// Senhas, tokens e chaves de API NÃO são guardados nesta tela: ficarão somente no serviço.

const chaveIntegracoes = '2kstore.integracoes';
const integPadrao = {modo:'aplicativo', servicoUrl:'', whatsapp:{destino:''}, telegram:{destino:''}, email:{destino:'', assinatura:''}, gmail:{conta:''}, ia:{ativa:false, provedor:'claude', modelo:''}, suporte:{whatsapp:'', email:'', telegram:''}};
function lerIntegracoes() {
 let g = {}; try { g = JSON.parse(localStorage.getItem(chaveIntegracoes) || '{}'); } catch {}
 const r = {...integPadrao, ...g};
 for (const k of ['whatsapp', 'telegram', 'email', 'gmail', 'ia', 'suporte']) r[k] = {...integPadrao[k], ...(g[k] ?? {})};
 return r;
}
const gravarIntegracoes = c => { try { localStorage.setItem(chaveIntegracoes, JSON.stringify(c)); } catch (err) { logErros.gravar('integracoes', err.message, err.stack); } };
const tabEnvios = tabela('envios');
const canais = {email:'E-mail', gmail:'Gmail', whatsapp:'WhatsApp', telegram:'Telegram', sistema:'Compartilhar'};

// ---------- copiar ----------
async function copiarTexto(texto, aviso_ = 'Copiado.') {
 try { await navigator.clipboard.writeText(texto); }
 catch { const t = document.createElement('textarea'); t.value = texto; t.style.cssText = 'position:fixed;opacity:0'; document.body.append(t); t.select(); try { document.execCommand('copy'); } catch {} t.remove(); }
 aviso(aviso_);
}

// ---------- janela de envio ----------
document.body.insertAdjacentHTML('beforeend', `<dialog id="dlgEnvio" class="medio"><form id="formEnvio" novalidate autocomplete="off"><h2 id="envTitulo">Enviar</h2>
 <div class="campos"><label>Enviar por<select id="envCanal">${Object.entries(canais).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
 <label>Formato do arquivo<select id="envFormato"><option value="pdf">PDF</option><option value="xlsx">Excel (.xlsx)</option><option value="csv">CSV</option><option value="nenhum">Sem arquivo, só a mensagem</option></select></label>
 <label class="larga" id="envDestinoLabel">Para<input id="envDestino" maxlength="120"><small class="muted" id="envDica"></small></label>
 <label class="larga" id="envAssuntoLabel">Assunto<input id="envAssunto" maxlength="150"></label>
 <label class="larga">Mensagem<textarea id="envMensagem" rows="6" maxlength="4000"></textarea></label></div>
 <p class="info" id="envAviso"></p><p class="erro" id="envErro" role="alert"></p>
 <div class="rodape-dlg"><button type="button" id="envCancelar">Cancelar <kbd>Esc</kbd></button><button class="primario" type="submit">Enviar <kbd>F10</kbd></button></div></form></dialog>`);
let envioAtual = null;
const rotulosCanal = {
 email:['E-mail do destinatário', 'Deixe em branco para escolher no seu programa de e-mail.'],
 gmail:['E-mail do destinatário', 'Abre o Gmail no navegador, com a mensagem pronta.'],
 whatsapp:['WhatsApp (com DDD)', 'Deixe em branco para escolher o contato no WhatsApp.'],
 telegram:['Telegram (usuário ou grupo)', 'O Telegram abre para você escolher o chat.'],
 sistema:['', 'Abre a janela de compartilhar do Windows ou do celular.']
};
function ajustarEnvio() {
 const c = el('envCanal').value, i = lerIntegracoes(), tem = !!envioAtual.relatorio || !!envioAtual.arquivos?.length;
 el('envDestinoLabel').hidden = c === 'sistema'; el('envAssuntoLabel').hidden = !['email', 'gmail'].includes(c); el('envFormato').closest('label').hidden = !tem;
 el('envDestinoLabel').firstChild.textContent = rotulosCanal[c][0]; el('envDica').textContent = rotulosCanal[c][1];
 if (!el('envDestino').dataset.editado) el('envDestino').value = c === 'email' ? i.email.destino : c === 'gmail' ? i.gmail.conta ? '' : '' : c === 'whatsapp' ? i.whatsapp.destino : c === 'telegram' ? i.telegram.destino : '';
 el('envAviso').textContent = i.modo === 'servico' && i.servicoUrl ? 'Será enviado direto pelo serviço de integração.' : (tem && el('envFormato').value !== 'nenhum' ? (c === 'sistema' ? '' : 'O arquivo será baixado para você anexar na conversa que vai abrir.') : '');
}
function abrirEnvio(d) {
 envioAtual = d;
 el('envTitulo').textContent = 'Enviar: ' + d.titulo; el('envCanal').value = d.canal ?? 'whatsapp'; el('envAssunto').value = d.titulo + ' · ' + config.marca;
 const sig = lerIntegracoes().email.assinatura; el('envMensagem').value = d.mensagem + (sig ? '\n\n' + sig : '');
 el('envDestino').value = ''; delete el('envDestino').dataset.editado; el('envErro').textContent = '';
 el('envFormato').value = d.relatorio || d.arquivos?.length ? 'pdf' : 'nenhum';
 ajustarEnvio(); abrirDialogo(el('dlgEnvio')); el('envMensagem').focus();
}
el('envCanal').onchange = () => { delete el('envDestino').dataset.editado; ajustarEnvio(); };
el('envFormato').onchange = ajustarEnvio;
el('envDestino').oninput = () => { el('envDestino').dataset.editado = '1'; };
el('envCancelar').onclick = () => el('dlgEnvio').close();
el('dlgEnvio').onF10 = () => el('formEnvio').requestSubmit();
function montarLink(canal, destino, assunto, texto) {
 const t = encodeURIComponent(texto);
 if (canal === 'whatsapp') { let n = soDigitos(destino); if (n && n.length <= 11) n = '55' + n; return `https://wa.me/${n}?text=${t}`; }
 if (canal === 'telegram') return `https://t.me/share/url?url=${encodeURIComponent('https://' + config.site)}&text=${t}`;
 if (canal === 'gmail') return `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(destino)}&su=${encodeURIComponent(assunto)}&body=${t}`;
 return `mailto:${encodeURIComponent(destino)}?subject=${encodeURIComponent(assunto)}&body=${t}`;
}
async function enviarPeloServico(cfg, d, arquivo) {
 let anexo = null;
 if (arquivo) anexo = {nome:arquivo.nome, tipo:arquivo.blob.type, base64:btoa(String.fromCharCode(...new Uint8Array(await arquivo.blob.arrayBuffer())))};
 let r; try { r = await fetch(cfg.servicoUrl.replace(/\/$/, '') + '/envios', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({canal:d.canal, destino:d.destino, assunto:d.assunto, mensagem:d.mensagem, anexo})}); }
 catch { throw new Error('O serviço de integração não respondeu. Confira o endereço em Configurações > Integrações e se o serviço está ligado.'); }
 if (!r.ok) throw new Error(`O serviço recusou o envio (${r.status}). Veja o registro do serviço.`);
}
el('formEnvio').onsubmit = e => {
 e.preventDefault();
 seguro('envio', async () => {
  const erro = m => { el('envErro').textContent = m; orientar('envio', m, false); };
  const canal = el('envCanal').value, destino = el('envDestino').value.trim(), assunto = el('envAssunto').value.trim(), texto = el('envMensagem').value.trim(), fmt = el('envFormato').value, cfg = lerIntegracoes();
  if (!texto) return erro('Escreva a mensagem.');
  if (['email', 'gmail'].includes(canal) && destino && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(destino)) return erro('O e-mail do destinatário parece incompleto. Exemplo: nome@empresa.com.br');
  if (canal === 'whatsapp' && destino && !/^\d{10,13}$/.test(soDigitos(destino))) return erro('O WhatsApp precisa ter DDD e número (10 a 13 números).');
  if (canal === 'telegram' && destino && !/^(@?[A-Za-z0-9_]{5,32}|\+?\d{8,15})$/.test(destino)) return erro('Informe o usuário do Telegram (@nome, com 5 a 32 letras ou números) ou o telefone.');
  let arquivo = null;
  if (fmt !== 'nenhum' && envioAtual.relatorio) arquivo = {nome:nomeArquivo(envioAtual.relatorio, fmt), blob:gerarArquivo(envioAtual.relatorio, fmt)};
  else if (fmt !== 'nenhum' && envioAtual.arquivos?.length) arquivo = envioAtual.arquivos[0];
  const reg = {id:novoId(), em:new Date().toISOString(), canal, destino, assunto, origem:envioAtual.titulo, arquivo:arquivo?.nome ?? '', usuario:sessaoAtual()?.nome ?? '', estado:''};
  try {
   if (cfg.modo === 'servico' && cfg.servicoUrl) { await enviarPeloServico(cfg, {canal, destino, assunto, mensagem:texto}, arquivo); reg.estado = 'enviado pelo serviço'; aviso('Enviado.'); }
   else if (canal === 'sistema') {
    const f = arquivo ? new File([arquivo.blob], arquivo.nome, {type:arquivo.blob.type}) : null;
    if (!navigator.share) throw new Error('Este navegador não tem a janela de compartilhar. Use outro canal.');
    await navigator.share({title:envioAtual.titulo, text:texto, ...(f && navigator.canShare?.({files:[f]}) ? {files:[f]} : {})}); reg.estado = 'compartilhado';
   } else {
    if (arquivo) baixarBlob(arquivo.blob, arquivo.nome);
    const link = montarLink(canal, destino, assunto, texto + (arquivo ? `\n\n(Arquivo: ${arquivo.nome})` : ''));
    const w = window.open(link, '_blank', 'noopener'); if (!w && canal !== 'email') throw new Error('O navegador bloqueou a janela. Libere pop-ups para este sistema.');
    if (canal === 'email') location.href = link;
    reg.estado = 'aberto no aplicativo'; aviso(arquivo ? `Arquivo baixado (${arquivo.nome}). Anexe-o na conversa que abriu.` : 'Mensagem pronta no aplicativo.');
   }
  } catch (err) {
   if (err.name === 'AbortError') return;
   reg.estado = 'erro: ' + err.message; tabEnvios.salvar(reg); el('envErro').textContent = err.message; logErros.gravar('envio', err.message, err.stack); return;
  }
  tabEnvios.salvar(reg); el('dlgEnvio').close();
 });
};

// ---------- IA (preparada) ----------
const ia = {
 configurada() { const c = lerIntegracoes(); return c.ia.ativa && c.modo === 'servico' && !!c.servicoUrl; },
 async perguntar(texto) {
  if (!this.configurada()) throw new Error('A IA ainda não está conectada. Ative em Configurações > Integrações e informe o serviço. Enquanto isso, use "Copiar para a IA" e cole na conversa.');
  const c = lerIntegracoes(), r = await fetch(c.servicoUrl.replace(/\/$/, '') + '/ia', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({provedor:c.ia.provedor, modelo:c.ia.modelo, texto})});
  if (!r.ok) throw new Error('A IA não respondeu (' + r.status + ').');
  return (await r.json()).resposta ?? '';
 }
};

// ---------- diagnóstico ----------
function dadosSistema() {
 const u = sessaoAtual();
 return [`Sistema: 2kStore Retaguarda · versão ${versao}`, `Empresa: ${config.empresa} · ${config.unidade}`, `Usuário: ${u ? `${u.nome} (${u.perfil})` : '-'}`, `Tela: ${location.hash || '#inicio'}`, `Data: ${dataHoraBr(new Date().toISOString())}`, `Navegador: ${navigator.userAgent}`, `Janela: ${innerWidth}x${innerHeight}`, `Produtos: ${todosProdutos().length}`].join('\n');
}
const textoErro = e => `[${e.id ?? '-'}] ${dataHoraBr(e.em)} · tela ${e.tela ?? '-'} · usuário ${e.usuario || '-'} · origem ${e.origem}${e.modulo ? ' · módulo ' + e.modulo : ''}\n${e.mensagem}${e.detalhe ? '\n' + e.detalhe : ''}${e.acoes?.length ? '\nÚltimas ações: ' + e.acoes.join(' > ') : ''}`;
function agruparOrientacoes() {
 const m = new Map();
 for (const o of logOrientacoes.ler()) { const k = (o.tela || '') + '|' + o.texto; const g = m.get(k) ?? {tela:o.tela, texto:o.texto, n:0, ultimo:o.em, usuarios:new Set()}; g.n++; g.ultimo = o.em; if (o.usuario) g.usuarios.add(o.usuario); m.set(k, g); }
 return [...m.values()].sort((a, b) => b.n - a.n);
}
function textoDiagnosticoCompleto(descricao = '') {
 const er = logErros.ler().slice(-15).reverse(), or = agruparOrientacoes().slice(0, 15);
 return [descricao && 'Descrição do usuário:\n' + descricao, dadosSistema(), er.length ? 'ERROS DO SISTEMA\n' + er.map(textoErro).join('\n---\n') : 'Nenhum erro do sistema registrado.', or.length ? 'ONDE OS USUÁRIOS ERRARAM (mais frequentes)\n' + or.map(o => `${o.n}x · ${o.tela} · ${o.texto}`).join('\n') : ''].filter(Boolean).join('\n\n');
}
const pedidoParaIa = () => `Você é suporte técnico do sistema 2kStore (HTML/CSS/JS puro, sem build, abre por file://). Analise os erros abaixo, explique a causa provável e diga qual arquivo e qual trecho corrigir, com o código corrigido.\n\n${textoDiagnosticoCompleto()}`;

function diagnosticoHtml() {
 if (!pode('configuracoes')) return '';
 const er = [...logErros.ler()].reverse(), or = agruparOrientacoes();
 return `<h2 id="diagnostico">Diagnóstico</h2><p class="muted">Aqui ficam os erros do sistema e os enganos dos usuários, para copiar e enviar para análise e correção.</p>
 <div class="acoes" style="margin-bottom:14px"><button class="btn-barra" id="dgCopiar" type="button">${bi.exportar}<span>Copiar tudo</span></button><button class="btn-barra" id="dgIa" type="button">${bi.exportar}<span>Copiar para a IA</span></button><button class="btn-barra" id="dgEnviar" type="button">${bi.exportar}<span>Enviar ao suporte</span></button><button class="btn-barra" id="dgRelatorio" type="button">${bi.listagem ?? ''}<span>Relatório</span></button><button class="btn-barra" id="dgLimpar" type="button">${bi.excluir}<span>Limpar registros</span></button></div>
 <h3>Erros do sistema (${er.length})</h3>${er.length ? `<div class="tabela-area"><table><thead><tr><th>Código</th><th>Quando</th><th>Tela</th><th>Usuário</th><th>Mensagem</th><th></th></tr></thead><tbody>${er.map(e => `<tr><td>${esc(e.id ?? '-')}</td><td>${esc(dataHoraBr(e.em))}</td><td>${esc(e.tela ?? '')}</td><td>${esc(e.usuario ?? '')}</td><td style="white-space:normal">${esc(e.mensagem)}</td><td class="acoes"><button type="button" class="btn-barra" data-copiar-erro="${esc(e.id ?? '')}|${esc(e.em)}">Copiar</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="vazio">Nenhum erro registrado. Que bom!</p>'}
 <h3>Onde os usuários erraram (${or.length})</h3><p class="muted">Mensagens de orientação que o sistema mostrou. Se uma se repete muito, a tela provavelmente precisa ficar mais clara.</p>
 ${or.length ? `<div class="tabela-area"><table><thead><tr><th class="num">Vezes</th><th>Tela</th><th>Orientação mostrada</th><th>Último</th></tr></thead><tbody>${or.slice(0, 50).map(o => `<tr><td class="num">${o.n}</td><td>${esc(o.tela)}</td><td style="white-space:normal">${esc(o.texto)}</td><td>${esc(dataHoraBr(o.ultimo))}</td></tr>`).join('')}</tbody></table></div>` : '<p class="vazio">Nenhuma orientação registrada.</p>'}`;
}
function relatorioDiagnostico() {
 const er = [...logErros.ler()].reverse(), or = agruparOrientacoes();
 return {titulo:'Diagnóstico do sistema', arquivo:'diagnostico', subtitulo:`${er.length} erro(s) e ${or.length} orientação(ões)`, filtros:[['Versão', versao], ['Usuário', sessaoAtual()?.nome ?? '']],
  colunas:[{t:'Tipo'}, {t:'Código/Vezes'}, {t:'Quando'}, {t:'Tela'}, {t:'Mensagem'}], linhas:[...er.map(e => ['Erro', e.id ?? '', dataHoraBr(e.em), e.tela ?? '', e.mensagem]), ...or.map(o => ['Orientação', o.n + 'x', dataHoraBr(o.ultimo), o.tela ?? '', o.texto])]};
}
function ligarDiagnostico() {
 if (!pode('configuracoes') || !el('dgCopiar')) return;
 el('dgCopiar').onclick = () => copiarTexto(textoDiagnosticoCompleto(), 'Diagnóstico copiado. Cole na conversa com a Claude.');
 el('dgIa').onclick = () => copiarTexto(pedidoParaIa(), 'Pedido pronto para a IA copiado.');
 el('dgEnviar').onclick = () => abrirEnvio({canal:'whatsapp', titulo:'Diagnóstico 2kStore', mensagem:textoDiagnosticoCompleto().slice(0, 3500)});
 el('dgRelatorio').onclick = () => abrirRelatorio(relatorioDiagnostico());
 el('dgLimpar').onclick = async () => { if (await confirmar('Apagar todos os erros e orientações registrados?', {titulo:'Limpar registros', ok:'Apagar', perigo:true})) { logErros.limpar(); logOrientacoes.limpar(); telaConfiguracoes(); } };
 for (const b of tela.querySelectorAll('[data-copiar-erro]')) b.onclick = () => { const [id, em] = b.dataset.copiarErro.split('|'); const e = logErros.ler().find(x => (x.id ?? '') === id && x.em === em); if (e) copiarTexto(dadosSistema() + '\n\n' + textoErro(e), 'Erro copiado.'); };
}

// ---------- tela de integrações ----------
function integracoesHtml() {
 if (!pode('configuracoes')) return '';
 const c = lerIntegracoes(), envios = [...tabEnvios.todos()].sort((a, b) => b.em.localeCompare(a.em)).slice(0, 15);
 return `<h2>Integrações</h2><p class="muted">Deixe os canais prontos. Hoje o sistema abre o aplicativo já com a mensagem pronta. Quando o serviço de integração estiver no ar, ele envia sozinho, sem mudar nada nas telas.</p>
 <form id="formInteg" class="campos integ" novalidate autocomplete="off">
  <label>WhatsApp padrão (com DDD)<input id="iWhats" value="${esc(c.whatsapp.destino)}" maxlength="20" inputmode="tel"></label>
  <label>Telegram padrão (@usuário ou grupo)<input id="iTele" value="${esc(c.telegram.destino)}" maxlength="40"></label>
  <label>E-mail padrão do destinatário<input id="iMail" value="${esc(c.email.destino)}" maxlength="120" inputmode="email"></label>
  <label>Conta Gmail da empresa<input id="iGmail" value="${esc(c.gmail.conta)}" maxlength="120" inputmode="email"></label>
  <label class="larga">Assinatura dos e-mails<input id="iAssin" value="${esc(c.email.assinatura)}" maxlength="200" placeholder="${esc(config.marca)} · ${esc(config.telefones)}"></label>
  <label>Suporte K’INFOR: WhatsApp<input id="iSupZap" value="${esc(c.suporte.whatsapp || config.whatsapp)}" maxlength="20" inputmode="tel"></label>
  <label>Suporte K’INFOR: e-mail<input id="iSupMail" value="${esc(c.suporte.email)}" maxlength="120" inputmode="email"></label>
  <label class="larga">Endereço do serviço de integração (futuro)<input id="iServico" value="${esc(c.servicoUrl)}" maxlength="200" placeholder="http://localhost:8080"></label>
  <label class="chave"><input type="checkbox" id="iModoServ" ${c.modo === 'servico' ? 'checked' : ''}><span class="trilho"></span><span>Enviar pelo serviço (quando estiver no ar)</span></label>
  <label class="chave"><input type="checkbox" id="iIaAtiva" ${c.ia.ativa ? 'checked' : ''}><span class="trilho"></span><span>Assistente de IA</span></label>
  <label>Provedor de IA<select id="iIaProv">${[['claude', 'Claude (Anthropic)'], ['openai', 'OpenAI'], ['gemini', 'Google Gemini'], ['outro', 'Outro']].map(([v, r]) => `<option value="${v}" ${c.ia.provedor === v ? 'selected' : ''}>${r}</option>`).join('')}</select></label>
  <label>Modelo de IA<input id="iIaModelo" value="${esc(c.ia.modelo)}" maxlength="60"></label>
  <p class="erro larga" id="iErro" role="alert"></p>
  <div class="acoes larga"><button class="btn-barra primario" type="submit">${bi.salvar}<span>Salvar integrações</span></button><button class="btn-barra" type="button" id="iTestar">Enviar mensagem de teste</button></div>
 </form>
 <h3>Últimos envios</h3>${envios.length ? `<div class="tabela-area"><table><thead><tr><th>Quando</th><th>Canal</th><th>Para</th><th>Assunto</th><th>Arquivo</th><th>Situação</th></tr></thead><tbody>${envios.map(e => `<tr><td>${esc(dataHoraBr(e.em))}</td><td>${esc(canais[e.canal] ?? e.canal)}</td><td>${esc(e.destino)}</td><td>${esc(e.origem)}</td><td>${esc(e.arquivo)}</td><td style="white-space:normal">${esc(e.estado)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="vazio">Nenhum envio ainda.</p>'}`;
}
function ligarIntegracoes() {
 if (!pode('configuracoes') || !el('formInteg')) return;
 el('formInteg').onsubmit = e => {
  e.preventDefault();
  const erro = m => { el('iErro').textContent = m; orientar('integracoes', m, false); };
  const mail = x => !x || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(x), fone = x => !x || /^\d{10,13}$/.test(soDigitos(x));
  const w = el('iWhats').value.trim(), m1 = el('iMail').value.trim(), g = el('iGmail').value.trim(), sz = el('iSupZap').value.trim(), sm = el('iSupMail').value.trim(), url = el('iServico').value.trim();
  if (!fone(w)) return erro('O WhatsApp padrão precisa ter DDD e número (10 a 13 números).');
  if (!mail(m1) || !mail(g) || !mail(sm)) return erro('Um dos e-mails parece incompleto. Exemplo: nome@empresa.com.br');
  if (!fone(sz)) return erro('O WhatsApp do suporte precisa ter DDD e número.');
  if (url && !/^https?:\/\/[^\s]+$/.test(url)) return erro('O endereço do serviço deve começar com http:// ou https://');
  if (el('iModoServ').checked && !url) return erro('Para enviar pelo serviço, informe o endereço dele.');
  el('iErro').textContent = '';
  gravarIntegracoes({modo:el('iModoServ').checked ? 'servico' : 'aplicativo', servicoUrl:url, whatsapp:{destino:w}, telegram:{destino:el('iTele').value.trim()}, email:{destino:m1, assinatura:el('iAssin').value.trim()}, gmail:{conta:g}, ia:{ativa:el('iIaAtiva').checked, provedor:el('iIaProv').value, modelo:el('iIaModelo').value.trim()}, suporte:{whatsapp:sz, email:sm, telegram:''}});
  aviso('Integrações salvas.');
 };
 el('iTestar').onclick = () => abrirEnvio({canal:'whatsapp', titulo:'Teste de envio', mensagem:`Teste de envio do 2kStore versão ${versao}. Se você recebeu esta mensagem, o canal está funcionando.`});
}

// ---------- relatar problema (botão no rodapé) ----------
document.body.insertAdjacentHTML('beforeend', `<dialog id="dlgProblema" class="medio"><form id="formProblema" novalidate><h2>Relatar um problema</h2>
 <p class="muted">Conte o que você estava fazendo e o que aconteceu. O sistema junta sozinho a versão, a tela, os últimos passos e os erros registrados.</p>
 <label>O que aconteceu?<textarea id="pbTexto" rows="5" maxlength="1500"></textarea><small class="erro" id="pbErro"></small></label>
 <div class="rodape-dlg"><button type="button" id="pbCancelar">Fechar <kbd>Esc</kbd></button><button type="button" id="pbCopiar">Copiar relatório</button><button class="primario" type="submit">Enviar ao suporte <kbd>F10</kbd></button></div></form></dialog>`);
function abrirProblema() { el('pbTexto').value = ''; el('pbErro').textContent = ''; abrirDialogo(el('dlgProblema')); el('pbTexto').focus(); }
const textoProblema = () => textoDiagnosticoCompleto(el('pbTexto').value.trim()) + '\n\nÚltimas ações: ' + trilhaAcoes.slice(-10).join(' > ');
el('pbCancelar').onclick = () => el('dlgProblema').close();
el('dlgProblema').onF10 = () => el('formProblema').requestSubmit();
const validarProblema = () => { if (el('pbTexto').value.trim().length < 5) { el('pbErro').textContent = 'Conte em poucas palavras o que aconteceu.'; orientar('problema', el('pbErro').textContent, false); el('pbTexto').focus(); return false; } el('pbErro').textContent = ''; return true; };
el('pbCopiar').onclick = () => { if (validarProblema()) copiarTexto(textoProblema(), 'Relatório copiado. Cole na conversa com o suporte.'); };
el('formProblema').onsubmit = e => { e.preventDefault(); if (!validarProblema()) return; const c = lerIntegracoes(); const t = textoProblema().slice(0, 3500); el('dlgProblema').close(); abrirEnvio({canal:'whatsapp', titulo:'Problema no 2kStore', mensagem:t}); setTimeout(() => { el('envDestino').value = c.suporte.whatsapp || config.whatsapp; el('envDestino').dataset.editado = '1'; }, 0); };
