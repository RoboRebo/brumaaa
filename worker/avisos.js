// "Avísame cuando haya mi talla": guarda el correo de quien espera una talla agotada
// y le escribe una sola vez cuando vuelve a haber piezas. Después de avisar, el correo se borra.
import { HttpError, json, now, email as vEmail, TALLAS } from './util.js';
import * as auth from './auth.js';
import { sendEmail, tallaDisponible } from './email.js';

const VIGENCIA_MS = 180 * 24 * 3600 * 1000; // un aviso que nunca se cumplió se borra a los 6 meses
const MAX_POR_CORREO = 30;

// Pedir un aviso desde la tienda
export async function pedirAviso(env, request, b) {
  const ip = request.headers.get('CF-Connecting-IP') || 'local';
  await auth.checkRate(env, [['aviso:' + ip, 12]]);
  const correo = vEmail(b.correo);
  const talla = String(b.talla || '');
  if (!TALLAS.includes(talla)) throw new HttpError(400, 'Elige una talla');
  const id = typeof b.producto === 'string' ? b.producto.slice(0, 80) : '';
  const prod = await env.DB.prepare('SELECT p.id, p.name, p.active, COALESCE(p.archived, 0) AS archived, COALESCE(s.qty, 0) AS qty FROM products p LEFT JOIN stock s ON s.product_id = p.id AND s.size = ? WHERE p.id = ?').bind(talla, id).first();
  if (!prod || !prod.active || prod.archived) throw new HttpError(404, 'Esa playera ya no está en la tienda');
  if (prod.qty > 0) throw new HttpError(409, 'Ya hay piezas en talla ' + talla + ': puedes agregarla a tu bolsa.');
  await auth.recordFail(env, [['aviso:' + ip]]);
  const t = now();
  await env.DB.prepare('DELETE FROM avisos_talla WHERE created_at < ?').bind(t - VIGENCIA_MS).run();
  const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM avisos_talla WHERE email = ?').bind(correo).first();
  if (n && n.n >= MAX_POR_CORREO) throw new HttpError(429, 'Ya tienes muchos avisos pendientes con este correo.');
  await env.DB.prepare('INSERT OR IGNORE INTO avisos_talla (product_id, size, email, created_at) VALUES (?, ?, ?, ?)').bind(prod.id, talla, correo, t).run();
  return json(200, { ok: true, correo });
}

// Cuántas personas esperan cada talla (para el panel)
export async function esperando(env) {
  const filas = (await env.DB.prepare('SELECT product_id, size, COUNT(*) AS n FROM avisos_talla GROUP BY product_id, size').all()).results;
  const out = {};
  for (const r of filas) (out[r.product_id] = out[r.product_id] || {})[r.size] = r.n;
  return out;
}

// Escribe a quien esperaba una talla que ya volvió a tener piezas.
// Cada aviso se "aparta" borrándolo antes de enviar, para que nunca salga dos veces;
// si el correo no se pudo enviar, se vuelve a guardar para intentarlo la próxima vez.
export async function avisarDisponibles(env, site) {
  const listos = (await env.DB.prepare(`SELECT a.product_id, a.size, a.email, a.created_at, p.name, p.img_correo
    FROM avisos_talla a JOIN stock s ON s.product_id = a.product_id AND s.size = a.size JOIN products p ON p.id = a.product_id
    WHERE s.qty > 0 AND p.active = 1 AND COALESCE(p.archived, 0) = 0 LIMIT 80`).all()).results;
  let enviados = 0;
  for (const a of listos) {
    const r = await env.DB.prepare('DELETE FROM avisos_talla WHERE product_id = ? AND size = ? AND email = ?').bind(a.product_id, a.size, a.email).run();
    if (r.meta.changes !== 1) continue;
    const ok = await sendEmail(env, { to: a.email, ...tallaDisponible(site, a) });
    if (ok) enviados++;
    else await env.DB.prepare('INSERT OR IGNORE INTO avisos_talla (product_id, size, email, created_at) VALUES (?, ?, ?, ?)').bind(a.product_id, a.size, a.email, a.created_at).run();
  }
  return enviados;
}
