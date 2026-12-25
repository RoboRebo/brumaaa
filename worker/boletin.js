// Boletín de novedades: descuentos, más inventario y nuevas colecciones.
// Suscripción con confirmación por correo (nadie puede inscribir un correo ajeno),
// baja con un clic en cada correo, y envío desde el panel.
import { HttpError, json, now, email as vEmail, randomToken, esc } from './util.js';
import * as auth from './auth.js';
import { sendEmail, sendBatch, boletinConfirmar, boletinCorreo } from './email.js';
import { paginaSimple } from './paginas.js';
import { textoAHtml } from '../formato.js';

const REENVIO_MS = 10 * 60 * 1000; // no se reenvía la confirmación más de una vez cada 10 minutos
export const TIPOS = { descuento: 'Descuento', inventario: 'Más inventario', coleccion: 'Nueva colección', novedad: 'Novedades' };

// Pide la suscripción: guarda el correo como pendiente y manda el enlace para confirmar
export async function suscribir(env, site, correo, origen) {
  const t = now();
  const ya = await env.DB.prepare('SELECT estado, token, conf_sent_at FROM boletin WHERE email = ?').bind(correo).first();
  if (ya && ya.estado === 'activo') return; // ya estaba suscrito: no se le escribe de nuevo
  if (ya && ya.conf_sent_at && t - ya.conf_sent_at < REENVIO_MS) return;
  const token = ya ? ya.token : randomToken(24);
  if (ya) await env.DB.prepare('UPDATE boletin SET conf_sent_at = ? WHERE email = ?').bind(t, correo).run();
  else await env.DB.prepare("INSERT INTO boletin (email, token, estado, origen, created_at, conf_sent_at) VALUES (?, ?, 'pendiente', ?, ?, ?)").bind(correo, token, origen, t, t).run();
  await sendEmail(env, { to: correo, ...boletinConfirmar(site, token) });
}

export async function pedirSuscripcion(env, request, site, b) {
  const ip = request.headers.get('CF-Connecting-IP') || 'local';
  await auth.checkRate(env, [['boletin:' + ip, 8]]);
  const correo = vEmail(b.correo);
  await auth.recordFail(env, [['boletin:' + ip]]);
  await suscribir(env, site, correo, 'pie');
  // Siempre la misma respuesta: no se revela si el correo ya estaba suscrito
  return json(200, { ok: true });
}

// Páginas de confirmar y de darse de baja. Al abrir el enlace se muestra un botón;
// el cambio se hace al tocarlo (POST), para que los revisores de enlaces del correo no lo hagan solos.
// La baja también acepta el POST de "un clic" que mandan Gmail y otros (List-Unsubscribe-Post).
export async function paginasBoletin(env, request, url) {
  const p = url.pathname.replace(/\/+$/, '');
  if (p !== '/api/boletin/confirmar' && p !== '/api/boletin/baja') return null;
  const baja = p === '/api/boletin/baja';
  const token = String(url.searchParams.get('t') || '').slice(0, 64);
  const fila = token ? await env.DB.prepare('SELECT email, estado FROM boletin WHERE token = ?').bind(token).first() : null;
  const m = request.method;
  if (m === 'POST') {
    if (baja) {
      if (fila) await env.DB.prepare('DELETE FROM boletin WHERE token = ?').bind(token).run();
      // El "un clic" de Gmail y otros no necesita página
      const cuerpo = await request.text().catch(() => '');
      if (/List-Unsubscribe=One-Click/i.test(cuerpo)) return new Response(null, { status: 200 });
      return paginaSimple({ titulo: 'Te diste de baja', main: '<p class="pl-kicker">Boletín</p>\n<h1>Listo, te diste de baja</h1>\n<p class="pl-lead">Ya no te enviaremos correos de novedades. Borramos tu correo de la lista.</p>\n<p><a href="/">Volver a la tienda</a></p>' });
    }
    if (!fila) return paginaSimple({ titulo: 'Enlace no válido', status: 404, main: '<p class="pl-kicker">Boletín</p>\n<h1>Este enlace ya no es válido</h1>\n<p class="pl-lead">Puede que ya te hayas dado de baja. Puedes suscribirte otra vez desde el pie de la tienda.</p>\n<p><a href="/">Volver a la tienda</a></p>' });
    if (fila.estado !== 'activo') await env.DB.prepare("UPDATE boletin SET estado = 'activo', confirmed_at = ? WHERE token = ?").bind(now(), token).run();
    return paginaSimple({ titulo: 'Suscripción confirmada', main: '<p class="pl-kicker">Boletín</p>\n<h1>¡Listo! Ya estás suscrito</h1>\n<p class="pl-lead">Te avisaremos de descuentos, más inventario y nuevas colecciones en <strong>' + esc(fila.email) + '</strong>. Puedes darte de baja cuando quieras desde cualquiera de nuestros correos.</p>\n<p><a href="/">Volver a la tienda</a></p>' });
  }
  if (m !== 'GET' && m !== 'HEAD') return new Response('Método no permitido', { status: 405 });
  if (!fila) return paginaSimple({ titulo: 'Enlace no válido', status: 404, main: '<p class="pl-kicker">Boletín</p>\n<h1>Este enlace ya no es válido</h1>\n<p class="pl-lead">' + (baja ? 'Tu correo ya no está en la lista de novedades.' : 'Puede que haya vencido. Puedes suscribirte otra vez desde el pie de la tienda.') + '</p>\n<p><a href="/">Volver a la tienda</a></p>' });
  const accion = esc(url.pathname + '?t=' + encodeURIComponent(token));
  const boton = (txt) => '<form method="post" action="' + accion + '"><button class="pl-boton" type="submit">' + txt + '</button></form>';
  if (baja) return paginaSimple({ titulo: 'Darte de baja', main: '<p class="pl-kicker">Boletín</p>\n<h1>¿Ya no quieres recibir novedades?</h1>\n<p class="pl-lead">Dejaremos de escribirte a <strong>' + esc(fila.email) + '</strong>.</p>\n' + boton('Darme de baja') });
  if (fila.estado === 'activo') return paginaSimple({ titulo: 'Suscripción confirmada', main: '<p class="pl-kicker">Boletín</p>\n<h1>Ya estás suscrito</h1>\n<p class="pl-lead">Tu correo ' + esc(fila.email) + ' ya recibe nuestras novedades.</p>\n<p><a href="/">Volver a la tienda</a></p>' });
  return paginaSimple({ titulo: 'Confirma tu suscripción', main: '<p class="pl-kicker">Boletín</p>\n<h1>Confirma tu suscripción</h1>\n<p class="pl-lead">Recibirás en <strong>' + esc(fila.email) + '</strong> avisos de descuentos, más inventario y nuevas colecciones.</p>\n' + boton('Confirmar suscripción') });
}

