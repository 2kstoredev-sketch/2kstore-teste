'use strict';
// Ícones de linha usados nos blocos, botões e rodapé.
const svg = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const ic = {
 casa:svg('M3 11l9-8 9 8 M5 10v10h5v-6h4v6h5V10'),
 cubo:svg('M12 3l8 4.5v9L12 21l-8-4.5v-9z M4 7.5l8 4.5 8-4.5 M12 12v9'),
 pessoas:svg('M9 11a3 3 0 100-6 3 3 0 000 6z M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6 M16 5.5a2.5 2.5 0 010 5 M17 14.2c2.2.5 4 2.4 4 5.8'),
 vendas:svg('M3 4h2l2.4 11h10.2L20 7H6.2 M9 20a1 1 0 100-2 1 1 0 000 2z M17 20a1 1 0 100-2 1 1 0 000 2z'),
 financeiro:svg('M12 21a9 9 0 100-18 9 9 0 000 18z M14.5 9.5c-.5-.8-1.4-1.2-2.5-1.2-1.5 0-2.5.8-2.5 1.9 0 2.7 5 1.3 5 4 0 1.100-1 1.900-2.500 1.900-1.100 0-2.100-.4-2.600-1.200 M12 6.5v1.8 M12 15.7v1.8'),
 estoque:svg('M3 8h18v12H3z M2 4h20v4H2z M10 12h4'),
 notas:svg('M6 3h8l4 4v14H6z M14 3v4h4 M9 12h6 M9 16h6'),
 config:svg('M12 15a3 3 0 100-6 3 3 0 000 6z M12 2v3 M12 19v3 M2 12h3 M19 12h3 M4.9 4.9l2.1 2.1 M17 17l2.1 2.1 M19.1 4.9L17 7 M7 17l-2.1 2.1'),
 categorias:svg('M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M13 13h7v7h-7z'),
 unidades:svg('M3 17L17 3l4 4L7 21z M7 13l2 2 M10 10l2 2 M13 7l2 2'),
 similares:svg('M8 8h12v12H8z M4 16V4h12'),
 etiquetas:svg('M3 12V4h8l10 10-8 8z M7.5 8h.01'),
 impEstadual:svg('M6 3h9l4 4v14H6z M9.500 17.500l5-6 M9.500 12h.01 M14.500 17h.01'),
 impFederal:svg('M3 10l9-6 9 6H3z M5 10v8 M9 10v8 M15 10v8 M19 10v8 M3 20h18'),
 listagem:svg('M8 6h13 M8 12h13 M8 18h13 M3 6h.01 M3 12h.01 M3 18h.01'),
 local:svg('M12 21s7-6.2 7-11a7 7 0 10-14 0c0 4.8 7 11 7 11z M12 12a2.500 2.500 0 100-5 2.500 2.500 0 000 5z'),
 marcas:svg('M12 14a5 5 0 100-10 5 5 0 000 10z M8.500 13.500L7 21l5-3 5 3-1.500-7.500'),
 componentes:svg('M12 3l9 5-9 5-9-5z M3 12.500l9 5 9-5 M3 17l9 5 9-5'),
 fracionar:svg('M12 3a9 9 0 109 9h-9z M15 3.500A9 9 0 0120.500 9H15z'),
 setores:svg('M4 21V9l8-5 8 5v12 M9 21v-6h6v6'),
 mais:svg('M12 5v14 M5 12h14'),
 voltar:svg('M12 21a9 9 0 100-18 9 9 0 000 18z M13 8l-4 4 4 4 M9 12h7'),
 usuario:'<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.400 3.600-7 8-7s8 2.600 8 7z"/></svg>',
 olho:svg('M2 12s3.500-7 10-7 10 7 10 7-3.500 7-10 7S2 12 2 12z M12 15a3 3 0 100-6 3 3 0 000 6z'),
 olhoOff:svg('M3 3l18 18 M10.600 5.100A10 10 0 0112 5c6.500 0 10 7 10 7a17 17 0 01-3.200 4.200 M6.600 6.600C3.700 8.500 2 12 2 12s3.500 7 10 7a9.700 9.700 0 004.400-1 M9.900 9.900a3 3 0 004.200 4.200'),
 instagram:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.3" cy="6.7" r=".8" fill="currentColor"/></svg>',
 site:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18 M12 3c3.500 3.500 3.500 14.500 0 18 M12 3c-3.500 3.500-3.500 14.500 0 18"/></svg>',
 whatsapp:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M3.500 20.500l1.400-4.300A8.500 8.500 0 1 1 8 19.200z"/><path d="M9 8.500c0 3.500 3 6.500 6.500 6.500l.8-1.700-1.800-.9-.9.800c-1-.4-1.800-1.200-2.200-2.200l.8-.9-.9-1.800z"/></svg>'
};
// Botões da barra de ferramentas das telas (ícone + texto).
const bi = {
 novo:svg('M12 5v14 M5 12h14'), alterar:svg('M4 20h4L19 9l-4-4L4 16z M13 7l4 4'), excluir:svg('M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13'),
 duplicar:svg('M8 8h12v12H8z M4 16V4h12'), etiqueta:svg('M3 12V4h8l10 10-8 8z M7.500 8h.01'), cartaz:svg('M5 3h14v18H5z M8 8h8 M8 12h8 M8 16h5'),
 exportar:svg('M12 3v12 M7 10l5 5 5-5 M4 21h16'), salvar:svg('M5 13l4 4L19 7'), cancelar:svg('M6 6l12 12 M18 6L6 18'),
 estoque:svg('M3 7l9-4 9 4-9 4z M3 7v10l9 4 9-4V7 M12 11v10'), imprimir:svg('M7 9V3h10v6 M7 17H4V9h16v8h-3 M7 14h10v7H7z'), lupa:svg('M11 18a7 7 0 100-14 7 7 0 000 14z M21 21l-5-5')
};

// Marca "2kStore" com o K em mosaico colorido, como na logomarca. O tamanho acompanha a fonte do texto ao redor.
const marcaK = `<svg class="marca-k" viewBox="0 0 64 80" aria-hidden="true" focusable="false"><g class="k-pecas">
 <polygon class="p1" points="4,0 22,0 4,40" fill="#2f7bff"/><polygon class="p2" points="22,0 22,40 4,40" fill="#19b5fe"/><polygon class="p3" points="4,40 22,40 22,80" fill="#1fcf7a"/><polygon class="p4" points="4,40 22,80 4,80" fill="#0f9d8a"/>
 <polygon class="p5" points="22,26 38,0 64,0" fill="#ff3ea5"/><polygon class="p6" points="22,26 64,0 22,52" fill="#b13cff"/>
 <polygon class="p7" points="30,42 64,80 38,80" fill="#ff7a18"/><polygon class="p8" points="30,42 38,80 22,60" fill="#ffd200"/><polygon class="p9" points="22,60 38,80 22,80" fill="#ff3d3d"/></g></svg>`;
const marcaNome = () => `<span class="marca-nome" role="img" aria-label="2kStore"><span aria-hidden="true">2</span>${marcaK}<span aria-hidden="true">Store</span></span>`;
