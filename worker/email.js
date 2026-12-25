// Correos automáticos (Resend). Sin RESEND_API_KEY no se envía nada y solo se registra en el log.
// Diseño: solo colores de la paleta Pantone de brumaaa y el logo original (img/logo-correo.png).
import { esc, money, ESTADOS } from './util.js';

export async function sendEmail(env, { to, subject, html, replyTo }) {
  if (!env.RESEND_API_KEY) { console.log('Correo no enviado (falta RESEND_API_KEY):', subject, '→', to); return false; }
  try {
    const r = await fetch((env.RESEND_API_BASE || 'https://api.resend.com') + '/emails', { // RESEND_API_BASE solo para pruebas locales
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: env.MAIL_FROM || 'brumaaa <onboarding@resend.dev>',
        to: [to], subject, html,
        reply_to: replyTo ? [replyTo] : undefined
      })
    });
    if (!r.ok) { console.error('Resend respondió', r.status, (await r.text()).slice(0, 300)); return false; }
    return true;
  } catch (e) { console.error('Error al enviar correo', e && e.message); return false; }
}

// Varios correos distintos en una sola llamada (hasta 100), con encabezados propios por correo
export async function sendBatch(env, correos) {
  if (!env.RESEND_API_KEY) return { ok: false, error: 'Falta la clave de Resend' };
  try {
    const from = env.MAIL_FROM || 'brumaaa <onboarding@resend.dev>';
    const r = await fetch((env.RESEND_API_BASE || 'https://api.resend.com') + '/emails/batch', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(correos.map((c) => ({ from, to: [c.to], subject: c.subject, html: c.html, headers: c.headers })))
    });
    if (!r.ok) {
      const t = (await r.text()).slice(0, 300);
      console.error('Resend (lote) respondió', r.status, t);
      return { ok: false, error: r.status === 429 ? 'Resend llegó a su límite de envíos por ahora.' : 'Resend rechazó el envío (' + r.status + ').' };
    }
    return { ok: true };
  } catch (e) { console.error('Error al enviar lote', e && e.message); return { ok: false, error: 'No hubo conexión con Resend.' }; }
}

export const businessEmail = (env) => env.NEGOCIO_EMAIL || 'brumaaa.contact@gmail.com';

// ---------- Paleta ----------
const C = { hueso: '#DED7C8', malva: '#AF9294', violeta: '#613F4C', berenjena: '#643A4C', negro: '#352B30' };
const SERIF = "Federo,Georgia,'Times New Roman',serif";
const SANS = "Jost,'Helvetica Neue',Helvetica,Arial,sans-serif";

// Dirección de la tienda, sacada del enlace del correo (las imágenes deben ser direcciones completas)
const origin = (link) => { try { return new URL(link).origin; } catch (e) { return ''; } };

// Fotos de las playeras para los correos
const FOTOS = { 'ORIGEN': 'origen', 'TRAZO LATENTE': 'trazo-latente', '18:01': '1801' };

// ---------- Estructura ----------
function layout({ site, preheader, kicker, title, body, cliente = true }) {
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light">
<link href="https://fonts.googleapis.com/css2?family=Federo&family=Jost:wght@400;500;600&display=swap" rel="stylesheet">
<title>${esc(title)}</title>
<style>
@media (max-width:520px){
  .bx{padding-left:20px!important;padding-right:20px!important}
  .h1{font-size:26px!important}
  .fol{font-size:21px!important}
  .tot{font-size:19px!important}
  .bk{font-size:14px!important}
}
</style></head>
<body style="margin:0;padding:0;background:${C.malva};font-family:${SANS};color:${C.negro};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.malva}">${esc(preheader || title)}&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.malva}">
<tr><td align="center" style="padding:28px 12px 36px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px">

<tr><td align="center" style="background:${C.hueso};border-radius:22px 22px 0 0;padding:34px 28px 26px">
<a href="${esc(site)}" style="text-decoration:none"><img src="${esc(site)}/img/logo-correo.png" width="230" alt="brumaaa" style="display:block;width:230px;max-width:70%;height:auto;border:0;margin:0 auto"></a>
</td></tr>
<tr><td style="background:${C.berenjena};height:6px;line-height:6px;font-size:0">&nbsp;</td></tr>

