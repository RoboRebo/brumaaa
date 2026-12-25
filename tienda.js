/* brumaaa · ventana de compra, cuenta y seguimiento de pedidos */
(function () {
  'use strict';

  var ESTADOS_MX = ['Aguascalientes', 'Baja California', 'Baja California Sur', 'Campeche', 'Chiapas', 'Chihuahua', 'Ciudad de México', 'Coahuila', 'Colima', 'Durango', 'Estado de México', 'Guanajuato', 'Guerrero', 'Hidalgo', 'Jalisco', 'Michoacán', 'Morelos', 'Nayarit', 'Nuevo León', 'Oaxaca', 'Puebla', 'Querétaro', 'Quintana Roo', 'San Luis Potosí', 'Sinaloa', 'Sonora', 'Tabasco', 'Tamaulipas', 'Tlaxcala', 'Veracruz', 'Yucatán', 'Zacatecas'];
  var PASOS = ['Contacto', 'Entrega', 'Pago'];

  var S = { user: null, envio: 0, online: null, step: 0, mode: 'invitado', guestEmail: '', address: null, method: 'mercadopago', busy: false, error: '' };
  var page = function () { return window.brumaaa; };

  // ---------- utilidades ----------
  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      var v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'text') el.textContent = v;
      else if (k === 'class') el.className = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (var i = 2; i < arguments.length; i++) {
      var c = arguments[i];
      if (c == null || c === false) continue;
      if (Array.isArray(c)) c.forEach(function (x) { if (x) el.appendChild(typeof x === 'string' ? document.createTextNode(x) : x); });
      else el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    }
    return el;
  }
  function fmt(n) { return '$' + Number(n || 0).toLocaleString('es-MX'); }
  function fecha(ms) { return new Date(ms).toLocaleString('es-MX', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }

  function api(path, opts) {
    opts = opts || {};
    var init = { method: opts.method || 'GET', credentials: 'same-origin', headers: {} };
    if (opts.body) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(opts.body); }
    return fetch('/api/' + path, init).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (!r.ok) { var e = new Error(d.error || 'No pudimos completar la acción. Intenta de nuevo.'); e.status = r.status; throw e; }
        return d;
      });
    }, function () { throw new Error('No hay conexión con la tienda. Revisa tu internet e intenta de nuevo.'); });
  }

  // ---------- ventana ----------
  var dlg = h('dialog', { class: 'td', 'aria-labelledby': 'tdTitle' });
  var box = h('div', { class: 'td-box' });
  dlg.appendChild(box);
  // Solo se cierra si el clic EMPEZÓ y TERMINÓ fuera de la ventana. Así, seleccionar texto
  // arrastrando dentro de una casilla y soltar fuera ya no cierra la ventana.
  var downFuera = false;
  dlg.addEventListener('pointerdown', function (e) { downFuera = e.target === dlg && fueraDeCaja(e); });
  dlg.addEventListener('click', function (e) {
    var cerrar = downFuera && e.target === dlg && fueraDeCaja(e);
    downFuera = false;
    if (cerrar) close();
  });
  function fueraDeCaja(e) {
    var r = box.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  }
  dlg.addEventListener('cancel', function (e) { if (S.busy) e.preventDefault(); });
  document.body.appendChild(dlg);
  var view = null;

  function open(fn) {
    view = fn; S.error = '';
    draw();
    box.scrollTop = 0;
    if (!dlg.open) dlg.showModal();
    var f = box.querySelector('input:not([type=radio]), button.td-primary');
    if (f) f.focus({ preventScroll: true });
    box.scrollTop = 0;
  }
  function close() { if (S.busy) return; if (dlg.open) dlg.close(); }
  function draw() {
    var y = box.scrollTop;
    box.textContent = '';
    view();
    box.scrollTop = y;
  }
  function head(title, sub) {
    return h('div', { class: 'td-head' },
      h('h2', { id: 'tdTitle', text: title }),
      h('button', { type: 'button', class: 'td-x', 'aria-label': 'Cerrar', onclick: close }, svgX()),
      sub ? h('p', { class: 'td-sub', text: sub }) : null);
  }
  function svgX() {
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', '16'); s.setAttribute('height', '16'); s.setAttribute('aria-hidden', 'true');
    var p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', 'M5 5l14 14M19 5L5 19'); p.setAttribute('stroke', 'currentColor'); p.setAttribute('stroke-width', '1.8'); p.setAttribute('stroke-linecap', 'round'); p.setAttribute('fill', 'none');
    s.appendChild(p); return s;
  }
  function errorBox() { return S.error ? h('p', { class: 'td-err', role: 'alert', text: S.error }) : null; }
  function field(label, input, hint) {
    return h('label', { class: 'td-field' }, h('span', { class: 'td-lbl', text: label }), input, hint ? h('span', { class: 'td-hint', text: hint }) : null);
  }
  function input(name, attrs) { return h('input', Object.assign({ name: name, class: 'td-in' }, attrs || {})); }
  // Casilla de contraseña con botón para mostrarla u ocultarla
  var OJO = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  var OJO_NO = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18"/><path d="M10.6 5.1A10.4 10.4 0 0 1 12 5c6.4 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.1M6.6 6.6A17.4 17.4 0 0 0 2 12s3.6 7 10 7a9.9 9.9 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';
  function pwd(el) {
    var btn = h('button', { type: 'button', class: 'td-eye', 'aria-label': 'Mostrar contraseña', 'aria-pressed': 'false' });
    btn.innerHTML = OJO;
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      var ver = el.type === 'password';
      el.type = ver ? 'text' : 'password';
      btn.innerHTML = ver ? OJO_NO : OJO;
      btn.setAttribute('aria-label', ver ? 'Ocultar contraseña' : 'Mostrar contraseña');
      btn.setAttribute('aria-pressed', ver ? 'true' : 'false');
      var fin = el.value.length; el.focus({ preventScroll: true });
      try { el.setSelectionRange(fin, fin); } catch (x) {}
    });
    return h('span', { class: 'td-pwd' }, el, btn);
  }

  function primary(text, attrs) { return h('button', Object.assign({ type: 'submit', class: 'td-primary' }, attrs || {}), text); }
  function busyWrap(promise) {
    S.busy = true; S.error = ''; draw();
    return promise.then(function (x) { S.busy = false; return x; }, function (e) { S.busy = false; S.error = e.message; draw(); throw e; });
  }

  // ---------- formularios de cuenta ----------
  function loginForm(after) {
    return h('form', { class: 'td-form', onsubmit: function (e) {
      e.preventDefault();
      var f = e.target;
      busyWrap(api('cuenta/login', { method: 'POST', body: { email: f.email.value, password: f.password.value } }))
        .then(function (d) { S.user = d.user; after(); }, function () {});
    } },
      field('Correo', input('email', { type: 'email', required: true, autocomplete: 'email' })),
      field('Contraseña', pwd(input('password', { type: 'password', required: true, autocomplete: 'current-password' }))),
      errorBox(),
      primary(S.busy ? 'Entrando…' : 'Iniciar sesión', { disabled: S.busy }),
      h('button', { type: 'button', class: 'td-link', onclick: function () { open(forgotView); } }, '¿Olvidaste tu contraseña?'));
  }
  function registerForm(after) {
    return h('form', { class: 'td-form', onsubmit: function (e) {
      e.preventDefault();
      var f = e.target;
      var body = { name: f.name.value, email: f.email.value, password: f.password.value, terminos: f.terminos.checked, boletin: f.boletin.checked };
      if (f.adminCode) body.adminCode = f.adminCode.value;
      busyWrap(api('cuenta/registro', { method: 'POST', body: body }))
        .then(function (d) { S.user = d.user; S.boletinPedido = body.boletin; after(); }, function (err) {
          if (err.status === 403 && !box.querySelector('[name=adminCode]')) { S.showAdminCode = true; draw(); }
        });
    } },
      field('Nombre', input('name', { required: true, autocomplete: 'name', maxlength: 100 })),
      field('Correo', input('email', { type: 'email', required: true, autocomplete: 'email' })),
      field('Contraseña', pwd(input('password', { type: 'password', required: true, minlength: 8, autocomplete: 'new-password' })), 'Mínimo 8 caracteres'),
      S.showAdminCode ? field('Código de administrador', pwd(input('adminCode', { type: 'password', autocomplete: 'off' }))) : null,
      h('label', { class: 'td-check' }, h('input', { type: 'checkbox', name: 'terminos', required: true }),
        h('span', null, 'Acepto los ', enlacePagina('terminos', 'Términos y condiciones'), ' y el ', enlacePagina('privacidad', 'Aviso de privacidad'), ' de brumaaa.')),
      h('label', { class: 'td-check' }, h('input', { type: 'checkbox', name: 'boletin' }),
        h('span', null, 'Quiero recibir novedades: descuentos, más inventario y nuevas colecciones. (Opcional)')),
      errorBox(),
      primary(S.busy ? 'Creando cuenta…' : 'Crear cuenta', { disabled: S.busy }));
  }
  // Página publicada (por ejemplo los términos), o null si todavía no se publica
  function paginaPub(slug) {
    try {
      var d = JSON.parse((document.getElementById('sitio-inicial') || {}).textContent || 'null');
      var x = d && Array.isArray(d.paginas) ? d.paginas.filter(function (p) { return p.slug === slug; })[0] : null;
      return x && /^[a-z-]+\.html$/.test(x.url) ? x : null;
    } catch (e) { return null; }
  }
  function enlacePagina(slug, texto) {
    var x = paginaPub(slug);
    return x ? h('a', { href: x.url, target: '_blank', rel: 'noopener', text: texto }) : document.createTextNode(texto);
  }

  // ---------- avísame cuando haya mi talla ----------
  function avisoView() {
    var a = S.aviso;
    box.appendChild(head('Avísame cuando haya mi talla', a.name + ' · talla ' + a.size));
    if (a.listo) {
      box.appendChild(h('p', { class: 'td-ok', role: 'status', text: 'Listo. Te escribiremos a ' + a.listo + ' en cuanto vuelva a haber ' + a.name + ' en talla ' + a.size + '. Es un solo correo.' }));
      box.appendChild(h('button', { type: 'button', class: 'td-primary', onclick: close }, 'Seguir viendo'));
      return;
    }
    box.appendChild(h('form', { class: 'td-form', onsubmit: function (e) {
      e.preventDefault();
      busyWrap(api('avisos', { method: 'POST', body: { producto: a.id, talla: a.size, correo: e.target.correo.value } }))
        .then(function (d) { a.listo = d.correo; draw(); }, function (err) { if (err.status === 409) refreshCatalog(); });
    } },
      field('Correo', input('correo', { type: 'email', required: true, autocomplete: 'email', value: S.user ? S.user.email : '' }),
        'Solo te escribiremos una vez, cuando vuelva a haber piezas. Después borramos tu correo de la lista.'),
      errorBox(),
      primary(S.busy ? 'Guardando…' : 'Avisarme', { disabled: S.busy }),
      paginaPub('privacidad') ? h('p', { class: 'td-hint td-pol' }, 'Consulta nuestro ', enlacePagina('privacidad', 'Aviso de privacidad'), '.') : null));
  }

  function forgotView() {
    box.appendChild(head('Recupera tu contraseña', 'Te mandaremos un enlace a tu correo para crear una nueva.'));
    if (S.forgotSent) {
      box.appendChild(h('p', { class: 'td-ok', text: 'Si hay una cuenta con ese correo, ya te enviamos el enlace. Revisa también tu carpeta de spam.' }));
      box.appendChild(h('button', { type: 'button', class: 'td-primary', onclick: function () { S.forgotSent = false; open(accountView); } }, 'Volver'));
      return;
    }
    box.appendChild(h('form', { class: 'td-form', onsubmit: function (e) {
      e.preventDefault();
      busyWrap(api('cuenta/recuperar', { method: 'POST', body: { email: e.target.email.value } })).then(function () { S.forgotSent = true; draw(); }, function () {});
    } },
      field('Correo', input('email', { type: 'email', required: true, autocomplete: 'email' })),
      errorBox(),
      primary(S.busy ? 'Enviando…' : 'Enviar enlace', { disabled: S.busy })));
  }
  function resetView(token) {
    return function () {
      box.appendChild(head('Crea una nueva contraseña'));
      box.appendChild(h('form', { class: 'td-form', onsubmit: function (e) {
        e.preventDefault();
        busyWrap(api('cuenta/restablecer', { method: 'POST', body: { token: token, password: e.target.password.value } }))
          .then(function () { return loadUser(); }).then(function () { open(accountView); }, function () {});
      } },
        field('Nueva contraseña', pwd(input('password', { type: 'password', required: true, minlength: 8, autocomplete: 'new-password' })), 'Mínimo 8 caracteres'),
        errorBox(),
        primary(S.busy ? 'Guardando…' : 'Guardar contraseña', { disabled: S.busy })));
    };
  }
  function tabs(current, onPick, list) {
    return h('div', { class: 'td-tabs', role: 'tablist' }, list.map(function (t) {
      return h('button', { type: 'button', role: 'tab', class: 'td-tab', 'aria-selected': t[0] === current ? 'true' : 'false', onclick: function () { S.error = ''; onPick(t[0]); } }, t[1]);
    }));
  }

  // ---------- cuenta ----------
  function accountView() {
    if (!S.user) {
      box.appendChild(head('Tu cuenta', 'Con una cuenta ves el estado de tus pedidos y tu dirección queda guardada.'));
      var m = S.accMode || 'login';
      box.appendChild(tabs(m, function (x) { S.accMode = x; draw(); }, [['login', 'Iniciar sesión'], ['registro', 'Crear cuenta']]));
      box.appendChild(m === 'login' ? loginForm(function () { open(accountView); }) : registerForm(function () { open(accountView); }));
      return;
    }
    box.appendChild(head('Hola, ' + S.user.name.split(' ')[0], S.user.email));
    if (S.boletinPedido) { box.appendChild(h('p', { class: 'td-ok', role: 'status', text: 'Te enviamos un correo para confirmar tu suscripción a las novedades.' })); S.boletinPedido = false; }
    var list = h('div', { class: 'td-orders' }, h('p', { class: 'td-hint', text: 'Cargando tus pedidos…' }));
    box.appendChild(h('h3', { class: 'td-h3', text: 'Mis pedidos' }));
    box.appendChild(list);
    api('cuenta/pedidos').then(function (d) {
      list.textContent = '';
      if (!d.pedidos.length) { list.appendChild(h('p', { class: 'td-hint', text: 'Todavía no tienes pedidos.' })); return; }
      d.pedidos.forEach(function (p) {
        list.appendChild(h('button', { type: 'button', class: 'td-order', onclick: function () { openOrder(p.id, p.token); } },
          h('span', { class: 'td-order-id', text: p.id }),
          h('span', { class: 'td-badge td-st-' + p.status, text: p.statusLabel }),
          h('span', { class: 'td-order-meta', text: fecha(p.created_at) + ' · ' + fmt(p.total) })));
      });
    }, function (e) { list.textContent = ''; list.appendChild(h('p', { class: 'td-err', text: e.message })); });
    box.appendChild(h('div', { class: 'td-actions' },
      S.user.admin ? h('a', { class: 'td-secondary', href: '/admin' }, 'Administración') : null,
      h('button', { type: 'button', class: 'td-secondary', onclick: function () {
        busyWrap(api('cuenta/logout', { method: 'POST' })).then(function () { S.user = null; open(accountView); }, function () {});
      } }, 'Cerrar sesión')));
  }

  // ---------- compra ----------
  function stepper() {
    return h('ol', { class: 'td-steps' }, PASOS.map(function (n, i) {
      return h('li', { class: i === S.step ? 'is-on' : i < S.step ? 'is-done' : '' }, h('span', { text: String(i + 1) }), ' ' + n);
    }));
  }
  function cartItems() { return page() ? page().cart() : []; }
  function subtotal() { return cartItems().reduce(function (n, c) { return n + c.qty * page().price(c.name); }, 0); }

  var lastStep = -1;
  function checkoutView() {
    if (S.step !== lastStep) { lastStep = S.step; setTimeout(function () { box.scrollTop = 0; }, 0); }
    box.appendChild(head('Finalizar compra'));
    box.appendChild(stepper());
    if (S.online === false) {
      box.appendChild(h('p', { class: 'td-err', role: 'alert', text: 'La compra en línea no está disponible en esta dirección. Entra a la tienda desde su dirección oficial.' }));
      return;
    }
    if (!cartItems().length) { box.appendChild(h('p', { class: 'td-hint', text: 'Tu bolsa está vacía.' })); return; }
    [stepContact, stepAddress, stepPay][S.step]();
  }

  function stepContact() {
    if (S.user) {
      box.appendChild(h('div', { class: 'td-card' },
        h('p', { class: 'td-strong', text: S.user.name }),
        h('p', { class: 'td-hint', text: S.user.email + ' · Aquí te enviaremos la confirmación' }),
        h('button', { type: 'button', class: 'td-link', onclick: function () {
          busyWrap(api('cuenta/logout', { method: 'POST' })).then(function () { S.user = null; draw(); }, function () {});
        } }, '¿No eres tú? Cerrar sesión')));
      box.appendChild(h('form', { class: 'td-form', onsubmit: function (e) { e.preventDefault(); S.step = 1; S.error = ''; draw(); } }, primary('Continuar')));
      return;
    }
    box.appendChild(tabs(S.mode, function (x) { S.mode = x; draw(); }, [['invitado', 'Comprar como invitado'], ['login', 'Iniciar sesión'], ['registro', 'Crear cuenta']]));
    var next = function () { S.step = 1; S.error = ''; open(checkoutView); };
    if (S.mode === 'login') { box.appendChild(loginForm(next)); return; }
    if (S.mode === 'registro') { box.appendChild(registerForm(next)); return; }
    box.appendChild(h('form', { class: 'td-form', oninput: function (e) { S.guestEmail = e.currentTarget.email.value; }, onsubmit: function (e) {
      e.preventDefault(); S.guestEmail = e.target.email.value.trim(); next();
    } },
      field('Correo', input('email', { type: 'email', required: true, autocomplete: 'email', value: S.guestEmail }), 'Aquí te enviaremos la confirmación y el seguimiento de tu pedido.'),
      errorBox(),
      primary('Continuar')));
  }

  function stepAddress() {
    var a = S.draft || S.address || (S.user && S.user.address) || {};
    var sel = h('select', { name: 'estado', class: 'td-in', required: true, autocomplete: 'address-level1' },
      h('option', { value: '', text: 'Elige un estado' }),
      ESTADOS_MX.map(function (e) { return h('option', { value: e, text: e, selected: a.estado === e }); }));
    var KEYS = ['nombre', 'telefono', 'calle', 'numero', 'colonia', 'cp', 'ciudad', 'estado', 'referencias'];
    function guardar(f) { var v = {}; KEYS.forEach(function (k) { v[k] = f[k].value; }); S.draft = v; }
    box.appendChild(h('form', { class: 'td-form td-grid', oninput: function (e) { guardar(e.currentTarget); }, onchange: function (e) { guardar(e.currentTarget); }, onsubmit: function (e) {
      e.preventDefault();
      var f = e.target, v = {};
      ['nombre', 'telefono', 'calle', 'numero', 'colonia', 'cp', 'ciudad', 'estado', 'referencias'].forEach(function (k) { v[k] = f[k].value.trim(); });
      S.address = v; S.ship = null;
      // El costo de envío depende de la zona de la dirección
      busyWrap(api('envio', { method: 'POST', body: { direccion: v } })).then(function (d) { S.ship = d; S.step = 2; draw(); }, function () {});
    } },
      field('Nombre de quien recibe', input('nombre', { required: true, autocomplete: 'name', value: a.nombre || (S.user ? S.user.name : ''), maxlength: 100 })),
      field('Teléfono', input('telefono', { type: 'tel', required: true, autocomplete: 'tel', inputmode: 'tel', value: a.telefono || '', pattern: '[0-9+ \\(\\)\\-]{10,20}', title: 'Al menos 10 números' })),
      field('Calle', input('calle', { required: true, autocomplete: 'address-line1', value: a.calle || '', maxlength: 120 })),
      field('Número (ext. / int.)', input('numero', { required: true, value: a.numero || '', maxlength: 30 })),
      field('Colonia', input('colonia', { required: true, value: a.colonia || '', maxlength: 100 })),
      field('Código postal', input('cp', { required: true, autocomplete: 'postal-code', inputmode: 'numeric', pattern: '[0-9]{5}', maxlength: 5, title: '5 números', value: a.cp || '' })),
      field('Ciudad o municipio', input('ciudad', { required: true, autocomplete: 'address-level2', value: a.ciudad || '', maxlength: 100 })),
      field('Estado', sel),
      h('div', { class: 'td-span' }, field('Referencias (opcional)', input('referencias', { value: a.referencias || '', maxlength: 200, placeholder: 'Entre calles, color de la fachada…' }))),
      h('div', { class: 'td-span td-nav' },
        h('button', { type: 'button', class: 'td-secondary', onclick: function () { S.step = 0; draw(); } }, 'Atrás'),
        primary(S.busy ? 'Calculando envío…' : 'Continuar', { disabled: S.busy }))));
  }

  function stepPay() {
    var envio = S.ship ? S.ship.costo : 0;
    var items = cartItems(), sub = subtotal(), total = sub + envio;
    var a = S.address;
    box.appendChild(h('div', { class: 'td-card' },
      h('p', { class: 'td-lbl', text: 'Entrega' }),
      h('p', { class: 'td-small', text: a.nombre + ' · ' + a.telefono }),
      h('p', { class: 'td-small', text: a.calle + ' ' + a.numero + ', ' + a.colonia + ', ' + a.cp + ' ' + a.ciudad + ', ' + a.estado }),
      h('p', { class: 'td-small', text: 'Confirmación a: ' + (S.user ? S.user.email : S.guestEmail) }),
      h('button', { type: 'button', class: 'td-link', onclick: function () { S.step = 1; draw(); } }, 'Cambiar')));

    var lines = h('div', { class: 'td-lines' }, items.map(function (c) {
      return h('div', { class: 'td-line' }, h('span', { text: c.name + ' · Talla ' + c.size + ' · ' + c.qty + ' pza' }), h('span', { text: fmt(c.qty * page().price(c.name)) }));
    }), h('div', { class: 'td-line' }, h('span', null, h('span', { text: 'Envío' }), h('span', { class: 'td-hint td-block', text: (S.ship ? S.ship.etiqueta + ' · ' : '') + 'Una tarifa por pedido, independientemente de la cantidad de playeras.' })), h('span', { text: envio ? fmt(envio) : 'Gratis' })),
      h('div', { class: 'td-line td-total' }, h('span', { text: 'Total' }), h('span', { text: fmt(total) + ' MXN' })));
    box.appendChild(lines);

    box.appendChild(h('form', { class: 'td-form', onsubmit: function (e) { e.preventDefault(); placeOrder(); } },
      h('div', { class: 'td-card' },
        h('p', { class: 'td-lbl', text: 'Pago' }),
        h('p', { class: 'td-strong', text: 'Mercado Pago' }),
        h('p', { class: 'td-hint', text: 'Tarjeta de crédito o débito, saldo en Mercado Pago u OXXO. Te llevaremos a Mercado Pago para pagar de forma segura.' })),
      politicas(),
      S.user && S.user.terminos ? null : h('label', { class: 'td-check' },
        h('input', { type: 'checkbox', name: 'terminos', required: true, checked: !!S.payTerms, onchange: function (e) { S.payTerms = e.target.checked; } }),
        h('span', null, 'Acepto los ', enlacePagina('terminos', 'Términos y condiciones'), ' y el ', enlacePagina('privacidad', 'Aviso de privacidad'), ' de brumaaa.')),
      errorBox(),
      h('div', { class: 'td-nav' },
        h('button', { type: 'button', class: 'td-secondary', onclick: function () { S.step = 1; draw(); }, disabled: S.busy }, 'Atrás'),
        primary(S.busy ? 'Abriendo Mercado Pago…' : 'Pagar con Mercado Pago', { disabled: S.busy }))));
  }

  // Enlaces a las políticas publicadas (se editan en el panel)
  function politicas() {
    var l = null;
    try { var d = JSON.parse((document.getElementById('sitio-inicial') || {}).textContent || 'null'); if (d && Array.isArray(d.paginas)) l = d.paginas; } catch (e) { l = null; }
    l = (l || [{ slug: 'envios', nombre: 'Política de envíos', url: 'envios.html' }, { slug: 'cambios', nombre: 'Política de cambios y devoluciones', url: 'cambios-y-devoluciones.html' }])
      .filter(function (x) { return x.slug !== 'tallas' && typeof x.url === 'string' && /^[a-z-]+\.html$/.test(x.url); });
    if (!l.length) return null;
    var link = function (x) { return h('a', { href: x.url, target: '_blank', rel: 'noopener', text: x.nombre }); };
    if (l.length === 2 && l[0].slug === 'envios' && l[1].slug === 'cambios') return h('p', { class: 'td-hint td-pol' }, 'Consulta nuestra ', link(l[0]), ' y nuestra ', link(l[1]), '.');
    var p = h('p', { class: 'td-hint td-pol' }, 'Consulta: ');
    l.forEach(function (x, i) { if (i) p.appendChild(document.createTextNode(' · ')); p.appendChild(link(x)); });
    p.appendChild(document.createTextNode('.'));
    return p;
  }

  function placeOrder() {
    var body = { items: cartItems(), direccion: S.address, metodo: 'mercadopago', terminos: !!(S.payTerms || (S.user && S.user.terminos)) };
    if (!S.user) body.email = S.guestEmail;
    busyWrap(api('pedidos', { method: 'POST', body: body })).then(function (d) {
      page().clearCart(); S.draft = null;
      if (S.user) S.user.terminos = true;
      if (d.url && /^https:\/\/([a-z0-9-]+\.)*mercadopago\.com(\.[a-z]{2})?\//i.test(d.url)) { S.busy = true; draw(); window.location.href = d.url; return; }
      S.step = 0; S.lastOrder = d.order; S.lastToken = d.token;
      open(orderView(d.order, d.token, true));
    }, function (e) { if (e.status === 409) refreshCatalog(); });
  }

  // ---------- pedido ----------
  function copyBtn(text) {
    return h('button', { type: 'button', class: 'td-copy', onclick: function (e) {
      var b = e.currentTarget;
      (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () { b.textContent = 'Copiado'; setTimeout(function () { b.textContent = 'Copiar'; }, 1500); }, function () {});
    } }, 'Copiar');
  }
  function orderView(o, token, recien) {
    return function () {
      box.appendChild(head(recien && o.method === 'transferencia' ? '¡Tu pedido está apartado!' : 'Pedido ' + o.id, recien ? 'Pedido ' + o.id + ' · Te enviamos los detalles a ' + o.email : 'Hecho el ' + fecha(o.created_at)));
      box.appendChild(h('p', { class: 'td-status' }, h('span', { class: 'td-badge td-st-' + o.status, text: o.statusLabel })));

      if (o.transferencia) {
        var t = o.transferencia;
        box.appendChild(h('div', { class: 'td-card td-bank' },
          h('p', { class: 'td-strong', text: 'Transfiere ' + fmt(o.total) + ' MXN' + (o.expires_at ? ' antes del ' + fecha(o.expires_at) : '') }),
          [['Banco', t.banco], ['Titular', t.titular], ['CLABE', t.clabe], ['Cuenta', t.cuenta], ['Concepto', o.id]].filter(function (r) { return r[1]; }).map(function (r) {
            return h('div', { class: 'td-bank-row' }, h('span', { class: 'td-lbl', text: r[0] }), h('span', { class: 'td-mono', text: r[1] }), r[0] === 'CLABE' || r[0] === 'Cuenta' || r[0] === 'Concepto' ? copyBtn(r[1]) : null);
          }),
          t.instrucciones ? h('p', { class: 'td-hint', text: t.instrucciones }) : null));
      }
      if (o.status === 'pendiente_pago' && o.method === 'mercadopago') {
        box.appendChild(h('div', { class: 'td-card' },
          h('p', { class: 'td-small', text: 'Todavía no recibimos la confirmación de tu pago. Si ya pagaste, puede tardar unos minutos.' }),
          errorBox(),
          h('div', { class: 'td-nav' },
            h('button', { type: 'button', class: 'td-secondary', onclick: function () { openOrder(o.id, token); } }, 'Actualizar'),
            h('button', { type: 'button', class: 'td-primary', disabled: S.busy, onclick: function () {
              busyWrap(api('pedidos/' + encodeURIComponent(o.id) + '/pagar?t=' + encodeURIComponent(token || ''), { method: 'POST', body: {} })).then(function (d) {
                if (d.url && /^https:\/\/([a-z0-9-]+\.)*mercadopago\.com(\.[a-z]{2})?\//i.test(d.url)) { S.busy = true; window.location.href = d.url; } else draw();
              }, function () {});
            } }, 'Pagar con Mercado Pago'))));
      }
      if (o.tracking_carrier || o.tracking_number) {
        box.appendChild(h('div', { class: 'td-card' }, h('p', { class: 'td-lbl', text: 'Envío' }),
          h('p', { class: 'td-small', text: (o.tracking_carrier || '') + (o.tracking_number ? ' · Guía ' + o.tracking_number : '') })));
      }
      box.appendChild(h('div', { class: 'td-lines' },
        o.items.map(function (c) { return h('div', { class: 'td-line' }, h('span', { text: c.name + ' · Talla ' + c.size + ' · ' + c.qty + ' pza' }), h('span', { text: fmt(c.qty * c.price) })); }),
        h('div', { class: 'td-line' }, h('span', { text: 'Envío' }), h('span', { text: o.shipping ? fmt(o.shipping) : 'Gratis' })),
        h('div', { class: 'td-line td-total' }, h('span', { text: 'Total' }), h('span', { text: fmt(o.total) + ' MXN' }))));
      var a = o.address;
      box.appendChild(h('div', { class: 'td-card' }, h('p', { class: 'td-lbl', text: 'Entrega' }),
        h('p', { class: 'td-small', text: a.nombre + ' · ' + a.telefono }),
        h('p', { class: 'td-small', text: a.calle + ' ' + a.numero + ', ' + a.colonia + ', ' + a.cp + ' ' + a.ciudad + ', ' + a.estado })));
      if (o.events && o.events.length) {
        box.appendChild(h('h3', { class: 'td-h3', text: 'Historial' }));
        box.appendChild(h('ol', { class: 'td-timeline' }, o.events.map(function (e) {
          return h('li', null, h('span', { class: 'td-strong', text: e.statusLabel }), h('span', { class: 'td-hint', text: fecha(e.at) + (e.note ? ' · ' + e.note : '') }));
        })));
      }
      if (!S.user && recien) box.appendChild(h('p', { class: 'td-hint', text: 'Guarda el enlace del correo para consultar tu pedido cuando quieras.' }));
      box.appendChild(h('div', { class: 'td-actions' }, h('button', { type: 'button', class: 'td-primary', onclick: close }, 'Seguir viendo la tienda')));
    };
  }
  function openOrder(id, token) {
    S.error = '';
    return api('pedidos/' + encodeURIComponent(id) + (token ? '?t=' + encodeURIComponent(token) : ''))
      .then(function (d) { open(orderView(d.pedido, token, false)); return d.pedido; },
        function (e) { S.error = e.message; open(function () { box.appendChild(head('Tu pedido')); box.appendChild(errorBox()); }); });
  }

  // ---------- arranque ----------
  function loadUser() { return api('cuenta').then(function (d) { S.user = d.user; }, function () {}); }
  function refreshCatalog() {
    return api('catalogo').then(function (d) {
      S.online = true;
      if (page()) page().setCatalog(d.productos);
    }, function () { S.online = false; });
  }

  window.brumaaaTienda = {
    checkout: function () {
      S.step = S.step > 0 && S.step < 3 ? S.step : 0; S.error = '';
      if (S.user) S.mode = 'invitado';
      refreshCatalog().then(function () { if (dlg.open) draw(); });
      open(checkoutView);
    },
    aviso: function (p) { S.aviso = { id: p.id, name: p.name, size: p.size, listo: '' }; open(avisoView); },
    account: function () { S.accMode = 'login'; open(accountView); loadUser().then(function () { if (dlg.open && view === accountView) draw(); }); }
  };

  // Boletín: formulario del pie de la tienda
  (function () {
    var f = document.getElementById('newsForm'), msg = document.getElementById('newsMsg');
    if (!f) return;
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var btn = f.querySelector('button');
      btn.disabled = true; msg.hidden = true;
      api('boletin', { method: 'POST', body: { correo: f.correo.value } }).then(function () {
        msg.textContent = 'Listo. Te enviamos un correo para confirmar tu suscripción; revisa también tu carpeta de spam.';
        msg.hidden = false; f.reset();
      }, function (err) { msg.textContent = err.message; msg.hidden = false; }).then(function () { btn.disabled = false; });
    });
  })();

  refreshCatalog();
  loadUser().then(function () {
    var q = new URLSearchParams(window.location.search);
    var id = q.get('pedido'), t = q.get('t'), rs = q.get('restablecer');
    if (id || rs) { try { history.replaceState(null, '', window.location.pathname + window.location.hash); } catch (e) {} }
    if (id && /^BRU-[A-Z0-9]{6}$/.test(id)) openOrder(id, t);
    else if (rs) open(resetView(rs));
  });

  // En celular el teclado tapa la parte de abajo de la pantalla, y la ventana está pegada abajo.
  // Se mide cuánto tapa el teclado para subir la ventana justo encima, y se deja a la vista
  // la casilla en la que se está escribiendo.
  (function teclado() {
    var vv = window.visualViewport, raiz = document.documentElement;
    if (!vv) return;
    function ajustar() {
      var tapa = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      raiz.style.setProperty('--td-teclado', (tapa > 60 ? tapa : 0) + 'px');
      raiz.style.setProperty('--td-alto', Math.round(vv.height) + 'px');
    }
    vv.addEventListener('resize', ajustar);
    vv.addEventListener('scroll', ajustar);
    ajustar();
    document.addEventListener('focusin', function (e) {
      var t = e.target;
      if (!t || !t.closest || !t.closest('dialog.td') || !/^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName)) return;
      // se espera a que el teclado termine de abrir
      setTimeout(function () { ajustar(); t.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 350);
    });
  })();
})();
