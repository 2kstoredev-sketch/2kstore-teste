'use strict';
// Agenda de atendimentos (do KPix): visitas, implantações, treinamentos e suporte, com horário, deslocamento,
// conflito por analista, classificações próprias, quadro em cartões e envio da confirmação (WhatsApp, imagem de texto, PDF).

const SIT_AGENDA = [['agendado', 'Agendado'], ['confirmado', 'Confirmado'], ['concluido', 'Concluído'], ['cancelado', 'Cancelado']];
const TIPOS_ATENDIMENTO = ['Visita técnica', 'Demonstração do sistema', 'Implantação', 'Treinamento', 'Suporte ao sistema', 'Suporte a equipamentos'];
const GRUPOS_CLASS = [['processo', 'Processo'], ['situacao', 'Situação'], ['humor', 'Satisfação / estresse']];
const rotuloSit = v => (SIT_AGENDA.find(s => s[0] === v) ?? [, v])[1];
const classDe = grupo => [['', '(sem classificação)'], ...(() => { try { return tabela('classificacoes').todos().filter(c => c.grupo === grupo && c.ativo !== false).map(c => [c.rotulo, c.rotulo]); } catch { return []; } })()];
const minutos = hhmm => { const [h, m] = String(hhmm).split(':').map(Number); return h * 60 + m; };
const horaValida = t => /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
const fimAtendimento = a => minutos(a.hora) + (a.duracao || 0) + (a.deslocamento || 0);

Object.assign(cadastros, {
 agenda:{slug:'atendimentos', titulo:'Atendimentos', singular:'atendimento', icone:'relogio', modulo:'agenda', pai:[['Agenda', '#agenda']],
  aviso:'O tempo de deslocamento reserva a agenda do analista depois do atendimento. Dois atendimentos do mesmo analista não podem se sobrepor.',
  campos:[{n:'cliente', r:'Cliente ou local', t:'texto', obrig:true, max:150}, {n:'contato', r:'Telefone / WhatsApp', t:'texto', max:20},
   {n:'analista', r:'Analista', t:'texto', obrig:true, max:80},
   {n:'tipo', r:'Tipo de atendimento', t:'sel', op:TIPOS_ATENDIMENTO.map(x => [x, x]), padrao:TIPOS_ATENDIMENTO[0]}, {n:'modalidade', r:'Modalidade', t:'sel', op:[['Presencial', 'Presencial'], ['Remoto', 'Remoto']], padrao:'Presencial'},
   {n:'endereco', r:'Endereço ou canal remoto', t:'texto', obrig:true, max:200},
   {n:'dia', r:'Data', t:'data', obrig:true, get padrao() { return hoje(); }}, {n:'hora', r:'Horário (hh:mm)', t:'texto', obrig:true, max:5, padrao:'08:00'},
   {n:'duracao', r:'Duração (min)', t:'int', min:15, max:720, padrao:60}, {n:'deslocamento', r:'Deslocamento depois (min)', t:'int', min:0, max:300, padrao:0},
   {n:'situacao', r:'Situação', t:'sel', op:SIT_AGENDA, padrao:'agendado'},
   {n:'processo', r:'Processo', t:'sel', get op() { return classDe('processo'); }, padrao:''}, {n:'etapa', r:'Situação do processo', t:'sel', get op() { return classDe('situacao'); }, padrao:''},
   {n:'humor', r:'Satisfação / estresse', t:'sel', get op() { return classDe('humor'); }, padrao:''}, {n:'obs', r:'Observações', t:'area', max:500}],
  validar(d, reg, existentes) {
   if (!horaValida(d.hora)) return {hora:'Use hh:mm, como 14:30.'};
   if (d.situacao === 'cancelado') return null;
   const ini = minutos(d.hora), fim = ini + d.duracao + d.deslocamento;
   const choque = existentes.find(e => e.situacao !== 'cancelado' && e.dia === d.dia && norm(e.analista) === norm(d.analista) && horaValida(e.hora) && ini < fimAtendimento(e) && minutos(e.hora) < fim);
   return choque ? {hora:`Conflito: ${d.analista} já atende ${choque.cliente} às ${choque.hora} (até ${String(Math.floor(fimAtendimento(choque) / 60) % 24).padStart(2, '0')}:${String(fimAtendimento(choque) % 60).padStart(2, '0')}).`} : null;
  },
  ordenar:(a, b) => (a.dia + a.hora).localeCompare(b.dia + b.hora),
  colunas:['dia', 'hora', 'cliente', 'tipo', 'analista', 'situacao'],
  acoes:[
   {id:'confirmar', rotulo:'Confirmar', icone:'salvar', fn:(a, rec) => mudarSituacao(a, 'confirmado', rec)},
   {id:'concluir', rotulo:'Concluir', icone:'salvar', fn:(a, rec) => mudarSituacao(a, 'concluido', rec)},
   {id:'cancelar', rotulo:'Cancelar atendimento', icone:'cancelar', fn:async (a, rec) => { if (a && await confirmar(`Cancelar o atendimento de ${a.cliente}? O horário volta a ficar livre.`, {titulo:'Cancelar atendimento', ok:'Cancelar atendimento', perigo:true})) mudarSituacao(a, 'cancelado', rec); }},
   {id:'enviar', rotulo:'Enviar confirmação', icone:'exportar', fn:a => a && abrirEnvioAgenda(a)}]},
 classificacoes:{slug:'classificacoes-da-agenda', titulo:'Classificações da agenda', singular:'classificação', icone:'etiquetas', modulo:'agenda', pai:[['Agenda', '#agenda']],
  aviso:'Rótulos que a equipe usa para classificar cada atendimento: processo, situação do processo e satisfação ou estresse do cliente.',
  campos:[{n:'grupo', r:'Categoria', t:'sel', op:GRUPOS_CLASS, padrao:'processo'}, {n:'rotulo', r:'Rótulo', t:'texto', obrig:true, max:80}, {n:'ativo', r:'Ativo', t:'chk', padrao:true}],
  validar:(d, reg, ex) => ex.some(x => x.grupo === d.grupo && norm(x.rotulo) === norm(d.rotulo)) ? {rotulo:'Este rótulo já existe nesta categoria.'} : null,
  antesExcluir:c => tabela('agenda').todos().some(a => a.processo === c.rotulo || a.etapa === c.rotulo || a.humor === c.rotulo) ? 'Há atendimentos usando este rótulo. Inative em vez de excluir.' : '',
  colunas:['grupo', 'rotulo', 'ativo']}
});
function mudarSituacao(a, situacao, recarregar) {
 if (!a) return;
 if (a.situacao === situacao) { aviso('O atendimento já está ' + rotuloSit(situacao).toLowerCase() + '.'); return; }
 const outros = tabela('agenda').todos().filter(x => x.id !== a.id);
 if (a.situacao === 'cancelado' && situacao !== 'cancelado') {
  const ini = minutos(a.hora), fim = fimAtendimento(a), choque = outros.find(e => e.situacao !== 'cancelado' && e.dia === a.dia && norm(e.analista) === norm(a.analista) && ini < fimAtendimento(e) && minutos(e.hora) < fim);
  if (choque) { aviso(`Não dá para reativar: o horário agora conflita com ${choque.cliente} às ${choque.hora}.`, true); return; }
 }
 tabela('agenda').salvar({...a, situacao}); aviso('Atendimento ' + rotuloSit(situacao).toLowerCase() + '.'); recarregar?.();
}