<tr><td class="bx" style="background:${C.hueso};padding:34px 34px 8px">
${kicker ? `<p style="margin:0 0 10px;font:600 11px ${SANS};letter-spacing:3px;text-transform:uppercase;color:${C.violeta}">${esc(kicker)}</p>` : ''}
<h1 class="h1" style="margin:0 0 18px;font:400 30px/1.15 ${SERIF};color:${C.berenjena}">${esc(title)}</h1>
${body}
</td></tr>

<tr><td class="bx" style="background:${C.hueso};padding:10px 34px 34px">
${cliente ? `<p style="margin:26px 0 0;font:400 15px/1.6 ${SANS};color:${C.negro}">Atentamente,<br><span style="font:400 24px/1.4 ${SERIF};color:${C.berenjena}">brumaaa</span></p>` : ''}
</td></tr>

<tr><td align="center" style="background:${C.negro};border-radius:0 0 22px 22px;padding:24px 28px">
<p style="margin:0 0 8px;font:400 20px ${SERIF};color:${C.hueso};letter-spacing:1px">brumaaa</p>
<p style="margin:0;font:400 13px/1.7 ${SANS};color:${C.malva}">
<a href="https://instagram.com/brumaaa____" style="color:${C.hueso};text-decoration:none">Instagram @brumaaa____</a><br>
<a href="mailto:brumaaa.contact@gmail.com" style="color:${C.hueso};text-decoration:none">brumaaa.contact@gmail.com</a></p>
${cliente ? `<p style="margin:10px 0 0;font:400 12px/1.6 ${SANS};color:${C.malva}">¿Tienes dudas? Responde a este correo y te ayudamos.</p>` : ''}
</td></tr>

</table></td></tr></table></body></html>`;
}

const p = (html, extra = '') => `<p style="margin:0 0 16px;font:400 16px/1.6 ${SANS};color:${C.negro};${extra}">${html}</p>`;

// Enlace de rastreo de FedEx cuando la paquetería es FedEx y hay número de guía
function fedexLink(o) {
  const num = String(o.tracking_number || '').replace(/\s+/g, '');
  if (!/fedex/i.test(o.tracking_carrier || '') || !/^[A-Za-z0-9]{6,40}$/.test(num)) return '';
  return 'https://www.fedex.com/fedextrack/?trknbr=' + encodeURIComponent(num);
}

function boton(href, txt) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:26px 0 4px"><tr>
<td style="background:${C.berenjena};border-radius:999px;box-shadow:0 4px 0 ${C.negro}">
<a href="${esc(href)}" style="display:inline-block;padding:15px 30px;font:600 13px ${SANS};letter-spacing:2.5px;text-transform:uppercase;color:${C.hueso};text-decoration:none">${esc(txt)}</a>
</td></tr></table>`;
}

// Tarjeta con el número de pedido
function folio(o) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 22px;border:1px solid ${C.malva};border-radius:16px">
<tr><td style="padding:16px 8px 16px 18px">
<span style="font:600 11px ${SANS};letter-spacing:3px;text-transform:uppercase;color:${C.violeta}">Pedido</span><br>
<span class="fol" style="font:400 26px ${SERIF};color:${C.berenjena};letter-spacing:1px;white-space:nowrap">${esc(o.id)}</span>
</td>
<td align="right" style="padding:16px 18px 16px 8px">
<span style="font:600 11px ${SANS};letter-spacing:3px;text-transform:uppercase;color:${C.violeta}">Total</span><br>
<span class="tot" style="font:600 22px ${SANS};color:${C.negro};white-space:nowrap">${money(o.total)}</span>
</td></tr></table>`;
}

// Barra de avance: Pago · Preparación · Enviado · Entregado
function avance(o) {
  if (o.status === 'cancelado') return '';
  const pasos = [['pagado', 'Pago'], ['preparando', 'Preparación'], ['enviado', 'Enviado'], ['entregado', 'Entregado']];
  const orden = ['pendiente_pago', 'pagado', 'preparando', 'enviado', 'entregado'];
  const actual = orden.indexOf(o.status);
  const celdas = pasos.map(([k, label]) => {
    const hecho = orden.indexOf(k) <= actual;
    return `<td width="25%" align="center" style="padding:0 2px">
