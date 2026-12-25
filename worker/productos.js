// Playeras: editor del panel (crear, editar, ordenar, ocultar, eliminar), fotos y datos para la página
import { HttpError, json, now, str, TALLAS } from './util.js';
import { getCatalog, TEMAS } from './db.js';
import { limpiarGuiaPlayera, guiaGeneral, guiaHtml } from './paginas.js';

const MAX_FOTO = 1900000; // D1 guarda hasta 2,000,000 bytes por valor
const TIPOS = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
// Solo se aceptan fotos propias de la tienda: las originales (img/...) o las subidas desde el panel
const URL_FOTO = /^(img\/[a-z0-9-]+\.(png|jpg|webp)|\/api\/img\/[0-9a-f]{64})$/;
const VISTAS = ['gancho', 'frente', 'espalda', 'correo'];
export const MAX_MAS = 5; // fotos extra por lado, además de la principal

// ---------- Fotos ----------
function bytesDeBase64(b64) {
  if (typeof b64 !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) throw new HttpError(400, 'La foto no se pudo leer');
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

// Revisa que el contenido de verdad sea la imagen que dice ser
function tipoReal(b) {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'image/webp';
  return null;
}

export async function subirFoto(env, body) {
  const bytes = bytesDeBase64(body && body.data);
  if (!bytes.length) throw new HttpError(400, 'La foto está vacía');
  if (bytes.length > MAX_FOTO) throw new HttpError(413, 'La foto pesa demasiado. Intenta con una más pequeña.');
  const mime = tipoReal(bytes);
  if (!mime) throw new HttpError(415, 'Solo se aceptan fotos JPG, PNG o WebP');
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const id = [...new Uint8Array(digest)].map((x) => x.toString(16).padStart(2, '0')).join('');
  await env.DB.prepare('INSERT OR IGNORE INTO images (id, mime, data, bytes, created_at) VALUES (?, ?, ?, ?, ?)').bind(id, mime, bytes, bytes.length, now()).run();
  return { url: '/api/img/' + id };
}

export async function servirFoto(env, ctx, request, id) {
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  if (cache) {
    const hit = await cache.match(request);
    if (hit) return hit;
  }
  const row = await env.DB.prepare('SELECT mime, data FROM images WHERE id = ?').bind(id).first();
  if (!row) return new Response('No existe', { status: 404, headers: { 'Cache-Control': 'no-store' } });
  const res = new Response(new Uint8Array(row.data), {
    headers: {
      'Content-Type': row.mime,
      // El nombre es la huella del contenido: nunca cambia, se puede guardar para siempre
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff'
    }
  });
  if (cache) ctx.waitUntil(cache.put(request, res.clone()));
  return res;
}

// ---------- Datos de cada playera ----------
function limpiar(b, { nueva }) {
  b = b && typeof b === 'object' ? b : {};
  const name = str(b.name, { min: 1, max: 40, name: 'El nombre' });
  if (/[<>]/.test(name)) throw new HttpError(400, 'El nombre no puede llevar < ni >');
  const price = Math.round(Number(b.price));
  if (!Number.isFinite(price) || price < 1 || price > 100000) throw new HttpError(400, 'Escribe un precio válido');
  const theme = TEMAS[b.theme] ? b.theme : null;
  if (!theme) throw new HttpError(400, 'Elige un fondo');
  const img = {};
  for (const v of VISTAS) {
    const u = b.img && typeof b.img[v] === 'string' ? b.img[v].trim() : '';
    if (u && !URL_FOTO.test(u)) throw new HttpError(400, 'Hay una foto no válida');
    img[v] = u;
  }
  if (!img.gancho) throw new HttpError(400, 'Falta la foto de la playera colgada');
  if (!img.frente) throw new HttpError(400, 'Falta la foto de frente');
  if (!img.espalda) throw new HttpError(400, 'Falta la foto de espalda');
  if (!img.correo) img.correo = img.frente;
  for (const [k, lado, principal] of [['masFrente', 'frente', img.frente], ['masEspalda', 'espalda', img.espalda]]) {
    const v = b.img && b.img[k] == null ? [] : b.img && b.img[k];
    if (!Array.isArray(v)) throw new HttpError(400, 'Hay una foto no válida');
    const vistas = new Set([principal]);
    img[k] = [];
    for (const x of v) {
      const u = typeof x === 'string' ? x.trim() : '';
      if (!URL_FOTO.test(u)) throw new HttpError(400, 'Hay una foto no válida');
      if (vistas.has(u)) continue;
      vistas.add(u); img[k].push(u);
    }
    if (img[k].length > MAX_MAS) throw new HttpError(400, 'Puedes poner hasta ' + (MAX_MAS + 1) + ' fotos de ' + lado);
  }
  const stock = {};
  for (const t of TALLAS) {
    const q = Math.round(Number(b.stock && b.stock[t]));
    if (!Number.isFinite(q) || q < 0 || q > 100000) throw new HttpError(400, 'Revisa el inventario de la talla ' + t);
    stock[t] = q;
  }
  return {
    name, price, theme, img, stock,
    color: str(b.color, { max: 60, name: 'El color' }),
    descr: str(b.descr, { max: 300, name: 'La descripción' }),
    material: str(b.material, { max: 80, name: 'El material' }),
    archived: nueva ? false : !!b.archived,
    guia: limpiarGuiaPlayera(b.guia)
  };
}

function masJson(img) {
  return img.masFrente.length || img.masEspalda.length ? JSON.stringify({ frente: img.masFrente, espalda: img.masEspalda }) : null;
}

async function nombreLibre(env, name, id) {
  const otro = await env.DB.prepare('SELECT id FROM products WHERE lower(name) = lower(?) AND id != ?').bind(name, id || '').first();
  if (otro) throw new HttpError(409, 'Ya hay otra playera llamada ' + name);
}

function guardarStock(env, id, stock) {
  return TALLAS.map((t) => env.DB.prepare('INSERT INTO stock (product_id, size, qty) VALUES (?, ?, ?) ON CONFLICT(product_id, size) DO UPDATE SET qty = excluded.qty').bind(id, t, stock[t]));
}

async function visibles(env) {
  return (await env.DB.prepare('SELECT COUNT(*) AS n FROM products WHERE archived = 0').first()).n;
}

async function listaAdmin(env) {
  return { playeras: await getCatalog(env, { todas: true }), temas: TEMAS, tallas: TALLAS, guiaGeneral: await guiaGeneral(env) };
}

export async function adminPlayeras(env, request, p, m, readJson) {
  if (p === '/api/admin/playeras' && m === 'GET') return json(200, await listaAdmin(env));

  if (p === '/api/admin/playeras' && m === 'POST') {
    const d = limpiar(await readJson(request), { nueva: true });
    await nombreLibre(env, d.name);
    const max = await env.DB.prepare('SELECT COALESCE(MAX(sort), 0) AS s FROM products').first();
    let id;
    for (let i = 0; i < 10 && !id; i++) {
      const cand = 'p' + crypto.getRandomValues(new Uint32Array(1))[0].toString(36);
      if (!(await env.DB.prepare('SELECT 1 FROM products WHERE id = ?').bind(cand).first())) id = cand;
    }
    if (!id) throw new HttpError(500, 'No se pudo crear la playera, inténtalo de nuevo');
    await env.DB.batch([
      env.DB.prepare('INSERT INTO products (id, name, title, price, active, sort, color, descr, material, theme, img_gancho, img_frente, img_espalda, img_correo, img_mas, archived, guia) VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)')
        .bind(id, d.name, 'Playera ' + d.name, d.price, max.s + 1, d.color, d.descr, d.material, d.theme, d.img.gancho, d.img.frente, d.img.espalda, d.img.correo, masJson(d.img), d.guia ? JSON.stringify(d.guia) : null),
      ...guardarStock(env, id, d.stock)
    ]);
    return json(200, { id, ...(await listaAdmin(env)) });
  }

  if (p === '/api/admin/playeras/orden' && m === 'PUT') {
    const b = await readJson(request);
    const ids = Array.isArray(b.ids) ? b.ids.filter((x) => typeof x === 'string').slice(0, 500) : [];
    if (!ids.length) throw new HttpError(400, 'Orden no válido');
    await env.DB.batch(ids.map((id, i) => env.DB.prepare('UPDATE products SET sort = ? WHERE id = ?').bind(i + 1, id)));
    return json(200, await listaAdmin(env));
  }

  const mm = p.match(/^\/api\/admin\/playeras\/([a-z0-9]{1,20})$/);
  if (!mm) return null;
  const id = mm[1];
  const actual = await env.DB.prepare('SELECT * FROM products WHERE id = ?').bind(id).first();
  if (!actual) throw new HttpError(404, 'No existe esa playera');

  if (m === 'PUT') {
    const d = limpiar(await readJson(request), { nueva: false });
    await nombreLibre(env, d.name, id);
    if (d.archived && !actual.archived && (await visibles(env)) <= 1) throw new HttpError(409, 'La tienda necesita al menos una playera visible');
    await env.DB.batch([
      env.DB.prepare('UPDATE products SET name = ?, title = ?, price = ?, color = ?, descr = ?, material = ?, theme = ?, img_gancho = ?, img_frente = ?, img_espalda = ?, img_correo = ?, img_mas = ?, archived = ?, guia = ? WHERE id = ?')
        .bind(d.name, 'Playera ' + d.name, d.price, d.color, d.descr, d.material, d.theme, d.img.gancho, d.img.frente, d.img.espalda, d.img.correo, masJson(d.img), d.archived ? 1 : 0, d.guia ? JSON.stringify(d.guia) : null, id),
      ...guardarStock(env, id, d.stock)
    ]);
    await limpiarFotos(env);
    return json(200, await listaAdmin(env));
  }

  if (m === 'DELETE') {
    if (!actual.archived) throw new HttpError(409, 'Primero oculta la playera de la tienda; después la puedes eliminar');
    // Los pedidos guardan su propia copia del nombre, talla y precio, así que no se pierden
    await env.DB.batch([
      env.DB.prepare('DELETE FROM stock WHERE product_id = ?').bind(id),
      env.DB.prepare('DELETE FROM products WHERE id = ?').bind(id)
    ]);
    await limpiarFotos(env);
    return json(200, await listaAdmin(env));
  }
  return null;
}

// Borra fotos subidas que ya ninguna playera ni pedido usa (con un día de margen por si se está editando)
async function limpiarFotos(env) {
  const usadas = new Set();
  for (const r of (await env.DB.prepare('SELECT img_gancho, img_frente, img_espalda, img_correo, img_mas FROM products').all()).results) {
    for (const v of Object.values(r)) if (typeof v === 'string') for (const m of v.matchAll(/\/api\/img\/([0-9a-f]{64})/g)) usadas.add(m[1]);
  }
  const viejas = (await env.DB.prepare('SELECT id FROM images WHERE created_at < ?').bind(now() - 86400000).all()).results;
  const borrar = [];
  for (const r of viejas) {
    if (usadas.has(r.id)) continue;
    // Una foto que salió en el correo de un pedido se conserva para que el correo siga viéndose bien
    const enPedido = await env.DB.prepare('SELECT 1 FROM orders WHERE items_json LIKE ? LIMIT 1').bind('%' + r.id.slice(0, 40) + '%').first();
    if (!enPedido) borrar.push(env.DB.prepare('DELETE FROM images WHERE id = ?').bind(r.id));
    if (borrar.length >= 20) break;
  }
  if (borrar.length) await env.DB.batch(borrar);
}

// ---------- Datos para la página de la tienda ----------
export function catalogoPublico(lista) {
  return lista.map((x) => ({
    id: x.id, name: x.name, price: x.price, active: x.active, stock: x.stock,
    color: x.color, descr: x.descr, material: x.material, theme: TEMAS[x.theme], img: x.img,
    // Guía propia ya armada (el texto va escapado); sin guía propia, la tienda usa la general
    guia: x.guia ? { corte: x.guia.corte || '', html: guiaHtml(x.guia) } : null
  }));
}

// JSON que se puede meter en una etiqueta <script> sin que el texto la cierre
export function jsonEnScript(v) {
  return JSON.stringify(v).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

// Mete el catálogo dentro de la página para que las playeras se vean desde el primer momento.
// extra: más cambios a la página, como [selector, manejador] de HTMLRewriter.
export async function paginaConCatalogo(env, request, extra = []) {
  // Se pide el archivo sin "¿cambió?" del navegador: la página lleva datos que cambian
  // aunque el archivo no, así que nunca se debe contestar "sigue igual" (304).
  const res = await env.ASSETS.fetch(new Request(request.url, { method: request.method }));
  const tipo = res.headers.get('Content-Type') || '';
  if (!res.ok || !tipo.includes('text/html')) return res;
  let datos = null;
  try { datos = catalogoPublico(await getCatalog(env)); } catch (e) { datos = null; }
  if (!(datos && datos.length) && !extra.length) return res;
  const rw = new HTMLRewriter();
  if (datos && datos.length) {
    const texto = jsonEnScript(datos);
    rw.on('script#catalogo-inicial', { element(el) { el.setInnerContent(texto, { html: true }); } });
  }
  for (const [sel, manejador] of extra) rw.on(sel, manejador);
  const out = rw.transform(res);
  const h = new Headers(out.headers);
  h.set('Cache-Control', 'no-cache');
  h.delete('ETag'); h.delete('Last-Modified');
  return new Response(out.body, { status: out.status, headers: h });
}
