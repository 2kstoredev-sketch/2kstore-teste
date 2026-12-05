'use strict';
// Painel de chamadas (clínicas, pediatria, balcão...): console da retaguarda/PDV, emissão de senha com ticket, configuração e mídia da TV.
// Tudo passa pelo 2K Service: ele guarda as senhas, aplica a prioridade e serve a TV (/painel) e o controle por celular/web (/c).
const chamadaUrl = (caminho = '') => svcCfg().url.replace(/\/+$/, '') + caminho;
const chamar2 = (acao, corpo = {}) => svcChamar('/chamada/' + acao, {corpo:{operador:nomeUsuario(), ...corpo}});
const painelPublico = async () => (await (await fetch(chamadaUrl('/painel/api'), {cache:'no-store'})).json());
function ticketSenha(s, destinoTxt = '') {
 const marca = (typeof loja !== 'undefined' && loja && loja.nome) ? loja.nome : "K'INFOR";
 imprimirHtml(`<div style="width:72mm;text-align:center;font-family:Arial,sans-serif"><div style="font-size:14px;font-weight:700">${esc(marca)}</div><div style="font-size:13px;margin-top:4px">${s.prioridade ? '★ ATENDIMENTO PRIORITÁRIO ★' : 'SENHA DE ATENDIMENTO'}</div><div style="font-size:78px;font-weight:900;line-height:1.1;margin:6px 0">${esc(s.senha)}</div>${s.nome ? `<div style="font-size:18px;font-weight:700">${esc(s.nome)}</div>` : ''}<div style="font-size:12px;margin-top:6px">${new Date(s.emissaoEm).toLocaleString('pt-BR')}</div>${destinoTxt ? `<div style="font-size:12px">${esc(destinoTxt)}</div>` : ''}<div style="font-size:11px;margin-top:8px">Aguarde ser chamado(a) no painel.</div></div>`, 'Senha ' + s.senha, '', '@page{margin:2mm}');
}
async function emitirSenhaPainel(serie, nome, imprimir = true) {
 const r = await chamar2('emitir', {serie, nome});
 if (!r.ok) throw new Error(r.erro || 'Não foi possível emitir a senha.');
 if (imprimir) ticketSenha(r.senha);
 return r.senha;
}
// ---------- tela da retaguarda ----------
async function telaChamadas() {
 tela.innerHTML = cabecalho(ic.notas || '', [['Atendimento'], ['Painel de chamadas']]) + '<div class="aviso">Carregando…</div>';
 if (!svcLigado()) { tela.innerHTML = cabecalho(ic.notas || '', [['Atendimento'], ['Painel de chamadas']]) + '<div class="aviso">O painel de chamadas usa o 2K Service. Informe o endereço e o token em Configurações > Serviço 2K.</div>'; return; }
 let est, pub;
 try { est = await chamar2('estado'); pub = await painelPublico(); } catch (e) { tela.innerHTML += `<div class="aviso erro">${esc(e.message)}</div>`; return; }
 const url = svcCfg().url.replace(/\/+$/, ''), cfgP = est.config;
 const fila = est.espera.map(c => `<tr><td><b>${esc(c.senha)}</b>${c.prioridade ? ' ★' : ''}</td><td>${esc(c.nome) || '—'}</td><td>${esc(c.serie)}</td><td>${new Date(c.emissaoEm).toLocaleTimeString('pt-BR', {hour:'2-digit', minute:'2-digit'})}</td><td><button class="btn" data-a="chamar" data-i="${esc(c.id)}">Chamar</button> <button class="btn" data-a="ausente" data-i="${esc(c.id)}">Ausente</button></td></tr>`).join('');
 const rec = est.recentes.map(c => `<tr><td><b>${esc(c.senha)}</b></td><td>${esc(c.nome) || '—'}</td><td>${esc(c.destino)}</td><td>${esc(c.status)}</td><td>${c.nChamadas}×</td><td><button class="btn" data-a="chamar" data-i="${esc(c.id)}">Chamar de novo</button> ${c.status !== 'atendido' ? `<button class="btn" data-a="atendido" data-i="${esc(c.id)}">Atendido</button>` : ''}</td></tr>`).join('');
 tela.innerHTML = cabecalho(ic.notas || '', [['Atendimento'], ['Painel de chamadas']]) + `
 <div class="cartao" style="padding:14px;margin-bottom:12px"><b>Agora no painel:</b> ${est.atual.senha ? `<span style="font-size:22px"><b>${esc(est.atual.senha)}</b> ${esc(est.atual.nome)} → ${esc(est.atual.destino)}</span>` : 'ninguém'} &nbsp; <small>(${est.contagem.espera} aguardando · ${est.contagem.atendidos} atendidos · ${est.contagem.ausentes} ausentes)</small>
  <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap;align-items:center"><select id="chDest">${cfgP.destinos.map(d => `<option>${esc(d)}</option>`).join('')}</select><button class="btn primario" data-a="proxima">▶ Chamar próxima</button>${est.atual.id ? `<button class="btn" data-a="chamar" data-i="${esc(est.atual.id)}">Chamar de novo</button><button class="btn" data-a="atendido" data-i="${esc(est.atual.id)}">Atendido</button><button class="btn" data-a="ausente" data-i="${esc(est.atual.id)}">Ausente</button>` : ''}</div></div>
 <div class="cartao" style="padding:14px;margin-bottom:12px"><b>Emitir senha</b><div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap"><select id="chSerie">${cfgP.series.map(s => `<option>${esc(s.nome)}</option>`).join('')}</select><input id="chNome" placeholder="${esc(cfgP.rotuloNome)} (opcional)" style="min-width:240px"><button class="btn primario" id="chEmitir">Emitir e imprimir</button></div></div>
 <div class="cartao" style="padding:14px;margin-bottom:12px"><b>Fila de espera</b> (prioritárias primeiro)<table class="tabela"><thead><tr><th>Senha</th><th>${esc(cfgP.rotuloNome)}</th><th>Série</th><th>Emissão</th><th></th></tr></thead><tbody>${fila || '<tr><td colspan="5">Fila vazia.</td></tr>'}</tbody></table></div>
 <div class="cartao" style="padding:14px;margin-bottom:12px"><b>Chamadas de hoje</b><table class="tabela"><thead><tr><th>Senha</th><th>${esc(cfgP.rotuloNome)}</th><th>Destino</th><th>Situação</th><th>Chamadas</th><th></th></tr></thead><tbody>${rec || '<tr><td colspan="6">Nenhuma chamada ainda.</td></tr>'}</tbody></table></div>
 <div class="cartao" style="padding:14px"><b>Links</b><p style="margin:6px 0">TV (tela cheia, F11): <a href="${esc(url)}/painel" target="_blank">${esc(url)}/painel</a><br>Celular / navegador do atendente: <a href="${esc(url)}/c" target="_blank">${esc(url)}/c</a> (entra com código e senha do funcionário; a permissão fica no cadastro dele)</p>
  <button class="btn" id="chCfg">Configurar painel (textos, voz, séries, destinos)</button> <button class="btn" id="chMidia">Propagandas (fotos e vídeos)</button> <button class="btn" id="chVoz">Testar voz na TV</button> <button class="btn" id="chAtual">Atualizar</button></div>`;
 tela.querySelectorAll('[data-a]').forEach(b => b.onclick = async () => { try { const r = await chamar2(b.dataset.a, {id:b.dataset.i, destino:tela.querySelector('#chDest')?.value}); if (r.ok === false) aviso(r.erro, true); } catch (e) { aviso(e.message, true); } telaChamadas(); });
 tela.querySelector('#chEmitir').onclick = async () => { try { const s = await emitirSenhaPainel(tela.querySelector('#chSerie').value, tela.querySelector('#chNome').value); aviso('Senha ' + s.senha + ' emitida.'); } catch (e) { aviso(e.message, true); } telaChamadas(); };
 tela.querySelector('#chAtual').onclick = telaChamadas;
 tela.querySelector('#chCfg').onclick = () => configurarPainel(pub.config);
 tela.querySelector('#chMidia').onclick = () => midiaPainel(pub.config);
 tela.querySelector('#chVoz').onclick = async () => { try { await svcChamar('/painel/testar-voz', {corpo:{}}); aviso('Teste enviado: a TV vai falar em instantes (precisa ter sido ativada com um toque).'); } catch (e) { tratarErro('painel-voz', e); } };
}
const seriesTexto = l => l.map(s => `${s.nome};${s.prefixo || ''};${s.prioridade ? 'S' : 'N'}`).join('\n');
const seriesLer = t => t.split('\n').map(x => x.trim()).filter(Boolean).map(x => { const [nome, prefixo = '', pr = 'N'] = x.split(';').map(v => v.trim()); return {nome, prefixo:prefixo.toUpperCase().slice(0, 3), prioridade:/^s/i.test(pr)}; });
function configurarPainel(c) {
 abrirForm({titulo:'Configurar painel de chamadas', aviso:'Séries: uma por linha, no formato  Nome;PREFIXO;S ou N (S = prioritária). Prefixo vazio = só número; prefixo com letra gera senhas como P12.',
  campos:[{n:'titulo', r:'Título', t:'texto', padrao:c.titulo}, {n:'marca', r:'Marca (cabeçalho)', t:'texto', padrao:c.marca}, {n:'marcaSub', r:'Subtítulo', t:'texto', padrao:c.marcaSub}, {n:'marcaSlogan', r:'Slogan', t:'texto', padrao:c.marcaSlogan},
   {n:'whatsapp', r:'WhatsApp', t:'texto', padrao:c.whatsapp}, {n:'instagram', r:'Instagram', t:'texto', padrao:c.instagram}, {n:'faixaTopo', r:'Frase da faixa superior', t:'area', padrao:c.faixaTopo}, {n:'faixaBase', r:'Frase da faixa inferior', t:'area', padrao:c.faixaBase},
   {n:'rotuloSenha', r:'Rótulo da senha', t:'texto', padrao:c.rotuloSenha}, {n:'rotuloNome', r:'Rótulo do nome (ex.: PACIENTE, CLIENTE)', t:'texto', padrao:c.rotuloNome}, {n:'rotuloDestino', r:'Rótulo do destino', t:'texto', padrao:c.rotuloDestino},
   {n:'destinos', r:'Destinos (um por linha: Sala 01, Guichê 2...)', t:'area', padrao:c.destinos.join('\n')}, {n:'series', r:'Séries de senha', t:'area', padrao:seriesTexto(c.series)},
   {n:'voz', r:'Falar a chamada na TV', t:'chk', padrao:c.voz}, {n:'vozPerfil', r:'Voz da chamada', t:'sel', op:[['auto', '1 · Automática (melhor voz do aparelho)'], ['feminina', '2 · Feminina clara'], ['masculina', '3 · Masculina'], ['suave', '4 · Suave e calma (feminina, mais lenta)'], ['locutor', '5 · Locutor (masculina grave)']], padrao:c.vozPerfil || 'auto'}, {n:'vozNome', r:'Nome exato da voz instalada na TV (opcional; na TV aperte a tecla V para ver a lista)', t:'texto', padrao:c.vozNome || '', obrig:false}, {n:'vozVelocidade', r:'Velocidade da fala (50 a 130; normal = 92)', t:'num', padrao:c.vozVelocidade || 92}, {n:'vozVolume', r:'Volume da voz (10 a 100)', t:'num', padrao:c.vozVolume || 100}, {n:'falaNumero', r:'Falar o número/letra da senha', t:'chk', padrao:c.falaNumero !== false}, {n:'falaNome', r:'Falar o nome', t:'chk', padrao:c.falaNome !== false}, {n:'falaDestino', r:'Falar o destino', t:'chk', padrao:c.falaDestino !== false},
   {n:'repetirVoz', r:'Repetir a fala (vezes)', t:'num', padrao:c.repetirVoz}, {n:'duracaoMidia', r:'Segundos por foto', t:'num', padrao:c.duracaoMidia}],
  async salvar(v) {
   const p = {...v, destinos:String(v.destinos || '').split('\n').map(x => x.trim()).filter(Boolean), series:seriesLer(String(v.series || '')), repetirVoz:Math.max(1, Math.min(5, Number(v.repetirVoz) || 1)), vozVelocidade:Math.max(50, Math.min(130, Number(v.vozVelocidade) || 92)), vozVolume:Math.max(10, Math.min(100, Number(v.vozVolume) || 100)), duracaoMidia:Math.max(3, Number(v.duracaoMidia) || 8)};
   if (!p.destinos.length) throw new Error('Informe ao menos um destino.'); if (!p.series.length) throw new Error('Informe ao menos uma série.');
   const r = await svcChamar('/painel/config', {corpo:{painel:p}}); if (!r.ok) throw new Error(r.erro || 'Falha ao salvar.');
  }, depois: telaChamadas});
}
async function enviarMidia(arq) {
 const ext = (arq.name.split('.').pop() || '').toLowerCase(), c = svcCfg();
 const r = await fetch(c.url.replace(/\/+$/, '') + '/painel/upload?ext=' + encodeURIComponent(ext) + '&nome=' + encodeURIComponent(arq.name.replace(/\.[^.]+$/, '')), {method:'POST', headers:{'x-token':c.token}, body:arq});
 const j = await r.json().catch(() => ({})); if (!j.ok) throw new Error(j.erro || 'Falha no envio.'); return j;
}
async function midiaPainel(c) {
 const lista = c.midia.map((m, i) => `<div style="display:flex;gap:10px;align-items:center;padding:6px 0;border-top:1px solid #0001">${m.tipo === 'video' ? '<span style="font-size:28px">🎬</span>' : `<img src="${esc(chamadaUrl(m.url))}" style="height:48px;border-radius:6px">`}<span style="flex:1">${esc(m.titulo || m.arquivo)}</span><button class="btn" data-s="${i}">↑</button><button class="btn" data-x="${esc(m.arquivo)}">Remover</button></div>`).join('') || '<p>Nenhuma propaganda cadastrada: a TV mostra o banner da K\'Infor.</p>';
 const r = await janelaPdv({titulo:'Propagandas do painel (fotos e vídeos)', semOk:true, aviso:'Fotos (JPG, PNG, WebP, GIF até 6 MB) e vídeos (MP4 ou WebM até 80 MB). Passam em sequência na TV: nossa propaganda e a dos fornecedores da clínica.',
  corpo:`<div>${lista}</div><div style="margin-top:12px"><input type="file" name="arq" accept="image/*,video/mp4,video/webm" multiple></div><div id="mpSt" style="margin-top:6px"></div>`,
  aoAbrir(d, sair) {
   d.querySelector('[name=arq]').onchange = async ev => { const st = d.querySelector('#mpSt'); for (const f of ev.target.files) { st.textContent = 'Enviando ' + f.name + '…'; try { await enviarMidia(f); } catch (e) { st.textContent = e.message; return; } } sair({recarregar:true}); };
   d.querySelectorAll('[data-x]').forEach(b => b.onclick = async () => { await svcChamar('/painel/midia/apagar', {corpo:{arquivo:b.dataset.x}}); sair({recarregar:true}); });
   d.querySelectorAll('[data-s]').forEach(b => b.onclick = async () => { const i = +b.dataset.s; if (i < 1) return; const o = c.midia.map(m => m.arquivo); [o[i - 1], o[i]] = [o[i], o[i - 1]]; await svcChamar('/painel/midia/ordem', {corpo:{ordem:o}}); sair({recarregar:true}); });
  }});
 if (r && r.recarregar) { const novo = await painelPublico(); midiaPainel(novo.config); }
}
rota('vendas/chamadas', {nome:'Painel de chamadas / senhas', icone:'notas', tipo:'custom', pai:'vendas', tela:telaChamadas});
if (rotas.vendas && !rotas.vendas.itens.includes('vendas/chamadas')) rotas.vendas.itens.push('vendas/chamadas');
// ---------- função 99 do caixa ----------
async function chamadasPdv() {
 if (!svcLigado()) return alertaPdv('O painel de chamadas usa o 2K Service. Configure em Configurações > Serviço 2K.');
 for (;;) {
  let est; try { est = await chamar2('estado'); } catch (e) { return alertaPdv(e.message); }
  const op = o => `<option>${esc(o)}</option>`, a = est.atual;
  const r = await janelaPdv({titulo:'Painel de chamadas', semOk:true, aviso:`Agora: ${a.senha ? a.senha + ' ' + a.nome + ' → ' + a.destino : 'ninguém'} · ${est.contagem.espera} aguardando. Fila: ${est.espera.slice(0, 8).map(c => c.senha + (c.prioridade ? '★' : '')).join('  ') || 'vazia'}`,
   corpo:`<div style="display:grid;gap:8px"><div style="display:flex;gap:8px"><select name="serie">${est.config.series.map(s => op(s.nome)).join('')}</select><input name="nome" placeholder="${esc(est.config.rotuloNome)} (opcional)"><button type="button" data-a="emitir">Emitir + imprimir</button></div><div style="display:flex;gap:8px"><select name="destino">${est.config.destinos.map(op).join('')}</select><button type="button" data-a="proxima">▶ Chamar próxima</button></div><div style="display:flex;gap:8px"><button type="button" data-a="rechamar">Chamar de novo</button><button type="button" data-a="atendido">Atendido</button><button type="button" data-a="ausente">Ausente</button></div></div>`,
   aoAbrir(d, sair) { d.querySelectorAll('[data-a]').forEach(b => b.onclick = () => sair({a:b.dataset.a, serie:d.querySelector('[name=serie]').value, nome:d.querySelector('[name=nome]').value, destino:d.querySelector('[name=destino]').value})); }});
  if (!r) return;
  try {
   if (r.a === 'emitir') { const s = await emitirSenhaPainel(r.serie, r.nome); aviso('Senha ' + s.senha + ' emitida.'); }
   else { const x = await chamar2(r.a, {id:a.id, destino:r.destino}); if (x.ok === false) aviso(x.erro, true); }
  } catch (e) { aviso(e.message, true); }
 }
}
FUNCOES_PDV.push([99, 'PAINEL DE CHAMADAS / SENHAS', () => chamadasPdv()]);