<div style="height:6px;line-height:6px;font-size:0;border-radius:999px;background:${hecho ? C.berenjena : C.malva};opacity:${hecho ? 1 : 0.45}">&nbsp;</div>
<p style="margin:8px 0 0;font:${hecho ? 600 : 400} 11px ${SANS};letter-spacing:1px;text-transform:uppercase;color:${hecho ? C.berenjena : C.violeta}">${label}</p></td>`;
  }).join('');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 26px"><tr>${celdas}</tr></table>`;
}

function seccion(titulo) {
  return `<p style="margin:28px 0 12px;font:600 11px ${SANS};letter-spacing:3px;text-transform:uppercase;color:${C.violeta};border-bottom:1px solid ${C.malva};padding-bottom:8px">${esc(titulo)}</p>`;
}

function itemsTable(o, site) {
  const rows = o.items.map((it) => {
    // Foto guardada en el pedido (playeras editadas en el panel) o, en pedidos viejos, la original
    const propia = typeof it.foto === 'string' && /^(img\/[a-z0-9-]+\.(png|jpg|webp)|\/api\/img\/[0-9a-f]{64})$/.test(it.foto) ? it.foto.replace(/^\//, '') : '';
    const foto = propia || (FOTOS[it.name] ? `img/${FOTOS[it.name]}-correo.jpg` : '');
    return `<tr>
<td width="76" style="padding:10px 14px 10px 0;vertical-align:middle">${foto ? `<img src="${esc(site)}/${foto}" width="64" height="61" alt="" style="display:block;width:64px;height:auto;border-radius:12px;border:0">` : ''}</td>
<td style="padding:10px 0;vertical-align:middle;font:400 15px/1.45 ${SANS};color:${C.negro}">
<span style="font:400 18px ${SERIF};color:${C.berenjena}">${esc(it.name || it.title)}</span><br>
<span style="font-size:13px;color:${C.violeta}">Talla ${esc(it.size)} · ${esc(it.qty)} ${it.qty === 1 ? 'pieza' : 'piezas'}${it.qty > 1 ? `<br>${money(it.price)} c/u` : ''}</span></td>
<td align="right" style="padding:10px 0 10px 10px;vertical-align:middle;white-space:nowrap;font:500 15px ${SANS};color:${C.negro}">${money(it.price * it.qty)}</td></tr>`;
  }).join('');
  return `${seccion('Tu compra')}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}</table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:8px;border-top:1px solid ${C.malva}">
<tr><td style="padding:12px 0 4px;font:400 14px ${SANS};color:${C.violeta}">Subtotal</td><td align="right" style="padding:12px 0 4px;font:400 14px ${SANS}">${money(o.subtotal != null ? o.subtotal : o.total - (o.shipping || 0))}</td></tr>
<tr><td style="padding:4px 0;font:400 14px ${SANS};color:${C.violeta}">Envío</td><td align="right" style="padding:4px 0;font:400 14px ${SANS}">${o.shipping ? money(o.shipping) : 'Gratis'}</td></tr>
<tr><td style="padding:10px 0 0;font:400 22px ${SERIF};color:${C.berenjena}">Total</td><td align="right" style="padding:10px 0 0;font:600 20px ${SANS};color:${C.negro}">${money(o.total)} MXN</td></tr>
</table>`;
}

function addressBlock(o) {
  const a = o.address;
  return `${seccion('Entrega')}
<p style="margin:0;font:400 15px/1.65 ${SANS};color:${C.negro}"><b>${esc(a.nombre)}</b> · ${esc(a.telefono)}<br>
${esc(a.calle)} ${esc(a.numero)}, ${esc(a.colonia)}<br>C.P. ${esc(a.cp)}, ${esc(a.ciudad)}, ${esc(a.estado)}${a.referencias ? `<br><span style="color:${C.violeta}">Referencias: ${esc(a.referencias)}</span>` : ''}</p>`;
}

const metodo = (o) => (o.method === 'transferencia' ? 'Transferencia bancaria' : 'Mercado Pago');
function pagoBlock(o) {
  return `${seccion('Pago')}<p style="margin:0;font:400 15px/1.6 ${SANS};color:${C.negro}">${metodo(o)}</p>`;
}

function caja(html) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 22px;background:${C.berenjena};border-radius:16px"><tr><td style="padding:20px 22px;font:400 15px/1.7 ${SANS};color:${C.hueso}">${html}</td></tr></table>`;
}

