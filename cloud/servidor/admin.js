// Cria (uma vez) o usuário da K'INFOR na 2Kcloud e mostra a senha.  BANCO=... node cloud/servidor/admin.js email@kinfor.com.br
'use strict';
const path = require('node:path'), bd = require('./bd'), seg = require('./seguranca'), S = require('./servidor');
const email = process.argv[2];
if (!/^\S+@\S+\.\S+$/.test(email || '')) { console.error('Informe o e-mail.'); process.exit(1); }
const db = bd.abrir(process.env.BANCO || path.join(__dirname, '..', 'dados', 'cloud.db')), senha = seg.senhaProvisoria();
if (S.garantirAdmin(db, email, senha)) console.log(`Usuário K'INFOR: ${email}\nSenha: ${senha}`);
else console.log('O usuário da K\'INFOR já existe (senha mantida).');
