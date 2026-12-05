'use strict';
// Backup em nuvem: 2 por dia no horário comercial (padrão 11:30 e 17:30), enviados ao servidor KPixel da K'INFOR com o token do cliente.
// Na instalação de um cliente que já existe, lista os backups da nuvem e restaura o escolhido.
// Limite honesto: o backup só roda com o computador ligado, o sistema aberto e internet no horário. Se perder o horário, faz assim que abrir (até as 21h).
const bkCfg = () => ({horarios:['11:30', '17:30'], ...cfgLer('backup')});
const bkStatus = () => armazem.ler('2kstore.cfg.backupStatus', {feitos:{}});
function bkDecodificar(c) { const t = String(c).trim().replace(/^KPBK1\./, '').replace(/-/g, '+').replace(/_/g, '/'); return JSON.parse(decodeURIComponent(escape(atob(t + '='.repeat((4 - t.length % 4) % 4))))); }
function bkAcesso() {
 const c = bkCfg().codigo; if (!c) throw new ErroOperacao('O backup na nuvem ainda não está configurado.', 'Cole o código de backup que a K’INFOR enviou em Configurações › Backup na nuvem.');
 let j; try { j = bkDecodificar(c); } catch { throw new ErroOperacao('O código de backup está incompleto ou errado.', 'Peça à K’INFOR para gerar um novo código no KPixel (“Gerar acesso à nuvem de backup”) e cole inteiro, começando com KPBK1.'); }
 if (!j?.u || !j?.c || !j?.t) throw new ErroOperacao('O código de backup não tem todos os dados.', 'Gere um novo no KPixel.'); return j;
}
async function bkChamar(metodo, caminho, corpo, tempoMs = 25000) {
 const a = bkAcesso(), ctl = new AbortController(), t = setTimeout(() => ctl.abort(), tempoMs);
 try {
  const r = await fetch(a.u + '/nuvem/' + a.c + caminho, {method:metodo, headers:{Authorization:'Bearer ' + a.t, ...(corpo ? {'Content-Type':'application/json'} : {})}, body:corpo, signal:ctl.signal});
  const txt = await r.text(); let j = null; try { j = JSON.parse(txt); } catch {}
  if (r.status === 401) throw new ErroOperacao('A nuvem recusou o acesso (token inválido).', 'Peça um novo código de backup à K’INFOR e cole em Configurações › Backup na nuvem.');
  if (!r.ok) throw new ErroOperacao('A nuvem respondeu com erro: ' + (j?.erro ?? r.status) + '.', 'Tente de novo em alguns minutos. Se continuar, chame o suporte e copie o erro pelo botão do aviso.');
  return j;
 } catch (e) { if (e instanceof ErroOperacao) throw e; throw new ErroOperacao('Não consegui falar com a nuvem de backup.', 'Confira a internet deste computador. Se estiver normal, o servidor da K’INFOR pode estar fora do ar: chame o suporte (85) 98765-3651.'); }
 finally { clearTimeout(t); }
}
const bkNome = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}.json`; };
let bkRodando = false;
async function fazerBackupNuvem(motivo = 'automático') {
 if (bkRodando) return; bkRodando = true;
 try {
  const b = gerarBackup(); b.motivo = motivo; const nome = bkNome(); await bkChamar('PUT', '/' + nome, JSON.stringify(b), 60000);
  armazem.gravar('2kstore.cfg.backupStatus', {...bkStatus(), ultimoOk:new Date().toISOString(), ultimoArquivo:nome, ultimoErro:null}); return nome;
 } finally { bkRodando = false; }
}
function bkVerificarHorario() {
 try {
  const c = bkCfg(); if (!c.codigo || c.ativo === false) return;
  const agora = new Date(), hhmm = agora.toTimeString().slice(0, 5), dia = hoje(), st = bkStatus();
  if (hhmm >= '21:00') return;
  for (const h of c.horarios) {
   const chave = dia + ' ' + h; if (hhmm < h || st.feitos[chave]) continue;
   if (st.tentativa && Date.now() - st.tentativa < 10 * 60 * 1000) return;
   armazem.gravar('2kstore.cfg.backupStatus', {...bkStatus(), tentativa:Date.now()});
   fazerBackupNuvem('automático ' + h).then(nome => { const s = bkStatus(); s.feitos = Object.fromEntries(Object.entries({...s.feitos, [chave]:nome}).slice(-20)); armazem.gravar('2kstore.cfg.backupStatus', s); aviso('Backup na nuvem concluído (' + h + ').'); }).catch(e => { const s = bkStatus(); armazem.gravar('2kstore.cfg.backupStatus', {...s, ultimoErro:{em:new Date().toISOString(), texto:e.message}}); tratarErro('backup-nuvem', e); });
   return;
  }
 } catch (e) { tratarErro('backup-nuvem', e); }
}
function bkListaHtml(l) { return l.length ? `<div class="tabela-area"><table><thead><tr><th>Backup</th><th>Data e hora</th><th class="num">Tamanho</th><th></th></tr></thead><tbody>${l.map(x => `<tr><td>${esc(x.arquivo)}</td><td>${esc(dataHoraBr(x.em))}</td><td class="num">${Math.round(x.tamanho / 1024)} KB</td><td><button class="botao" data-bk="${esc(x.arquivo)}">Restaurar este</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="vazio">A nuvem ainda não tem backups deste cliente.</p>'; }
async function restaurarDaNuvem(arquivo) {
 const o = validarBackup(await bkChamar('GET', '/' + arquivo, null, 90000));
 if (!(await confirmar(`Restaurar o backup de ${dataHoraBr(o.geradoEm)}? Os dados deste computador serão substituídos. Um backup de segurança do estado atual será baixado antes.`, {titulo:'Restaurar da nuvem', ok:'Restaurar', perigo:true}))) return;
 try { baixarArquivo(JSON.stringify(gerarBackup()), `antes-de-restaurar-${hoje()}.json`, 'application/json'); } catch {}
 restaurarBackup(o); aviso('Backup restaurado. Recarregando…'); setTimeout(() => location.reload(), 900);
}
function telaBackupNuvem() {
 const c = bkCfg(), st = bkStatus(), ok = st.ultimoOk ? dataHoraBr(st.ultimoOk) : 'nunca';
 tela.innerHTML = cabecalho(ic.config, [['Configurações', '#configuracoes'], ['Backup na nuvem']]) + `<p class="muted">Dois backups por dia, no horário comercial, enviados para a nuvem da K’INFOR. O computador precisa estar ligado, com o sistema aberto e com internet nesses horários. Isso não substitui conferir de vez em quando e manter uma cópia sua (Configurações › Backup e restauração).</p>
 <div class="campos"><label class="larga">Código de backup (enviado pela K’INFOR)<textarea id="bkCod" rows="3" placeholder="KPBK1...">${esc(c.codigo ?? '')}</textarea></label><label>Horário da manhã<input id="bkH1" type="time" value="${esc(c.horarios[0])}"></label><label>Horário da tarde<input id="bkH2" type="time" value="${esc(c.horarios[1])}"></label><label class="chave"><input type="checkbox" id="bkAtivo" ${c.ativo === false ? '' : 'checked'}> Backup automático ligado</label></div>
 <div class="acoes" style="margin:10px 0"><button class="botao primario" id="bkSalvar">Salvar</button><button class="botao" id="bkAgora">Fazer backup agora</button><button class="botao" id="bkListar">Ver backups da nuvem / restaurar</button></div>
 <p id="bkSt">Último backup com sucesso: <b>${esc(ok)}</b>${st.ultimoErro ? `<br><span style="color:#b3261e">Última falha: ${esc(dataHoraBr(st.ultimoErro.em))} · ${esc(st.ultimoErro.texto)}</span>` : ''}</p><div id="bkLista"></div>`;
 const guardar = () => { const cod = el('bkCod').value.trim(); if (cod) { try { armazem.gravar('2kstore.cfg.backup', {...c, codigo:cod, ativo:el('bkAtivo').checked, horarios:[el('bkH1').value || '11:30', el('bkH2').value || '17:30']}); bkAcesso(); } catch (e) { if (e instanceof ErroOperacao) { aviso(textoOperacao(e), true); return false; } throw e; } } else armazem.gravar('2kstore.cfg.backup', {...c, codigo:'', ativo:el('bkAtivo').checked, horarios:[el('bkH1').value || '11:30', el('bkH2').value || '17:30']}); return true; };
 el('bkSalvar').onclick = () => { if (guardar()) aviso('Configuração do backup salva.'); };
 el('bkAgora').onclick = () => seguro('backup-nuvem', async () => { if (!guardar()) return; el('bkAgora').disabled = true; try { const n = await fazerBackupNuvem('manual'); aviso('Backup enviado para a nuvem: ' + n); telaBackupNuvem(); } catch (e) { tratarErro('backup-nuvem', e); } finally { const b = el('bkAgora'); if (b) b.disabled = false; } });
 el('bkListar').onclick = () => seguro('backup-nuvem', async () => { if (!guardar()) return; try { const r = await bkChamar('GET', ''); el('bkLista').innerHTML = bkListaHtml(r.lista ?? []); } catch (e) { tratarErro('backup-nuvem', e); } });
 el('bkLista').onclick = e => { const b = e.target.closest('[data-bk]'); if (b) seguro('backup-nuvem', () => restaurarDaNuvem(b.dataset.bk)); };
 definirBusca('Procurando algo?', () => {});
}
rota('configuracoes/backup-nuvem', {nome:'Backup na nuvem', icone:'config', tipo:'custom', pai:'configuracoes', tela:telaBackupNuvem});
if (!rotas.configuracoes.itens.includes('configuracoes/backup-nuvem')) rotas.configuracoes.itens.push('configuracoes/backup-nuvem');
if (typeof registrarModulo === 'function') registrarModulo('backup', 'Backup na nuvem', versao);
setInterval(bkVerificarHorario, 60 * 1000); setTimeout(bkVerificarHorario, 20 * 1000);
// Instalação de cliente que já existe: base vazia e sem backup configurado → oferece restaurar da nuvem.
setTimeout(() => { try { if (bkCfg().codigo || tabela('produtos').todos().length || tabela('vendas').todos().length || sessionStorage.getItem('2kstore.bkPerguntado')) return; sessionStorage.setItem('2kstore.bkPerguntado', '1');
 aviso('Este computador está vazio. Se o cliente já usa o sistema, restaure o último backup da nuvem.', false, {rotulo:'Restaurar da nuvem', fazer:() => { location.hash = 'configuracoes/backup-nuvem'; }}); } catch {} }, 8000);