// ---------- Correos al cliente ----------
export function clienteConfirmado(o, link) {
  const site = origin(link);
  const prep = o.status === 'preparando';
  return {
    subject: prep ? `Tu pedido ${o.id} está confirmado y en preparación` : `Tu pedido ${o.id} está confirmado`,
    html: layout({
      site,
      preheader: `Recibimos tu pago. Aquí están los detalles de tu pedido ${o.id}.`,
      kicker: prep ? 'Pago confirmado · En preparación' : 'Pago confirmado',
      title: '¡Gracias por tu compra!',
      body: p(`${o.method === 'transferencia' ? 'Recibimos tu transferencia' : 'Recibimos tu pago'} y tu pedido ${prep ? 'ya está en preparación' : 'ya está confirmado'}. Te avisaremos por correo en cuanto salga hacia ti.`) +
        folio(o) + avance(o) + itemsTable(o, site) + addressBlock(o) + pagoBlock(o) + boton(link, 'Ver mi pedido')
    })
  };
}

export function clienteTransferencia(o, link, t, horas) {
  const site = origin(link);
  const fila = (k, v, num) => `<tr><td style="padding:6px 14px 6px 0;font:500 10px ${SANS};letter-spacing:1.5px;text-transform:uppercase;color:${C.malva};white-space:nowrap;vertical-align:top">${k}</td><td class="bk" style="padding:4px 0;font:600 16px/1.4 ${SANS};color:${C.hueso};${num ? 'word-break:break-all;letter-spacing:.5px' : ''}">${esc(v)}</td></tr>`;
  return {
    subject: `Instrucciones de pago · pedido ${o.id}`,
    html: layout({
      site,
      preheader: `Transfiere ${money(o.total)} MXN para confirmar tu pedido ${o.id}.`,
      kicker: 'Pedido apartado',
      title: 'Ya casi es tuyo',
      body: p(`Apartamos tus piezas. Para confirmar tu pedido, haz una transferencia por <b>${money(o.total)} MXN</b> en las próximas <b>${esc(horas)} horas</b>.`) +
        folio(o) +
        caja(`<table role="presentation" cellpadding="0" cellspacing="0">${fila('Banco', t.banco)}${fila('Titular', t.titular)}${fila('CLABE', t.clabe, true)}${t.cuenta ? fila('Cuenta', t.cuenta, true) : ''}${fila('Concepto', o.id)}${fila('Monto', money(o.total) + ' MXN')}</table>`) +
        (t.instrucciones ? p(esc(t.instrucciones), `font-size:14px;color:${C.violeta}`) : '') +
        itemsTable(o, site) + addressBlock(o) + boton(link, 'Ver mi pedido')
    })
  };
}

