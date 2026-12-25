// Páginas de texto que se editan desde el panel: políticas, aviso de privacidad,
// términos y condiciones, y la guía de tallas.
import { textoAHtml, escaparHtml as esc } from '../formato.js';
import { HttpError, json, now, TALLAS } from './util.js';
import { BORRADORES, MARCA_PENDIENTE } from './borradores.js';

const DOMINIO = 'https://brumaaa.com';
export const FRASE = 'crecer nunca será razón para dejar de hacer las cosas bien';

// Orden en que se muestran en el pie de la tienda y en el panel
export const PAGINAS = {
  envios: { url: '/envios.html', nombre: 'Política de envíos', corto: 'Envíos', kicker: 'Políticas', tipo: 'texto',
    desc: 'Cobertura, tarifas y tiempos de entrega de los envíos de brumaaa.' },
  cambios: { url: '/cambios-y-devoluciones.html', nombre: 'Política de cambios y devoluciones', corto: 'Cambios y devoluciones', kicker: 'Políticas', tipo: 'texto',
    desc: 'Cómo solicitar un cambio o devolución de tu compra en brumaaa.' },
  tallas: { url: '/guia-de-tallas.html', nombre: 'Guía de tallas', corto: 'Guía de tallas', kicker: 'Tallas', tipo: 'tallas',
    desc: 'Medidas de cada talla de las playeras de brumaaa.' },
  terminos: { url: '/terminos-y-condiciones.html', nombre: 'Términos y condiciones', corto: 'Términos y condiciones', kicker: 'Políticas', tipo: 'texto',
    desc: 'Términos y condiciones de compra en la tienda en línea de brumaaa.' },
  privacidad: { url: '/aviso-de-privacidad.html', nombre: 'Aviso de privacidad', corto: 'Aviso de privacidad', kicker: 'Políticas', tipo: 'texto',
    desc: 'Cómo cuida brumaaa tus datos personales.' }
};

// Textos originales: los que ya estaban publicados, y los borradores (ocultos) de privacidad y términos.
const ORIGINALES = {
  ...BORRADORES,
  envios: {
    titulo: 'Política de envíos',
    intro: 'En brumaaa trabajamos para que recibas tu pedido de manera segura y en el menor tiempo posible. A continuación, te compartimos las condiciones aplicables a nuestros envíos.',
    cuerpo: `## 1. Cobertura y tarifas de envío

Actualmente, realizamos envíos exclusivamente dentro de la República Mexicana.

Las tarifas establecidas son:
- **CDMX y área metropolitana:** $149 MXN.
- **Resto de la República Mexicana:** $199 MXN.

El costo de envío se cobra por pedido, independientemente de la cantidad de prendas adquiridas. La tarifa correspondiente se mostrará durante el proceso de compra.

## 2. Preparación, despacho y tiempos de entrega

Una vez confirmado el pago, tu pedido será preparado y entregado a la paquetería en un plazo de **1 a 3 días hábiles**.

Todos nuestros envíos se realizan mediante FedEx. Una vez que la paquetería haya recolectado tu pedido, el tiempo estimado de entrega será de hasta **7 días hábiles**. Este plazo puede variar dependiendo del destino y de las condiciones operativas de la paquetería.

Por lo tanto, el tiempo estimado total desde la confirmación del pago puede ser de hasta 10 días hábiles.

## 3. Número de guía y datos del destinatario

Para procesar correctamente tu pedido, es importante que completes de manera correcta y precisa toda la información solicitada durante el proceso de compra.

Una vez realizado el envío, recibirás un correo electrónico con el número de guía correspondiente para que puedas consultar el estado y seguimiento de tu pedido directamente en la plataforma de FedEx.

## 4. Retrasos o incidencias

Te recomendamos procurar estar disponible en la dirección proporcionada para recibir tu pedido o asegurarte de que una persona autorizada pueda recibirlo.

Si tu pedido presenta algún retraso, inconveniente o incidencia durante el traslado, o si el seguimiento de FedEx indica que fue entregado, pero no lo has recibido, podrás comunicarte con nosotros a través de:

brumaaa.contact@gmail.com

Nuestro equipo dará seguimiento al caso y, cuando sea necesario, realizará las gestiones correspondientes con FedEx para ayudarte a resolver la situación.`,
    visible: true
  },
  cambios: {
    titulo: 'Política de cambios y devoluciones.',
    intro: 'En brumaaa queremos que disfrutes tu compra. Para las compras realizadas en nuestra tienda en línea, podrás ejercer tu derecho de revocación dentro de los primeros 5 días hábiles posteriores a la entrega del producto, conforme a la LFPC.',
    cuerpo: `## 1. ¿Cómo solicitar un cambio o devolución?

Escríbenos a brumaaa.contact@gmail.com indicando tu número de pedido, el motivo de la solicitud y, cuando corresponda, fotografías del producto.

## 2. Prendas defectuosas o pedidos incorrectos

Si recibes una prenda defectuosa o diferente a la solicitada, podrás solicitar la solución que corresponda, incluyendo la reposición o devolución del importe pagado cuando proceda.

## 3. Cambios de talla

La prenda deberá estar sin uso, sin lavar y en buen estado. Los cambios estarán sujetos a disponibilidad de inventario.

## 4. Prendas usadas o dañadas

Cada caso será evaluado considerando el origen del daño y las condiciones de la prenda, respetando los derechos del consumidor establecidos en la legislación aplicable.

## 5. Envíos y reembolsos

Los gastos de envío se determinarán conforme al motivo de la solicitud y a las disposiciones legales aplicables.

En brumaaa buscamos ofrecerte una experiencia de compra clara, segura y transparente.`,
    visible: true
  }
};

