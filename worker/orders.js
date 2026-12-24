// Pedidos: crear, consultar, confirmar pago (Mercado Pago o transferencia) y avisar por correo
import { costoEnvio } from './envio.js';
import { HttpError, TALLAS, ESTADOS, now, email as vEmail, address as vAddress, orderCode, randomToken, safeEqual } from './util.js';
import { getCatalog, getSettings, reserveStock, releaseStock, addEvent } from './db.js';
import { createPreference, findApprovedPayment, getPayment } from './mp.js';
import * as mail from './email.js';

const HORAS_MP = 24;

export function rowToOrder(r) {
  if (!r) return null;
  return {
    id: r.id, access_token: r.access_token, user_id: r.user_id, email: r.email, name: r.name, phone: r.phone,
    address: JSON.parse(r.address_json), items: JSON.parse(r.items_json),
    subtotal: r.subtotal, shipping: r.shipping, total: r.total, method: r.method, status: r.status,
    stock_reserved: r.stock_reserved, mp_payment_id: r.mp_payment_id,
    tracking_carrier: r.tracking_carrier, tracking_number: r.tracking_number, admin_note: r.admin_note,
    created_at: r.created_at, updated_at: r.updated_at, paid_at: r.paid_at, expires_at: r.expires_at
  };
}

export async function loadOrder(env, id) {
  return rowToOrder(await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(id).first());
}

async function events(env, id) {
  return (await env.DB.prepare('SELECT at, status, note FROM order_events WHERE order_id = ? ORDER BY at, id').bind(id).all()).results;
}

// Lo que ve el cliente (sin notas internas ni token)
export async function publicOrder(env, o, settings) {
  const out = {
    id: o.id, email: o.email, name: o.name, phone: o.phone, address: o.address, items: o.items,
    subtotal: o.subtotal, shipping: o.shipping, total: o.total, method: o.method,
    status: o.status, statusLabel: ESTADOS[o.status] || o.status,
    tracking_carrier: o.tracking_carrier, tracking_number: o.tracking_number,
    created_at: o.created_at, paid_at: o.paid_at, expires_at: o.expires_at,
    events: (await events(env, o.id)).map((e) => ({ at: e.at, status: e.status, statusLabel: ESTADOS[e.status] || e.status, note: e.note }))
  };
  if (o.method === 'transferencia' && o.status === 'pendiente_pago') {
    const s = settings || await getSettings(env);
    out.transferencia = s.transferencia;
  }
  return out;
}

export const orderLink = (site, o) => site + '/?pedido=' + encodeURIComponent(o.id) + '&t=' + encodeURIComponent(o.access_token);
export const adminLink = (site, o) => site + '/admin#' + encodeURIComponent(o.id);