export function clienteEstado(o, link) {
  const site = origin(link);
  const textos = {
    preparando: ['En preparación', 'Estamos preparando tu pedido', 'Tus piezas ya se están preparando con cuidado. Te avisaremos en cuanto salgan.'],
    enviado: ['Enviado', 'Tu pedido va en camino', '¡Ya salió! Con la guía puedes seguirlo en la página de la paquetería.'],
    entregado: ['Entregado', 'Tu pedido llegó', 'Tu pedido fue entregado. Gracias por ser parte de brumaaa; esperamos que lo disfrutes.'],
    cancelado: ['Cancelado', 'Tu pedido fue cancelado', 'Si tienes dudas sobre la cancelación, responde a este correo y con gusto te ayudamos.']
  };
  const [kicker, title, texto] = textos[o.status] || [ESTADOS[o.status] || 'Actualización', 'Actualización de tu pedido', 'Hay una novedad en tu pedido.'];
  const guia = o.status === 'enviado' && (o.tracking_carrier || o.tracking_number)
    ? caja(`<span style="font:500 11px ${SANS};letter-spacing:2px;text-transform:uppercase;color:${C.malva}">Paquetería</span><br><span style="font:600 17px ${SANS}">${esc(o.tracking_carrier || '—')}</span><br><br><span style="font:500 11px ${SANS};letter-spacing:2px;text-transform:uppercase;color:${C.malva}">Número de guía</span><br><span style="font:600 17px ${SANS};word-break:break-all">${esc(o.tracking_number || '—')}</span>`)
      + (fedexLink(o) ? boton(fedexLink(o), 'Rastrear en FedEx') : '')
    : '';
  return {
    subject: `Tu pedido ${o.id}: ${ESTADOS[o.status] || o.status}`,
    html: layout({
      site, preheader: `${title} · pedido ${o.id}`, kicker, title,
      body: p(texto) + folio(o) + avance(o) + guia + itemsTable(o, site) + addressBlock(o) + pagoBlock(o) + boton(link, 'Ver mi pedido')
    })
  };
}

// ---------- Boletín ----------
// El texto del panel ya viene convertido a HTML seguro; aquí solo se le pone estilo de correo
function estiloCorreo(html) {
  return html
    .replace(/<h2>/g, `<h2 style="margin:26px 0 10px;font:400 22px/1.25 ${SERIF};color:${C.berenjena}">`)
    .replace(/<p>/g, `<p style="margin:0 0 16px;font:400 16px/1.6 ${SANS};color:${C.negro}">`)
    .replace(/<ul>/g, `<ul style="margin:0 0 16px;padding-left:22px;font:400 16px/1.6 ${SANS};color:${C.negro}">`)
    .replace(/<li>/g, '<li style="margin:0 0 6px">')
    .replace(/<a /g, `<a style="color:${C.berenjena}" `);
}
export function boletinConfirmar(site, token) {
  const link = site + '/api/boletin/confirmar?t=' + encodeURIComponent(token);
  return {
    subject: 'Confirma tu suscripción a las novedades de brumaaa',
    html: layout({
      site,
      preheader: 'Un clic y te avisamos de descuentos, más inventario y nuevas colecciones.',
      kicker: 'Boletín',
      title: 'Confirma tu suscripción',
      body: p('Pediste recibir las novedades de brumaaa: descuentos, más inventario y nuevas colecciones. Confirma con el botón para empezar.') +
        boton(link, 'Confirmar suscripción') +
        p('Si no fuiste tú, ignora este correo: no te suscribiremos ni te volveremos a escribir.', `margin-top:22px;font-size:14px;color:${C.violeta}`)
    })
  };
}
export function boletinCorreo(site, { kicker, asunto, titulo, html, baja }) {
  return {
    subject: asunto,
    html: layout({ site, preheader: asunto, kicker, title: titulo,
      body: estiloCorreo(html) + boton(site + '/', 'Ver la tienda') +
        `<p style="margin:26px 0 0;font:400 13px/1.6 ${SANS};color:${C.violeta}">Recibes este correo porque te suscribiste a las novedades de brumaaa. <a href="${esc(baja)}" style="color:${C.violeta}">Darme de baja</a></p>`
    })
  };
}

