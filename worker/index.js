// Worker de brumaaa: sirve la página (archivos estáticos) y la API de la tienda (/api/*)
// Secretos en Cloudflare: MP_ACCESS_TOKEN, MP_WEBHOOK_SECRET (opcional), RESEND_API_KEY, ADMIN_SETUP_CODE
// Variables en wrangler.jsonc: ADMIN_EMAILS, NEGOCIO_EMAIL, MAIL_FROM (opcional), SITE_URL (opcional)
import { adminPlayeras, subirFoto, servirFoto, catalogoPublico, paginaConCatalogo, jsonEnScript } from './productos.js';
import { adminTextos, servirPagina, sitioParaTienda, RUTAS_PAGINAS } from './paginas.js';
import { costoEnvio } from './envio.js';
import { HttpError, json, readJson, now, email as vEmail, str, address, siteUrl, randomToken, sha256hex, TALLAS, ESTADOS } from './util.js';
import { ensureDb, getCatalog, getSettings, saveSettings, expireStale } from './db.js';
import * as auth from './auth.js';
import * as orders from './orders.js';
import { validSignature, createPreference } from './mp.js';
import * as mail from './email.js';
import { pedirAviso, esperando, avisarDisponibles } from './avisos.js';
import { pedirSuscripcion, suscribir, paginasBoletin, adminBoletin } from './boletin.js';

function sameOrigin(request) {
  const origin = request.headers.get('Origin');
  return !origin || origin === new URL(request.url).origin;
}

async function requireAdmin(env, request) {
  const user = await auth.getUser(env, request);
  if (!user) throw new HttpError(401, 'Inicia sesión');
  if (!auth.isAdmin(env, user)) throw new HttpError(403, 'No tienes acceso');
  return user;
}

const userOut = (env, u) => (u ? { email: u.email, name: u.name, address: u.address, admin: auth.isAdmin(env, u), terminos: !!u.terms } : null);

