'use strict';
// Consultas a APIs públicas e gratuitas (sem chave). Todas rodam no navegador do usuário, com tempo limite, cache local
// e uma segunda fonte quando a primeira falha. Sem internet, o sistema continua funcionando: o usuário digita à mão.
//   CNPJ:       BrasilAPI (brasilapi.com.br)  → reserva: CNPJá aberta (open.cnpja.com); a inscrição estadual vem da CNPJ.ws (publica.cnpj.ws)
//   CEP:        BrasilAPI CEP v2              → reserva: ViaCEP (traz o código IBGE do município)
//   Município:  IBGE Localidades (servicodados.ibge.gov.br) → código IBGE de 7 dígitos exigido na nota fiscal
//   NCM:        BrasilAPI (já usada no cadastro de produto)
//   Bancos:     BrasilAPI (código e nome do banco)
//   Feriados:   BrasilAPI (feriados nacionais)
const apiCache = {
 ler(k) { try { const o = JSON.parse(localStorage.getItem('2kstore.apicache.' + k)); return o && Date.now() - o.t < o.ttl ? o.v : null; } catch { return null; } },
 gravar(k, v, ttlDias = 30) { try { localStorage.setItem('2kstore.apicache.' + k, JSON.stringify({t:Date.now(), ttl:ttlDias * 864e5, v})); } catch { /* cache é só conveniência */ } }
};
async function buscarJson(url, ms = 8000) {
 const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
 try {
  const r = await fetch(url, {signal:ctl.signal});
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return await r.json();
 } finally { clearTimeout(t); }
}
async function primeiraFonte(fontes) {
 let ultimo = null, algumaRespondeu = false;
 for (const f of fontes) {
  try { const d = await f(); algumaRespondeu = true; if (d) return d; } catch (e) { ultimo = e; }
 }
 if (!algumaRespondeu) throw new Error('Sem acesso às consultas pela internet agora. Preencha à mão.' + (ultimo ? '' : ''));
 return null;
}
const limpaTxt = v => String(v ?? '').replace(/\s+/g, ' ').trim();

// ---------- CNPJ ----------
function validaCnpj(c) {
 c = soDigitos(c); if (c.length !== 14 || /^(\d)\1+$/.test(c)) return false;
 const dv = n => { let s = 0, p = n - 7; for (let i = 0; i < n; i++) { s += Number(c[i]) * p--; if (p < 2) p = 9; } const r = s % 11; return r < 2 ? 0 : 11 - r; };
 return dv(12) === Number(c[12]) && dv(13) === Number(c[13]);
}
function validaCpf(c) {
 c = soDigitos(c); if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false;
 const dv = n => { let s = 0; for (let i = 0; i < n; i++) s += Number(c[i]) * (n + 1 - i); const r = (s * 10) % 11; return r === 10 ? 0 : r; };
 return dv(9) === Number(c[9]) && dv(10) === Number(c[10]);
}
async function consultarCnpj(cnpj) {
 cnpj = soDigitos(cnpj);
 if (!validaCnpj(cnpj)) throw new Error('CNPJ inválido. Confira os 14 números.');
 const guardado = apiCache.ler('cnpj.' + cnpj); if (guardado?.ie) return guardado; // cache antigo, sem IE, é buscado de novo
 const d = await primeiraFonte([
  async () => { const j = await buscarJson('https://brasilapi.com.br/api/cnpj/v1/' + cnpj); return j && {razao:limpaTxt(j.razao_social), fantasia:limpaTxt(j.nome_fantasia), cep:soDigitos(j.cep), logradouro:limpaTxt(`${j.descricao_tipo_de_logradouro ?? ''} ${j.logradouro ?? ''}`), numero:limpaTxt(j.numero), complemento:limpaTxt(j.complemento), bairro:limpaTxt(j.bairro), cidade:limpaTxt(j.municipio), uf:limpaTxt(j.uf), ibge:soDigitos(j.codigo_municipio_ibge ?? ''), telefone:soDigitos(j.ddd_telefone_1 ?? ''), email:limpaTxt(j.email), situacao:limpaTxt(j.descricao_situacao_cadastral), ie:''}; },
  async () => { const j = await buscarJson('https://open.cnpja.com/office/' + cnpj); return j && {razao:limpaTxt(j.company?.name), fantasia:limpaTxt(j.alias), cep:soDigitos(j.address?.zip), logradouro:limpaTxt(j.address?.street), numero:limpaTxt(j.address?.number), complemento:limpaTxt(j.address?.details), bairro:limpaTxt(j.address?.district), cidade:limpaTxt(j.address?.city), uf:limpaTxt(j.address?.state), ibge:soDigitos(j.address?.municipality ?? ''), telefone:soDigitos(`${j.phones?.[0]?.area ?? ''}${j.phones?.[0]?.number ?? ''}`), email:limpaTxt(j.emails?.[0]?.address), situacao:limpaTxt(j.status?.text), ie:''}; }
 ]);
 if (!d) throw new Error('CNPJ não encontrado nas consultas públicas.');
 // A inscrição estadual não vem da Receita (BrasilAPI/CNPJá): quem publica é a CNPJ.ws, a partir das bases das SEFAZ.
 // É só um complemento da consulta — se essa fonte falhar, o restante dos dados continua valendo.
 if (!d.ie) { try { const j = await buscarJson('https://publica.cnpj.ws/cnpj/' + cnpj); const est = j?.estabelecimento, ies = est?.inscricoes_estaduais ?? [], ativa = ies.find(x => x.ativo && x.estado?.sigla === est?.estado?.sigla) ?? ies.find(x => x.ativo) ?? ies[0]; if (ativa?.inscricao_estadual) d.ie = soDigitos(ativa.inscricao_estadual); } catch { /* sem IE desta vez */ } }
 apiCache.gravar('cnpj.' + cnpj, d, 7); return d;
}