// Aviso de que volvió a haber la talla que alguien esperaba
export function tallaDisponible(site, a) {
  const propia = typeof a.img_correo === 'string' && /^(img\/[a-z0-9-]+\.(png|jpg|webp)|\/api\/img\/[0-9a-f]{64})$/.test(a.img_correo) ? a.img_correo.replace(/^\//, '') : '';
  const foto = propia || (FOTOS[a.name] ? `img/${FOTOS[a.name]}-correo.jpg` : '');
  const title = `Ya hay talla ${a.size} de ${a.name}`;
  return {
    subject: `${title} · brumaaa`,
    html: layout({
      site,
      preheader: `La playera que esperabas ya tiene piezas en talla ${a.size}.`,
      kicker: 'Tu talla volvió',
      title,
      body: (foto ? `<img src="${esc(site)}/${foto}" width="160" alt="${esc(a.name)}" style="display:block;width:160px;max-width:60%;height:auto;border-radius:16px;border:0;margin:0 0 20px">` : '') +
        p(`Nos pediste avisarte cuando volviera a haber <b>${esc(a.name)}</b> en talla <b>${esc(a.size)}</b>. Ya hay piezas en la tienda.`) +
        p('Las piezas son limitadas, así que te recomendamos no esperar mucho.') +
        boton(site + '/#coleccion', 'Ver la playera') +
        p('Este es un aviso único: no te volveremos a escribir sobre esta talla, y ya borramos tu correo de la lista de espera.', `margin-top:22px;font-size:14px;color:${C.violeta}`)
    })
  };
}

export function recuperar(link) {
  return {
    subject: 'Restablece tu contraseña de brumaaa',
    html: layout({
      site: origin(link),
      preheader: 'Crea una nueva contraseña para tu cuenta de brumaaa.',
      kicker: 'Tu cuenta',
      title: 'Restablece tu contraseña',
      body: p('Recibimos una solicitud para cambiar la contraseña de tu cuenta. Haz clic en el botón para crear una nueva; el enlace vence en 1 hora.') +
        boton(link, 'Cambiar contraseña') +
        p('Si no fuiste tú, puedes ignorar este correo: tu contraseña no cambiará.', `margin-top:22px;font-size:14px;color:${C.violeta}`)
    })
  };
}

// ---------- Correos para brumaaa ----------
function clienteBlock(o) {
  return `${seccion('Cliente')}<p style="margin:0;font:400 15px/1.65 ${SANS};color:${C.negro}"><b>${esc(o.name)}</b><br>${esc(o.email)} · ${esc(o.phone)}</p>`;
}

export function negocioPagado(o, adminLink) {
  const site = origin(adminLink);
  return {
    subject: `Nuevo pedido pagado ${o.id} · ${money(o.total)}`,
    html: layout({
      site, cliente: false,
      preheader: `${o.name} pagó ${money(o.total)} con ${metodo(o)}.`,
      kicker: 'Nuevo pedido pagado',
      title: `${o.id} está listo para preparar`,
      body: p(`Pago confirmado con <b>${metodo(o)}</b>${o.mp_payment_id ? ` (ID ${esc(o.mp_payment_id)})` : ''}.`) +
        folio(o) + clienteBlock(o) + itemsTable(o, site) + addressBlock(o) + boton(adminLink, 'Abrir en administración')
    })
  };
}

export function negocioTransferencia(o, adminLink) {
  const site = origin(adminLink);
  return {
    subject: `Pedido ${o.id} esperando transferencia · ${money(o.total)}`,
    html: layout({
      site, cliente: false,
      preheader: `Espera un depósito de ${money(o.total)} con concepto ${o.id}.`,
      kicker: 'Esperando transferencia',
      title: `Nuevo pedido ${o.id}`,
      body: p(`Cuando veas el depósito de <b>${money(o.total)}</b> con concepto <b>${esc(o.id)}</b>, márcalo como <b>Pago confirmado</b> o <b>En preparación</b> en administración: al cliente le llegará su confirmación.`) +
        folio(o) + clienteBlock(o) + itemsTable(o, site) + addressBlock(o) + boton(adminLink, 'Abrir en administración')
    })
  };
}