// ---------- envio da confirmação ----------
function textoAgenda(a, publico) {
 const hora = `${a.hora} às ${String(Math.floor((minutos(a.hora) + a.duracao) / 60) % 24).padStart(2, '0')}:${String((minutos(a.hora) + a.duracao) % 60).padStart(2, '0')}`;
 const dia = new Date(a.dia + 'T12:00:00').toLocaleDateString('pt-BR', {weekday:'long', day:'2-digit', month:'long', year:'numeric'});
 if (publico === 'cliente') return `*${config.marca}* · confirmação de atendimento\n\nOlá! Seu atendimento está ${rotuloSit(a.situacao).toLowerCase()}.\n• ${a.tipo} (${a.modalidade.toLowerCase()})\n• Data: ${dia}\n• Horário: ${hora}\n• ${a.modalidade === 'Remoto' ? 'Canal' : 'Local'}: ${a.endereco}\n• Analista: ${a.analista}\n\nQualquer imprevisto, responda esta mensagem. Obrigado!\n${config.telefones}`;
 return `*Agenda interna* · ${a.cliente}\n• ${a.tipo} (${a.modalidade})\n• ${dia}, ${hora} + ${a.deslocamento} min de deslocamento\n• ${a.modalidade === 'Remoto' ? 'Canal' : 'Local'}: ${a.endereco}\n• Analista: ${a.analista}\n• Situação: ${rotuloSit(a.situacao)}\n• Processo: ${a.processo || '-'} · Etapa: ${a.etapa || '-'} · Satisfação: ${a.humor || '-'}${a.obs ? '\n• Obs.: ' + a.obs : ''}`;
}
document.body.insertAdjacentHTML('beforeend', `<dialog id="dlgAgendaEnvio"><form method="dialog"><h2>Enviar atendimento</h2><label>Para quem<select id="agPublico"><option value="cliente">Cliente · confirmação</option><option value="equipe">Equipe · resumo interno</option></select></label>
 <textarea id="agTexto" rows="11" readonly style="width:100%"></textarea><p class="muted" id="agStatus" role="status"></p>
 <div class="rodape-dlg"><button type="button" id="agPdf">Imprimir / PDF</button><button type="button" id="agCopiar">Copiar texto</button><button type="button" id="agWpp">Abrir WhatsApp</button><button class="primario" value="ok">Fechar</button></div></form></dialog>`);