export async function createOrder(env, ctx, body, user, site) {
  // Solo Mercado Pago (las transferencias se quitaron; los pedidos viejos por transferencia se siguen administrando)
  if (body.metodo != null && body.metodo !== 'mercadopago') throw new HttpError(400, 'Por ahora solo aceptamos pagos con Mercado Pago');
  const metodo = 'mercadopago';
  const correo = user ? user.email : vEmail(body.email);
  const dir = vAddress(body.direccion);

  const bolsa = Array.isArray(body.items) ? body.items : [];
  if (!bolsa.length || bolsa.length > 20) throw new HttpError(400, 'La bolsa está vacía');
  const catalogo = await getCatalog(env);
  const porNombre = new Map(catalogo.map((p) => [p.name, p]));
  const juntos = new Map();
  for (const it of bolsa) {
    const p = it && porNombre.get(it.name);
    const qty = Number(it && it.qty);
    if (!p || !p.active || !TALLAS.includes(it.size) || !Number.isInteger(qty) || qty < 1 || qty > 20) throw new HttpError(400, 'Hay un producto no válido en la bolsa');
    const k = p.id + '|' + it.size;
    const prev = juntos.get(k);
    juntos.set(k, { id: p.id, name: p.name, title: p.title, size: it.size, price: p.price, qty: (prev ? prev.qty : 0) + qty, foto: (p.img && (p.img.correo || p.img.frente)) || '' });
  }
  const items = [...juntos.values()];

  const settings = await getSettings(env);
  const subtotal = items.reduce((n, it) => n + it.price * it.qty, 0);
  const shipping = costoEnvio(settings, dir).costo;
  const total = subtotal + shipping;

  const reserva = await reserveStock(env, items);
  if (!reserva.ok) throw new HttpError(409, `Ya no hay suficientes piezas de ${reserva.item.name} talla ${reserva.item.size}. Ajusta tu bolsa e inténtalo de nuevo.`);

  const t = now();
  const horas = metodo === 'transferencia' ? Number(settings.horas_transferencia) || 72 : HORAS_MP;
  const o = {
    id: orderCode(), access_token: randomToken(24), user_id: user ? user.id : null, email: correo, name: dir.nombre, phone: dir.telefono,
    address: dir, items, subtotal, shipping, total, method: metodo, status: 'pendiente_pago', stock_reserved: 1,
    created_at: t, updated_at: t, expires_at: t + horas * 3600 * 1000
  };
  try {
    // El número de pedido es la llave única de la tabla: la base de datos nunca guarda dos iguales.
    // Si el número al azar ya existe, se genera otro y se vuelve a intentar, sin que el cliente lo note.
    let guardado = false;
    for (let intento = 0; intento < 10 && !guardado; intento++) {
      if (intento > 0) o.id = orderCode();
      const r = await env.DB.prepare(`INSERT INTO orders (id, access_token, user_id, email, name, phone, address_json, items_json, subtotal, shipping, total, method, status, stock_reserved, created_at, updated_at, expires_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pendiente_pago', 1, ?, ?, ?) ON CONFLICT(id) DO NOTHING`)
        .bind(o.id, o.access_token, o.user_id, o.email, o.name, o.phone, JSON.stringify(dir), JSON.stringify(items), subtotal, shipping, total, metodo, t, t, o.expires_at).run();
      guardado = r.meta.changes === 1;
    }
    if (!guardado) throw new Error('No se pudo generar un número de pedido único');
  } catch (e) {
    await releaseStock(env, items);
    throw e;
  }
  await addEvent(env, o.id, 'pendiente_pago', metodo === 'transferencia' ? 'Pedido creado. Esperando transferencia.' : 'Pedido creado. Esperando pago en Mercado Pago.');
  if (user) await env.DB.prepare('UPDATE users SET address_json = ? WHERE id = ?').bind(JSON.stringify(dir), user.id).run();

  if (metodo === 'mercadopago') {
    let url;
    try { url = await createPreference(env, o, site); } catch (e) {
      console.error('No se pudo crear el cobro', e && e.message);
      await cancelOrder(env, o, 'No se pudo abrir Mercado Pago');
      throw new HttpError(502, 'No pudimos abrir Mercado Pago. Intenta de nuevo en un momento.');
    }
    return { id: o.id, token: o.access_token, url };
  }

  const link = orderLink(site, o);
  const m1 = mail.clienteTransferencia(o, link, settings.transferencia, horas);
  const m2 = mail.negocioTransferencia(o, adminLink(site, o));
  ctx.waitUntil(Promise.all([
    mail.sendEmail(env, { to: o.email, ...m1, replyTo: mail.businessEmail(env) }),
    mail.sendEmail(env, { to: mail.businessEmail(env), ...m2, replyTo: o.email })
  ]));
  return { id: o.id, token: o.access_token, order: await publicOrder(env, o, settings) };
}

export async function cancelOrder(env, o, note) {
  const r = await env.DB.prepare("UPDATE orders SET status = 'cancelado', stock_reserved = 0, updated_at = ? WHERE id = ? AND status != 'cancelado'").bind(now(), o.id).run();
  if (r.meta.changes === 1) {
    if (o.stock_reserved) await releaseStock(env, o.items);
    await addEvent(env, o.id, 'cancelado', note || null);
    return true;
  }
  return false;
}

