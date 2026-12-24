// Correos automáticos (Resend). Sin RESEND_API_KEY no se envía nada y solo se registra en el log.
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

export const businessEmail = (env) => env.NEGOCIO_EMAIL || 'brumaaa.contact@gmail.com';

function layout(title, body) {
  return `<!doctype html><html lang="es"><body style="margin:0;background:#AF9294;font-family:Helvetica,Arial,sans-serif;color:#352B30">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#AF9294;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#DED7C8;border-radius:16px;overflow:hidden">
<tr><td style="background:#643A4C;padding:22px 28px;color:#DED7C8;font:400 26px Georgia,serif;letter-spacing:.02em">brumaaa</td></tr>
<tr><td style="padding:28px">
<h1 style="margin:0 0 16px;font:400 22px Georgia,serif;color:#643A4C">${esc(title)}</h1>
${body}
</td></tr>
<tr><td style="padding:16px 28px 24px;font-size:12px;color:#613F4C;border-top:1px solid #AF9294">brumaaa · Instagram @brumaaa____</td></tr>
</table></td></tr></table></body></html>`;
}

function itemsTable(o) {
  const rows = o.items.map((it) => `<tr>
<td style="padding:8px 0;border-bottom:1px solid #AF9294">${esc(it.title)}<br><span style="font-size:13px;color:#613F4C">Talla ${esc(it.size)} · ${esc(it.qty)} pza</span></td>
<td align="right" style="padding:8px 0;border-bottom:1px solid #AF9294;white-space:nowrap">${money(it.price * it.qty)}</td></tr>`).join('');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:15px">${rows}
<tr><td style="padding:8px 0;color:#613F4C">Envío</td><td align="right" style="padding:8px 0">${o.shipping ? money(o.shipping) : 'Gratis'}</td></tr>
<tr><td style="padding:8px 0;font-weight:bold">Total</td><td align="right" style="padding:8px 0;font-weight:bold">${money(o.total)} MXN</td></tr></table>`;
}

function addressBlock(o) {
  const a = o.address;
  return `<p style="margin:16px 0 4px;font-weight:bold">Entrega</p>
<p style="margin:0;font-size:14px;line-height:1.5">${esc(a.nombre)} · ${esc(a.telefono)}<br>${esc(a.calle)} ${esc(a.numero)}, ${esc(a.colonia)}<br>${esc(a.cp)} ${esc(a.ciudad)}, ${esc(a.estado)}${a.referencias ? '<br>Referencias: ' + esc(a.referencias) : ''}</p>`;
}

const metodo = (o) => (o.method === 'transferencia' ? 'Transferencia bancaria' : 'Mercado Pago');
const boton = (href, txt) => `<p style="margin:24px 0 0"><a href="${esc(href)}" style="display:inline-block;background:#643A4C;color:#DED7C8;text-decoration:none;padding:12px 22px;border-radius:999px;font-size:14px;letter-spacing:.08em">${esc(txt)}</a></p>`;

export function clienteConfirmado(o, link) {
  const prep = o.status === 'preparando';
  return {
    subject: prep ? `Tu pedido ${o.id} está confirmado y en preparación` : `Tu pedido ${o.id} está confirmado`,
    html: layout('¡Gracias por tu compra!', `<p style="margin:0 0 16px;line-height:1.5">${o.method === 'transferencia' ? 'Recibimos tu transferencia' : 'Recibimos tu pago'} y ${prep ? 'tu pedido' : 'ya estamos preparando tu pedido'} <b>${esc(o.id)}</b>${prep ? ' ya está en preparación' : ''}. Te avisaremos cuando salga.</p>${itemsTable(o)}${addressBlock(o)}<p style="margin:16px 0 0;font-size:14px">Pago: ${metodo(o)}</p>${boton(link, 'VER MI PEDIDO')}`)
  };
}

export function negocioPagado(o, adminLink) {
  return {
    subject: `Nuevo pedido pagado ${o.id} · ${money(o.total)}`,
    html: layout(`Pedido ${o.id} pagado`, `<p style="margin:0 0 16px">Cliente: <b>${esc(o.name)}</b> · ${esc(o.email)} · ${esc(o.phone)}<br>Pago: ${metodo(o)}${o.mp_payment_id ? ' (ID ' + esc(o.mp_payment_id) + ')' : ''}</p>${itemsTable(o)}${addressBlock(o)}${boton(adminLink, 'ABRIR EN ADMINISTRACIÓN')}`)
  };
}

export function clienteTransferencia(o, link, t, horas) {
  return {
    subject: `Instrucciones de pago · pedido ${o.id}`,
    html: layout('Tu pedido está apartado', `<p style="margin:0 0 16px;line-height:1.5">Para confirmarlo, haz una transferencia por <b>${money(o.total)} MXN</b> en las próximas ${esc(horas)} horas:</p>
<table role="presentation" cellpadding="0" cellspacing="0" style="font-size:15px;line-height:1.7;border:1px solid #AF9294;border-radius:12px;padding:14px 18px;width:100%">
<tr><td style="color:#613F4C;padding-right:12px">Banco</td><td><b>${esc(t.banco)}</b></td></tr>
<tr><td style="color:#613F4C;padding-right:12px">Titular</td><td><b>${esc(t.titular)}</b></td></tr>
<tr><td style="color:#613F4C;padding-right:12px">CLABE</td><td><b>${esc(t.clabe)}</b></td></tr>
${t.cuenta ? `<tr><td style="color:#613F4C;padding-right:12px">Cuenta</td><td><b>${esc(t.cuenta)}</b></td></tr>` : ''}
<tr><td style="color:#613F4C;padding-right:12px">Concepto</td><td><b>${esc(o.id)}</b></td></tr></table>
<p style="margin:16px 0;font-size:14px;line-height:1.5">${esc(t.instrucciones)}</p>${itemsTable(o)}${addressBlock(o)}${boton(link, 'VER MI PEDIDO')}`)
  };
}

export function negocioTransferencia(o, adminLink) {
  return {
    subject: `Pedido ${o.id} esperando transferencia · ${money(o.total)}`,
    html: layout(`Nuevo pedido por transferencia`, `<p style="margin:0 0 16px">Cuando veas el depósito de <b>${money(o.total)}</b> con concepto <b>${esc(o.id)}</b>, márcalo como pagado en administración.<br>Cliente: ${esc(o.name)} · ${esc(o.email)} · ${esc(o.phone)}</p>${itemsTable(o)}${addressBlock(o)}${boton(adminLink, 'ABRIR EN ADMINISTRACIÓN')}`)
  };
}

export function clienteEstado(o, link) {
  const extra = o.status === 'enviado' && (o.tracking_carrier || o.tracking_number)
    ? `<p style="margin:0 0 16px">Paquetería: <b>${esc(o.tracking_carrier || '')}</b><br>Guía: <b>${esc(o.tracking_number || '')}</b></p>` : '';
  const textos = {
    preparando: 'Estamos preparando tu pedido.',
    enviado: '¡Tu pedido va en camino!',
    entregado: 'Tu pedido fue entregado. ¡Gracias por elegir brumaaa!',
    cancelado: 'Tu pedido fue cancelado. Si tienes dudas, responde a este correo.'
  };
  return {
    subject: `Tu pedido ${o.id}: ${ESTADOS[o.status] || o.status}`,
    html: layout(ESTADOS[o.status] || 'Actualización de tu pedido', `<p style="margin:0 0 16px;line-height:1.5">${esc(textos[o.status] || 'Hay una actualización en tu pedido.')} (Pedido <b>${esc(o.id)}</b>)</p>${extra}${itemsTable(o)}${addressBlock(o)}<p style="margin:16px 0 0;font-size:14px">Pago: ${metodo(o)}</p>${boton(link, 'VER MI PEDIDO')}`)
  };
}

export function recuperar(link) {
  return {
    subject: 'Restablece tu contraseña de brumaaa',
    html: layout('Restablece tu contraseña', `<p style="margin:0;line-height:1.5">Recibimos una solicitud para cambiar la contraseña de tu cuenta. El enlace vence en 1 hora. Si no fuiste tú, ignora este correo.</p>${boton(link, 'CAMBIAR CONTRASEÑA')}`)
  };
}