function inicial(slug) {
  const d = PAGINAS[slug];
  if (ORIGINALES[slug]) return { ...ORIGINALES[slug] };
  if (d.tipo === 'tallas') {
    const filas = {};
    for (const t of TALLAS) filas[t] = ['', ''];
    return { titulo: d.nombre, intro: '', unidad: 'cm', columnas: ['Ancho de pecho', 'Largo'], filas, cuerpo: '', visible: true };
  }
  return { titulo: d.nombre, intro: '', cuerpo: '', visible: true };
}

function tieneTallas(x) { return TALLAS.some((t) => (x.filas[t] || []).some((v) => String(v).trim())); }
export function publicada(slug, x) {
  if (!x.visible) return false;
  return PAGINAS[slug].tipo === 'tallas' ? tieneTallas(x) : !!(x.intro.trim() || x.cuerpo.trim());
}

// Completa lo guardado con los valores iniciales (por si faltan campos)
function normal(slug, guardado) {
  const base = inicial(slug);
  const x = { ...base, ...(guardado || {}) };
  if (PAGINAS[slug].tipo === 'tallas') {
    const n = x.columnas.length, filas = {};
    for (const t of TALLAS) filas[t] = Array.from({ length: n }, (_, i) => String(((x.filas || {})[t] || [])[i] || ''));
    x.filas = filas;
  }
  return x;
}

export async function leerPaginas(env) {
  const filas = (await env.DB.prepare('SELECT slug, data FROM paginas').all()).results;
  const g = {};
  for (const r of filas) { try { g[r.slug] = JSON.parse(r.data); } catch (e) { /* se usa el texto inicial */ } }
  const out = {};
  for (const slug of Object.keys(PAGINAS)) out[slug] = { ...normal(slug, g[slug]), editada: !!g[slug] };
  return out;
}
async function leerSeguro(env) {
  try { return await leerPaginas(env); } catch (e) {
    console.error('No se pudieron leer las páginas', e && e.message);
    const out = {};
    for (const slug of Object.keys(PAGINAS)) out[slug] = normal(slug, null);
    return out;
  }
}

// ---------- Validación de lo que llega del panel ----------
function texto(v, max, nombre, { min = 0, unaLinea = false } = {}) {
  let s = typeof v === 'string' ? v.replace(/\r\n?/g, '\n') : '';
  s = unaLinea ? s.replace(/\s+/g, ' ').trim() : s.replace(/[ \t]+\n/g, '\n').trim();
  if (s.length < min) throw new HttpError(400, 'Escribe ' + nombre);
  if (s.length > max) throw new HttpError(400, nombre.charAt(0).toUpperCase() + nombre.slice(1) + ' es demasiado largo (máximo ' + max.toLocaleString('es-MX') + ' caracteres)');
  return s;
}
function limpiar(slug, b) {
  const x = {
    titulo: texto(b.titulo, 120, 'el título', { min: 1, unaLinea: true }),
    intro: texto(b.intro, 1500, 'la introducción'),
    cuerpo: texto(b.cuerpo, 40000, 'el contenido'),
    visible: !!b.visible
  };
  if (x.visible && [x.titulo, x.intro, x.cuerpo].some((t) => t.includes(MARCA_PENDIENTE)))
    throw new HttpError(400, 'Antes de mostrarla en la tienda, llena los espacios marcados [COMPLETAR: …], o desmarca “Mostrar en la tienda” para guardarla como borrador');
  if (PAGINAS[slug].tipo === 'tallas') Object.assign(x, limpiarTabla(b));
  return x;
}