// ---------- Panel ----------
function limpiarCorreo(b) {
  const tipo = TIPOS[b.tipo] ? b.tipo : 'novedad';
  const texto = (v, max, nombre, min) => {
    const s = typeof v === 'string' ? v.replace(/\r\n?/g, '\n').trim() : '';
    if (s.length < min) throw new HttpError(400, 'Escribe ' + nombre);
    if (s.length > max) throw new HttpError(400, 'Hay demasiados caracteres en ' + nombre);
    return s;
  };
  return {
    tipo,
    asunto: texto(b.asunto, 120, 'el asunto', 3).replace(/\s+/g, ' '),
    titulo: texto(b.titulo, 120, 'el título', 1).replace(/\s+/g, ' '),
    cuerpo: texto(b.cuerpo, 8000, 'el texto', 1)
  };
}
function armar(site, c, token) {
  return boletinCorreo(site, { kicker: TIPOS[c.tipo], asunto: c.asunto, titulo: c.titulo, html: textoAHtml(c.cuerpo), baja: site + '/api/boletin/baja?t=' + encodeURIComponent(token) });
}

export async function adminBoletin(env, request, p, m, readJson, site, admin) {
  if (p === '/api/admin/boletin' && m === 'GET') {
    const c = (await env.DB.prepare("SELECT SUM(estado = 'activo') AS activos, SUM(estado = 'pendiente') AS pendientes FROM boletin").first()) || {};
    const envios = (await env.DB.prepare('SELECT at, tipo, asunto, enviados, fallidos FROM boletin_envios ORDER BY at DESC LIMIT 20').all()).results;
    return json(200, { activos: c.activos || 0, pendientes: c.pendientes || 0, envios, tipos: TIPOS, correos: !!env.RESEND_API_KEY, prueba: admin.email });
  }
  if (p === '/api/admin/boletin/prueba' && m === 'POST') {
    const c = limpiarCorreo(await readJson(request));
    const ok = await sendEmail(env, { to: admin.email, ...armar(site, c, 'prueba'), subject: '[Prueba] ' + c.asunto });
    if (!ok) throw new HttpError(502, 'No se pudo enviar la prueba. Revisa que el envío de correos esté configurado (Ajustes).');
    return json(200, { ok: true, a: admin.email });
  }
  if (p === '/api/admin/boletin/enviar' && m === 'POST') {
    const c = limpiarCorreo(await readJson(request));
    if (!env.RESEND_API_KEY) throw new HttpError(400, 'El envío de correos no está configurado todavía (falta la clave de Resend).');
    const lista = (await env.DB.prepare("SELECT email, token FROM boletin WHERE estado = 'activo' ORDER BY created_at").all()).results;
    if (!lista.length) throw new HttpError(400, 'Todavía no hay personas suscritas.');
    let enviados = 0, fallidos = 0, error = '';
    for (let i = 0; i < lista.length; i += 100) {
      const grupo = lista.slice(i, i + 100);
      const r = await sendBatch(env, grupo.map((x) => {
        const baja = site + '/api/boletin/baja?t=' + encodeURIComponent(x.token);
        return { to: x.email, ...armar(site, c, x.token), headers: { 'List-Unsubscribe': '<' + baja + '>', 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } };
      }));
      if (r.ok) enviados += grupo.length; else { fallidos += lista.length - i; error = r.error; break; }
    }
    await env.DB.prepare('INSERT INTO boletin_envios (at, tipo, asunto, enviados, fallidos) VALUES (?, ?, ?, ?, ?)').bind(now(), c.tipo, c.asunto, enviados, fallidos).run();
    return json(200, { enviados, fallidos, error });
  }
  return null;
}
