/* brumaaa · panel: textos de la tienda (políticas, avisos, términos y guía de tallas) */
(function () {
  'use strict';

  // Lo que suele llevar cada texto legal. Es solo una guía para empezar: el texto es tuyo.
  var ESTRUCTURA = {
    privacidad: {
      puntos: ['Quién es el responsable de los datos y cómo contactarlo', 'Qué datos personales se piden (nombre, correo, teléfono, dirección de envío)', 'Para qué se usan (procesar y enviar pedidos, avisos de la compra, la cuenta del cliente)', 'Con quién se comparten (por ejemplo, la paquetería y la plataforma de pago)', 'Cómo pedir acceso, corrección o eliminación de los datos (derechos ARCO)', 'Cómo se avisará si este aviso cambia'],
      plantilla: '## 1. Responsable de tus datos\n\n\n## 2. Datos que recabamos\n\n\n## 3. Para qué usamos tus datos\n\n\n## 4. Con quién compartimos tus datos\n\n\n## 5. Tus derechos (ARCO)\n\n\n## 6. Cambios a este aviso\n\n'
    },
    terminos: {
      puntos: ['Quién vende y cómo contactarlo', 'Precios, moneda y si incluyen impuestos', 'Formas de pago y cuándo se confirma un pedido', 'Envíos (puede remitir a la Política de envíos)', 'Cambios, devoluciones y cancelaciones', 'Disponibilidad de inventario', 'Legislación aplicable'],
      plantilla: '## 1. Quiénes somos\n\n\n## 2. Precios y pagos\n\n\n## 3. Confirmación del pedido\n\n\n## 4. Envíos\n\n\n## 5. Cambios, devoluciones y cancelaciones\n\n\n## 6. Disponibilidad\n\n\n## 7. Legislación aplicable\n\n'
    }
  };
  var AYUDA_TALLAS = 'Ejemplo:\n## Cómo medir\n- **Ancho de pecho:** con la playera extendida, de axila a axila.\n- **Largo:** del punto más alto del hombro hasta el borde de abajo.';

    // Botones para dar formato sin saber el código
  function barraFormato(h, ta) {
      function cambiar(fn) {
        var a = ta.selectionStart, b = ta.selectionEnd, v = ta.value;
        var r = fn(v, a, b);
        ta.value = r.v; ta.focus(); ta.setSelectionRange(r.a, r.b);
        ta.dispatchEvent(new Event('input', { bubbles: true }));
      }
      function inicioLinea(v, i) { return v.lastIndexOf('\n', i - 1) + 1; }
      return h('div', { class: 'tx-bar', role: 'toolbar', 'aria-label': 'Formato del texto' },
        h('button', { type: 'button', class: 'tx-b', onclick: function () {
          cambiar(function (v, a, b) {
            var i = inicioLinea(v, a), fin = v.indexOf('\n', i); if (fin < 0) fin = v.length;
            var linea = v.slice(i, fin).replace(/^#+\s*/, '');
            if (!linea.trim()) { var ph = 'Subtítulo'; return { v: v.slice(0, i) + '## ' + ph + v.slice(fin), a: i + 3, b: i + 3 + ph.length }; }
            return { v: v.slice(0, i) + '## ' + linea + v.slice(fin), a: i + 3, b: i + 3 + linea.length };
          });
        } }, 'Subtítulo'),
        h('button', { type: 'button', class: 'tx-b', onclick: function () {
          cambiar(function (v, a, b) {
            var i = inicioLinea(v, a), fin = v.indexOf('\n', b > a ? b - 1 : b); if (fin < 0) fin = v.length;
            var lineas = v.slice(i, fin).split('\n').map(function (l) { return /^- /.test(l) ? l : '- ' + l; }).join('\n');
            return { v: v.slice(0, i) + lineas + v.slice(fin), a: i + lineas.length, b: i + lineas.length };
          });
        } }, '• Lista'),
        h('button', { type: 'button', class: 'tx-b tx-bold', onclick: function () {
          cambiar(function (v, a, b) {
            var sel = v.slice(a, b) || 'texto';
            return { v: v.slice(0, a) + '**' + sel + '**' + v.slice(b), a: a + 2, b: a + 2 + sel.length };
          });
        } }, 'Negritas'));
    }

  // Editor de la tabla de medidas (lo usan Textos y el editor de playeras)
  function tablaTallas(h, d, lista, cambio) {
    var tabla = h('div');
    var pintarTabla = function () {
          tabla.textContent = '';
          var unidad = h('input', { class: 'td-in tx-unidad', maxlength: 12, value: d.unidad, 'aria-label': 'Unidad de las medidas' });
          unidad.addEventListener('input', function () { d.unidad = unidad.value; cambio(); });
          var cab = h('tr', null, h('th', { scope: 'col', text: 'Talla' }), d.columnas.map(function (c, i) {
            var inp = h('input', { class: 'td-in', maxlength: 40, value: c, 'aria-label': 'Nombre de la medida ' + (i + 1) });
            inp.addEventListener('input', function () { d.columnas[i] = inp.value; cambio(); });
            return h('th', { scope: 'col' }, h('div', { class: 'tx-col' }, inp,
              d.columnas.length > 1 ? h('button', { type: 'button', class: 'tx-x', 'aria-label': 'Quitar la medida ' + (c || i + 1), title: 'Quitar esta medida', onclick: function () {
                d.columnas.splice(i, 1); lista.forEach(function (t) { d.filas[t].splice(i, 1); }); cambio(); pintarTabla();
              } }, '×') : null));
          }));
          var cuerpoT = h('tbody', null, lista.map(function (t) {
            return h('tr', null, h('th', { scope: 'row', text: t }), d.columnas.map(function (_, i) {
              var inp = h('input', { class: 'td-in', maxlength: 20, value: d.filas[t][i] || '', inputmode: 'decimal', placeholder: 'Ej. 52', 'aria-label': 'Talla ' + t + ', ' + (d.columnas[i] || 'medida') });
              inp.addEventListener('input', function () { d.filas[t][i] = inp.value; cambio(); });
              return h('td', null, inp);
            }));
          }));
          tabla.appendChild(h('div', { class: 'tx-tabla' }, h('table', null, h('thead', null, cab), cuerpoT)));
          tabla.appendChild(h('div', { class: 'tx-tabla-acts' },
            d.columnas.length < 6 ? h('button', { type: 'button', class: 'td-secondary', onclick: function () {
              d.columnas.push(''); lista.forEach(function (t) { d.filas[t].push(''); }); cambio(); pintarTabla();
              var ins = tabla.querySelectorAll('thead input'); ins[ins.length - 1].focus();
            } }, '+ Agregar medida') : null,
            h('label', { class: 'tx-u' }, h('span', { class: 'td-lbl', text: 'Unidad' }), unidad)));
        };
    pintarTabla();
    return tabla;
  }

  window.brumaaaBarraFormato = barraFormato;
  window.brumaaaTablaTallas = tablaTallas;

  window.brumaaaTextos = function (root, K) {
    var h = K.h, api = K.api;
    var E = { lista: null, tallas: null, edit: null, dirty: false, msg: '', err: '' };
    var formato = function (t) { return window.brumaaaFormato ? window.brumaaaFormato(t) : ''; };

    function aviso() {
      return [E.err ? h('p', { class: 'td-err', role: 'alert', text: E.err }) : null, E.msg ? h('p', { class: 'td-ok', role: 'status', text: E.msg }) : null];
    }
    function cargar() {
      root.textContent = '';
      root.appendChild(h('p', { class: 'td-hint', text: 'Cargando textos…' }));
      api('admin/textos').then(function (d) { E.lista = d.paginas; E.tallas = d.tallas; pintarLista(); },
        function (e) { root.textContent = ''; root.appendChild(h('p', { class: 'td-err', text: e.message })); });
    }

    // ---------- Lista ----------
    function estado(p) {
      if (p.publicada) return ['Publicada', 'is-on'];
      if (!p.datos.visible) return [pendientes(p.datos) ? 'Borrador por completar · oculta' : 'Oculta', ''];
      return ['Sin contenido · no aparece en la tienda', 'is-empty'];
    }
    function pendientes(d) { return ((d.titulo || '') + (d.intro || '') + (d.cuerpo || '')).split('[COMPLETAR').length - 1; }
    function pintarLista() {
      root.textContent = '';
      root.appendChild(h('div', { class: 'pe-head' },
        h('div', null, h('h2', { class: 'pe-h2', text: 'Textos' }),
          h('p', { class: 'td-hint', text: 'Políticas, avisos y la guía de tallas. Lo que guardes aquí se ve al instante en la tienda; cada página publicada aparece sola en el pie de la tienda.' }))));
      root.appendChild(h('div', null, aviso()));
      root.appendChild(h('div', { class: 'tx-list' }, E.lista.map(function (p) {
        var e = estado(p);
        return h('article', { class: 'tx-row' },
          h('div', { class: 'tx-info' },
            h('span', { class: 'tx-name', text: p.nombre }),
            h('span', { class: 'td-badge tx-st ' + e[1], text: e[0] })),
          h('div', { class: 'tx-acts' },
            p.publicada ? h('a', { class: 'td-link', href: p.url, target: '_blank', rel: 'noopener' }, 'Ver en la tienda') : null,
            h('button', { type: 'button', class: 'td-secondary', onclick: function () { abrir(p); } }, p.publicada ? 'Editar' : 'Escribir')));
      })));
    }

    // ---------- Editor ----------
    function abrir(p) {
      E.msg = ''; E.err = ''; E.dirty = false;
      E.edit = { slug: p.slug, nombre: p.nombre, tipo: p.tipo, url: p.url, original: p.original, editada: p.datos.editada, d: JSON.parse(JSON.stringify(p.datos)) };
      delete E.edit.d.editada;
      pintarEditor();
      window.scrollTo(0, 0);
    }
    function salir() {
      if (E.dirty && !window.confirm('Tienes cambios sin guardar. ¿Salir de todos modos?')) return;
      E.edit = null; E.dirty = false; E.msg = ''; E.err = ''; pintarLista(); window.scrollTo(0, 0);
    }

    function barra(ta) { return barraFormato(h, ta); }

    function pintarEditor() {
      var P = E.edit, d = P.d, tallas = P.tipo === 'tallas';
      root.textContent = '';
      var prev = h('div', { class: 'tx-prev' });

      function tablaPrevia() {
        var u = d.unidad ? ' (' + d.unidad + ')' : '';
        return h('div', { class: 'pl-tabla' }, h('table', null,
          h('thead', null, h('tr', null, h('th', { text: 'Talla' }), d.columnas.map(function (c) { return h('th', { text: (c || 'Medida') + u }); }))),
          h('tbody', null, E.tallas.map(function (t) {
            return h('tr', null, h('th', { text: t }), d.columnas.map(function (_, i) { var v = (d.filas[t][i] || '').trim(); return h('td', { text: v || '—' }); }));
          }))));
      }
      function actualizarPrevia() {
        prev.textContent = '';
        prev.appendChild(h('p', { class: 'pl-kicker', text: tallas ? 'Tallas' : 'Políticas' }));
        prev.appendChild(h('h1', { text: d.titulo || P.nombre }));
        if (d.intro.trim()) prev.appendChild(h('p', { class: 'pl-lead', text: d.intro.trim() }));
        if (tallas) prev.appendChild(tablaPrevia());
        var cuerpo = h('div');
        // Seguro: el formato escapa todo el texto antes de armar el HTML
        cuerpo.innerHTML = formato(d.cuerpo);
        prev.appendChild(cuerpo);
        if (!tallas && !d.intro.trim() && !d.cuerpo.trim()) prev.appendChild(h('p', { class: 'tx-vacio', text: 'Aquí verás tu texto mientras escribes.' }));
      }
      function cambio() { E.dirty = true; actualizarPrevia(); }

      function campo(label, el, hint) { return h('label', { class: 'td-field' }, h('span', { class: 'td-lbl', text: label }), el, hint ? h('span', { class: 'td-hint', text: hint }) : null); }
      var titulo = h('input', { class: 'td-in', maxlength: 120, value: d.titulo });
      titulo.addEventListener('input', function () { d.titulo = titulo.value; cambio(); });
      var intro = h('textarea', { class: 'td-in', rows: 3, maxlength: 1500 }); intro.value = d.intro;
      intro.addEventListener('input', function () { d.intro = intro.value; cambio(); });
      var cuerpo = h('textarea', { class: 'td-in tx-area', rows: tallas ? 8 : 18, maxlength: 40000, placeholder: tallas ? AYUDA_TALLAS : 'Escribe aquí el texto. Deja una línea en blanco entre párrafos.' });
      cuerpo.value = d.cuerpo;
      cuerpo.addEventListener('input', function () { d.cuerpo = cuerpo.value; cambio(); });

      var guia = null;
      var est = ESTRUCTURA[P.slug];
      if (est) {
        guia = h('div', { class: 'tx-guia' },
          h('p', { class: 'td-strong', text: 'Qué suele incluir' }),
          h('ul', null, est.puntos.map(function (x) { return h('li', { text: x }); })),
          h('p', { class: 'td-hint', text: 'Es solo una guía para empezar. Al ser un texto legal, conviene que lo revise alguien que sepa del tema antes de publicarlo.' }),
          pendientes(d) ? h('p', { class: 'td-hint', text: 'Este texto es un borrador. Llena los espacios marcados [COMPLETAR: …] con tus datos; mientras quede alguno, la página no se puede mostrar en la tienda.' }) : null,
          d.cuerpo.trim() ? null : h('button', { type: 'button', class: 'td-secondary', onclick: function (e) {
            cuerpo.value = est.plantilla; d.cuerpo = est.plantilla; cambio(); e.target.parentNode.removeChild(e.target); cuerpo.focus(); cuerpo.setSelectionRange(cuerpo.value.indexOf('\n\n') + 2, cuerpo.value.indexOf('\n\n') + 2);
          } }, 'Empezar con estos subtítulos'));
      }

      var tabla = tallas ? tablaTallas(h, d, E.tallas, cambio) : null;

      var visible = h('input', { type: 'checkbox', checked: !!d.visible });
      visible.addEventListener('change', function () { d.visible = visible.checked; E.dirty = true; });

      var avisoBox = h('div');
      function pintarAviso() { avisoBox.textContent = ''; aviso().forEach(function (x) { if (x) avisoBox.appendChild(x); }); }
      var guardar = h('button', { type: 'submit', class: 'td-primary' }, 'Guardar cambios');

      var form = h('form', { class: 'pe-form', novalidate: true, onsubmit: function (e) {
        e.preventDefault();
        E.err = ''; E.msg = '';
        if (!d.titulo.trim()) { E.err = 'Escribe el título'; pintarAviso(); return; }
        if (tallas && d.columnas.some(function (c) { return !c.trim(); })) { E.err = 'Ponle nombre a cada medida de la tabla (o quita las que no uses)'; pintarAviso(); return; }
        guardar.disabled = true; guardar.textContent = 'Guardando…';
        api('admin/textos/' + P.slug, { method: 'PUT', body: d }).then(function (r) {
          E.lista = r.paginas; E.edit = null; E.dirty = false;
          var p = r.paginas.filter(function (x) { return x.slug === P.slug; })[0];
          E.msg = p && p.publicada ? 'Guardado. ' + P.nombre + ' ya se ve en la tienda.' : 'Guardado. ' + P.nombre + ' todavía no aparece en la tienda' + (d.visible ? ' porque no tiene contenido.' : ' porque está oculta.');
          pintarLista(); window.scrollTo(0, 0);
        }, function (er) { guardar.disabled = false; guardar.textContent = 'Guardar cambios'; E.err = er.message; pintarAviso(); avisoBox.scrollIntoView({ block: 'center', behavior: 'smooth' }); });
      } },
        guia,
        h('section', { class: 'pe-sec' },
          campo('Título', titulo),
          campo('Introducción (opcional)', intro, 'Aparece al principio, en letra un poco más grande.')),
        tabla ? h('section', { class: 'pe-sec' }, h('h3', { class: 'td-h3', text: 'Medidas' }),
          h('p', { class: 'td-hint', text: 'Escribe solo el número; la unidad se agrega sola. Deja vacío lo que no tengas.' }), tabla) : null,
        h('section', { class: 'pe-sec' },
          h('h3', { class: 'td-h3', text: tallas ? 'Notas y cómo medir (opcional)' : 'Contenido' }),
          barra(cuerpo), cuerpo,
          h('p', { class: 'td-hint tx-legend' }, 'Una línea en blanco separa párrafos. ', h('b', { text: '## ' }), 'al inicio hace un subtítulo; ', h('b', { text: '- ' }), 'al inicio hace una lista; ', h('b', { text: '**así**' }), ' se ve en negritas. Los correos y enlaces se vuelven clic solos.')),
        h('section', { class: 'pe-sec' },
          h('label', { class: 'ad-check' }, visible, h('span', { text: 'Mostrar en la tienda' })),
          h('p', { class: 'td-hint', text: tallas ? 'La guía aparece junto a las tallas de cada playera en cuanto tenga al menos una medida.' : 'Se publica en cuanto tenga texto. Si la desmarcas, deja de aparecer pero no se borra.' })),
        avisoBox,
        h('div', { class: 'pe-bar' }, guardar, h('button', { type: 'button', class: 'td-secondary', onclick: salir }, 'Cancelar')),
        P.original && P.editada ? h('section', { class: 'pe-danger' },
          h('h3', { class: 'td-h3', text: 'Volver al texto original' }),
          h('p', { class: 'td-hint', text: 'Regresa esta página al texto con el que se publicó la tienda. Se pierden los cambios que hiciste aquí.' }),
          h('button', { type: 'button', class: 'td-secondary', onclick: function () {
            if (!window.confirm('¿Volver al texto original de ' + P.nombre + '? Se pierden los cambios.')) return;
            api('admin/textos/' + P.slug, { method: 'DELETE' }).then(function (r) { E.lista = r.paginas; E.edit = null; E.dirty = false; E.msg = P.nombre + ' volvió a su texto original.'; pintarLista(); window.scrollTo(0, 0); },
              function (er) { E.err = er.message; pintarAviso(); });
          } }, 'Volver al original')) : null);

      root.appendChild(h('button', { type: 'button', class: 'td-link pe-back', onclick: salir }, '← Volver a textos'));
      root.appendChild(h('h2', { class: 'pe-h2', text: P.nombre }));
      root.appendChild(h('div', { class: 'pe-layout' }, form, h('aside', { class: 'pe-side tx-side' }, h('span', { class: 'td-lbl', text: 'Así se verá' }), prev)));
      actualizarPrevia(); pintarAviso();
    }

    window.brumaaaTextosSalir = function () {
      if (E.edit && E.dirty && !window.confirm('Tienes cambios sin guardar en ' + E.edit.nombre + '. ¿Salir de todos modos?')) return false;
      E.edit = null; E.dirty = false; return true;
    };
    window.brumaaaTextosEstado = E;
    if (!window.brumaaaTextosAviso) {
      window.brumaaaTextosAviso = true;
      window.addEventListener('beforeunload', function (e) { var x = window.brumaaaTextosEstado; if (x && x.edit && x.dirty) { e.preventDefault(); e.returnValue = ''; } });
    }
    cargar();
  };
})();