function limpiarTabla(b) {
  const x = { unidad: texto(b.unidad, 12, 'la unidad', { unaLinea: true }) };
  const cols = Array.isArray(b.columnas) ? b.columnas : [];
  if (!cols.length || cols.length > 6) throw new HttpError(400, 'La tabla debe tener entre 1 y 6 medidas');
  x.columnas = cols.map((c) => texto(c, 40, 'el nombre de cada medida', { min: 1, unaLinea: true }));
  x.filas = {};
  for (const t of TALLAS) {
    const f = (b.filas && Array.isArray(b.filas[t])) ? b.filas[t] : [];
    x.filas[t] = x.columnas.map((_, i) => texto(f[i] == null ? '' : String(f[i]), 20, 'cada medida', { unaLinea: true }));
  }
  return x;
}

// Guía propia de una playera (para cortes distintos). null = usa la guía general.
export function limpiarGuiaPlayera(b) {
  if (!b || typeof b !== 'object') return null;
  const x = { corte: texto(b.corte, 40, 'el nombre del corte', { unaLinea: true }), ...limpiarTabla(b), cuerpo: texto(b.cuerpo, 5000, 'las notas de la guía') };
  if (!tieneTallas(x)) throw new HttpError(400, 'Llena al menos una medida de la guía de esta playera, o desmarca “Esta playera tiene su propia guía de tallas”');
  return x;
}

// La guía general, para empezar la guía propia de una playera con esas medidas
export async function guiaGeneral(env) {
  const g = (await leerPaginas(env)).tallas;
  return { unidad: g.unidad, columnas: g.columnas, filas: g.filas, cuerpo: g.cuerpo, publicada: publicada('tallas', g) };
}

// ---------- Panel ----------
async function listaPanel(env) {
  const todas = await leerPaginas(env);
  return Object.keys(PAGINAS).map((slug) => ({
    slug, nombre: PAGINAS[slug].nombre, url: PAGINAS[slug].url, tipo: PAGINAS[slug].tipo,
    original: !!ORIGINALES[slug], datos: todas[slug], publicada: publicada(slug, todas[slug])
  }));
}

export async function adminTextos(env, request, p, m, readJson) {
  if (p === '/api/admin/textos' && m === 'GET') return json(200, { paginas: await listaPanel(env), tallas: TALLAS });
  const r = p.match(/^\/api\/admin\/textos\/([a-z]+)$/);
  if (!r) return null;
  const slug = r[1];
  if (!PAGINAS[slug]) throw new HttpError(404, 'Esa página no existe');
  if (m === 'PUT') {
    const x = limpiar(slug, await readJson(request));
    await env.DB.prepare('INSERT INTO paginas (slug, data, updated_at) VALUES (?, ?, ?) ON CONFLICT(slug) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at')
      .bind(slug, JSON.stringify(x), now()).run();
    return json(200, { paginas: await listaPanel(env) });
  }
  // Volver al texto original (o dejarla vacía si no tenía)
  if (m === 'DELETE') {
    await env.DB.prepare('DELETE FROM paginas WHERE slug = ?').bind(slug).run();
    return json(200, { paginas: await listaPanel(env) });
  }
  return null;
}

// ---------- Páginas públicas ----------
export function guiaHtml(x) {
  const u = x.unidad ? ' (' + esc(x.unidad) + ')' : '';
  const celda = (v) => '<td>' + (v != null && String(v).trim() ? esc(v) : '—') + '</td>';
  const filas = TALLAS.map((t) => '<tr><th scope="row">' + esc(t) + '</th>' + x.columnas.map((_, i) => celda(((x.filas || {})[t] || [])[i])).join('') + '</tr>').join('\n');
  return '<div class="pl-tabla"><table>\n<thead><tr><th scope="col">Talla</th>' + x.columnas.map((c) => '<th scope="col">' + esc(c) + u + '</th>').join('') + '</tr></thead>\n<tbody>\n' + filas + '\n</tbody>\n</table></div>' +
    (String(x.cuerpo || '').trim() ? '\n' + textoAHtml(x.cuerpo) : '');
}

function metas(titulo, desc, url) {
  return `<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${DOMINIO}${url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="brumaaa">
<meta property="og:locale" content="es_MX">
<meta property="og:title" content="${esc(titulo)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${DOMINIO}${url}">
<meta property="og:image" content="${DOMINIO}/img/compartir.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="El logo de brumaaa junto a sus playeras colgadas en un riel">
<meta name="twitter:card" content="summary_large_image">`;
}