// Marca como pagado una sola vez y manda los dos correos
export async function sendPaidEmails(env, ctx, pagado, site) {
  const m1 = mail.clienteConfirmado(pagado, orderLink(site, pagado));
  const m2 = mail.negocioPagado(pagado, adminLink(site, pagado));
  ctx.waitUntil(Promise.all([
    mail.sendEmail(env, { to: pagado.email, ...m1, replyTo: mail.businessEmail(env) }),
    mail.sendEmail(env, { to: mail.businessEmail(env), ...m2, replyTo: pagado.email })
  ]));
}

export async function markPaid(env, ctx, o, site, { paymentId, note, silent } = {}) {
  const t = now();
  const r = await env.DB.prepare("UPDATE orders SET status = 'pagado', paid_at = ?, updated_at = ?, mp_payment_id = COALESCE(?, mp_payment_id), stock_reserved = 1 WHERE id = ? AND status IN ('pendiente_pago', 'cancelado')")
    .bind(t, t, paymentId ? String(paymentId) : null, o.id).run();
  if (r.meta.changes !== 1) return false;
  // Si se había cancelado (por ejemplo, venció) y luego llegó el pago, se vuelve a apartar el inventario
  // Si en ese tiempo ya se vendieron, el inventario queda en 0 y se deja un aviso en el pedido para brumaaa
  let faltantes = [];
  if (o.status === 'cancelado' && !o.stock_reserved) {
    const res = await env.DB.batch(o.items.map((it) => env.DB.prepare('UPDATE stock SET qty = qty - ? WHERE product_id = ? AND size = ? AND qty >= ?').bind(it.qty, it.id, it.size, it.qty)));
    faltantes = o.items.filter((_, i) => !res[i].meta || res[i].meta.changes !== 1);
    if (faltantes.length) {
      await env.DB.batch(faltantes.map((it) => env.DB.prepare('UPDATE stock SET qty = 0 WHERE product_id = ? AND size = ?').bind(it.id, it.size)));
      const aviso = 'Atención: el pago llegó después de que el pedido venció y ya no había piezas suficientes de ' + faltantes.map((it) => it.name + ' talla ' + it.size).join(', ') + '. Revisa el inventario o contacta al cliente.';
      await env.DB.prepare("UPDATE orders SET admin_note = TRIM(COALESCE(admin_note, '') || ' ' || ?) WHERE id = ?").bind(aviso, o.id).run();
    }
  }
  await addEvent(env, o.id, 'pagado', note || (o.method === 'transferencia' ? 'Transferencia recibida.' : 'Pago aprobado por Mercado Pago.'));
  if (!silent) await sendPaidEmails(env, ctx, await loadOrder(env, o.id), site);
  return true;
}

function paymentMatches(p, o) {
  return p && p.status === 'approved' && p.external_reference === o.id &&
    (!p.currency_id || p.currency_id === 'MXN') && Number(p.transaction_amount) + 0.001 >= o.total;
}

// Consulta a Mercado Pago si un pedido pendiente ya se pagó (al regresar del pago)
export async function verifyMp(env, ctx, o, site) {
  if (o.method !== 'mercadopago' || !['pendiente_pago', 'cancelado'].includes(o.status)) return o;
  try {
    const p = await findApprovedPayment(env, o.id);
    if (paymentMatches(p, o)) { await markPaid(env, ctx, o, site, { paymentId: p.id }); return await loadOrder(env, o.id); }
  } catch (e) { console.error('No se pudo verificar el pago', e && e.message); }
  return o;
}

export async function handleWebhook(env, ctx, paymentId, site) {
  const p = await getPayment(env, paymentId);
  if (!p || !p.external_reference) return;
  const o = await loadOrder(env, String(p.external_reference));
  if (!o) return;
  if (paymentMatches(p, o)) await markPaid(env, ctx, o, site, { paymentId: p.id });
}

