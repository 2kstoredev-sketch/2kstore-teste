'use strict';
// Suporte remoto com RustDesk: descobre o ID da máquina, aplica o servidor próprio da K'INFOR, define a senha fixa e abre o programa.
const {execFile, spawn} = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const win = process.platform === 'win32';
function candidatos(cfg) {
 const l = [cfg.exe];
 if (win) { for (const b of [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs')]) if (b) l.push(path.join(b, 'RustDesk', 'rustdesk.exe')); }
 else l.push('/usr/bin/rustdesk', '/usr/local/bin/rustdesk', '/Applications/RustDesk.app/Contents/MacOS/RustDesk');
 return l.filter(Boolean);
}
const achar = cfg => candidatos(cfg).find(c => { try { return fs.statSync(c).isFile(); } catch { return false; } }) || '';
const rodar = (exe, args, ms = 15000) => new Promise(ok => execFile(exe, args, {timeout:ms, windowsHide:true}, (err, out, errout) => ok({err, saida:String(out || '').trim(), erroTxt:String(errout || '').trim()})));
// Plano B para o ID: o RustDesk grava no arquivo de configuração (o executável do Windows nem sempre escreve no terminal).
function idDoArquivo() {
 const l = [];
 if (win) l.push('C:\\Windows\\ServiceProfiles\\LocalService\\AppData\\Roaming\\RustDesk\\config\\RustDesk.toml', path.join(process.env.APPDATA || '', 'RustDesk', 'config', 'RustDesk.toml'));
 else l.push(path.join(os.homedir(), '.config', 'rustdesk', 'RustDesk.toml'), '/root/.config/rustdesk/RustDesk.toml');
 for (const a of l) { try { const m = /^\s*id\s*=\s*['"]([^'"]+)['"]/m.exec(fs.readFileSync(a, 'utf8')); if (m) return m[1]; } catch {} }
 return '';
}
const senhaAleatoria = () => crypto.randomBytes(9).toString('base64').replace(/[^A-Za-z0-9]/g, '').slice(0, 10);
function criar(cfgRust, salvar) {
 const exe = () => achar(cfgRust);
 async function obterId() {
  const e = exe(); if (!e) return '';
  const r = await rodar(e, ['--get-id']);
  const lido = /\d{6,12}/.exec(r.saida.replace(/\s/g, ''));
  return lido ? lido[0] : idDoArquivo();
 }
 return {
  exe,
  async info() { const e = exe(); return {instalado:!!e, exe:e, id:e ? await obterId() : '', senha:!!cfgRust.senhaFixa, servidor:!!cfgRust.configString}; },
  async preparar() { // aplica o servidor próprio, garante a senha fixa e devolve ID + senha
   const e = exe(); if (!e) throw new Error('O RustDesk não está instalado nesta máquina. Instale o RustDesk e tente de novo.');
   const passos = [];
   if (cfgRust.configString) { const r = await rodar(e, ['--config', cfgRust.configString]); passos.push(r.err ? 'servidor próprio: falhou' : 'servidor próprio aplicado'); }
   if (!cfgRust.senhaFixa) { cfgRust.senhaFixa = senhaAleatoria(); salvar(); }
   const r = await rodar(e, ['--password', cfgRust.senhaFixa]); passos.push(r.err ? 'senha: falhou (rode o serviço como administrador)' : 'senha fixa aplicada');
   const id = await obterId();
   return {id, senha:cfgRust.senhaFixa, passos, ok:!!id};
  },
  abrir() { const e = exe(); if (!e) throw new Error('O RustDesk não está instalado nesta máquina.'); spawn(e, [], {detached:true, stdio:'ignore', windowsHide:false}).unref(); }
 };
}
module.exports = {criar, senhaAleatoria};
