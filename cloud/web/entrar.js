'use strict';
document.getElementById('f').onsubmit = async e => {
 e.preventDefault(); const f = e.target, msg = document.getElementById('msg'); msg.textContent = '';
 f.querySelector('button').disabled = true;
 try {
  const r = await fetch('/api/entrar', {method:'POST', headers:{'content-type':'application/json', 'x-2k':'1'}, body:JSON.stringify({email:f.email.value, senha:f.senha.value})});
  const j = await r.json(); if (!r.ok) throw new Error(j.erro || 'Não foi possível entrar.');
  location.href = '/';
 } catch (er) { msg.textContent = er.message; f.querySelector('button').disabled = false; }
};
