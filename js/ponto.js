'use strict';
// Ponto da equipe (do KFood): batidas, ajuste do gerente, falta, espelho mensal em PDF e prévia de pagamento.
// Cada batida fica em pontoBatidas; o resumo do dia (horas, atraso, falta) fica em ponto e alimenta os relatórios.
// 0.20.0 (vindo do ponto do Karnox): cada batida recebe NSR (número sequencial) e um hash SHA-256 ligado à batida anterior,
// então qualquer batida apagada ou alterada aparece na conferência. A batida original nunca é apagada: o gerente
// "desconsidera" com justificativa. Fechamento do mês com banco de horas. Não é REP-P registrado no INPI (veja o README).

const TIPOS_PONTO = ['Entrada', 'Saída para intervalo', 'Volta do intervalo', 'Saída'];
const ABRE = new Set(['Entrada', 'Volta do intervalo']);
const batidasValidas = () => tabela('pontoBatidas').todos().filter(b => !b.desconsiderada);
const horaDe = iso => new Date(iso).toLocaleTimeString('pt-BR', {hour:'2-digit', minute:'2-digit'});
// Data/hora local da batida. A partir da 0.21.0 as batidas guardam a hora local sem fuso; as antigas com "Z" são convertidas.
const comFuso = iso => /(Z|[+-]\d\d:?\d\d)$/.test(iso);
const p2 = n => String(n).padStart(2, '0');
const isoLocal = (d = new Date()) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;
const dataDeBatida = iso => comFuso(iso) ? isoLocal(new Date(iso)).slice(0, 10) : iso.slice(0, 10);
// Formato DH da Portaria 671: AAAA-MM-ddThh:mm:00ZZZZZ (segundos sempre 00, fuso com sinal e 4 dígitos).
function dhPortaria(iso) {
 const d = new Date(iso), off = -d.getTimezoneOffset(), a = Math.abs(off);
 return `${isoLocal(d).slice(0, 16)}:00${off >= 0 ? '+' : '-'}${p2(Math.floor(a / 60))}${p2(a % 60)}`;
}
const proximoTipo = batidasDoDia => { const u = batidasDoDia.at(-1)?.tipo; return u === 'Entrada' ? 'Saída para intervalo' : u === 'Saída para intervalo' ? 'Volta do intervalo' : u === 'Volta do intervalo' ? 'Saída' : 'Entrada'; };
// Horas trabalhadas: soma dos intervalos entre uma abertura (Entrada, Volta) e o fechamento seguinte.
function horasTrabalhadas(batidas) {
 let aberto = null, ms = 0;
 for (const b of [...batidas].sort((a, c) => a.em.localeCompare(c.em))) {
  const t = Date.parse(b.em);
  if (ABRE.has(b.tipo)) aberto = t; else if (aberto !== null) { ms += Math.max(0, t - aberto); aberto = null; }
 }
 return ms / 36e5;
}
const jornadaDaEscala = esc => {
 if (!esc) return 8;
 const dur = (a, b) => horaValida(a) && horaValida(b) ? Math.max(0, minutos(b) - minutos(a)) : 0;
 const m = dur(esc.entrada1, esc.saida1) + dur(esc.entrada2, esc.saida2);
 return m > 0 ? m / 60 : 8;
};
const escalaDe = f => f && tabela('escalas').todos().find(e => norm(e.descricao) === norm(f.escala));
const fmtHoras = h => { const m = Math.round(h * 60); return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}min`; };

// Atualiza o resumo do dia (ponto) a partir das batidas.
function resumirDia(funcionarioId, dia) {
 const T = tabela('ponto'), ant = T.todos().find(x => x.funcionarioId === funcionarioId && x.data === dia);
 const bs = batidasValidas().filter(b => b.funcionarioId === funcionarioId && dataDeBatida(b.em) === dia);
 if (!bs.length) { if (ant && !['falta', 'abono'].includes(ant.situacao)) T.remover(ant.id); return; }
 const f = tabela('funcionarios').porId(funcionarioId), esc_ = escalaDe(f), primeira = bs.filter(b => b.tipo === 'Entrada').sort((a, c) => a.em.localeCompare(c.em))[0];
 let atraso = 0;
 if (primeira && esc_ && horaValida(esc_.entrada1)) { const real = minutos(horaDe(primeira.em)), prev = minutos(esc_.entrada1); if (real - prev > (esc_.tolAtraso ?? 0)) atraso = real - prev; }
 T.salvar({...(ant ?? {}), funcionarioId, funcionario:f?.nome ?? bs[0].funcionario, data:dia, situacao:ant?.situacao === 'abono' ? 'abono' : atraso ? 'atraso' : 'presente', minutosAtraso:ant?.situacao === 'abono' ? 0 : atraso, horas:Math.round(horasTrabalhadas(bs) * 100) / 100});
}
function registrarBatida(funcionarioId, tipo, {em = isoLocal(), motivo = '', manual = false} = {}) {
 const f = tabela('funcionarios').porId(funcionarioId);
 if (!f) throw new Error('Escolha o funcionário.');
 if (f.ativo === false) throw new Error('Este funcionário está inativo.');
 if (!TIPOS_PONTO.includes(tipo)) throw new Error('Tipo de batida inválido.');
 const dia = dataDeBatida(em), doDia = batidasValidas().filter(b => b.funcionarioId === funcionarioId && dataDeBatida(b.em) === dia).sort((a, c) => a.em.localeCompare(c.em));
 if (mesFechado(funcionarioId, dia.slice(0, 7))) throw new Error(`O mês ${dia.slice(5, 7)}/${dia.slice(0, 4)} já foi fechado para este funcionário. Reabra o fechamento para lançar.`);
 if (doDia.some(b => b.em === em && b.tipo === tipo)) throw new Error('Esta batida já foi registrada.');
 if (!manual && doDia.length && Date.parse(em) - Date.parse(doDia.at(-1).em) < 60000) throw new Error('Aguarde um minuto para registrar outra batida.');
 const r = tabela('pontoBatidas').salvar(selarBatida({funcionarioId, funcionario:f.nome, cpf:soDigitos(f.cpf), em, tipo, motivo, manual, usuario:nomeUsuario(), registradoEm:new Date().toISOString()}));
 const falta = tabela('ponto').todos().find(x => x.funcionarioId === funcionarioId && x.data === dia && x.situacao === 'falta');
 if (falta) tabela('ponto').remover(falta.id);
 resumirDia(funcionarioId, dia);
 return r;
}
function lancarFalta(funcionarioId, dia) {
 const f = tabela('funcionarios').porId(funcionarioId); if (!f) throw new Error('Escolha o funcionário.');
 if (mesFechado(funcionarioId, dia.slice(0, 7))) throw new Error('Este mês já foi fechado. Reabra o fechamento para lançar a falta.');
 if (batidasValidas().some(b => b.funcionarioId === funcionarioId && dataDeBatida(b.em) === dia)) throw new Error('Há batidas neste dia. Desconsidere as batidas antes de lançar a falta.');
 const T = tabela('ponto'), ant = T.todos().find(x => x.funcionarioId === funcionarioId && x.data === dia);
 T.salvar({...(ant ?? {}), funcionarioId, funcionario:f.nome, data:dia, situacao:'falta', minutosAtraso:0, horas:0});
}
// Abono: feriado, atestado, folga combinada. O dia deixa de ser previsto no banco de horas.
function abonarDia(funcionarioId, dia, motivo) {
 const f = tabela('funcionarios').porId(funcionarioId); if (!f) throw new Error('Escolha o funcionário.');
 if (!/^\d{4}-\d{2}-\d{2}$/.test(dia ?? '')) throw new ErroOperacao('Escolha o dia.');
 motivo = String(motivo ?? '').trim(); if (motivo.length < 3) throw new ErroOperacao('Informe o motivo do abono (feriado, atestado, folga…).');
 if (mesFechado(funcionarioId, dia.slice(0, 7))) throw new ErroOperacao('Este mês já foi fechado.', 'Reabra o fechamento para abonar.');
 const T = tabela('ponto'), ant = T.todos().find(x => x.funcionarioId === funcionarioId && x.data === dia);
 T.salvar({...(ant ?? {}), funcionarioId, funcionario:f.nome, data:dia, situacao:'abono', motivoAbono:motivo, abonadoPor:nomeUsuario(), minutosAtraso:0, horas:ant?.horas ?? 0});
}
const diaAbonado = (funcionarioId, dia) => tabela('ponto').todos().some(x => x.funcionarioId === funcionarioId && x.data === dia && x.situacao === 'abono');
function espelhoMensal(funcionarioId, mes) {
 const f = tabela('funcionarios').porId(funcionarioId), esc_ = escalaDe(f), jornada = jornadaDaEscala(esc_), tolExtra = (esc_?.tolExtra ?? 0) / 60;
 const bs = batidasValidas().filter(b => b.funcionarioId === funcionarioId && dataDeBatida(b.em).startsWith(mes)), dias = [...new Set(bs.map(b => dataDeBatida(b.em)))].sort();
 const faltas = tabela('ponto').todos().filter(x => x.funcionarioId === funcionarioId && x.data.startsWith(mes) && x.situacao === 'falta').map(x => x.data);
 const linhas = dias.map(d => {
  const doDia = bs.filter(b => dataDeBatida(b.em) === d).sort((a, c) => a.em.localeCompare(c.em)), h = horasTrabalhadas(doDia), fechado = !ABRE.has(doDia.at(-1).tipo);
  const extra = Math.max(0, h - jornada) > tolExtra ? h - jornada : 0;
  return {dia:d, batidas:doDia.map(b => `${horaDe(b.em)} ${b.tipo.replace(' para intervalo', ' interv.').replace('Volta do intervalo', 'Volta')}`).join(' · '), horas:h, extra, aberto:!fechado};
 });
 const total = somar(linhas, l => l.horas), extras = somar(linhas, l => l.extra);
 return {f, jornada, linhas, faltas, total, extras, normais:total - extras, atrasos:somar(tabela('ponto').todos().filter(x => x.funcionarioId === funcionarioId && x.data.startsWith(mes)), x => x.minutosAtraso)};
}

// ---------- NSR, hash encadeado e conferência ----------
// Batida do relógio (registrada na hora): NSR e hash no formato do registro tipo 7 do AFD (Portaria 671, Anexo V):
// SHA-256 dos campos 1 a 7 do registro (posições 001-073), seguidos do hash da marcação anterior.
// Lançamento manual não é marcação do REP: fica numa sequência própria (M1, M2…), com hash próprio, e vai só para o AEJ.
// Desconsiderar não muda os dados cobertos pelo hash, então não quebra nenhuma das duas sequências.
const PONTO_SELO = 2, COLETOR_PONTO = '02'; // "02" = browser (navegador), conforme o campo 6 do registro tipo 7
const cpf12 = c => { const d = soDigitos(c); return d.length === 11 ? '0' + d : d.padStart(12, '0').slice(-12); };
const linha7SemHash = b => String(b.nsr).padStart(9, '0') + '7' + dhPortaria(b.em) + cpf12(b.cpf) + dhPortaria(b.registradoEm || b.criadoEm || b.em) + COLETOR_PONTO + '0';
const hashBatida = b => sha256Js(linha7SemHash(b) + (b.hashAnterior ?? ''));
const hashManual = b => sha256Js(['2KMANUAL', b.seqManual, b.funcionarioId, b.cpf ?? '', b.em, b.tipo, b.motivo ?? '', b.registradoEm ?? '', b.usuario ?? '', b.hashManualAnterior ?? ''].join('|'));
const ultimaDe = campo => tabela('pontoBatidas').todos().reduce((m, b) => b[campo] && (!m || b[campo] > m[campo]) ? b : m, null);
function selarBatida(r) {
 r.selo = PONTO_SELO;
 if (r.manual) { const u = ultimaDe('seqManual'); r.seqManual = (u?.seqManual ?? 0) + 1; r.hashManualAnterior = u?.hashManual ?? ''; r.hashManual = hashManual(r); delete r.nsr; }
 else { const u = ultimaDe('nsr'); r.nsr = (u?.nsr ?? 0) + 1; r.hashAnterior = u?.hash ?? ''; r.hash = hashBatida(r); }
 return r;
}
const rotuloNsr = b => b.nsr ? String(b.nsr) : b.seqManual ? 'M' + b.seqManual : '';
// Batidas de versões anteriores (sem selo 2) são numeradas de novo, na ordem em que foram registradas.
function selarAntigas() {
 const T = tabela('pontoBatidas'), todas = T.todos();
 if (todas.every(b => b.selo === PONTO_SELO)) return 0;
 const ordem = todas.sort((a, b) => String(a.registradoEm ?? a.criadoEm ?? a.em).localeCompare(String(b.registradoEm ?? b.criadoEm ?? b.em)));
 for (const b of ordem) T.salvar({id:b.id, nsr:null, hash:null, hashAnterior:null, seqManual:null, hashManual:null, hashManualAnterior:null, selo:null});
 for (const b of ordem) { const x = selarBatida({...T.porId(b.id), registradoEm:b.registradoEm || b.criadoEm || b.em}); T.salvar({id:b.id, registradoEm:x.registradoEm, selo:x.selo, nsr:x.nsr ?? null, hash:x.hash ?? null, hashAnterior:x.hashAnterior ?? null, seqManual:x.seqManual ?? null, hashManual:x.hashManual ?? null, hashManualAnterior:x.hashManualAnterior ?? null}); }
 return ordem.length;
}
function conferirSequencia(l, campo, hashCampo, antCampo, calc, rotulo) {
 const prob = []; let ant = null;
 for (const b of l) {
  const esperado = (ant?.[campo] ?? 0) + 1, n = b[campo];
  if (n !== esperado) prob.push(n > esperado ? `${rotulo} ${esperado}${n - 1 > esperado ? ' a ' + (n - 1) : ''} não existe mais (batida apagada).` : `${rotulo} ${n} repetido.`);
  else if ((b[antCampo] ?? '') !== (ant?.[hashCampo] ?? '')) prob.push(`${rotulo} ${n}: a ligação com a batida anterior não confere.`);
  if (calc(b) !== b[hashCampo]) prob.push(`${rotulo} ${n} (${b.funcionario}, ${dataHoraBr(b.em)}): os dados foram alterados depois do registro.`);
  ant = b;
 }
 return prob;
}
function conferirIntegridade() {
 const todas = tabela('pontoBatidas').todos(), rel = todas.filter(b => b.nsr).sort((a, b) => a.nsr - b.nsr), man = todas.filter(b => b.seqManual).sort((a, b) => a.seqManual - b.seqManual);
 const prob = [...conferirSequencia(rel, 'nsr', 'hash', 'hashAnterior', hashBatida, 'NSR'), ...conferirSequencia(man, 'seqManual', 'hashManual', 'hashManualAnterior', hashManual, 'Lançamento manual M')];
 return {total:rel.length + man.length, problemas:prob.map(x => x.replace('Lançamento manual M ', 'Lançamento manual M')), ok:!prob.length};
}
function desconsiderarBatida(id, motivo) {
 const b = tabela('pontoBatidas').porId(id); if (!b) throw new Error('Batida não encontrada.');
 motivo = String(motivo ?? '').trim(); if (motivo.length < 5) throw new ErroOperacao('Explique por que a batida será desconsiderada (mínimo 5 caracteres).');
 if (mesFechado(b.funcionarioId, dataDeBatida(b.em).slice(0, 7))) throw new ErroOperacao('Este mês já foi fechado.', 'Reabra o fechamento para alterar.');
 tabela('pontoBatidas').salvar({id, desconsiderada:{motivo, por:nomeUsuario(), em:new Date().toISOString()}});
 resumirDia(b.funcionarioId, dataDeBatida(b.em));
}

// ---------- comprovante e exportação ----------
// Comprovante de Registro de Ponto do Trabalhador com os itens do art. 79 da Portaria 671/2021:
// I título · II NSR · III empregador (nome, CNPJ/CPF, CNO/CAEPF) · IV local da prestação do serviço · V trabalhador (nome e CPF)
// VI data e hora · VII número de registro no INPI · VIII hash SHA-256 da marcação.
// Lançamento manual não é marcação do registrador: o papel sai como "Registro de lançamento manual", sem valor de comprovante.
function htmlComprovantePonto(b) {
 const l = cfgLer('loja'), cfgP = typeof pontoCfg === 'function' ? pontoCfg() : {}, end = [l.endereco, l.numero, l.complemento, l.bairro, l.cidade && `${l.cidade}${l.uf ? '/' + l.uf : ''}`].filter(Boolean).join(', ');
 const linha = (r, v) => `<div style="margin:2px 0"><b>${r}:</b> ${v}</div>`;
 if (!b.nsr) return `<div style="width:72mm;font:12px monospace"><b>REGISTRO DE LANÇAMENTO MANUAL</b><br><small>Tratamento do ponto feito pelo gerente. Não é marcação do registrador e não substitui o comprovante.</small><hr>
  ${linha('Lançamento', 'M' + (b.seqManual ?? ''))}${linha('Trabalhador', esc(b.funcionario) + (b.cpf ? ' · CPF ' + esc(b.cpf) : ''))}${linha('Data e hora', dataBr(dataDeBatida(b.em)) + ' ' + horaDe(b.em))}${linha('Batida', esc(b.tipo))}${linha('Justificativa', esc(b.motivo ?? ''))}${linha('Lançado por', esc(b.usuario ?? ''))}</div>`;
 return `<div style="width:72mm;font:12px monospace"><div style="text-align:center"><b>Comprovante de Registro de Ponto do Trabalhador</b></div><hr>
  ${linha('NSR', String(b.nsr).padStart(9, '0'))}
  ${linha('Empregador', esc(l.razao || l.fantasia || ''))}${linha(soDigitos(l.cnpj).length === 11 ? 'CPF' : 'CNPJ', esc(l.cnpj || ''))}${l.cno ? linha('CNO/CAEPF', esc(l.cno)) : ''}
  ${linha('Local', esc(end || '(endereço não cadastrado)'))}
  ${linha('Trabalhador', esc(b.funcionario))}${linha('CPF', esc(b.cpf || '(sem CPF)'))}
  ${linha('Data e hora', dataBr(dataDeBatida(b.em)) + ' ' + horaDe(b.em))}${linha('Batida', esc(b.tipo))}
  ${linha('Registro no INPI', esc(cfgP.inpi || '(aguardando registro)'))}
  ${linha('Hash SHA-256', `<span style="word-break:break-all">${esc(b.hash ?? '')}</span>`)}
  <hr><small>2kStore ${esc(versao)} · ${esc(config.marca)}</small></div>`;
}
function imprimirComprovantePonto(b) { imprimirHtml(htmlComprovantePonto(b), b.nsr ? 'Comprovante de Registro de Ponto do Trabalhador' : 'Lançamento manual do ponto', '', '@page{margin:4mm;size:80mm auto}'); }
function exportarMarcacoes(mes) {
 const l = tabela('pontoBatidas').todos().filter(b => !mes || dataDeBatida(b.em).startsWith(mes)).sort((a, b) => String(a.registradoEm ?? a.em).localeCompare(String(b.registradoEm ?? b.em)));
 const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
 const linhas = [['NSR', 'Data', 'Hora', 'Funcionário', 'CPF', 'Batida', 'Origem', 'Justificativa', 'Desconsiderada', 'Motivo da desconsideração', 'Hash'].map(q).join(';'),
  ...l.map(b => [rotuloNsr(b), dataBr(dataDeBatida(b.em)), horaDe(b.em), b.funcionario, b.cpf, b.tipo, b.manual ? 'Manual' : 'Relógio', b.motivo, b.desconsiderada ? 'Sim' : 'Não', b.desconsiderada?.motivo, b.hash ?? b.hashManual].map(q).join(';'))];
 baixarArquivo(linhas.join('\r\n'), `marcacoes-ponto-${mes || 'todas'}.csv`, 'text/csv;charset=utf-8');
 return l.length;
}

// ---------- banco de horas e fechamento ----------
const DIAS_SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'];
const trabalhaNoDia = (esc_, dia) => { const k = DIAS_SEMANA[new Date(dia + 'T12:00:00').getDay()]; return esc_ ? (esc_[k] ?? !['sab', 'dom'].includes(k)) : !['sab', 'dom'].includes(k); };
const fmtSaldo = min => (min < 0 ? '−' : '+') + fmtHoras(Math.abs(min) / 60);
// Saldo do mês em minutos: trabalhado − previsto pela escala. Até 10 min de diferença no dia não contam (CLT, art. 58, § 1º).
// Dia com falta lançada fica fora do banco (vai como ausência no AEJ e é descontado no pagamento).
// O mês corrente conta até ontem; dias antes da admissão não contam.
function saldoDoMes(funcionarioId, mes) {
 const f = tabela('funcionarios').porId(funcionarioId), esc_ = escalaDe(f), jornada = Math.round(jornadaDaEscala(esc_) * 60);
 const tol = Math.min(10, (esc_?.tolAtraso ?? 5) + (esc_?.tolExtra ?? 5)), [a, m] = mes.split('-').map(Number), fimMes = new Date(a, m, 0).getDate();
 const limite = mes === hoje().slice(0, 7) ? somaDias(hoje(), -1) : `${mes}-${String(fimMes).padStart(2, '0')}`, adm = f?.admissao || '';
 const bs = batidasValidas().filter(b => b.funcionarioId === funcionarioId && dataDeBatida(b.em).startsWith(mes)), dias = [];
 const faltas = new Set(tabela('ponto').todos().filter(x => x.funcionarioId === funcionarioId && x.situacao === 'falta' && x.data.startsWith(mes)).map(x => x.data));
 for (let d = 1; d <= fimMes; d++) {
  const dia = `${mes}-${String(d).padStart(2, '0')}`; if (dia > limite || (adm && dia < adm)) continue;
  if (faltas.has(dia)) continue; // falta injustificada é descontada no pagamento, não no banco de horas
  const doDia = bs.filter(b => dataDeBatida(b.em) === dia), previsto = trabalhaNoDia(esc_, dia) && !diaAbonado(funcionarioId, dia) ? jornada : 0, trabalhado = Math.round(horasTrabalhadas(doDia) * 60);
  if (!previsto && !trabalhado) continue;
  let saldo = trabalhado - previsto; if (previsto && Math.abs(saldo) <= tol) saldo = 0;
  dias.push({dia, previsto, trabalhado, saldo, semBatida:!doDia.length});
 }
 return {dias, previsto:somar(dias, x => x.previsto), trabalhado:somar(dias, x => x.trabalhado), saldo:somar(dias, x => x.saldo), semBatida:dias.filter(x => x.semBatida && x.previsto).length};
}
const tabFech = () => tabela('pontoFechamentos');
const fechamentosDe = funcionarioId => tabFech().todos().filter(x => x.funcionarioId === funcionarioId).sort((a, b) => a.mes.localeCompare(b.mes));
const mesFechado = (funcionarioId, mes) => tabFech().todos().some(x => x.funcionarioId === funcionarioId && x.mes === mes);
const saldoAcumuladoAntes = (funcionarioId, mes) => fechamentosDe(funcionarioId).filter(x => x.mes < mes).at(-1)?.acumulado ?? 0;
function fecharMesPonto(funcionarioId, mes) {
 if (!/^\d{4}-\d{2}$/.test(mes ?? '')) throw new ErroOperacao('Escolha o mês.');
 if (mes >= hoje().slice(0, 7)) throw new ErroOperacao('Só dá para fechar um mês que já terminou.');
 if (mesFechado(funcionarioId, mes)) throw new ErroOperacao('Este mês já está fechado.');
 if (fechamentosDe(funcionarioId).some(x => x.mes > mes)) throw new ErroOperacao('Já existe fechamento de um mês posterior.', 'Feche os meses em ordem.');
 const abertos = batidasValidas().filter(b => b.funcionarioId === funcionarioId && dataDeBatida(b.em).startsWith(mes)), diasAbertos = [...new Set(abertos.map(b => dataDeBatida(b.em)))].filter(d => ABRE.has(abertos.filter(b => dataDeBatida(b.em) === d).sort((x, y) => x.em.localeCompare(y.em)).at(-1).tipo));
 if (diasAbertos.length) throw new ErroOperacao(`Há dia(s) com jornada aberta (sem a saída): ${diasAbertos.map(dataBr).join(', ')}.`, 'Lance a batida que falta ou desconsidere a entrada antes de fechar.');
 const f = tabela('funcionarios').porId(funcionarioId), s_ = saldoDoMes(funcionarioId, mes), e = espelhoMensal(funcionarioId, mes), anterior = saldoAcumuladoAntes(funcionarioId, mes);
 return tabFech().salvar({funcionarioId, funcionario:f?.nome ?? '', mes, previsto:s_.previsto, trabalhado:s_.trabalhado, saldoMes:s_.saldo, anterior, acumulado:anterior + s_.saldo, extras:Math.round(e.extras * 60), atrasos:e.atrasos, faltas:e.faltas.length, semBatida:s_.semBatida, fechadoPor:nomeUsuario(), fechadoEm:new Date().toISOString()});
}
function reabrirMesPonto(funcionarioId, mes) {
 const l = fechamentosDe(funcionarioId), u = l.at(-1);
 if (!u || u.mes !== mes) throw new ErroOperacao('Só o último mês fechado pode ser reaberto.');
 tabFech().remover(u.id);
}
relatoriosCatalogo.push({id:'banco-horas', grupo:'Pessoas e auditoria', nome:'Banco de horas', desc:'Fechamentos do ponto por funcionário: previsto, trabalhado, saldo do mês e acumulado.', icone:'relogio', gerar() {
 const l = tabFech().todos().sort((a, b) => a.funcionario.localeCompare(b.funcionario) || a.mes.localeCompare(b.mes)), h = m => fmtSaldo(m);
 return {titulo:'Banco de horas', arquivo:'banco-de-horas', subtitulo:'Meses fechados' + (l.length ? '' : ' · nenhum mês fechado ainda (Pessoas › Ponto › Fechar mês)'), colunas:[C('Funcionário'), C('Mês'), C('Previsto'), C('Trabalhado'), C('Saldo do mês'), C('Acumulado'), C('Faltas'), C('Fechado por')],
  linhas:l.map(x => [x.funcionario, x.mes.split('-').reverse().join('/'), fmtHoras(x.previsto / 60), fmtHoras(x.trabalhado / 60), h(x.saldoMes), h(x.acumulado), String(x.faltas), x.fechadoPor]), resumo:[['Fechamentos', String(l.length)]]};
}});

const pontoEstado = {func:'', dia:'', mes:'', origem:'pessoas'};
function telaPonto(origem = 'pessoas') {
 pontoEstado.origem = origem; pontoEstado.dia ||= hoje(); pontoEstado.mes ||= hoje().slice(0, 7);
 try { selarAntigas(); } catch (e) { logErros.gravar('ponto-selar', e.message, e.stack); }
 const funcs = tabela('funcionarios').todos().filter(f => f.ativo !== false).sort((a, b) => String(a.nome).localeCompare(String(b.nome)));
 if (!funcs.some(f => f.id === pontoEstado.func)) pontoEstado.func = funcs[0]?.id ?? '';
 const gerente = pode('excluir'), admin = pode('configuracoes');
 const trilha = origem === 'producao' ? [['Produção', '#producao'], ['Equipe e ponto']] : [['Pessoas', '#pessoas'], ['Ponto']];
 const opcoesF = funcs.map(f => `<option value="${esc(f.id)}" ${f.id === pontoEstado.func ? 'selected' : ''}>${esc(f.nome)}</option>`).join('');
 tela.innerHTML = cabecalho(ic.pessoas, trilha) + (funcs.length ? '' : `<p class="aviso-bloco">Cadastre os funcionários em <a href="#pessoas/funcionarios">Pessoas › Funcionários</a> para registrar o ponto.</p>`) + `
 <div class="barra-ferramentas"><label class="busca-local">Funcionário<select id="ptFunc">${opcoesF}</select></label><label class="busca-local">Batida<select id="ptTipo">${TIPOS_PONTO.map(t => `<option>${t}</option>`).join('')}</select></label>
  <button class="btn-barra primario" id="ptBater" type="button">${bi.salvar}<span>Registrar agora</span></button><strong id="ptRelogio"></strong><label style="display:flex;align-items:center;gap:6px;cursor:pointer"><input type="checkbox" id="ptComp" ${pontoPrefs().comprovante ? 'checked' : ''}>Imprimir comprovante ao registrar</label><label style="display:flex;align-items:center;gap:6px;cursor:pointer"><input type="checkbox" id="ptFoto" ${pontoPrefs().foto ? 'checked' : ''}>Foto na batida</label></div>
 ${gerente ? `<div class="barra-ferramentas"><label class="busca-local">Dia<input type="date" id="ptDia" value="${pontoEstado.dia}"></label><label class="busca-local">Hora<input type="time" id="ptHora" value="08:00"></label><label class="busca-local">Justificativa<input id="ptMotivo" maxlength="80" placeholder="Obrigatória no lançamento manual"></label>
  <button class="btn-barra" id="ptManual" type="button">${bi.novo}<span>Lançar manualmente</span></button><button class="btn-barra" id="ptFalta" type="button">${bi.cancelar}<span>Lançar falta no dia</span></button><button class="btn-barra" id="ptAbono" type="button"><span>Abonar o dia</span></button></div>` : ''}
 <h3>Batidas do dia <small id="ptDiaTxt"></small></h3><div class="tabela-area"><table><thead><tr><th>NSR</th><th>Hora</th><th>Batida</th><th>Origem</th><th>Por</th><th>Foto</th><th></th></tr></thead><tbody id="ptLinhas"></tbody></table><p class="vazio" id="ptVazio" hidden>Sem batidas neste dia.</p></div>
 <div id="ptTarefas"></div>
 <h3>Espelho de ponto</h3><div class="barra-ferramentas"><label class="busca-local">Mês<input type="month" id="ptMes" value="${pontoEstado.mes}"></label><button class="btn-barra" id="ptImprimir" type="button">${bi.imprimir}<span>Imprimir / PDF / enviar</span></button><button class="btn-barra" id="ptExportar" type="button">${bi.exportar}<span>Exportar marcações (CSV)</span></button><button class="btn-barra" id="ptConferir" type="button"><span>Conferir integridade</span></button></div><div id="ptEspelho"></div><div id="ptBanco"></div><div id="ptArquivos"></div>
 <p class="muted">Cada batida recebe um número sequencial (NSR) e um código ligado à batida anterior: se alguém apagar ou mudar uma batida, a conferência mostra. Este ponto serve para o controle interno da loja. Para valer como ponto eletrônico oficial (REP-P, Portaria 671/2021), o programa precisa de registro no INPI, atestado técnico e arquivos AFD/AEJ assinados, que ainda não estão prontos.</p>`;
 const relogio = () => { const r = el('ptRelogio'); if (r) r.textContent = new Date().toLocaleTimeString('pt-BR'); };
 relogio(); const timer = setInterval(() => { if (!el('ptRelogio')) clearInterval(timer); else relogio(); }, 1000);
 const doDia = () => tabela('pontoBatidas').todos().filter(b => b.funcionarioId === pontoEstado.func && dataDeBatida(b.em) === (gerente ? pontoEstado.dia : hoje())).sort((a, b) => a.em.localeCompare(b.em));
 const fmtBanco = () => {
  const mes = pontoEstado.mes, fech = tabFech().todos().find(x => x.funcionarioId === pontoEstado.func && x.mes === mes), sm = fech ? null : saldoDoMes(pontoEstado.func, mes), ant = saldoAcumuladoAntes(pontoEstado.func, mes);
  const saldo = fech ? fech.saldoMes : sm.saldo, acum = fech ? fech.acumulado : ant + sm.saldo, faltam = fech ? fech.semBatida : sm.semBatida;
  return `<div class="bloco"><h3>Banco de horas · ${mes.split('-').reverse().join('/')} ${fech ? '<small>(fechado por ' + esc(fech.fechadoPor) + ')</small>' : '<small>(aberto)</small>'}</h3>
   <p>Previsto ${fmtHoras((fech ? fech.previsto : sm.previsto) / 60)} · trabalhado ${fmtHoras((fech ? fech.trabalhado : sm.trabalhado) / 60)} · <b>saldo do mês ${fmtSaldo(saldo)}</b> · acumulado anterior ${fmtSaldo(ant)} · <b>acumulado ${fmtSaldo(acum)}</b>${faltam ? ` · ${faltam} dia(s) de escala sem batida` : ''}</p>
   ${admin ? `<div class="barra-ferramentas">${fech ? `<button class="btn-barra" id="ptReabrir" type="button">Reabrir o mês</button>` : `<button class="btn-barra primario" id="ptFechar" type="button">${bi.salvar}<span>Fechar o mês</span></button>`}</div>` : ''}
   <p class="muted">Saldo = horas trabalhadas − horas previstas pela escala. Diferenças de até 10 minutos no dia não contam. Depois de fechado, o mês não aceita batida manual, falta nem desconsideração. Compensação e pagamento do banco dependem de acordo e da convenção: confira com o contador.</p></div>`;
 };
 const desenhar = () => {
  const l = doDia(), dia = gerente ? pontoEstado.dia : hoje();
  if (document.activeElement?.id !== 'ptTipo') el('ptTipo').value = proximoTipo(batidasValidas().filter(b => b.funcionarioId === pontoEstado.func && dataDeBatida(b.em) === hoje()).sort((a, b) => a.em.localeCompare(b.em)));
  el('ptDiaTxt').textContent = `${dataBr(dia)} · ${fmtHoras(horasTrabalhadas(l.filter(b => !b.desconsiderada)))}`;
  el('ptLinhas').innerHTML = l.map(b => `<tr${b.desconsiderada ? ' class="muted"' : ''}><td>${rotuloNsr(b)}</td><td>${b.desconsiderada ? '<s>' + horaDe(b.em) + '</s>' : horaDe(b.em)}</td><td>${esc(b.tipo)}${b.desconsiderada ? `<br><small>Desconsiderada por ${esc(b.desconsiderada.por)}: ${esc(b.desconsiderada.motivo)}</small>` : ''}</td><td>${b.manual ? 'Manual' + (b.motivo ? ' · ' + esc(b.motivo) : '') : 'Relógio'}</td><td>${esc(b.usuario ?? '')}</td><td>${celulaFotoPonto(b)}</td><td><button class="btn-barra" data-cp="${esc(b.id)}" type="button">Comprovante</button>${gerente && !b.desconsiderada ? ` <button class="btn-barra" data-del="${esc(b.id)}" type="button">Desconsiderar</button>` : ''}</td></tr>`).join('');
  el('ptVazio').hidden = l.length > 0;
  const e = espelhoMensal(pontoEstado.func, pontoEstado.mes);
  el('ptEspelho').innerHTML = !e.f ? '' : `<p class="muted">${esc(e.f.nome)} · jornada de ${fmtHoras(e.jornada)} por dia${e.f.escala ? ' (escala ' + esc(e.f.escala) + ')' : ' (sem escala cadastrada: 8h)'}.</p>
   <div class="tabela-area"><table><thead><tr><th>Dia</th><th>Batidas</th><th>Horas</th><th>Extras</th></tr></thead><tbody>${e.linhas.map(l => `<tr><td>${dataBr(l.dia)}</td><td>${esc(l.batidas)}${l.aberto ? ' <b class="erro">(jornada aberta)</b>' : ''}</td><td class="num">${fmtHoras(l.horas)}</td><td class="num">${l.extra ? fmtHoras(l.extra) : ''}</td></tr>`).join('') || '<tr><td colspan="4">Sem batidas no mês.</td></tr>'}</tbody></table></div>
   <p><b>Total:</b> ${fmtHoras(e.total)} · extras ${fmtHoras(e.extras)} · ${e.linhas.length} dia(s) · ${e.faltas.length} falta(s) · atrasos ${e.atrasos} min</p>${admin ? previaPagamento(e) : ''}`;
  el('ptBanco').innerHTML = e.f ? fmtBanco() : '';
  if (admin && typeof desenharArquivosPonto === 'function' && el('ptArquivos').dataset.mes !== pontoEstado.mes) desenharArquivosPonto(el('ptArquivos'), pontoEstado);
  el('ptFechar')?.addEventListener('click', () => seguro('ponto-fechar', async () => { if (!(await confirmar(`Fechar o ponto de ${e.f.nome} em ${pontoEstado.mes.split('-').reverse().join('/')}? Depois disso o mês não aceita alterações.`, {titulo:'Fechar o mês', ok:'Fechar'}))) return; try { const r = fecharMesPonto(pontoEstado.func, pontoEstado.mes); aviso(`Mês fechado. Saldo ${fmtSaldo(r.saldoMes)}, acumulado ${fmtSaldo(r.acumulado)}.`); } catch (err) { aviso(textoOperacao(err), true); } desenhar(); }));
  el('ptReabrir')?.addEventListener('click', () => seguro('ponto-reabrir', async () => { if (!(await confirmar('Reabrir este mês? O saldo volta a ser calculado e as alterações voltam a ser permitidas.', {titulo:'Reabrir o mês', ok:'Reabrir', perigo:true}))) return; try { reabrirMesPonto(pontoEstado.func, pontoEstado.mes); aviso('Mês reaberto.'); } catch (err) { aviso(textoOperacao(err), true); } desenhar(); }));
 };
 el('ptFunc').onchange = e => { pontoEstado.func = e.target.value; desenhar(); };
 el('ptMes').onchange = e => { pontoEstado.mes = e.target.value || pontoEstado.mes; desenhar(); };
 el('ptBater').onclick = () => { const concluir = foto => seguro('ponto', () => { try { const r = registrarBatida(pontoEstado.func, el('ptTipo').value); if (foto) tabela('pontoFotos').salvar({batidaId:r.id, funcionarioId:r.funcionarioId ?? pontoEstado.func, em:r.em, foto}); aviso(`Batida registrada às ${horaDe(r.em)} · NSR ${rotuloNsr(r)}.`); if (pontoPrefs().comprovante) imprimirComprovantePonto(r); } catch (err) { aviso(err.message, true); } desenhar(); }); if (pontoPrefs().foto) capturarFotoPonto(concluir); else concluir(null); };
 if (gerente) {
  el('ptDia').onchange = e => { pontoEstado.dia = e.target.value || hoje(); desenhar(); };
  el('ptManual').onclick = () => seguro('ponto', () => {
   const motivo = el('ptMotivo').value.trim(), dia = el('ptDia').value, hora = el('ptHora').value;
   if (!motivo) { aviso('Informe a justificativa do lançamento manual.', true); el('ptMotivo').focus(); return; }
   if (!dia || !hora) { aviso('Informe o dia e a hora.', true); return; }
   try { registrarBatida(pontoEstado.func, el('ptTipo').value, {em:`${dia}T${hora}:00`, motivo, manual:true}); aviso('Batida lançada.'); el('ptMotivo').value = ''; } catch (err) { aviso(err.message, true); } desenhar();
  });
  el('ptAbono').onclick = () => abrirForm({titulo:`Abonar ${dataBr(el('ptDia').value)}`, ok:'Abonar', aviso:'O dia abonado não conta como hora prevista no banco de horas (feriado, atestado, folga combinada). As batidas do dia, se houver, continuam contando.', campos:[{n:'motivo', r:'Motivo', t:'texto', max:80, larga:true}],
   salvar:v => { abonarDia(pontoEstado.func, el('ptDia').value, v.motivo); return 'Dia abonado.'; }, depois:desenhar});
  el('ptFalta').onclick = () => seguro('ponto', () => { try { lancarFalta(pontoEstado.func, el('ptDia').value); aviso('Falta lançada.'); } catch (err) { aviso(err.message, true); } desenhar(); });
  el('ptLinhas').addEventListener('click', e => {
   const b = e.target.closest('[data-del]'); if (!b) return;
   abrirForm({titulo:'Desconsiderar batida', ok:'Desconsiderar', aviso:'A batida não é apagada: ela continua guardada, riscada, com a sua justificativa, e deixa de contar nas horas.', campos:[{n:'motivo', r:'Justificativa', t:'texto', max:120, larga:true}],
    salvar:v => { desconsiderarBatida(b.dataset.del, v.motivo); return 'Batida desconsiderada.'; }, depois:desenhar});
  });
 }
 el('ptLinhas').addEventListener('click', e => { const b = e.target.closest('[data-cp]'); if (b) imprimirComprovantePonto(tabela('pontoBatidas').porId(b.dataset.cp)); });
 el('ptComp').onchange = e => armazem.gravar('2kstore.cfg.ponto', {...pontoPrefs(), comprovante:e.target.checked});
 el('ptFoto').onchange = e => armazem.gravar('2kstore.cfg.ponto', {...pontoPrefs(), foto:e.target.checked});
 desenharTarefasPonto();
 el('ptFunc').addEventListener('change', () => setTimeout(desenharTarefasPonto, 0));
 el('ptDia').addEventListener('change', () => setTimeout(desenharTarefasPonto, 0));
 el('ptLinhas').addEventListener('click', e => { const im = e.target.closest('[data-foto]'); if (im) verFotoPonto(im.dataset.foto); });
 el('ptExportar').onclick = () => seguro('ponto-exportar', () => { const n = exportarMarcacoes(pontoEstado.mes); aviso(`${n} marcação(ões) exportada(s).`); });
 el('ptConferir').onclick = () => seguro('ponto-conferir', () => { const r = conferirIntegridade(); if (r.ok) aviso(`Integridade conferida: ${r.total} batida(s), nenhuma alteração.`); else abrirForm({titulo:'Conferência do ponto: problemas encontrados', aviso:'Estas batidas foram apagadas ou alteradas fora do sistema. Guarde esta lista.', campos:[{n:'r', r:'Problemas', t:'area', larga:true, padrao:r.problemas.join('\n'), obrig:false}], ok:'Fechar', salvar:() => 'Ok.'}); });
 el('ptImprimir').onclick = () => {
  const e = espelhoMensal(pontoEstado.func, pontoEstado.mes); if (!e.f) return;
  abrirRelatorio({titulo:'Espelho de ponto · ' + e.f.nome, arquivo:'espelho-de-ponto', subtitulo:'Mês ' + pontoEstado.mes.split('-').reverse().join('/') + ' · jornada ' + fmtHoras(e.jornada),
   colunas:[C('Dia'), C('Batidas'), C('Horas', 'num'), C('Extras', 'num')], linhas:e.linhas.map(l => [dataBr(l.dia), l.batidas, Math.round(l.horas * 100) / 100, Math.round(l.extra * 100) / 100]),
   resumo:[['Total de horas', fmtHoras(e.total)], ['Horas extras', fmtHoras(e.extras)], ['Faltas', String(e.faltas.length)], ['Atrasos', e.atrasos + ' min']]});
 };
 definirBusca('Procurando algo?', () => {});
 desenhar();
}
// Estimativa simples; o pagamento oficial depende de contrato, convenção e contador.
const pontoPrefs = () => ({comprovante:false, ...armazem.ler('2kstore.cfg.ponto', {})});
function previaPagamento(e) {
 const vh = e.f.valorHora || 0;
 if (!vh) return '<p class="muted">Para ver a prévia de pagamento, informe o valor da hora em Pessoas › Funcionários › Outros.</p>';
 const normais = Math.round(e.normais * vh), extras = Math.round(e.extras * vh * 1.5);
 return `<div class="bloco"><h3>Prévia de pagamento (estimativa)</h3><p>${fmtHoras(e.normais)} × ${brl(vh)} = ${brl(normais)}<br>${fmtHoras(e.extras)} extras × ${brl(vh)} com adicional de 50% = ${brl(extras)}<br><b>Total estimado: ${brl(normais + extras)}</b></p><p class="muted">Confira com seu contador: adicionais, descansos e encargos dependem do contrato.</p></div>`;
}

// ---------- campos novos no cadastro de funcionários e rotas ----------
const camposFunc = cadastros.funcionarios.campos;
if (!camposFunc.some(c => c.n === 'valorHora')) camposFunc.splice(camposFunc.findIndex(c => c.n === 'admissao'), 0, {n:'valorHora', r:'Valor da hora (R$)', t:'din', aba:'Outros'});
rota('pessoas/ponto', {nome:'Ponto', icone:'relogio', tipo:'custom', pai:'pessoas', tela:() => telaPonto('pessoas')});
// ---------- sincronização com o KFood (dez/2026): tarefas da escala e foto na batida ----------
// A foto fica numa tabela própria (pontoFotos, ligada pelo id da batida): o registro da batida é selado
// por NSR + hash encadeado e NUNCA é alterado — por isso nenhum campo novo entra em pontoBatidas.
function celulaFotoPonto(b) {
 const f = tabela('pontoFotos').todos().find(x => x.batidaId === b.id);
 return f ? `<img src="${f.foto}" data-foto="${b.id}" style="width:38px;height:38px;object-fit:cover;border-radius:6px;cursor:pointer" alt="Foto da batida" title="Clique para ampliar">` : '';
}
function verFotoPonto(batidaId) {
 const f = tabela('pontoFotos').todos().find(x => x.batidaId === batidaId); if (!f) return;
 const d = document.createElement('dialog'); d.className = 'dialogo';
 d.innerHTML = `<h3>Foto da batida</h3><img src="${f.foto}" style="max-width:100%;border-radius:8px" alt="Foto da batida"><div class="acoes"><button type="button" class="botao" id="vfFechar">Fechar</button></div>`;
 document.body.append(d); d.showModal(); d.querySelector('#vfFechar').onclick = () => { d.close(); d.remove(); };
}
function capturarFotoPonto(concluir) {
 if (!navigator.mediaDevices?.getUserMedia) return concluir(null);
 navigator.mediaDevices.getUserMedia({video:{facingMode:'user'}, audio:false}).then(stream => {
  const d = document.createElement('dialog'); d.className = 'dialogo';
  d.innerHTML = `<h3>Foto da batida</h3><video id="cfVideo" autoplay playsinline style="width:100%;border-radius:8px;background:#000"></video><div class="acoes"><button type="button" class="botao" id="cfSem">Sem foto</button><button type="button" class="botao primario" id="cfOk">Capturar e registrar</button></div>`;
  document.body.append(d); d.showModal();
  const video = d.querySelector('#cfVideo'); video.srcObject = stream;
  let feito = false;
  const fechar = foto => { if (feito) return; feito = true; try { stream.getTracks().forEach(t => t.stop()); } catch (e) {} try { d.close(); } catch (e) {} d.remove(); concluir(foto); };
  d.querySelector('#cfSem').onclick = () => fechar(null);
  d.querySelector('#cfOk').onclick = () => { const c = document.createElement('canvas'); const es = Math.min(1, 320 / (video.videoWidth || 320)); c.width = Math.max(1, Math.round((video.videoWidth || 320) * es)); c.height = Math.max(1, Math.round((video.videoHeight || 240) * es)); c.getContext('2d').drawImage(video, 0, 0, c.width, c.height); fechar(c.toDataURL('image/jpeg', 0.72)); };
  d.addEventListener('cancel', () => fechar(null));
 }).catch(() => { aviso('Câmera indisponível — a batida será registrada sem foto.', true); concluir(null); });
}
// Tarefas da equipe ligadas à escala: a definição é por escala (tabela escalaTarefas) e a marcação do dia
// fica em pontoTarefas (data + funcionário + tarefa) — nada disso toca nas batidas seladas.
function desenharTarefasPonto() {
 const alvo = el('ptTarefas'); if (!alvo) return;
 const funcs = tabela('funcionarios').todos().filter(f => f.ativo !== false);
 const f = funcs.find(x => x.id === pontoEstado.func) ?? funcs[0];
 const dia = pontoEstado.dia, es = f ? escalaDe(f) : null, gerente = pode('funcionarios');
 const escalas = tabela('escalas').todos();
 const defs = es ? tabela('escalaTarefas').todos().filter(t => t.escalaId === es.id) : [];
 const feitas = f ? tabela('pontoTarefas').todos().filter(t => t.data === dia && t.funcionarioId === f.id) : [];
 alvo.innerHTML = `<h3>Tarefas da equipe · escala</h3>` +
  (!f ? '<p class="muted">Cadastre um funcionário para ver as tarefas.</p>' : !es ? `<p class="muted">${esc(f.nome)} não está ligado a uma escala — as tarefas são definidas por escala (Funcionários › Escalas).</p>` :
  defs.length ? defs.map(t => { const m = feitas.find(x => x.tarefaId === t.id); return `<label style="display:flex;align-items:center;gap:6px;margin:4px 0;cursor:pointer"><input type="checkbox" data-tarefa="${t.id}" ${m?.feita ? 'checked' : ''}> ${esc(t.tarefa)}${m?.feita && m.por ? ` <small class="muted">· feita por ${esc(m.por)}</small>` : ''}${gerente ? ` <button type="button" class="btn-barra" data-tarefa-del="${t.id}">Excluir</button>` : ''}</label>`; }).join('') : '<p class="muted">Nenhuma tarefa definida para esta escala.</p>') +
  (gerente ? `<div class="barra-ferramentas"><label>Escala <select id="ptTarEscala">${escalas.map(e => `<option value="${e.id}" ${es && e.id === es.id ? 'selected' : ''}>${esc(e.descricao)}</option>`).join('')}</select></label><label style="flex:1">Nova tarefa <input id="ptTarTexto" placeholder="Ex.: Conferir a validade das etiquetas"></label><button type="button" class="btn-barra" id="ptTarAdd">Adicionar tarefa</button></div>` : '');
 if (!f) return;
 alvo.querySelectorAll('[data-tarefa]').forEach(cx => cx.onchange = () => { const t = tabela('pontoTarefas'), atual = t.todos().find(x => x.data === dia && x.funcionarioId === f.id && x.tarefaId === cx.dataset.tarefa); t.salvar({id:atual?.id, data:dia, funcionarioId:f.id, tarefaId:cx.dataset.tarefa, feita:cx.checked, por:cx.checked ? ((typeof sessaoAtual === 'function' && sessaoAtual()?.nome) || '') : '', em:new Date().toISOString()}); });
 alvo.querySelectorAll('[data-tarefa-del]').forEach(b => b.onclick = () => { tabela('escalaTarefas').remover(b.dataset.tarefaDel); desenharTarefasPonto(); });
 const add = alvo.querySelector('#ptTarAdd');
 if (add) add.onclick = () => { const texto = alvo.querySelector('#ptTarTexto').value.trim(), escalaId = alvo.querySelector('#ptTarEscala').value; if (!texto || !escalaId) return aviso('Escreva a tarefa e escolha a escala.'); tabela('escalaTarefas').salvar({escalaId, tarefa:texto}); desenharTarefasPonto(); };
}
