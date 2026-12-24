// Mercado Pago (Checkout Pro): crear el cobro, consultar pagos y validar webhooks
import { hmacHex, safeEqual } from './util.js';

const API = 'https://api.mercadopago.com';

async function mp(env, path, init = {}) {
  if (!env.MP_ACCESS_TOKEN) throw new Error('Falta MP_ACCESS_TOKEN');
  const r = await fetch((env.MP_API_BASE || API) + path, { // MP_API_BASE solo para pruebas locales
    ...init,
    headers: { 'Authorization': 'Bearer ' + env.MP_ACCESS_TOKEN, 'Content-Type': 'application/json', ...(init.headers || {}) }
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error('Mercado Pago ' + r.status + ': ' + (data && data.message)); e.status = r.status; throw e; }
  return data;
}

// Hora del centro de México (UTC-6, sin horario de verano desde 2022)
export function fechaMx(ms) {
  const d = new Date(ms - 6 * 3600 * 1000);
  return d.toISOString().replace('Z', '-06:00');
}

export async function createPreference(env, order, site) {
  const back = site + '/?pedido=' + encodeURIComponent(order.id) + '&t=' + encodeURIComponent(order.access_token);
  const items = order.items.map((it) => ({
    id: it.id + '-' + it.size, title: it.title + ' · Talla ' + it.size, category_id: 'fashion',
    quantity: it.qty, currency_id: 'MXN', unit_price: it.price
  }));
  if (order.shipping > 0) items.push({ id: 'envio', title: 'Envío', category_id: 'services', quantity: 1, currency_id: 'MXN', unit_price: order.shipping });
  const data = await mp(env, '/checkout/preferences', {
    method: 'POST',
    body: JSON.stringify({
      items,
      payer: { email: order.email, name: order.name },
      external_reference: order.id,
      notification_url: site + '/api/webhooks/mercadopago?source_news=webhooks',
      back_urls: { success: back, pending: back, failure: back },
      auto_return: 'approved',
      statement_descriptor: 'BRUMAAA',
      // Vigencia de la liga de pago (formato de Mercado Pago: aaaa-MM-ddTHH:mm:ss.sss-06:00)
      expires: true,
      expiration_date_from: fechaMx(Date.now() - 60 * 1000),
      expiration_date_to: fechaMx(order.expires_at),
      // Vencimiento de pagos en efectivo (OXXO) al mismo tiempo que el pedido
      date_of_expiration: fechaMx(order.expires_at)
    })
  });
  if (!data.init_point) throw new Error('Mercado Pago no devolvió la liga de pago');
  return data.init_point;
}

export const getPayment = (env, id) => mp(env, '/v1/payments/' + encodeURIComponent(id));

export async function findApprovedPayment(env, orderId) {
  const data = await mp(env, '/v1/payments/search?sort=date_created&criteria=desc&external_reference=' + encodeURIComponent(orderId));
  return (data.results || []).find((p) => p.status === 'approved' && p.external_reference === orderId) || null;
}

// Firma x-signature: ts=...,v1=HMAC_SHA256(secreto, "id:<data.id>;request-id:<x-request-id>;ts:<ts>;")
export async function validSignature(env, request, dataId) {
  if (!env.MP_WEBHOOK_SECRET) return true; // sin secreto configurado se confía solo en la consulta posterior a la API
  const sig = request.headers.get('x-signature') || '';
  const reqId = request.headers.get('x-request-id') || '';
  let ts = '', v1 = '';
  for (const part of sig.split(',')) {
    const [k, v] = part.split('=').map((s) => (s || '').trim());
    if (k === 'ts') ts = v; else if (k === 'v1') v1 = v;
  }
  if (!ts || !v1) return false;
  let manifest = '';
  if (dataId) manifest += 'id:' + String(dataId).toLowerCase() + ';';
  if (reqId) manifest += 'request-id:' + reqId + ';';
  manifest += 'ts:' + ts + ';';
  return safeEqual(await hmacHex(env.MP_WEBHOOK_SECRET, manifest), v1);
}