export async function canView(env, o, user, token) {
  if (!o) return false;
  if (user && o.user_id && o.user_id === user.id) return true;
  return !!token && safeEqual(token, o.access_token);
}

// Cambios desde administración
const FLUJO = ['pendiente_pago', 'pagado', 'preparando', 'enviado', 'entregado', 'cancelado'];
export async function adminUpdate(env, ctx, o, body, site) {
  const fields = {};
  if (typeof body.tracking_carrier === 'string') fields.tracking_carrier = body.tracking_carrier.trim().slice(0, 80) || null;
  if (typeof body.tracking_number === 'string') fields.tracking_number = body.tracking_number.trim().slice(0, 80) || null;
  if (typeof body.admin_note === 'string') fields.admin_note = body.admin_note.trim().slice(0, 1000) || null;
  const keys = Object.keys(fields);
  if (keys.length) {
    await env.DB.prepare(`UPDATE orders SET ${keys.map((k) => k + ' = ?').join(', ')}, updated_at = ? WHERE id = ?`).bind(...keys.map((k) => fields[k]), now(), o.id).run();
  }

  const nuevo = body.status;
  if (nuevo && nuevo !== o.status) {
    if (!FLUJO.includes(nuevo)) throw new HttpError(400, 'Estado no válido');
    // Confirmar el pago desde administración: al elegir "Pago confirmado" o directo "En preparación"
    let confirmado = false;
    if ((nuevo === 'pagado' || nuevo === 'preparando') && o.status === 'pendiente_pago') {
      const nota = o.method === 'transferencia' ? 'Transferencia confirmada por brumaaa.' : 'Pago confirmado por brumaaa.';
      if (nuevo === 'pagado') {
        await markPaid(env, ctx, o, site, { note: nota });
      } else {
        // Se manda un solo correo de confirmación (con detalles) ya en preparación
        await markPaid(env, ctx, o, site, { note: nota, silent: true });
        await env.DB.prepare("UPDATE orders SET status = 'preparando', updated_at = ? WHERE id = ? AND status = 'pagado'").bind(now(), o.id).run();
        await addEvent(env, o.id, 'preparando', body.note ? String(body.note).slice(0, 300) : null);
        await sendPaidEmails(env, ctx, await loadOrder(env, o.id), site);
      }
      confirmado = true;
    } else if (nuevo === 'cancelado') {
      await cancelOrder(env, o, body.note ? String(body.note).slice(0, 300) : 'Cancelado por brumaaa.');
    } else if (nuevo === 'pendiente_pago') {
      throw new HttpError(400, 'Un pedido no puede regresar a pendiente de pago');
    } else {
      if (o.status === 'pendiente_pago' || o.status === 'cancelado') throw new HttpError(400, 'Primero marca el pedido como pagado');
      await env.DB.prepare('UPDATE orders SET status = ?, updated_at = ? WHERE id = ?').bind(nuevo, now(), o.id).run();
      await addEvent(env, o.id, nuevo, body.note ? String(body.note).slice(0, 300) : null);
    }
    const act = await loadOrder(env, o.id);
    if (confirmado) {
      // los correos de confirmación ya salieron
    } else if (act.status === 'preparando' && act.method === 'transferencia') {
      // En transferencias, "En preparación" manda el correo de confirmación con todos los detalles
      const m = mail.clienteConfirmado(act, orderLink(site, act));
      ctx.waitUntil(mail.sendEmail(env, { to: act.email, ...m, replyTo: mail.businessEmail(env) }));
    } else if (body.notify !== false && ['preparando', 'enviado', 'entregado', 'cancelado'].includes(act.status)) {
      const m = mail.clienteEstado(act, orderLink(site, act));
      ctx.waitUntil(mail.sendEmail(env, { to: act.email, ...m, replyTo: mail.businessEmail(env) }));
    }
  }
  return await loadOrder(env, o.id);
}
