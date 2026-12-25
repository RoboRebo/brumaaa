/* brumaaa · panel: boletín de novedades (descuentos, más inventario y nuevas colecciones) */
(function () {
  'use strict';

  var EJEMPLOS = {
    descuento: { asunto: '15% de descuento en toda la colección', titulo: 'Un descuento para ti', cuerpo: 'Del lunes al domingo, todas las playeras tienen **15% de descuento**.\n\nLas piezas son limitadas.' },
    inventario: { asunto: 'Volvieron las tallas que faltaban', titulo: 'Más inventario', cuerpo: 'Ya hay piezas otra vez de:\n- ORIGEN en talla M\n- 18:01 en talla L' },
    coleccion: { asunto: 'Nueva colección de brumaaa', titulo: 'Llegó la nueva colección', cuerpo: 'Te presentamos las nuevas playeras de brumaaa.\n\nYa están en la tienda.' },
    novedad: { asunto: 'Novedades de brumaaa', titulo: 'Novedades', cuerpo: 'Escribe aquí tu mensaje.' }
  };

  window.brumaaaBoletin = function (root, K) {
    var h = K.h, api = K.api;
    var formato = function (t) { return window.brumaaaFormato ? window.brumaaaFormato(t) : ''; };
    var d = { tipo: 'descuento', asunto: '', titulo: '', cuerpo: '' };
    var info = null, busy = false, av = null;
    function aviso(tipo, txt) { if (!av) return; av.textContent = ''; if (txt) av.appendChild(h('p', { class: tipo === 'ok' ? 'td-ok' : 'td-err', role: tipo === 'ok' ? 'status' : 'alert', text: txt })); }

    root.appendChild(h('p', { class: 'td-hint', text: 'Cargando…' }));
    api('admin/boletin').then(function (r) { info = r; pintar(); }, function (e) { root.textContent = ''; root.appendChild(h('p', { class: 'td-err', text: e.message })); });

    function fecha(ms) { try { return new Date(ms).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' }); } catch (e) { return ''; } }

    function pintar() {
      root.textContent = '';
      av = h('div', { class: 'bo-aviso' });

      root.appendChild(h('div', { class: 'pe-head' }, h('div', null,
        h('h2', { class: 'pe-h2', text: 'Boletín' }),
        h('p', { class: 'td-hint', text: 'Correos de novedades para quienes se suscribieron desde el pie de la tienda o al crear su cuenta. Cada persona confirma desde su correo y puede darse de baja cuando quiera.' }))));
      root.appendChild(h('div', { class: 'bo-nums' },
        h('div', { class: 'bo-num' }, h('strong', { text: String(info.activos) }), h('span', { text: info.activos === 1 ? 'persona suscrita' : 'personas suscritas' })),
        h('div', { class: 'bo-num' }, h('strong', { text: String(info.pendientes) }), h('span', { text: 'sin confirmar todavía' }))));
      if (!info.correos) root.appendChild(h('p', { class: 'td-err', text: 'El envío de correos no está configurado todavía, así que no se pueden mandar boletines.' }));

      var prev = h('div', { class: 'tx-prev bo-prev' });
      function previa() {
        prev.textContent = '';
        prev.appendChild(h('p', { class: 'pl-kicker', text: info.tipos[d.tipo] }));
        prev.appendChild(h('h1', { text: d.titulo || 'Título del correo' }));
        var c = h('div');
        c.innerHTML = formato(d.cuerpo); // seguro: el formato escapa todo el texto
        prev.appendChild(c);
        prev.appendChild(h('p', { class: 'bo-btn', text: 'Ver la tienda' }));
        prev.appendChild(h('p', { class: 'td-hint', text: 'Al final del correo va el enlace para darse de baja.' }));
      }
      function campo(label, el, hint) { return h('label', { class: 'td-field' }, h('span', { class: 'td-lbl', text: label }), el, hint ? h('span', { class: 'td-hint', text: hint }) : null); }

      var tipo = h('select', { class: 'td-in' }, Object.keys(info.tipos).map(function (k) { return h('option', { value: k, text: info.tipos[k], selected: k === d.tipo }); }));
      var asunto = h('input', { class: 'td-in', maxlength: 120, value: d.asunto, placeholder: EJEMPLOS[d.tipo].asunto });
      var titulo = h('input', { class: 'td-in', maxlength: 120, value: d.titulo, placeholder: EJEMPLOS[d.tipo].titulo });
      var cuerpo = h('textarea', { class: 'td-in tx-area', rows: 10, maxlength: 8000, placeholder: EJEMPLOS[d.tipo].cuerpo });
      cuerpo.value = d.cuerpo;
      tipo.addEventListener('change', function () {
        d.tipo = tipo.value;
        asunto.placeholder = EJEMPLOS[d.tipo].asunto; titulo.placeholder = EJEMPLOS[d.tipo].titulo; cuerpo.placeholder = EJEMPLOS[d.tipo].cuerpo;
        previa();
      });
      asunto.addEventListener('input', function () { d.asunto = asunto.value; });
      titulo.addEventListener('input', function () { d.titulo = titulo.value; previa(); });
      cuerpo.addEventListener('input', function () { d.cuerpo = cuerpo.value; previa(); });

      function mandar(ruta, boton, txtBusy) {
        if (busy) return Promise.reject();
        busy = true; var antes = boton.textContent; boton.textContent = txtBusy; boton.disabled = true; aviso();
        return api(ruta, { method: 'POST', body: d }).then(function (r) { return r; }, function (e) { aviso('err', e.message); throw e; })
          .finally(function () { busy = false; boton.textContent = antes; boton.disabled = false; });
      }
      var prueba = h('button', { type: 'button', class: 'td-secondary' }, 'Enviarme una prueba');
      prueba.addEventListener('click', function () {
        mandar('admin/boletin/prueba', prueba, 'Enviando…').then(function (r) { aviso('ok', 'Te enviamos la prueba a ' + r.a + '. Revisa cómo se ve antes de mandarlo a todos.'); }, function () {});
      });
      var enviar = h('button', { type: 'submit', class: 'td-primary', disabled: !info.activos || !info.correos }, info.activos ? 'Enviar a ' + (info.activos === 1 ? '1 persona' : info.activos + ' personas') : 'Nadie suscrito todavía');
      var form = h('form', { class: 'pe-form', onsubmit: function (e) {
        e.preventDefault();
        if (!d.asunto.trim() || !d.titulo.trim() || !d.cuerpo.trim()) { aviso('err', 'Escribe el asunto, el título y el texto del correo.'); return; }
        if (!window.confirm('¿Enviar "' + d.asunto.trim() + '" a ' + info.activos + (info.activos === 1 ? ' persona' : ' personas') + '? No se puede deshacer.')) return;
        mandar('admin/boletin/enviar', enviar, 'Enviando…').then(function (r) {
          api('admin/boletin').then(function (x) {
            info = x;
            if (!r.fallidos) d = { tipo: d.tipo, asunto: '', titulo: '', cuerpo: '' };
            pintar();
            aviso(r.fallidos ? 'err' : 'ok', r.fallidos
              ? 'Se envió a ' + r.enviados + ' y faltaron ' + r.fallidos + '. ' + (r.error || '') + ' Puedes intentarlo más tarde.'
              : 'Listo. Se envió a ' + (r.enviados === 1 ? '1 persona.' : r.enviados + ' personas.'));
          });
        }, function () {});
      } },
        h('section', { class: 'pe-sec' },
          h('h3', { class: 'td-h3', text: 'Nuevo correo' }),
          campo('Tipo de novedad', tipo, 'Aparece arriba del título.'),
          campo('Asunto', asunto, 'Lo primero que se ve en la bandeja de entrada.'),
          campo('Título', titulo),
          h('div', { class: 'td-field' }, h('span', { class: 'td-lbl', text: 'Texto' }),
            window.brumaaaBarraFormato ? window.brumaaaBarraFormato(h, cuerpo) : null, cuerpo,
            h('span', { class: 'td-hint', text: 'Una línea en blanco separa párrafos. ## hace un subtítulo; - hace una lista; **así** se ve en negritas.' }))),
        av,
        h('div', { class: 'pe-bar bo-bar' }, enviar, prueba));

      root.appendChild(h('div', { class: 'pe-layout' }, form, h('aside', { class: 'pe-side tx-side' }, h('span', { class: 'td-lbl', text: 'Así se verá' }), prev)));
      previa();

      if (info.envios.length) {
        root.appendChild(h('section', { class: 'pe-sec bo-hist' }, h('h3', { class: 'td-h3', text: 'Enviados' }),
          h('ul', null, info.envios.map(function (x) {
            return h('li', null, h('span', { class: 'td-strong', text: x.asunto }),
              h('span', { class: 'td-hint', text: fecha(x.at) + ' · ' + (info.tipos[x.tipo] || '') + ' · ' + x.enviados + ' enviados' + (x.fallidos ? ' · ' + x.fallidos + ' sin enviar' : '') }));
          }))));
      }
    }
  };
})();