// ---------- CEP ----------
async function consultarCep(cep) {
 cep = soDigitos(cep);
 if (cep.length !== 8) throw new Error('O CEP tem 8 números.');
 const guardado = apiCache.ler('cep.' + cep); if (guardado) return guardado;
 const d = await primeiraFonte([
  async () => { const j = await buscarJson('https://brasilapi.com.br/api/cep/v2/' + cep); return j && j.city && {cep, logradouro:limpaTxt(j.street), bairro:limpaTxt(j.neighborhood), cidade:limpaTxt(j.city), uf:limpaTxt(j.state), ibge:''}; },
  async () => { const j = await buscarJson('https://viacep.com.br/ws/' + cep + '/json/'); return j && !j.erro && {cep, logradouro:limpaTxt(j.logradouro), bairro:limpaTxt(j.bairro), cidade:limpaTxt(j.localidade), uf:limpaTxt(j.uf), ibge:soDigitos(j.ibge)}; }
 ]);
 if (!d) throw new Error('CEP não encontrado.');
 apiCache.gravar('cep.' + cep, d, 90); return d;
}

// ---------- município (código IBGE de 7 dígitos) ----------
async function municipiosDaUf(uf) {
 uf = String(uf).toUpperCase();
 const g = apiCache.ler('mun.' + uf); if (g) return g;
 const j = await primeiraFonte([
  async () => { const l = await buscarJson(`https://servicodados.ibge.gov.br/api/v1/localidades/estados/${uf}/municipios`, 15000); return l?.length && l.map(m => ({id:String(m.id), nome:m.nome})); },
  async () => { const l = await buscarJson(`https://brasilapi.com.br/api/ibge/municipios/v1/${uf}?providers=dados-abertos-br,gov,wikipedia`, 15000); return l?.length && l.map(m => ({id:String(m.codigo_ibge), nome:m.nome})); }
 ]);
 if (!j) throw new Error('Não achei os municípios desta UF.');
 apiCache.gravar('mun.' + uf, j, 365); return j;
}
async function codigoIbge(cidade, uf) {
 const alvo = norm(cidade).replace(/[^a-z0-9]/g, ''), achou = (await municipiosDaUf(uf)).find(m => norm(m.nome).replace(/[^a-z0-9]/g, '') === alvo);
 return achou?.id ?? '';
}

// ---------- bancos e feriados ----------
async function listarBancos() {
 const g = apiCache.ler('bancos'); if (g) return g;
 const l = await primeiraFonte([async () => { const j = await buscarJson('https://brasilapi.com.br/api/banks/v1', 15000); return j?.length && j.filter(b => b.code != null).map(b => ({codigo:String(b.code).padStart(3, '0'), nome:limpaTxt(b.name)})); }]);
 if (!l) throw new Error('Lista de bancos indisponível.');
 apiCache.gravar('bancos', l, 90); return l;
}
async function nomeDoBanco(codigo) { try { return (await listarBancos()).find(b => b.codigo === String(codigo).padStart(3, '0'))?.nome ?? ''; } catch { return ''; } }
async function feriadosDoAno(ano) {
 const g = apiCache.ler('feriados.' + ano); if (g) return g;
 const l = await primeiraFonte([async () => { const j = await buscarJson('https://brasilapi.com.br/api/feriados/v1/' + ano); return j?.length && j.map(f => ({data:f.date, nome:f.name})); }]);
 if (!l) throw new Error('Feriados indisponíveis.');
 apiCache.gravar('feriados.' + ano, l, 365); return l;
}

// Preenche campos de um formulário com o resultado (usado nas telas de nota fiscal).
function preencherForm(form, mapa, dados) { for (const [campo, chave] of Object.entries(mapa)) { const e = form.elements[campo]; if (e && dados[chave]) e.value = dados[chave]; } }