function documento({ titulo, desc, url, main, status = 200, enlaces = '' }) {
  const html = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="only light">
<meta name="supported-color-schemes" content="light">
<meta name="darkreader-lock">
<meta name="theme-color" content="#DED7C8">
<title>${esc(titulo)} · brumaaa</title>
${metas(titulo + ' · brumaaa', desc, url)}
<link rel="icon" href="/img/logo.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Federo&amp;family=Jost:wght@400;500;600&amp;display=swap">
<link rel="stylesheet" href="/politicas.css">
</head>
<body>
<header class="pl-top">
<a href="/" aria-label="brumaaa, volver a la tienda"><img src="/img/logo.png" alt="brumaaa"></a>
<a class="pl-back" href="/">Volver a la tienda</a>
</header>
<main class="pl">
${main}
</main>
<footer class="pl-foot"><div>
<span style="text-transform:none;letter-spacing:.06em">brumaaa</span>
<div class="pl-sec"><p class="pl-h">Contacto</p><a href="https://www.instagram.com/brumaaa____/" target="_blank" rel="noopener noreferrer" aria-label="Instagram de brumaaa: @brumaaa____">@brumaaa____</a><a href="mailto:brumaaa.contact@gmail.com">brumaaa.contact@gmail.com</a></div>
${enlaces ? '<nav class="pl-sec" aria-label="Avisos y políticas"><p class="pl-h">Avisos y políticas</p>' + enlaces + '</nav>' : ''}
</div></footer>
</body>
</html>`;
  return new Response(html, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' } });
}

function rutaDe(pathname) {
  for (const slug of Object.keys(PAGINAS)) {
    const u = PAGINAS[slug].url;
    if (pathname === u || pathname === u.replace(/\.html$/, '')) return slug;
  }
  return null;
}
export const RUTAS_PAGINAS = Object.values(PAGINAS).flatMap((d) => [d.url, d.url.replace(/\.html$/, '')]);

function otras(slug, todas) {
  const l = Object.keys(PAGINAS).filter((s) => s !== slug && publicada(s, todas[s]))
    .map((s) => '<a href="' + PAGINAS[s].url.slice(1) + '">' + esc(PAGINAS[s].nombre) + '</a>');
  if (!l.length) return '';
  return '<p class="pl-otra">' + (l.length === 1 ? 'Consulta también nuestra ' + l[0] + '.' : 'Consulta también: ' + l.join(' · ') + '.') + '</p>';
}

// Página sencilla con el diseño de las políticas (por ejemplo, confirmar el boletín)
export function paginaSimple({ titulo, main, status = 200 }) {
  return documento({ titulo, desc: 'brumaaa', url: '/', main, status });
}

export async function servirPagina(env, request, pathname) {
  const slug = rutaDe(pathname);
  if (!slug) return null;
  const todas = await leerSeguro(env);
  const x = todas[slug], d = PAGINAS[slug];
  const enlaces = Object.keys(PAGINAS).filter((s) => publicada(s, todas[s])).map((s) => '<a href="' + PAGINAS[s].url.slice(1) + '">' + esc(PAGINAS[s].corto) + '</a>').join('');
  if (!publicada(slug, x)) {
    return documento({ titulo: 'Página no disponible', desc: d.desc, url: d.url, status: 404, enlaces,
      main: '<p class="pl-kicker">' + esc(d.kicker) + '</p>\n<h1>Esta página todavía no está disponible</h1>\n<p class="pl-lead">Vuelve pronto. Si tienes dudas, escríbenos a <a class="pl-mail" href="mailto:brumaaa.contact@gmail.com">brumaaa.contact@gmail.com</a>.</p>' });
  }
  const desc = x.intro.trim() ? (x.intro.trim().length > 155 ? x.intro.trim().slice(0, 152).replace(/\s+\S*$/, '') + '…' : x.intro.trim()) : d.desc;
  const main = '<p class="pl-kicker">' + esc(d.kicker) + '</p>\n<h1>' + esc(x.titulo) + '</h1>\n' +
    (x.intro.trim() ? '<p class="pl-lead">' + esc(x.intro.trim()).replace(/\n+/g, '<br>') + '</p>\n\n' : '') +
    (d.tipo === 'tallas' ? guiaHtml(x) : textoAHtml(x.cuerpo)) + '\n' + otras(slug, todas);
  return documento({ titulo: x.titulo.replace(/\.$/, ''), desc, url: d.url, main, enlaces });
}

// Lo que la tienda necesita de estas páginas: enlaces del pie, enlaces al pagar y la guía de tallas
export async function sitioParaTienda(env) {
  const todas = await leerSeguro(env);
  const pub = Object.keys(PAGINAS).filter((s) => publicada(s, todas[s]));
  const tallas = pub.includes('tallas') ? todas.tallas : null;
  return {
    paginas: pub.map((s) => ({ slug: s, nombre: PAGINAS[s].nombre, corto: PAGINAS[s].corto, url: PAGINAS[s].url.slice(1) })),
    pie: pub.map((s) => '<a href="' + PAGINAS[s].url.slice(1) + '">' + esc(PAGINAS[s].corto) + '</a>').join(''),
    guia: tallas ? (tallas.intro.trim() ? '<p class="g-intro">' + esc(tallas.intro.trim()).replace(/\n+/g, '<br>') + '</p>\n' : '') + guiaHtml(tallas) : ''
  };
}
