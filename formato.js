// brumaaa · formato sencillo para los textos que se editan en el panel.
// Lo usan el servidor (para armar las páginas) y el panel (para la vista previa).
//   ## Subtítulo        → subtítulo
//   - algo              → elemento de una lista
//   **texto**           → negritas
//   línea en blanco     → párrafo nuevo
//   correos y enlaces https:// se vuelven enlaces solos.
// Todo lo demás se muestra tal cual: no se puede meter código en la página.

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

const RE_EN_LINEA = /(\*\*([^*]+?)\*\*)|([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})|(https:\/\/[^\s<>"']+)/g;

function enlinea(txt) {
  let out = '', i = 0;
  for (const m of String(txt).matchAll(RE_EN_LINEA)) {
    out += esc(txt.slice(i, m.index));
    if (m[1]) out += '<strong>' + enlinea(m[2]) + '</strong>';
    else if (m[3]) out += '<a class="pl-mail" href="mailto:' + esc(m[3]) + '">' + esc(m[3]) + '</a>';
    else {
      // El punto o la coma al final de una frase no son parte del enlace
      let url = m[4], cola = '';
      while (/[.,;:!?)]$/.test(url)) { cola = url.slice(-1) + cola; url = url.slice(0, -1); }
      out += '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(url) + '</a>' + esc(cola);
    }
    i = m.index + m[0].length;
  }
  return out + esc(txt.slice(i));
}

export function textoAHtml(texto) {
  const lineas = String(texto || '').replace(/\r\n?/g, '\n').split('\n');
  const html = [];
  let parrafo = [], lista = [];
  const cerrarParrafo = () => { if (parrafo.length) { html.push('<p>' + parrafo.map(enlinea).join('<br>') + '</p>'); parrafo = []; } };
  const cerrarLista = () => { if (lista.length) { html.push('<ul>\n' + lista.map((x) => '<li>' + enlinea(x) + '</li>').join('\n') + '\n</ul>'); lista = []; } };
  for (const crudo of lineas) {
    const l = crudo.trim();
    if (!l) { cerrarParrafo(); cerrarLista(); continue; }
    const sub = l.match(/^#{1,3}\s+(.+)$/);
    if (sub) { cerrarParrafo(); cerrarLista(); html.push('<h2>' + enlinea(sub[1]) + '</h2>'); continue; }
    const item = l.match(/^[-•*]\s+(.+)$/);
    if (item) { cerrarParrafo(); lista.push(item[1]); continue; }
    cerrarLista(); parrafo.push(l);
  }
  cerrarParrafo(); cerrarLista();
  return html.join('\n');
}

export function escaparHtml(s) { return esc(s); }
