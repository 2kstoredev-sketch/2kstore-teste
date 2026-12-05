// Gerador de QR Code (modelo 2, modo byte, correção de erro nível M, versões 1 a 10): QR da NFC-e na 2kStore e na 2Kcloud.
// Feito sem biblioteca externa, seguindo a norma ISO/IEC 18004. Cabe um endereço de até 213 bytes.
'use strict';
const QR = (() => {
  // Por versão (nível M): códigos de correção por bloco e blocos de dados [quantidade, tamanho].
  const TABELA = [null,
    [10, [[1, 16]]], [16, [[1, 28]]], [26, [[1, 44]]], [18, [[2, 32]]], [24, [[2, 43]]],
    [16, [[4, 27]]], [18, [[4, 31]]], [22, [[2, 38], [2, 39]]], [22, [[3, 36], [2, 37]]], [26, [[4, 43], [1, 44]]]];
  const ALINHAMENTO = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];

  const bit = (x, i) => ((x >>> i) & 1) !== 0;
  function mult(x, y) { // multiplicação no corpo GF(256), polinômio 0x11D
    let z = 0;
    for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x; }
    return z;
  }
  function divisor(grau) {
    const r = new Array(grau - 1).fill(0); r.push(1);
    let raiz = 1;
    for (let i = 0; i < grau; i++) {
      for (let j = 0; j < r.length; j++) { r[j] = mult(r[j], raiz); if (j + 1 < r.length) r[j] ^= r[j + 1]; }
      raiz = mult(raiz, 0x02);
    }
    return r;
  }
  function resto(dados, div) {
    const r = div.map(() => 0);
    for (const b of dados) { const f = b ^ r.shift(); r.push(0); div.forEach((c, i) => { r[i] ^= mult(c, f); }); }
    return r;
  }

  function gerar(texto) {
    const bytes = Array.from(new TextEncoder().encode(String(texto)));
    let versao = 1;
    const capacidade = v => TABELA[v][1].reduce((s, [n, t]) => s + n * t, 0);
    while (versao <= 10 && 4 + (versao < 10 ? 8 : 16) + bytes.length * 8 > capacidade(versao) * 8) versao++;
    if (versao > 10) throw new Error('Endereço longo demais para o QR Code.');
    const tam = versao * 4 + 17;
    const mod = Array.from({ length: tam }, () => new Array(tam).fill(false));
    const fixo = Array.from({ length: tam }, () => new Array(tam).fill(false));
    const marcar = (x, y, escuro) => { mod[y][x] = escuro; fixo[y][x] = true; };

    // Padrões de função: sincronismo, localizadores, alinhamento, formato e versão.
    for (let i = 0; i < tam; i++) { marcar(6, i, i % 2 === 0); marcar(i, 6, i % 2 === 0); }
    const localizador = (x, y) => {
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
        const d = Math.max(Math.abs(dx), Math.abs(dy)), xx = x + dx, yy = y + dy;
        if (xx >= 0 && xx < tam && yy >= 0 && yy < tam) marcar(xx, yy, d !== 2 && d !== 4);
      }
    };
    localizador(3, 3); localizador(tam - 4, 3); localizador(3, tam - 4);
    const pos = ALINHAMENTO[versao], ult = pos.length - 1;
    pos.forEach((a, i) => pos.forEach((b, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === ult) || (i === ult && j === 0)) return;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) marcar(a + dx, b + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }));
    const formato = mascara => {
      const dado = (0 << 3) | mascara; // nível M = 00
      let r = dado;
      for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
      const b = ((dado << 10) | r) ^ 0x5412;
      for (let i = 0; i <= 5; i++) marcar(8, i, bit(b, i));
      marcar(8, 7, bit(b, 6)); marcar(8, 8, bit(b, 7)); marcar(7, 8, bit(b, 8));
      for (let i = 9; i < 15; i++) marcar(14 - i, 8, bit(b, i));
      for (let i = 0; i < 8; i++) marcar(tam - 1 - i, 8, bit(b, i));
      for (let i = 8; i < 15; i++) marcar(8, tam - 15 + i, bit(b, i));
      marcar(8, tam - 8, true);
    };
    formato(0);
    if (versao >= 7) {
      let r = versao;
      for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25);
      const b = (versao << 12) | r;
      for (let i = 0; i < 18; i++) { const a = tam - 11 + (i % 3), c = Math.floor(i / 3); marcar(a, c, bit(b, i)); marcar(c, a, bit(b, i)); }
    }

    // Dados: modo byte + tamanho + bytes, terminador e preenchimento.
    const [ecc, grupos] = TABELA[versao], totalDados = capacidade(versao);
    const bits = [];
    const por = (v, n) => { for (let i = n - 1; i >= 0; i--) bits.push((v >>> i) & 1); };
    por(0b0100, 4); por(bytes.length, versao < 10 ? 8 : 16); bytes.forEach(b => por(b, 8));
    por(0, Math.min(4, totalDados * 8 - bits.length));
    por(0, (8 - bits.length % 8) % 8);
    for (let p = 0xec; bits.length < totalDados * 8; p ^= 0xec ^ 0x11) por(p, 8);
    const cw = [];
    for (let i = 0; i < bits.length; i += 8) cw.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));

    // Blocos, correção de erro (Reed-Solomon) e intercalação.
    const blocos = [], div = divisor(ecc);
    let k = 0;
    grupos.forEach(([n, t]) => { for (let i = 0; i < n; i++) { const d = cw.slice(k, k + t); k += t; blocos.push({ d, e: resto(d, div) }); } });
    const final = [];
    const maior = Math.max(...blocos.map(b => b.d.length));
    for (let i = 0; i < maior; i++) blocos.forEach(b => { if (i < b.d.length) final.push(b.d[i]); });
    for (let i = 0; i < ecc; i++) blocos.forEach(b => final.push(b.e[i]));

    // Desenha os dados em zigue-zague.
    let i = 0;
    for (let dir = tam - 1; dir >= 1; dir -= 2) {
      if (dir === 6) dir = 5;
      for (let v = 0; v < tam; v++) for (let j = 0; j < 2; j++) {
        const x = dir - j, subindo = ((dir + 1) & 2) === 0, y = subindo ? tam - 1 - v : v;
        if (!fixo[y][x] && i < final.length * 8) { mod[y][x] = bit(final[i >>> 3], 7 - (i & 7)); i++; }
      }
    }

    // Escolhe a máscara com menor penalidade.
    const MASCARAS = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, x => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
      (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => (x * y) % 2 + (x * y) % 3 === 0,
      (x, y) => ((x * y) % 2 + (x * y) % 3) % 2 === 0, (x, y) => ((x + y) % 2 + (x * y) % 3) % 2 === 0];
    const aplicar = m => { for (let y = 0; y < tam; y++) for (let x = 0; x < tam; x++) if (!fixo[y][x] && MASCARAS[m](x, y)) mod[y][x] = !mod[y][x]; };
    const penalidade = () => {
      let p = 0;
      const linhas = [...mod, ...mod[0].map((_, x) => mod.map(l => l[x]))];
      for (const l of linhas) {
        let n = 1;
        for (let x = 1; x <= l.length; x++) {
          if (x < l.length && l[x] === l[x - 1]) n++;
          else { if (n >= 5) p += n - 2; n = 1; }
        }
        const s = l.map(v => v ? 1 : 0).join('');
        for (const padrao of ['10111010000', '00001011101']) { let a = s.indexOf(padrao); while (a >= 0) { p += 40; a = s.indexOf(padrao, a + 1); } }
      }
      for (let y = 0; y < tam - 1; y++) for (let x = 0; x < tam - 1; x++) { const c = mod[y][x]; if (c === mod[y][x + 1] && c === mod[y + 1][x] && c === mod[y + 1][x + 1]) p += 3; }
      const escuros = mod.flat().filter(Boolean).length;
      p += Math.floor(Math.abs(escuros * 20 - tam * tam * 10) / (tam * tam)) * 10;
      return p;
    };
    let melhor = 0, menor = Infinity;
    for (let m = 0; m < 8; m++) { aplicar(m); formato(m); const p = penalidade(); if (p < menor) { menor = p; melhor = m; } aplicar(m); }
    aplicar(melhor); formato(melhor);
    return mod;
  }

  // SVG com margem de 4 módulos (zona de silêncio exigida pela norma).
  function svg(texto, { margem = 4, cor = '#000', fundo = '#fff' } = {}) {
    const m = gerar(texto), t = m.length + margem * 2;
    let d = '';
    m.forEach((l, y) => l.forEach((v, x) => { if (v) d += `M${x + margem} ${y + margem}h1v1h-1z`; }));
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${t} ${t}" shape-rendering="crispEdges" role="img" aria-label="QR Code"><rect width="${t}" height="${t}" fill="${fundo}"/><path d="${d}" fill="${cor}"/></svg>`;
  }
  // Imagem PNG (data URL) para baixar.
  function png(texto, px = 1024) {
    const m = gerar(texto), t = m.length + 8, c = document.createElement('canvas'), e = Math.floor(px / t);
    c.width = c.height = e * t;
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000';
    m.forEach((l, y) => l.forEach((v, x) => { if (v) g.fillRect((x + 4) * e, (y + 4) * e, e, e); }));
    return c.toDataURL('image/png');
  }
  return { gerar, svg, png };
})();
if (typeof module !== 'undefined') module.exports = QR;