let agEnvio = null;
const atualizaTextoAgenda = () => { el('agTexto').value = textoAgenda(agEnvio, el('agPublico').value); };
function abrirEnvioAgenda(a) { agEnvio = a; el('agPublico').value = 'cliente'; el('agStatus').textContent = ''; atualizaTextoAgenda(); abrirDialogo(el('dlgAgendaEnvio')); }
el('agPublico').onchange = atualizaTextoAgenda;
el('agCopiar').onclick = async () => { try { await navigator.clipboard.writeText(el('agTexto').value); el('agStatus').textContent = 'Texto copiado.'; } catch { el('agTexto').select(); el('agStatus').textContent = document.execCommand?.('copy') ? 'Texto copiado.' : 'Selecione o texto e copie (Ctrl+C).'; } };
el('agWpp').onclick = () => {
 let d = soDigitos(agEnvio.contato); if (el('agPublico').value === 'cliente' && (d.length === 10 || d.length === 11)) d = '55' + d; else if (el('agPublico').value !== 'cliente' || d.length < 12) d = '';
 window.open(`https://wa.me/${d}?text=${encodeURIComponent(el('agTexto').value)}`, '_blank', 'noopener');
};
el('agPdf').onclick = () => {
 const a = agEnvio;
 abrirRelatorio({titulo:'Atendimento · ' + a.cliente, arquivo:'atendimento', subtitulo:`${dataBr(a.dia)} às ${a.hora}`, colunas:[C('Campo'), C('Informação')],
  linhas:[['Tipo', a.tipo], ['Modalidade', a.modalidade], [a.modalidade === 'Remoto' ? 'Canal' : 'Local', a.endereco], ['Analista', a.analista], ['Duração', a.duracao + ' min'], ['Situação', rotuloSit(a.situacao)], ['Contato', a.contato || '']], resumo:[]});
};

// ---------- quadro ----------
const quadro = {de:'', ate:'', grupo:'situacao', analista:''};
function telaQuadro() {
 if (!quadro.de) { quadro.de = hoje(); quadro.ate = somaDias(hoje(), 6); }
 tela.innerHTML = cabecalho(ic.relogio, [['Agenda', '#agenda'], ['Quadro de atendimentos']]) + `<div class="barra-ferramentas"><label class="busca-local">De<input type="date" id="qDe" value="${quadro.de}"></label><label class="busca-local">Até<input type="date" id="qAte" value="${quadro.ate}"></label>
  <label class="busca-local">Analista<input id="qAna" placeholder="Todos" value="${esc(quadro.analista)}"></label><label class="busca-local">Agrupar por<select id="qGrupo">${[['situacao', 'Situação'], ['processo', 'Processo'], ['humor', 'Satisfação / estresse'], ['analista', 'Analista'], ['dia', 'Dia']].map(([k, r]) => `<option value="${k}" ${quadro.grupo === k ? 'selected' : ''}>${r}</option>`).join('')}</select></label>
  <a class="btn-barra primario" href="#agenda/atendimentos">${bi.novo}<span>Lista e novo atendimento</span></a></div><p class="muted" id="qResumo"></p><div id="qQuadro" class="g3"></div>`;
 const desenhar = () => {
  const l = tabela('agenda').todos().filter(a => a.dia >= quadro.de && a.dia <= quadro.ate && (!quadro.analista || norm(a.analista).includes(norm(quadro.analista)))).sort((a, b) => (a.dia + a.hora).localeCompare(b.dia + b.hora));
  const chave = a => quadro.grupo === 'situacao' ? rotuloSit(a.situacao) : quadro.grupo === 'dia' ? dataBr(a.dia) : (a[quadro.grupo] || '(sem classificação)');
  const grupos = new Map(); for (const a of l) { const k = chave(a); if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(a); }
  el('qResumo').textContent = `${l.length} atendimento(s) de ${dataBr(quadro.de)} a ${dataBr(quadro.ate)} · ${l.filter(a => a.situacao === 'concluido').length} concluído(s) · ${l.filter(a => a.situacao === 'cancelado').length} cancelado(s)`;
  el('qQuadro').innerHTML = l.length ? [...grupos].map(([k, g]) => `<div class="bloco"><h3>${esc(k)} <small>${g.length}</small></h3>${g.map(a => `<p><a href="#" data-ag="${esc(a.id)}"><b>${dataBr(a.dia)} ${esc(a.hora)}</b> · ${esc(a.cliente)}</a><br><small>${esc(a.tipo)} · ${esc(a.analista)} · ${esc(rotuloSit(a.situacao))}</small></p>`).join('')}</div>`).join('') : '<p class="vazio">Nenhum atendimento neste período.</p>';
 };
 el('qDe').onchange = e => { quadro.de = e.target.value || quadro.de; desenhar(); }; el('qAte').onchange = e => { quadro.ate = e.target.value || quadro.ate; desenhar(); };
 el('qAna').oninput = e => { quadro.analista = e.target.value; desenhar(); }; el('qGrupo').onchange = e => { quadro.grupo = e.target.value; desenhar(); };
 el('qQuadro').onclick = e => { const a = e.target.closest('[data-ag]'); if (!a) return; e.preventDefault(); const r = tabela('agenda').porId(a.dataset.ag); if (r) abrirFormCadastro('agenda', r, desenhar); };
 definirBusca('Procurando algo?', () => {});
 desenhar();
}

