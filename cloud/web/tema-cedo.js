'use strict';
// Aplica a paleta escolhida antes de a página aparecer (evita piscar a tela clara no tema escuro).
(() => { try { const t = (TEMAS.find(x => x.id === localStorage.getItem('cloud.tema')) ?? TEMAS.find(x => x.id === 'claro')).tela, r = document.documentElement.style;
 for (const [k, v] of Object.entries({'--roxo':t.pri, '--roxo2':t.pri2, '--tx':t.tx, '--tx2':t.tx2, '--borda':t.borda, '--fundo':t.fundo, '--cartao':t.cartao, '--cabec':t.cabec, '--priTx':t.priTx, '--ok':t.ok, '--okf':t.okf, '--erro':t.erro, '--errof':t.errof, '--av':t.av, '--avf':t.avf})) r.setProperty(k, v);
 const c = localStorage.getItem('cloud.cantos'); if (c && c !== 'tema') document.documentElement.dataset.cantos = c; } catch {} })();
