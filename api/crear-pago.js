// Crea un pago de Mercado Pago (Checkout Pro) con lo que hay en la bolsa.
// El Access Token vive solo aquí, en la variable de entorno MP_ACCESS_TOKEN de Vercel.
// Los precios se definen en el servidor: nunca se toman de lo que manda la página.

const CATALOGO = {
  'ORIGEN': { id: 'p1', titulo: 'Playera ORIGEN', precio: 649 },
  'TRAZO LATENTE': { id: 'p2', titulo: 'Playera TRAZO LATENTE', precio: 649 },
  '18:01': { id: 'p3', titulo: 'Playera 18:01', precio: 649 }
};
const TALLAS = ['S', 'M', 'L', 'XL'];

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Método no permitido' });
  }
  const token = process.env.MP_ACCESS_TOKEN;
  if (!token) return res.status(500).json({ error: 'Falta configurar MP_ACCESS_TOKEN en Vercel' });

  const bolsa = req.body && Array.isArray(req.body.items) ? req.body.items : null;
  if (!bolsa || bolsa.length === 0 || bolsa.length > 20) return res.status(400).json({ error: 'La bolsa está vacía o no es válida' });

  const items = [];
  for (const it of bolsa) {
    const prod = it && CATALOGO[it.name];
    const qty = Number(it && it.qty);
    if (!prod || !TALLAS.includes(it.size) || !Number.isInteger(qty) || qty < 1 || qty > 20) {
      return res.status(400).json({ error: 'Hay un producto no válido en la bolsa' });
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

  // Dirección a la que Mercado Pago regresa al comprador al terminar
  const sitio = (process.env.SITE_URL || ('https://' + req.headers.host)).replace(/\/+$/, '');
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
    const data = await r.json();
    if (!r.ok || !data.init_point) {
      console.error('Mercado Pago respondió', r.status, data && data.message);
      return res.status(502).json({ error: 'Mercado Pago no pudo crear el pago' });
    }
    return res.status(200).json({ url: data.init_point });
  } catch (e) {
    console.error('Error al contactar a Mercado Pago', e && e.message);
    return res.status(502).json({ error: 'No se pudo contactar a Mercado Pago' });
  }
};