// ---------- dados iniciais, menu e relatório ----------
const semearModulosAnterior = semearModulos;
semearModulos = function () {
 semearModulosAnterior();
 const t = tabela('classificacoes');
 if (!armazem.existe(t.chave)) t.substituir([['processo', 'Implantação'], ['processo', 'Treinamento'], ['processo', 'Suporte'], ['processo', 'Migração de dados'], ['situacao', 'Aguardando cliente'], ['situacao', 'Em andamento'], ['situacao', 'Pendência técnica'],
  ['humor', 'Satisfeito'], ['humor', 'Neutro'], ['humor', 'Estressado']].map(([grupo, rotulo], i) => ({id:'cl-' + i, grupo, rotulo, ativo:true, criadoEm:new Date().toISOString(), versao:1})));
};
hub('agenda', 'Agenda', 'relogio', null, ['agenda/atendimentos', 'agenda/quadro', 'agenda/classificacoes', 'agenda/relatorio']);
cad('agenda/atendimentos', 'agenda', 'agenda');
cad('agenda/classificacoes', 'classificacoes', 'agenda');
rota('agenda/quadro', {nome:'Quadro de atendimentos', icone:'relogio', tipo:'custom', pai:'agenda', tela:() => telaQuadro()});
janela('agenda/relatorio', 'Relatório da agenda', 'listagem', 'agenda', () => { abrirRelatorio(relatoriosCatalogo.find(r => r.id === 'agenda-atendimentos').gerar()); return el('dlgRelatorio'); });
relatoriosCatalogo.push({id:'agenda-atendimentos', grupo:'Agenda', nome:'Atendimentos da agenda', desc:'Por analista, tipo e situação no período.', icone:'relogio', gerar() {
 const l = tabela('agenda').todos().filter(a => noPeriodo(a.dia)).sort((a, b) => (a.dia + a.hora).localeCompare(b.dia + b.hora));
 return {titulo:'Atendimentos da agenda', arquivo:'atendimentos-da-agenda', subtitulo:periodoTxt() + (l.length ? '' : SEM), colunas:[C('Data'), C('Hora'), C('Cliente'), C('Tipo'), C('Analista'), C('Duração (min)', 'int'), C('Situação'), C('Satisfação')],
  linhas:l.map(a => [dataBr(a.dia), a.hora, a.cliente, a.tipo, a.analista, a.duracao, rotuloSit(a.situacao), a.humor || '']),
  resumo:[['Total', String(l.length)], ['Concluídos', String(l.filter(a => a.situacao === 'concluido').length)], ['Cancelados', String(l.filter(a => a.situacao === 'cancelado').length)], ['Horas atendidas', fmtNum(somar(l.filter(a => a.situacao === 'concluido'), a => a.duracao) / 60, 1) + ' h']]};
}});
