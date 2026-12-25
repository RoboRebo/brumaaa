/* brumaaa · panel de administración */
(function () {
  'use strict';
  var app = document.getElementById('app'), who = document.getElementById('who');
  var ESTADOS = { pendiente_pago: 'Pendiente de pago', pagado: 'Pago confirmado', preparando: 'En preparación', enviado: 'Enviado', entregado: 'Entregado', cancelado: 'Cancelado' };
  var A = { user: null, tab: 'pedidos', filtro: 'por_entregar', q: '', sel: null, msg: '', err: '' };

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
      (Array.isArray(c) ? c : [c]).forEach(function (x) { if (x) el.appendChild(typeof x === 'string' ? document.createTextNode(x) : x); });
    }
    return el;
  }
  function fmt(n) { return '$' + Number(n || 0).toLocaleString('es-MX'); }
  function fecha(ms) { return new Date(ms).toLocaleString('es-MX', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); }
  function api(path, opts) {
    opts = opts || {};
    var init = { method: opts.method || 'GET', credentials: 'same-origin', headers: {} };
    if (opts.body) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(opts.body); }
    return fetch('/api/' + path, init).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (!r.ok) { var e = new Error(d.error || 'Algo salió mal'); e.status = r.status; throw e; }
        return d;
      });
    }, function () { throw new Error('Sin conexión con la tienda'); });
  }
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
  function field(label, input, hint) { return h('label', { class: 'td-field' }, h('span', { class: 'td-lbl', text: label }), input, hint ? h('span', { class: 'td-hint', text: hint }) : null); }
  function note() {
    return [A.err ? h('p', { class: 'td-err', role: 'alert', text: A.err }) : null, A.msg ? h('p', { class: 'td-ok', role: 'status', text: A.msg }) : null];
  }

  // ---------- sesión ----------
  function loginView(msg) {
    who.textContent = '';
    app.textContent = '';
    var err = msg ? h('p', { class: 'td-err', role: 'alert', text: msg }) : null;
    app.appendChild(h('form', { class: 'ad-login td-form', onsubmit: function (e) {
      e.preventDefault();
      var f = e.target, b = f.querySelector('button');
      b.disabled = true; b.textContent = 'Entrando…';
      api('cuenta/login', { method: 'POST', body: { email: f.email.value, password: f.password.value } })
        .then(function (d) { start(d.user); }, function (e2) { loginView(e2.message); });
    } },
      h('h1', { text: 'Administración' }),
      h('p', { class: 'td-hint', text: 'Entra con la cuenta de administrador. Si aún no la tienes, créala en la tienda (botón Cuenta → Crear cuenta) con el correo de brumaaa y el código de administrador.' }),
      field('Correo', h('input', { class: 'td-in', name: 'email', type: 'email', required: true, autocomplete: 'email' })),
      field('Contraseña', pwd(h('input', { class: 'td-in', name: 'password', type: 'password', required: true, autocomplete: 'current-password' }))),
      err,
      h('button', { type: 'submit', class: 'td-primary' }, 'Entrar')));
  }
  function start(user) {
    if (!user) return loginView();
    if (!user.admin) return loginView('Esta cuenta no tiene acceso de administrador.');
    A.user = user;
    who.textContent = '';
    who.appendChild(h('span', { text: user.email }));
    who.appendChild(h('button', { type: 'button', onclick: function () { api('cuenta/logout', { method: 'POST' }).then(function () { loginView(); }); } }, 'Salir'));
    var hash = decodeURIComponent(location.hash.slice(1));
    if (/^BRU-[A-Z0-9]{6}$/.test(hash)) { A.sel = hash; A.filtro = ''; }
    render();
  }

  // ---------- estructura ----------
  function render() {
    app.textContent = '';
    app.appendChild(h('div', { class: 'ad-tabs', role: 'tablist' }, [['pedidos', 'Pedidos'], ['playeras', 'Playeras'], ['inventario', 'Inventario'], ['textos', 'Textos'], ['boletin', 'Boletín'], ['ajustes', 'Ajustes']].map(function (t) {
      return h('button', { type: 'button', role: 'tab', 'aria-selected': A.tab === t[0] ? 'true' : 'false', onclick: function () {
        if (A.tab === 'playeras' && t[0] !== 'playeras' && window.brumaaaPlayerasSalir && !window.brumaaaPlayerasSalir()) return;
        if (A.tab === 'textos' && t[0] !== 'textos' && window.brumaaaTextosSalir && !window.brumaaaTextosSalir()) return;
        A.tab = t[0]; A.msg = A.err = ''; render();
      } }, t[1]);
    })));
    var body = h('div');
    app.appendChild(body);
    ({ pedidos: pedidosView, playeras: playerasView, inventario: inventarioView, textos: textosView, boletin: boletinView, ajustes: ajustesView })[A.tab](body);
  }

  // ---------- pedidos ----------
  function pedidosView(root) {
    var cards = h('div', { class: 'ad-cards' });
    root.appendChild(cards);
    api('admin/resumen').then(function (d) {
      var c = d.conteo;
      var porEntregar = (c.pagado || 0) + (c.preparando || 0) + (c.enviado || 0);
      [['por_entregar', 'Por entregar', porEntregar], ['pendiente_pago', 'Pendientes de pago', c.pendiente_pago || 0], ['entregado', 'Entregados', c.entregado || 0], ['', 'Todos', Object.keys(c).reduce(function (n, k) { return n + c[k]; }, 0)]].forEach(function (x) {
        cards.appendChild(h('button', { type: 'button', class: 'ad-card', 'aria-pressed': A.filtro === x[0] ? 'true' : 'false', onclick: function () { A.filtro = x[0]; A.sel = null; render(); } },
          h('b', { text: String(x[2]) }), h('span', { text: x[1] })));
      });
    }, fail);

    var sel = h('select', { class: 'td-in', 'aria-label': 'Filtrar por estado', onchange: function (e) { A.filtro = e.target.value; render(); } },
      h('option', { value: 'por_entregar', text: 'Por entregar', selected: A.filtro === 'por_entregar' }),
      h('option', { value: '', text: 'Todos', selected: A.filtro === '' }),
      Object.keys(ESTADOS).map(function (k) { return h('option', { value: k, text: ESTADOS[k], selected: A.filtro === k }); }));
    var q = h('input', { class: 'td-in', type: 'search', placeholder: 'Buscar por número, nombre o correo', value: A.q, 'aria-label': 'Buscar pedidos' });
    var t;
    q.addEventListener('input', function () { clearTimeout(t); t = setTimeout(function () { A.q = q.value; loadList(); }, 300); });
    root.appendChild(h('div', { class: 'ad-bar' }, sel, q));

    var split = h('div', { class: 'ad-split' });
    var list = h('div', { class: 'ad-list' }, h('p', { class: 'td-hint', text: 'Cargando…' }));
    var panel = h('div', { class: 'ad-panel', hidden: !A.sel });
    split.appendChild(list); split.appendChild(panel);
    root.appendChild(split);

    function loadList() {
      api('admin/pedidos?estado=' + encodeURIComponent(A.filtro) + '&q=' + encodeURIComponent(A.q)).then(function (d) {
        list.textContent = '';
        if (!d.pedidos.length) { list.appendChild(h('p', { class: 'ad-empty', text: A.filtro === 'por_entregar' ? 'No hay pedidos por entregar.' : 'No hay pedidos con este filtro.' })); return; }
        d.pedidos.forEach(function (p) {
          list.appendChild(h('button', { type: 'button', class: 'ad-row', 'aria-current': A.sel === p.id ? 'true' : null, onclick: function () { A.sel = p.id; A.msg = A.err = ''; history.replaceState(null, '', '#' + p.id); loadList(); loadDetail(); } },
            h('span', { class: 'id', text: p.id }),
            h('span', { text: p.name }),
            h('span', { class: 'td-badge td-st-' + p.status, text: ESTADOS[p.status] }),
            h('span', { class: 'meta', text: fecha(p.created_at) + ' · ' + p.items + ' pza · ' + fmt(p.total) + ' · ' + (p.method === 'transferencia' ? 'Transferencia' : 'Mercado Pago') })));
        });
      }, fail);
    }
    function loadDetail() {
      if (!A.sel) { panel.hidden = true; return; }
      panel.hidden = false;
      panel.textContent = '';
      panel.appendChild(h('p', { class: 'td-hint', text: 'Cargando…' }));
      api('admin/pedidos/' + encodeURIComponent(A.sel)).then(function (d) { detail(panel, d.pedido, function () { loadList(); }); }, function (e) { panel.textContent = ''; panel.appendChild(h('p', { class: 'td-err', text: e.message })); });
    }
    loadList(); loadDetail();
  }

  function detail(panel, o, refresh) {
    panel.textContent = '';
    var a = o.address;
    panel.appendChild(h('div', { class: 'td-head' }, h('h2', { text: o.id }),
      h('button', { type: 'button', class: 'td-x', 'aria-label': 'Cerrar', onclick: function () { A.sel = null; history.replaceState(null, '', location.pathname); panel.hidden = true; refresh(); } }, '×')));
    panel.appendChild(h('p', { class: 'td-status' }, h('span', { class: 'td-badge td-st-' + o.status, text: o.statusLabel }), ' ',
      h('span', { class: 'td-hint', text: (o.method === 'transferencia' ? 'Transferencia' : 'Mercado Pago' + (o.mp_payment_id ? ' · pago ' + o.mp_payment_id : '')) + ' · ' + fecha(o.created_at) })));
    panel.appendChild(h('div', { class: 'td-card' },
      h('p', { class: 'td-lbl', text: 'Cliente y entrega' }),
      h('p', { class: 'td-small td-strong', text: a.nombre }),
      h('p', { class: 'td-small', text: o.email + ' · ' + a.telefono }),
      h('p', { class: 'td-small', text: a.calle + ' ' + a.numero + ', ' + a.colonia + ', C.P. ' + a.cp }),
      h('p', { class: 'td-small', text: a.ciudad + ', ' + a.estado }),
      a.referencias ? h('p', { class: 'td-small', text: 'Ref: ' + a.referencias }) : null));
    panel.appendChild(h('div', { class: 'td-lines' },
      o.items.map(function (c) { return h('div', { class: 'td-line' }, h('span', { text: c.name + ' · ' + c.size + ' · ' + c.qty + ' pza' }), h('span', { text: fmt(c.qty * c.price) })); }),
      h('div', { class: 'td-line' }, h('span', { text: 'Envío' }), h('span', { text: fmt(o.shipping) })),
      h('div', { class: 'td-line td-total' }, h('span', { text: 'Total' }), h('span', { text: fmt(o.total) }))));

    var status = h('select', { class: 'td-in', name: 'status' }, Object.keys(ESTADOS).map(function (k) { return h('option', { value: k, text: ESTADOS[k], selected: o.status === k }); }));
    var carrier = h('input', { class: 'td-in', name: 'carrier', value: o.tracking_carrier || 'FedEx', placeholder: 'FedEx', maxlength: 80 });
    var guia = h('input', { class: 'td-in', name: 'guia', value: o.tracking_number || '', maxlength: 80 });
    var nota = h('input', { class: 'td-in', name: 'nota', placeholder: 'Se muestra al cliente en el historial', maxlength: 300 });
    var interna = h('textarea', { class: 'td-in', name: 'interna', rows: 2, maxlength: 1000 });
    interna.value = o.admin_note || '';
    var notify = h('input', { type: 'checkbox', name: 'notify', checked: true });
    var msg = h('div');
    panel.appendChild(h('form', { class: 'td-form', onsubmit: function (e) {
      e.preventDefault();
      var b = e.target.querySelector('button[type=submit]');
      if (status.value === 'cancelado' && o.status !== 'cancelado' && !confirm('¿Cancelar el pedido ' + o.id + '? Las piezas regresan al inventario.')) return;
      b.disabled = true;
      api('admin/pedidos/' + encodeURIComponent(o.id), { method: 'PATCH', body: { status: status.value, tracking_carrier: carrier.value, tracking_number: guia.value, note: nota.value, admin_note: interna.value, notify: notify.checked } })
        .then(function (d) {
          detail(panel, d.pedido, refresh); refresh();
          panel.querySelector('.ad-msg').appendChild(h('p', { class: 'td-ok', role: 'status', text: 'Guardado' + (notify.checked && d.pedido.status !== o.status ? '. Le avisamos al cliente por correo.' : '.') }));
        }, function (er) { b.disabled = false; msg.textContent = ''; msg.appendChild(h('p', { class: 'td-err', role: 'alert', text: er.message })); });
    } },
      h('h3', { class: 'td-h3', text: 'Actualizar' }),
      field('Estado', status, o.status === 'pendiente_pago' && o.method === 'transferencia' ? 'Cuando recibas la transferencia elige “Pago confirmado” o “En preparación”: se manda al cliente la confirmación con los detalles del pedido.' : null),
      h('div', { class: 'td-grid' }, field('Paquetería', carrier), field('Número de guía', guia)),
      field('Nota para el cliente (opcional)', nota),
      field('Nota interna', interna, 'Solo la ve brumaaa'),
      h('label', { class: 'ad-check' }, notify, 'Avisar al cliente por correo si cambia el estado'),
      msg,
      h('div', { class: 'ad-msg' }),
      h('button', { type: 'submit', class: 'td-primary' }, 'Guardar cambios')));
    panel.appendChild(h('a', { class: 'td-link', href: o.link, target: '_blank', rel: 'noopener' }, 'Ver como cliente'));
    if (o.events && o.events.length) {
      panel.appendChild(h('h3', { class: 'td-h3', text: 'Historial' }));
      panel.appendChild(h('ol', { class: 'td-timeline' }, o.events.map(function (e) {
        return h('li', null, h('span', { class: 'td-strong', text: e.statusLabel }), h('span', { class: 'td-hint', text: fecha(e.at) + (e.note ? ' · ' + e.note : '') }));
      })));
    }
  }

  // ---------- inventario ----------
  // Editor de playeras (admin-playeras.js)
  function playerasView(root) {
    if (!window.brumaaaPlayeras) { root.appendChild(h('p', { class: 'td-err', text: 'No se pudo cargar el editor. Recarga la página.' })); return; }
    window.brumaaaPlayeras(root, { h: h, api: api, fmt: fmt });
  }

  // Políticas, avisos y guía de tallas (admin-textos.js)
  function boletinView(root) {
    if (!window.brumaaaBoletin) { root.appendChild(h('p', { class: 'td-err', text: 'No se pudo cargar el boletín. Recarga la página.' })); return; }
    window.brumaaaBoletin(root, { h: h, api: api });
  }
  function textosView(root) {
    if (!window.brumaaaTextos) { root.appendChild(h('p', { class: 'td-err', text: 'No se pudo cargar el editor. Recarga la página.' })); return; }
    window.brumaaaTextos(root, { h: h, api: api });
  }

  function inventarioView(root) {
    root.appendChild(h('p', { class: 'td-hint', text: 'Las piezas de pedidos pendientes de pago ya están apartadas y no aparecen aquí. Si un pedido se cancela, regresan solas.' }));
    root.appendChild(h('p', { class: 'td-hint', text: 'Cuando una talla agotada vuelve a tener piezas, la tienda les escribe sola a quienes pidieron que se les avisara.' }));
    var wrap = h('div', { class: 'ad-inv-wrap' }, h('p', { class: 'td-hint', text: 'Cargando…' }));
    root.appendChild(wrap);
    api('admin/inventario').then(function (d) {
      wrap.textContent = '';
      var TALLAS = ['S', 'M', 'L', 'XL'];
      var rows = d.productos.map(function (p) {
        var price = h('input', { class: 'td-in ad-price', type: 'number', min: 1, step: 1, value: p.price, 'aria-label': 'Precio de ' + p.title, required: true });
        var active = h('input', { type: 'checkbox', checked: !!p.active, 'aria-label': 'Mostrar ' + p.title + ' a la venta' });
        var qs = {};
        var tds = TALLAS.map(function (t) {
          var i = h('input', { class: 'td-in' + ((p.stock[t] || 0) <= 2 ? ' ad-low' : ''), type: 'number', min: 0, step: 1, value: p.stock[t] || 0, 'aria-label': p.title + ' talla ' + t, required: true });
          qs[t] = i;
          var n = ((d.esperando || {})[p.id] || {})[t] || 0;
          return h('td', { 'data-l': t }, i, n ? h('span', { class: 'ad-wait', text: n === 1 ? '1 espera aviso' : n + ' esperan aviso' }) : null);
        });
        return { p: p, price: price, active: active, qs: qs, tr: h('tr', null, h('td', null, h('span', { class: 'td-strong', text: p.title })), h('td', { class: 'ad-p', 'data-l': 'Precio' }, price), tds, h('td', { class: 'ad-a' }, h('label', { class: 'ad-check' }, active, 'A la venta'))) };
      });
      var msg = h('div');
      wrap.appendChild(h('form', { class: 'td-form', onsubmit: function (e) {
        e.preventDefault();
        var body = { productos: rows.map(function (r) { var st = {}; TALLAS.forEach(function (t) { st[t] = +r.qs[t].value; }); return { id: r.p.id, price: +r.price.value, active: r.active.checked, stock: st }; }) };
        api('admin/inventario', { method: 'PUT', body: body }).then(function (r) { A.msg = 'Inventario guardado.' + (r.avisados ? ' Se avisó por correo a ' + (r.avisados === 1 ? '1 persona' : r.avisados + ' personas') + ' que esperaba' + (r.avisados === 1 ? '' : 'n') + ' su talla.' : ''); A.err = ''; render(); }, function (er) { msg.textContent = ''; msg.appendChild(h('p', { class: 'td-err', text: er.message })); });
      } },
        h('table', { class: 'ad-inv' }, h('thead', null, h('tr', null, ['Playera', 'Precio', 'S', 'M', 'L', 'XL', ''].map(function (x) { return h('th', { text: x }); }))), h('tbody', null, rows.map(function (r) { return r.tr; }))),
        note(), msg,
        h('button', { type: 'submit', class: 'td-primary', style: 'align-self:flex-start' }, 'Guardar inventario')));
      A.msg = '';
    }, fail);
  }

  // ---------- ajustes ----------
  function ajustesView(root) {
    var wrap = h('div', { class: 'ad-form' }, h('p', { class: 'td-hint', text: 'Cargando…' }));
    root.appendChild(wrap);
    api('admin/ajustes').then(function (d) {
      var s = d.ajustes;
      wrap.textContent = '';
      function inp(name, val, attrs) { return h('input', Object.assign({ class: 'td-in', name: name, value: val == null ? '' : val }, attrs || {})); }
      var msg = h('div');
      if (!d.correos) wrap.appendChild(h('p', { class: 'td-err', text: 'Los correos todavía no están activos: falta agregar RESEND_API_KEY en Cloudflare.' }));
      wrap.appendChild(h('p', { class: 'td-hint', text: 'Los avisos de pedidos llegan a ' + d.negocio + '.' }));
      wrap.appendChild(h('form', { class: 'td-form', onsubmit: function (e) {
        e.preventDefault();
        var f = e.target;
        api('admin/ajustes', { method: 'PUT', body: { envio_local: f.envio_local.value, envio_nacional: f.envio_nacional.value } })
          .then(function () { A.msg = 'Ajustes guardados.'; render(); }, function (er) { msg.textContent = ''; msg.appendChild(h('p', { class: 'td-err', text: er.message })); });
      } },
        h('h3', { class: 'td-h3', text: 'Envío' }),
        h('div', { class: 'td-grid' },
          field('CDMX y zona metropolitana (MXN)', inp('envio_local', s.envio_local, { type: 'number', min: 0, max: 10000, step: 1, required: true })),
          field('Envíos nacionales (MXN)', inp('envio_nacional', s.envio_nacional, { type: 'number', min: 0, max: 10000, step: 1, required: true }))),
        h('p', { class: 'td-hint', text: 'Una tarifa por pedido, sin importar cuántas playeras. La zona se calcula con el código postal de la dirección (catálogo oficial de SEPOMEX). 0 = envío gratis.' }),
        note(), msg,
        h('button', { type: 'submit', class: 'td-primary', style: 'align-self:flex-start' }, 'Guardar ajustes')));
      A.msg = '';
    }, fail);
  }

  function fail(e) {
    if (e.status === 401 || e.status === 403) return loginView(e.status === 403 ? 'Esta cuenta no tiene acceso de administrador.' : null);
    A.err = e.message;
    app.insertBefore(h('p', { class: 'td-err', role: 'alert', text: e.message }), app.firstChild.nextSibling);
  }

  // Si no se pudo saber quién está conectado, se muestra el inicio de sesión con el aviso
  api('cuenta').then(function (d) { start(d.user); }, function (e) { loginView(e.status === 0 || !e.status ? 'No hay conexión. Revisa tu internet e intenta de nuevo.' : e.message); });
})();