async function api(request, env, ctx, url) {
  const p = url.pathname.replace(/\/+$/, '');
  const m = request.method;
  const site = siteUrl(env, request);

  // Fotos de las playeras subidas desde el panel
  const foto = p.match(/^\/api\/img\/([0-9a-f]{64})$/);
  if (foto && (m === 'GET' || m === 'HEAD')) return servirFoto(env, ctx, request, foto[1]);

  // Webhook de Mercado Pago: responde rápido y verifica el pago directo con la API
  if (p === '/api/webhooks/mercadopago') {
    if (m !== 'POST') return json(405, { error: 'Método no permitido' });
    let body = {};
    try { body = await request.json(); } catch (e) { /* algunos avisos no traen cuerpo */ }
    const tipo = body.type || body.topic || url.searchParams.get('type') || url.searchParams.get('topic');
    const dataId = url.searchParams.get('data.id') || (body.data && body.data.id) || url.searchParams.get('id');
    if (tipo !== 'payment' || !dataId) return json(200, { ok: true });
    if (!(await validSignature(env, request, url.searchParams.get('data.id') || dataId))) return json(401, { error: 'Firma no válida' });
    ctx.waitUntil(orders.handleWebhook(env, ctx, dataId, site).catch((e) => console.error('Webhook', e && e.message)));
    return json(200, { ok: true });
  }

  // Confirmar o darse de baja del boletín (enlaces de los correos; la baja de "un clic" llega sin origen)
  const pb = await paginasBoletin(env, request, url);
  if (pb) return pb;

  if (m !== 'GET' && !sameOrigin(request)) throw new HttpError(403, 'Origen no permitido');

  // ---- Catálogo público ----
  if (p === '/api/catalogo' && m === 'GET') {
    // Si vencieron pedidos sin pagar, sus piezas regresan: se avisa a quien esperaba esas tallas
    if (await expireStale(env)) ctx.waitUntil(avisarDisponibles(env, site).catch((e) => console.error('Avisos', e && e.message)));
    const s = await getSettings(env);
    return json(200, { productos: catalogoPublico(await getCatalog(env)), envio: { local: s.envio_local, nacional: s.envio_nacional }, tallas: TALLAS });
  }
  // "Avísame cuando haya mi talla"
  if (p === '/api/avisos' && m === 'POST') return pedirAviso(env, request, await readJson(request));
  if (p === '/api/boletin' && m === 'POST') return pedirSuscripcion(env, request, site, await readJson(request));
  // Costo de envío para una dirección (el pedido lo vuelve a calcular en el servidor)
  if (p === '/api/envio' && m === 'POST') {
    const b = await readJson(request);
    return json(200, costoEnvio(await getSettings(env), address(b.direccion)));
  }

  // ---- Cuenta ----
  if (p === '/api/cuenta' && m === 'GET') {
    // Si una sesión guardada no se puede leer, se trata como "sin sesión" y se borra,
    // para que la persona vea el inicio de sesión en lugar de un error
    let u = null;
    try { u = await auth.getUser(env, request); } catch (e) {
      console.error('Sesión ilegible', e && (e.stack || e.message));
      return json(200, { user: null }, { 'Set-Cookie': auth.borrarCookie() });
    }
    return json(200, { user: userOut(env, u) });
  }
  if (p === '/api/cuenta/registro' && m === 'POST') {
    const b = await readJson(request);
    const correo = vEmail(b.email);
    const nombre = str(b.name, { min: 2, max: 100, name: 'El nombre' });
    const pw = auth.checkPassword(b.password);
    if (b.terminos !== true) throw new HttpError(400, 'Para crear tu cuenta debes aceptar los Términos y condiciones y el Aviso de privacidad.');
    if (auth.adminEmails(env).includes(correo) && !auth.checkAdminCode(env, b.adminCode)) {
      throw new HttpError(403, 'Este correo está reservado. Escribe el código de administrador para registrarlo.');
    }
    const ip = request.headers.get('CF-Connecting-IP') || 'ip';
    await auth.checkRate(env, [['reg:' + ip, 20]]);
    const existe = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(correo).first();
    if (existe) throw new HttpError(409, 'Ya existe una cuenta con ese correo. Inicia sesión.');
    const h = await auth.hashPassword(pw);
    const t = now();
    const r = await env.DB.prepare('INSERT INTO users (email, name, pass_hash, pass_salt, created_at, terms_at) VALUES (?, ?, ?, ?, ?, ?)').bind(correo, nombre, h.hash, h.salt, t, t).run();
    await auth.recordFail(env, [['reg:' + ip]]);
    // Novedades: opcional; se manda el correo para confirmar
    if (b.boletin === true) await suscribir(env, site, correo, 'cuenta').catch((e) => console.error('Boletín', e && e.message));
    const cookie = await auth.createSession(env, r.meta.last_row_id);
    return json(200, { user: userOut(env, { email: correo, name: nombre, address: null, terms: true }) }, { 'Set-Cookie': cookie });
  }
  if (p === '/api/cuenta/login' && m === 'POST') {
    const b = await readJson(request);
    const correo = vEmail(b.email);
    const ip = request.headers.get('CF-Connecting-IP') || 'ip';
    const keys = [['email:' + correo, 8], ['ip:' + ip, 30]];
    await auth.checkRate(env, keys);
    const u = await auth.verifyLogin(env, correo, String(b.password || ''));
    if (!u) { await auth.recordFail(env, keys); throw new HttpError(401, 'Correo o contraseña incorrectos'); }
    const cookie = await auth.createSession(env, u.id);
    return json(200, { user: userOut(env, { email: u.email, name: u.name, address: auth.leerDireccion(u.address_json), terms: !!u.terms_at }) }, { 'Set-Cookie': cookie });
  }
  if (p === '/api/cuenta/logout' && m === 'POST') {
    return json(200, { ok: true }, { 'Set-Cookie': await auth.destroySession(env, request) });
  }
  if (p === '/api/cuenta/pedidos' && m === 'GET') {
    const u = await auth.getUser(env, request);
    if (!u) throw new HttpError(401, 'Inicia sesión');
    const rows = (await env.DB.prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 50').bind(u.id).all()).results;
    return json(200, { pedidos: rows.map(orders.rowToOrder).map((o) => ({ id: o.id, token: o.access_token, total: o.total, status: o.status, statusLabel: ESTADOS[o.status], created_at: o.created_at, items: o.items })) });
  }
  if (p === '/api/cuenta/recuperar' && m === 'POST') {
    const b = await readJson(request);
    const correo = vEmail(b.email);
    await auth.checkRate(env, [['rec:' + correo, 3]]);
    await auth.recordFail(env, [['rec:' + correo]]);
    const u = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(correo).first();
    if (u) {
      const token = randomToken(32);
      await env.DB.prepare('INSERT INTO password_resets (token_hash, user_id, expires_at) VALUES (?, ?, ?)').bind(await sha256hex(token), u.id, now() + 3600 * 1000).run();
      const msg = mail.recuperar(site + '/?restablecer=' + token);
      ctx.waitUntil(mail.sendEmail(env, { to: correo, ...msg }));
    }
    return json(200, { ok: true }); // misma respuesta exista o no la cuenta
  }
  if (p === '/api/cuenta/restablecer' && m === 'POST') {
    const b = await readJson(request);
    const pw = auth.checkPassword(b.password);
    const th = await sha256hex(String(b.token || ''));
    const row = await env.DB.prepare('SELECT user_id, expires_at FROM password_resets WHERE token_hash = ?').bind(th).first();
    if (!row || row.expires_at < now()) throw new HttpError(400, 'El enlace venció o ya se usó. Pide uno nuevo.');
    const h = await auth.hashPassword(pw);
    await env.DB.batch([
      env.DB.prepare('UPDATE users SET pass_hash = ?, pass_salt = ? WHERE id = ?').bind(h.hash, h.salt, row.user_id),
      env.DB.prepare('DELETE FROM password_resets WHERE user_id = ?').bind(row.user_id),
      env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(row.user_id)
    ]);
    const cookie = await auth.createSession(env, row.user_id);
    return json(200, { ok: true }, { 'Set-Cookie': cookie });
  }

  // ---- Pedidos ----
  if (p === '/api/pedidos' && m === 'POST') {
    const b = await readJson(request);
    await expireStale(env);
    const u = await auth.getUser(env, request);
    // Quien no aceptó los términos al crear su cuenta (o compra como invitado) los acepta al pagar
    if (!(u && u.terms) && b.terminos !== true) throw new HttpError(400, 'Para comprar debes aceptar los Términos y condiciones y el Aviso de privacidad.');
    const res = await orders.createOrder(env, ctx, b, u, site);
    const t = now();
    await env.DB.prepare('UPDATE orders SET terms_at = ? WHERE id = ?').bind(t, res.id).run();
    if (u && !u.terms) await env.DB.prepare('UPDATE users SET terms_at = ? WHERE id = ?').bind(t, u.id).run();
    return json(200, res);
  }
  let mm = p.match(/^\/api\/pedidos\/(BRU-[A-Z0-9]{6})$/);
  if (mm && m === 'GET') {
    const u = await auth.getUser(env, request);
    let o = await orders.loadOrder(env, mm[1]);
    if (!(await orders.canView(env, o, u, url.searchParams.get('t')))) throw new HttpError(404, 'No encontramos ese pedido');
    // Pedido con Mercado Pago sin pago registrado (o vencido): se consulta si ya llegó el pago
    if ((o.status === 'pendiente_pago' || o.status === 'cancelado') && o.method === 'mercadopago') o = await orders.verifyMp(env, ctx, o, site);
    return json(200, { pedido: await orders.publicOrder(env, o) });
  }
  // Volver a intentar el pago de un pedido pendiente en Mercado Pago
  mm = p.match(/^\/api\/pedidos\/(BRU-[A-Z0-9]{6})\/pagar$/);
  if (mm && m === 'POST') {
    const u = await auth.getUser(env, request);
    let o = await orders.loadOrder(env, mm[1]);
    if (!(await orders.canView(env, o, u, url.searchParams.get('t')))) throw new HttpError(404, 'No encontramos ese pedido');
    o = await orders.verifyMp(env, ctx, o, site);
    if (o.status !== 'pendiente_pago' || o.method !== 'mercadopago') throw new HttpError(409, 'Este pedido ya no está pendiente de pago');
    if (o.expires_at && o.expires_at < now() + 5 * 60 * 1000) throw new HttpError(409, 'El tiempo para pagar este pedido ya terminó. Haz un pedido nuevo.');
    try { return json(200, { url: await createPreference(env, o, site) }); } catch (e) {
      console.error('No se pudo crear el cobro', e && e.message);
      throw new HttpError(502, 'No pudimos abrir Mercado Pago. Intenta de nuevo en un momento.');
    }
  }

  // ---- Administración ----
  if (p.startsWith('/api/admin/')) {
    await requireAdmin(env, request);
    if (p === '/api/admin/resumen' && m === 'GET') {
      await expireStale(env);
      const rows = (await env.DB.prepare('SELECT status, COUNT(*) AS n FROM orders GROUP BY status').all()).results;
      const c = {}; for (const r of rows) c[r.status] = r.n;
      return json(200, { conteo: c, estados: ESTADOS });
    }
    if (p === '/api/admin/pedidos' && m === 'GET') {
      await expireStale(env);
      const estado = url.searchParams.get('estado');
      const q = (url.searchParams.get('q') || '').trim().toLowerCase();
      let sql = 'SELECT * FROM orders WHERE 1 = 1'; const args = [];
      if (estado === 'por_entregar') sql += " AND status IN ('pagado', 'preparando', 'enviado')";
      else if (estado && ESTADOS[estado]) { sql += ' AND status = ?'; args.push(estado); }
      if (q) { sql += ' AND (lower(id) LIKE ? OR lower(email) LIKE ? OR lower(name) LIKE ?)'; args.push('%' + q + '%', '%' + q + '%', '%' + q + '%'); }
      sql += ' ORDER BY created_at DESC LIMIT 200';
      const rows = (await env.DB.prepare(sql).bind(...args).all()).results;
      return json(200, { pedidos: rows.map(orders.rowToOrder).map((o) => ({ id: o.id, name: o.name, email: o.email, total: o.total, method: o.method, status: o.status, created_at: o.created_at, items: o.items.reduce((n, it) => n + it.qty, 0) })) });
    }
    mm = p.match(/^\/api\/admin\/pedidos\/(BRU-[A-Z0-9]{6})$/);
    if (mm) {
      const o = await orders.loadOrder(env, mm[1]);
      if (!o) throw new HttpError(404, 'No existe ese pedido');
      if (m === 'GET') return json(200, { pedido: { ...(await orders.publicOrder(env, o)), admin_note: o.admin_note, mp_payment_id: o.mp_payment_id, link: orders.orderLink(site, o) } });
      if (m === 'PATCH') {
        const b = await readJson(request);
        const act = await orders.adminUpdate(env, ctx, o, b, site);
        return json(200, { pedido: { ...(await orders.publicOrder(env, act)), admin_note: act.admin_note, mp_payment_id: act.mp_payment_id, link: orders.orderLink(site, act) } });
      }
    }
    if (p === '/api/admin/imagenes' && m === 'POST') return json(200, await subirFoto(env, await readJson(request)));
    if (p.startsWith('/api/admin/playeras')) {
      const r = await adminPlayeras(env, request, p, m, readJson);
      if (r) return r;
    }
    if (p.startsWith('/api/admin/boletin')) {
      const r = await adminBoletin(env, request, p, m, readJson, site, await auth.getUser(env, request));
      if (r) return r;
    }
    if (p.startsWith('/api/admin/textos')) {
      const r = await adminTextos(env, request, p, m, readJson);
      if (r) return r;
    }
    if (p === '/api/admin/inventario' && m === 'GET') return json(200, { productos: await getCatalog(env), esperando: await esperando(env) });
    if (p === '/api/admin/inventario' && m === 'PUT') {
      const b = await readJson(request);
      const lista = Array.isArray(b.productos) ? b.productos : [];
      const stmts = [];
      for (const it of lista) {
        if (!it || typeof it.id !== 'string') continue;
        const price = Math.round(Number(it.price));
        if (!Number.isFinite(price) || price < 1 || price > 100000) throw new HttpError(400, 'Precio no válido');
        stmts.push(env.DB.prepare('UPDATE products SET price = ?, active = ? WHERE id = ?').bind(price, it.active ? 1 : 0, it.id));
        for (const t of TALLAS) {
          const q = Math.round(Number(it.stock && it.stock[t]));
          if (!Number.isFinite(q) || q < 0 || q > 100000) throw new HttpError(400, 'Inventario no válido');
          stmts.push(env.DB.prepare('INSERT INTO stock (product_id, size, qty) VALUES (?, ?, ?) ON CONFLICT(product_id, size) DO UPDATE SET qty = excluded.qty').bind(it.id, t, q));
        }
      }
      if (stmts.length) await env.DB.batch(stmts);
      // Avisa en ese momento a quien esperaba una talla que ya tiene piezas
      const avisados = await avisarDisponibles(env, site).catch((e) => { console.error('Avisos', e && e.message); return 0; });
      return json(200, { productos: await getCatalog(env), esperando: await esperando(env), avisados });
    }
    if (p === '/api/admin/ajustes' && m === 'GET') return json(200, { ajustes: await getSettings(env), negocio: mail.businessEmail(env), correos: !!env.RESEND_API_KEY });
    if (p === '/api/admin/ajustes' && m === 'PUT') {
      const b = await readJson(request);
      const cur = await getSettings(env);
      const tarifa = (v, nombre) => {
        const n = Math.round(Number(v));
        if (v === '' || v == null || !Number.isFinite(n) || n < 0 || n > 10000) throw new HttpError(400, 'Costo de envío ' + nombre + ' no válido');
        return n;
      };
      const nuevo = { ...cur, envio_local: tarifa(b.envio_local, 'para CDMX y zona metropolitana'), envio_nacional: tarifa(b.envio_nacional, 'nacional') };
      await saveSettings(env, nuevo);
      return json(200, { ajustes: nuevo });
    }
  }

  throw new HttpError(404, 'No encontrado');
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      try {
        await ensureDb(env);
        const res = await api(request, env, ctx, url);
        // Otros cambios del panel también pueden regresar piezas (editar una playera, cancelar un pedido)
        if (url.pathname.startsWith('/api/admin/') && request.method !== 'GET' && !url.pathname.startsWith('/api/admin/inventario') && res.ok) {
          ctx.waitUntil(avisarDisponibles(env, siteUrl(env, request)).catch((e) => console.error('Avisos', e && e.message)));
        }
        return res;
      } catch (e) {
        if (e instanceof HttpError) return json(e.status, { error: e.message });
        console.error('Error de la API', e && (e.stack || e.message));
        return json(500, { error: 'Algo salió mal. Intenta de nuevo en un momento.' });
      }
    }
    // La página principal lleva el catálogo adentro (playeras, fotos y fondos que se editan en el panel)
    const lectura = request.method === 'GET' || request.method === 'HEAD';
    if ((url.pathname === '/' || url.pathname === '/index.html') && lectura) {
      try {
        await ensureDb(env);
        let extra = [];
        try {
          const s = await sitioParaTienda(env);
          const datos = jsonEnScript({ paginas: s.paginas });
          extra = [
            ['script#sitio-inicial', { element(el) { el.setInnerContent(datos, { html: true }); } }],
            ['div.ft-pol', { element(el) { el.setInnerContent(s.pie, { html: true }); } }],
            ['template#guia-tallas', { element(el) { el.setInnerContent(s.guia, { html: true }); } }]
          ];
        } catch (e) { console.error('No se pudieron leer los textos', e && e.message); }
        return await paginaConCatalogo(env, request, extra);
      } catch (e) { console.error('No se pudo armar la página con el catálogo', e && e.message); }
    }
    // Políticas, avisos y guía de tallas (se editan en el panel)
    if (lectura && RUTAS_PAGINAS.includes(url.pathname)) {
      try { await ensureDb(env); } catch (e) { console.error('Base de datos no disponible', e && e.message); }
      const r = await servirPagina(env, request, url.pathname);
      if (r) return request.method === 'HEAD' ? new Response(null, { status: r.status, headers: r.headers }) : r;
    }
    // Todo lo demás es la página: admin.html, img/, etc.
    return env.ASSETS.fetch(request);
  }
};
