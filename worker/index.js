// Worker de brumaaa: sirve la página (archivos estáticos) y POST /api/crear-pago
// Crea un pago de Mercado Pago (Checkout Pro) con lo que hay en la bolsa.
// El Access Token vive solo en el secreto MP_ACCESS_TOKEN de Cloudflare (env).
// Los precios se definen aquí, en el servidor: nunca se toman de lo que manda la página.

const CATALOGO = {
  'ORIGEN': { id: 'p1', titulo: 'Playera ORIGEN', precio: 649 },
  'TRAZO LATENTE': { id: 'p2', titulo: 'Playera TRAZO LATENTE', precio: 649 },
  '18:01': { id: 'p3', titulo: 'Playera 18:01', precio: 649 }
};
const TALLAS = ['S', 'M', 'L', 'XL'];

const json = (status, obj) => new Response(JSON.stringify(obj), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
});

async function crearPago(request, env) {
  const token = env.MP_ACCESS_TOKEN;
  if (!token) return json(500, { error: 'Falta configurar MP_ACCESS_TOKEN en Cloudflare' });

  let body;
  try { body = await request.json(); } catch (e) { return json(400, { error: 'La bolsa no es válida' }); }
  const bolsa = body && Array.isArray(body.items) ? body.items : null;
  if (!bolsa || bolsa.length === 0 || bolsa.length > 20) return json(400, { error: 'La bolsa está vacía o no es válida' });

  const items = [];
  for (const it of bolsa) {
    const prod = it && Object.prototype.hasOwnProperty.call(CATALOGO, it.name) ? CATALOGO[it.name] : null;
    const qty = Number(it && it.qty);
    if (!prod || !TALLAS.includes(it.size) || !Number.isInteger(qty) || qty < 1 || qty > 20) {
      return json(400, { error: 'Hay un producto no válido en la bolsa' });
    }
    items.push({
      id: prod.id + '-' + it.size,
      title: prod.titulo + ' · Talla ' + it.size,
      category_id: 'fashion',
      quantity: qty,
      currency_id: 'MXN',
      unit_price: prod.precio
    });
  }

  // Dirección a la que Mercado Pago regresa al comprador: la del propio sitio
  // (o SITE_URL si se configura, por ejemplo cuando haya dominio propio)
  const sitio = (env.SITE_URL || new URL(request.url).origin).replace(/\/+$/, '');
  const regreso = (estado) => sitio + '/?pago=' + estado;

  try {
    const r = await fetch('https://api.mercadopago.com/checkout/preferences', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
      body: JSON.stringify({
        items,
        back_urls: { success: regreso('aprobado'), pending: regreso('pendiente'), failure: regreso('rechazado') },
        auto_return: 'approved',
        statement_descriptor: 'BRUMAAA',
        external_reference: 'brumaaa-' + Date.now()
      })
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok || !data.init_point) {
      console.error('Mercado Pago respondió', r.status, data && data.message);
      return json(502, { error: 'Mercado Pago no pudo crear el pago' });
    }
    return json(200, { url: data.init_point });
  } catch (e) {
    console.error('Error al contactar a Mercado Pago', e && e.message);
    return json(502, { error: 'No se pudo contactar a Mercado Pago' });
  }
}


export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/crear-pago') {
      if (request.method !== 'POST') {
        return new Response(JSON.stringify({ error: 'Método no permitido' }), {
          status: 405, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Allow': 'POST' }
        });
      }
      return crearPago(request, env);
    }
    // Todo lo demás es la página: index.html, img/, etc.
    return env.ASSETS.fetch(request);
  }
};
