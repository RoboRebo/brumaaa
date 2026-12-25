/* brumaaa · panel: editor de playeras (fotos, textos, fondo, inventario, orden) */
(function () {
  'use strict';
  var MAX_BYTES = 1800000; // el servidor acepta hasta ~1.9 MB por foto
  var MAX_MAS = 5; // fotos extra por lado (el servidor acepta las mismas)
  var TALLAS = ['S', 'M', 'L', 'XL'];
  var FOTOS = [
    { k: 'gancho', t: 'Colgada en el gancho', d: 'Es la que se ve en el riel de la tienda. Usa un PNG con fondo transparente para que se vea colgada como las demás.' },
    { k: 'frente', t: 'Frente', d: 'Se ve al abrir los detalles de la playera.' },
    { k: 'espalda', t: 'Espalda', d: 'Se ve al tocar “Espalda” en los detalles.' }
  ];

  window.brumaaaPlayeras = function (root, K) {
    var h = K.h, api = K.api, fmt = K.fmt;
    var E = { lista: null, temas: null, edit: null, dirty: false, msg: K.msg || '', err: '' };

    function aviso() {
      return [E.err ? h('p', { class: 'td-err', role: 'alert', text: E.err }) : null, E.msg ? h('p', { class: 'td-ok', role: 'status', text: E.msg }) : null];
    }
    function cargar() {
      root.textContent = '';
      root.appendChild(h('p', { class: 'td-hint', text: 'Cargando playeras…' }));
      return api('admin/playeras').then(function (d) { E.lista = d.playeras; E.temas = d.temas; E.guiaG = d.guiaGeneral; pintarLista(); }, function (e) { root.textContent = ''; root.appendChild(h('p', { class: 'td-err', text: e.message })); });
    }

    // ---------- Lista ----------
    function totalPiezas(p) { return TALLAS.reduce(function (n, t) { return n + (p.stock[t] || 0); }, 0); }
    function vistaPrevia(p, chica) {
      var t = E.temas[p.theme] || E.temas.eggplant;
      return h('div', { class: 'pe-thumb' + (chica ? ' is-sm' : ''), style: 'background:' + t.bg + ';color:' + t.ink },
        p.img && p.img.gancho ? h('img', { src: p.img.gancho, alt: '' }) : h('span', { class: 'pe-thumb-empty', text: 'Sin foto' }));
    }
    function mover(ids, i, d) {
      var j = i + d; if (j < 0 || j >= ids.length) return;
      var x = ids[i]; ids[i] = ids[j]; ids[j] = x;
      E.msg = ''; E.err = '';
      api('admin/playeras/orden', { method: 'PUT', body: { ids: ids } }).then(function (r) { E.lista = r.playeras; E.msg = 'Orden guardado. Así se ven ahora en la tienda.'; pintarLista(); }, function (e) { E.err = e.message; pintarLista(); });
    }
    function pintarLista() {
      root.textContent = '';
      var visibles = E.lista.filter(function (p) { return !p.archived; });
      var ocultas = E.lista.filter(function (p) { return p.archived; });
      root.appendChild(h('div', { class: 'pe-head' },
        h('div', null, h('h2', { class: 'pe-h2', text: 'Playeras' }), h('p', { class: 'td-hint', text: 'El orden de aquí es el orden de la tienda: la primera es la que se ve al entrar.' })),
        h('button', { type: 'button', class: 'td-primary pe-add', onclick: function () { abrir(null); } }, '+ Agregar playera')));
      root.appendChild(h('div', null, aviso()));
      var ids = visibles.map(function (p) { return p.id; });
      root.appendChild(h('div', { class: 'pe-grid' }, visibles.map(function (p, i) {
        return h('article', { class: 'pe-card' },
          h('button', { type: 'button', class: 'pe-open', onclick: function () { abrir(p); }, 'aria-label': 'Editar ' + p.name }, vistaPrevia(p)),
          h('div', { class: 'pe-info' },
            h('span', { class: 'pe-num', text: (i + 1 < 10 ? '0' : '') + (i + 1) }),
            h('span', { class: 'pe-name', text: p.name }),
            h('span', { class: 'td-hint', text: fmt(p.price) + ' · ' + totalPiezas(p) + ' pzas' + (p.guia ? ' · guía propia' : '') + (p.active ? '' : ' · no se vende') })),
          h('div', { class: 'pe-acts' },
            h('button', { type: 'button', class: 'pe-mv', disabled: i === 0, 'aria-label': 'Mover ' + p.name + ' antes', title: 'Mover antes', onclick: function () { mover(ids, i, -1); } }, '←'),
            h('button', { type: 'button', class: 'pe-mv', disabled: i === ids.length - 1, 'aria-label': 'Mover ' + p.name + ' después', title: 'Mover después', onclick: function () { mover(ids, i, 1); } }, '→'),
            h('button', { type: 'button', class: 'td-secondary pe-edit', onclick: function () { abrir(p); } }, 'Editar')));
      })));
      if (ocultas.length) {
        root.appendChild(h('h3', { class: 'td-h3', text: 'Ocultas (no aparecen en la tienda)' }));
        root.appendChild(h('div', { class: 'pe-grid' }, ocultas.map(function (p) {
          return h('article', { class: 'pe-card is-off' },
            h('button', { type: 'button', class: 'pe-open', onclick: function () { abrir(p); }, 'aria-label': 'Editar ' + p.name }, vistaPrevia(p)),
            h('div', { class: 'pe-info' }, h('span', { class: 'pe-name', text: p.name }), h('span', { class: 'td-hint', text: 'Oculta · ' + fmt(p.price) })),
            h('div', { class: 'pe-acts' }, h('button', { type: 'button', class: 'td-secondary pe-edit', onclick: function () { abrir(p); } }, 'Editar')));
        })));
      }
    }

    // ---------- Fotos: se ajustan en el navegador antes de subirlas ----------
    function leerImagen(file) {
      return new Promise(function (ok, no) {
        if (!file || !/^image\//.test(file.type || 'image/')) { no(new Error('Ese archivo no es una foto')); return; }
        var url = URL.createObjectURL(file), im = new Image();
        im.onload = function () { ok(im); setTimeout(function () { URL.revokeObjectURL(url); }, 1000); };
        im.onerror = function () { URL.revokeObjectURL(url); no(new Error('No se pudo abrir la foto. Prueba con JPG o PNG.')); };
        im.src = url;
      });
    }
    function lienzo(im, max) {
      var s = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
      var c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(im.naturalWidth * s)); c.height = Math.max(1, Math.round(im.naturalHeight * s));
      return c;
    }
    function aBlob(c, tipo, q) { return new Promise(function (ok) { c.toBlob(function (b) { ok(b); }, tipo, q); }); }
    function tieneTransparencia(c) {
      var x = c.getContext('2d'), w = c.width, hh = c.height;
      var pts = [[0, 0], [w - 1, 0], [0, hh - 1], [w - 1, hh - 1], [Math.floor(w / 2), 0], [0, Math.floor(hh / 2)]];
      return pts.some(function (p) { return x.getImageData(p[0], p[1], 1, 1).data[3] < 250; });
    }
    // Prepara la foto: tamaño adecuado y peso que el servidor acepte
    // La foto del gancho se cuelga desde su borde de arriba: se quitan las orillas transparentes
    // para que el gancho quede en el cuello, como en las playeras originales
    function sinOrillas(im) {
      var W = im.naturalWidth, H = im.naturalHeight, c = document.createElement('canvas');
      c.width = W; c.height = H;
      var x = c.getContext('2d'); x.drawImage(im, 0, 0);
      var d = x.getImageData(0, 0, W, H).data, x0 = W, y0 = H, x1 = -1, y1 = -1;
      for (var y = 0; y < H; y++) for (var i = 0; i < W; i++) {
        if (d[(y * W + i) * 4 + 3] > 12) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      }
      if (x1 < 0) return null;
      var m = 2; x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(W - 1, x1 + m); y1 = Math.min(H - 1, y1 + m);
      var w = x1 - x0 + 1, hh = y1 - y0 + 1;
      if (w >= W - 4 && hh >= H - 4) return null; // ya viene recortada
      var r = document.createElement('canvas'); r.width = w; r.height = hh;
      r.getContext('2d').drawImage(c, x0, y0, w, hh, 0, 0, w, hh);
      r.naturalWidth = w; r.naturalHeight = hh;
      return r;
    }
    function preparar(file, vista) {
      return leerImagen(file).then(function (im) {
        if (vista === 'gancho') im = sinOrillas(im) || im;
        var max = vista === 'gancho' ? 1400 : 1600, intento = 0;
        function va() {
          var c = lienzo(im, max), x = c.getContext('2d');
          if (vista !== 'gancho') { x.fillStyle = '#DED7C8'; x.fillRect(0, 0, c.width, c.height); }
          x.drawImage(im, 0, 0, c.width, c.height);
          var transp = vista === 'gancho' && tieneTransparencia(c);
          var p = vista === 'gancho' ? aBlob(c, 'image/png').then(function (b) { return b && b.size <= MAX_BYTES ? b : aBlob(c, 'image/webp', 0.9); }) : aBlob(c, 'image/jpeg', 0.86);
          return p.then(function (b) {
            if (b && b.size <= MAX_BYTES) return { blob: b, transp: transp, canvas: c };
            if (++intento > 5) throw new Error('La foto pesa demasiado. Intenta con una más pequeña.');
            max = Math.round(max * 0.8); return va();
          });
        }
        return va();
      });
    }
    // Miniatura para los correos, recortada como las originales
    function miniaturaCorreo(c) {
      var W = 256, H = 244, m = document.createElement('canvas'); m.width = W; m.height = H;
      var x = m.getContext('2d'), s = Math.max(W / c.width, H / c.height), w = c.width * s, hh = c.height * s;
      x.fillStyle = '#DED7C8'; x.fillRect(0, 0, W, H);
      x.drawImage(c, (W - w) / 2, (H - hh) / 2, w, hh);
      return aBlob(m, 'image/jpeg', 0.82);
    }
    // Frente, espalda y las extras se acomodan en un cuadro; la del gancho no (va con fondo transparente)
    function acomodar(origen, vista) {
      if (vista === 'gancho' || !window.brumaaaRecorte) return Promise.resolve(origen);
      return window.brumaaaRecorte(origen);
    }
    function subir(blob) {
      return new Promise(function (ok, no) {
        var r = new FileReader();
        r.onload = function () { ok(String(r.result).split(',')[1] || ''); };
        r.onerror = function () { no(new Error('No se pudo leer la foto')); };
        r.readAsDataURL(blob);
      }).then(function (data) { return api('admin/imagenes', { method: 'POST', body: { data: data } }); }).then(function (d) { return d.url; });
    }

    // ---------- Editor ----------
    function abrir(p) {
      E.msg = ''; E.err = ''; E.dirty = false;
      E.edit = p ? JSON.parse(JSON.stringify(p)) : {
        id: null, name: '', price: 649, color: '', descr: '', material: '100% Algodón Peinado', theme: 'eggplant', archived: false,
        img: { gancho: '', frente: '', espalda: '', correo: '' }, stock: { S: 0, M: 0, L: 0, XL: 0 }, guia: null
      };
      E.edit.img.masFrente = (E.edit.img.masFrente || []).slice(); E.edit.img.masEspalda = (E.edit.img.masEspalda || []).slice();
      E.subiendo = 0;
      pintarEditor();
      window.scrollTo(0, 0);
    }
    function salir() {
      if (E.dirty && !window.confirm('Tienes cambios sin guardar. ¿Salir de todos modos?')) return;
      E.edit = null; E.dirty = false; E.msg = ''; E.err = ''; pintarLista(); window.scrollTo(0, 0);
    }

    function pintarEditor() {
      var P = E.edit, nueva = !P.id;
      root.textContent = '';
      var prev = h('div', { class: 'pe-prev' });
      function actualizarPrevia() {
        var t = E.temas[P.theme] || E.temas.eggplant;
        prev.style.background = t.bg; prev.style.color = t.ink;
        prev.textContent = '';
        prev.appendChild(h('span', { class: 'pe-ghost', style: 'color:' + t.ghost, text: P.name || 'NOMBRE' }));
        prev.appendChild(P.img.gancho ? h('img', { class: 'pe-prev-img', src: P.img.gancho, alt: 'Vista previa de ' + (P.name || 'la playera') }) : h('span', { class: 'pe-prev-empty', text: 'Aquí verás la playera colgada' }));
        prev.appendChild(h('span', { class: 'pe-prev-name', text: P.name || 'Nombre de la playera' }));
        prev.appendChild(h('span', { class: 'pe-prev-meta', text: (P.color ? P.color + ' · ' : '') + fmt(P.price) }));
      }
      function cambio() { E.dirty = true; actualizarPrevia(); }

      // Fotos
      var fotos = h('div', { class: 'pe-fotos' }, FOTOS.map(function (f) {
        var estado = h('p', { class: 'td-hint pe-estado', role: 'status' });
        var file = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/*', class: 'pe-file', 'aria-label': 'Elegir foto: ' + f.t });
        var caja = h('div', { class: 'pe-drop' + (f.k === 'gancho' ? ' is-gancho' : '') });
        var pick = h('button', { type: 'button', class: 'td-secondary pe-pick', onclick: function () { file.click(); } });
        var ajustar = f.k === 'gancho' ? null : h('button', { type: 'button', class: 'td-secondary pe-pick pe-ajustar', onclick: function () { usar(P.img[f.k]); } }, 'Acomodar');
        function pintarCaja() {
          caja.textContent = '';
          pick.textContent = P.img[f.k] ? 'Cambiar foto' : 'Elegir foto';
          if (ajustar) ajustar.hidden = !P.img[f.k];
          if (f.k === 'gancho') { var t = E.temas[P.theme] || E.temas.eggplant; caja.style.background = t.bg; } else caja.style.background = '';
          caja.appendChild(P.img[f.k] ? h('img', { src: P.img[f.k], alt: f.t }) : h('span', { class: 'pe-drop-empty', text: 'Arrastra una foto aquí o toca “Elegir foto”' }));
        }
        function usar(fl) {
          if (!fl) return;
          E.err = '';
          acomodar(fl, f.k).then(function (src) {
            if (!src) { file.value = ''; return; }
            usarListo(src);
          }, function (e) { E.err = e.message; pintarAviso(); file.value = ''; });
        }
        function usarListo(fl) {
          estado.textContent = 'Preparando la foto…'; E.subiendo++; botonGuardar();
          preparar(fl, f.k).then(function (r) {
            estado.textContent = 'Subiendo…';
            var tareas = [subir(r.blob)];
            if (f.k === 'frente') tareas.push(miniaturaCorreo(r.canvas).then(subir));
            return Promise.all(tareas).then(function (urls) {
              P.img[f.k] = urls[0];
              if (urls[1]) P.img.correo = urls[1];
              estado.textContent = f.k === 'gancho' && !r.transp ? 'Lista. Ojo: esta foto no tiene fondo transparente, así que en el riel se verá con su fondo.' : 'Foto lista. Recuerda guardar los cambios.';
              pintarCaja(); if (f.repintar !== pintarCaja) f.repintar(); cambio();
            });
          }).catch(function (e) { estado.textContent = ''; E.err = e.message; pintarAviso(); })
            .then(function () { E.subiendo--; botonGuardar(); file.value = ''; });
        }
        file.addEventListener('change', function () { usar(file.files && file.files[0]); });
        caja.addEventListener('dragover', function (e) { e.preventDefault(); caja.classList.add('is-over'); });
        caja.addEventListener('dragleave', function () { caja.classList.remove('is-over'); });
        caja.addEventListener('drop', function (e) { e.preventDefault(); caja.classList.remove('is-over'); usar(e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]); });
        caja.addEventListener('click', function () { file.click(); });
        pintarCaja();
        f.repintar = pintarCaja;
        return h('div', { class: 'pe-foto' },
          h('span', { class: 'td-lbl', text: f.t }), caja,
          h('span', { class: 'td-hint', text: f.d }),
          ajustar ? h('div', { class: 'pe-picks' }, pick, ajustar) : pick, file, estado,
          f.k === 'frente' || f.k === 'espalda' ? masFotos(f) : null);
      }));

      // Fotos extra de un lado: se ven en la tienda con flechas y puntos debajo de la principal
      function masFotos(f) {
        var k = f.k === 'frente' ? 'masFrente' : 'masEspalda', lado = f.k === 'frente' ? 'de frente' : 'de espalda';
        var lista = h('div', { class: 'pe-mas' });
        var est = h('p', { class: 'td-hint pe-estado', role: 'status' });
        var file = h('input', { type: 'file', multiple: true, accept: 'image/png,image/jpeg,image/webp,image/*', class: 'pe-filemas', 'aria-label': 'Agregar más fotos ' + lado });
        var add = h('button', { type: 'button', class: 'td-secondary pe-pick pe-add', onclick: function () { file.click(); } });
        function pintar() {
          var arr = P.img[k];
          lista.textContent = '';
          arr.forEach(function (u, i) {
            lista.appendChild(h('div', { class: 'pe-mini' },
              h('button', { type: 'button', class: 'pe-mini-img', 'aria-label': 'Acomodar la foto ' + (i + 2) + ' ' + lado, title: 'Acomodar', onclick: function () { reacomodar(i); } },
                h('img', { src: u, alt: 'Foto ' + (i + 2) + ' ' + lado })),
              h('div', { class: 'pe-mini-acts' },
                h('button', { type: 'button', class: 'pe-mini-b', 'aria-label': 'Mover antes la foto ' + (i + 2) + ' ' + lado, disabled: i === 0, onclick: function () { arr.splice(i - 1, 0, arr.splice(i, 1)[0]); pintar(); cambio(); } }, '←'),
                h('button', { type: 'button', class: 'pe-mini-b', 'aria-label': 'Quitar la foto ' + (i + 2) + ' ' + lado, onclick: function () { arr.splice(i, 1); pintar(); cambio(); est.textContent = 'Foto quitada. Recuerda guardar los cambios.'; } }, '×'))));
          });
          add.textContent = arr.length ? 'Agregar más fotos' : 'Agregar fotos';
          add.disabled = arr.length >= MAX_MAS;
          add.hidden = !P.img[f.k];
        }
        function reacomodar(i) {
          var u = P.img[k][i];
          acomodar(u, f.k).then(function (b) {
            if (!b) return;
            est.textContent = 'Preparando la foto…'; E.subiendo++; botonGuardar();
            return preparar(b, f.k).then(function (r) { return subir(r.blob); }).then(function (nu) {
              var j = P.img[k].indexOf(u);
              if (j >= 0) P.img[k][j] = nu;
              est.textContent = 'Foto lista. Recuerda guardar los cambios.'; pintar(); cambio();
            }).catch(function (e) { est.textContent = ''; E.err = e.message; pintarAviso(); })
              .then(function () { E.subiendo--; botonGuardar(); });
          }, function (e) { E.err = e.message; pintarAviso(); });
        }
        function usar(files) {
          files = Array.prototype.slice.call(files || []).filter(function (x) { return /^image\//.test(x.type || 'image/'); });
          var libres = MAX_MAS - P.img[k].length;
          if (!files.length) return;
          if (files.length > libres) { E.err = 'Puedes poner hasta ' + (MAX_MAS + 1) + ' fotos ' + lado + ' (la principal y ' + MAX_MAS + ' más). Se agregarán solo ' + libres + '.'; pintarAviso(); files = files.slice(0, libres); }
          if (!files.length) return;
          est.textContent = files.length > 1 ? 'Preparando ' + files.length + ' fotos…' : 'Preparando la foto…';
          E.subiendo++; botonGuardar();
          // Una por una, en el orden en que se eligieron
          var hechas = 0;
          files.reduce(function (pr, fl) {
            return pr.then(function () {
              return acomodar(fl, f.k).then(function (b) {
                if (!b) return;
                est.textContent = 'Subiendo…';
                return preparar(b, f.k).then(function (r) { return subir(r.blob); }).then(function (u) {
                  if (P.img[k].length < MAX_MAS && P.img[k].indexOf(u) < 0 && u !== P.img[f.k]) P.img[k].push(u);
                  hechas++; pintar(); cambio();
                });
              });
            });
          }, Promise.resolve()).then(function () {
            est.textContent = !hechas ? '' : (hechas > 1 ? 'Fotos listas.' : 'Foto lista.') + ' Recuerda guardar los cambios.';
          }, function (e) { est.textContent = hechas ? 'Se agregaron ' + hechas + '.' : ''; E.err = e.message; pintarAviso(); })
            .then(function () { E.subiendo--; botonGuardar(); file.value = ''; });
        }
        file.addEventListener('change', function () { usar(file.files); });
        lista.addEventListener('dragover', function (e) { e.preventDefault(); });
        lista.addEventListener('drop', function (e) { e.preventDefault(); if (P.img[f.k]) usar(e.dataTransfer && e.dataTransfer.files); });
        var prevRepintar = f.repintar;
        f.repintar = function () { prevRepintar(); pintar(); };
        pintar();
        return h('div', { class: 'pe-masbox' },
          h('span', { class: 'td-lbl', text: 'Más fotos ' + lado + ' (opcional)' }),
          h('span', { class: 'td-hint', text: 'Hasta ' + MAX_MAS + '. En la tienda se ven con flechas, después de la principal. Toca una para acomodarla.' }),
          lista, add, file, est);
      }

      function campo(label, el, hint) { return h('label', { class: 'td-field' }, h('span', { class: 'td-lbl', text: label }), el, hint ? h('span', { class: 'td-hint', text: hint }) : null); }
      function texto(k, attrs) {
        var i = h('input', Object.assign({ class: 'td-in', value: P[k] == null ? '' : P[k] }, attrs || {}));
        i.addEventListener('input', function () { P[k] = attrs && attrs.type === 'number' ? +i.value : i.value; cambio(); });
        return i;
      }
      var descr = h('textarea', { class: 'td-in', rows: 3, maxlength: 300 }); descr.value = P.descr || '';
      descr.addEventListener('input', function () { P.descr = descr.value; cambio(); });

      // Fondo
      var fondos = h('div', { class: 'pe-temas', role: 'radiogroup', 'aria-label': 'Fondo en la tienda' }, Object.keys(E.temas).map(function (k) {
        var t = E.temas[k];
        var r = h('input', { type: 'radio', name: 'pe-tema', value: k, checked: P.theme === k });
        r.addEventListener('change', function () { P.theme = k; FOTOS[0].repintar(); cambio(); });
        return h('label', { class: 'pe-tema' }, r, h('span', { class: 'pe-sw', style: 'background:' + t.bg }), h('span', { text: t.nombre }));
      }));

      // Inventario
      var inv = h('div', { class: 'pe-inv' }, TALLAS.map(function (t) {
        var i = h('input', { class: 'td-in', type: 'number', min: 0, step: 1, value: P.stock[t] || 0, inputmode: 'numeric', 'aria-label': 'Piezas talla ' + t });
        i.addEventListener('input', function () { P.stock[t] = +i.value; E.dirty = true; });
        return h('label', { class: 'td-field' }, h('span', { class: 'td-lbl', text: 'Talla ' + t }), i);
      }));

      // Guía de tallas propia (para cortes distintos); si no, la tienda usa la general
      var TALLAS_G = Object.keys(P.stock);
      var guardada = P.guia;
      function copiaGeneral() {
        var g = E.guiaG || { unidad: 'cm', columnas: ['Ancho de pecho', 'Largo'], filas: {}, cuerpo: '' };
        var filas = {};
        TALLAS_G.forEach(function (t) { filas[t] = g.columnas.map(function (_, i) { return ((g.filas || {})[t] || [])[i] || ''; }); });
        return { corte: '', unidad: g.unidad || 'cm', columnas: g.columnas.slice(), filas: filas, cuerpo: g.cuerpo || '' };
      }
      var guiaCaja = h('div', { class: 'pe-guia' });
      var guiaChk = h('input', { type: 'checkbox', checked: !!P.guia });
      function pintarGuia() {
        guiaCaja.textContent = '';
        if (!P.guia) {
          guiaCaja.appendChild(h('p', { class: 'td-hint', text: E.guiaG && E.guiaG.publicada
            ? 'Sin marcar, esta playera muestra la guía general de la tienda (Panel → Textos → Guía de tallas). Márcala solo si tiene un corte distinto, como oversize o crop.'
            : 'Sin marcar, esta playera usa la guía general, que todavía está vacía (Panel → Textos → Guía de tallas). Márcala solo si esta playera tiene un corte distinto.' }));
          return;
        }
        var G = P.guia;
        if (!G.filas) G.filas = {};
        TALLAS_G.forEach(function (t) { if (!Array.isArray(G.filas[t])) G.filas[t] = G.columnas.map(function () { return ''; }); });
        var corte = h('input', { class: 'td-in', maxlength: 40, value: G.corte || '', placeholder: 'Ej. Oversize' });
        corte.addEventListener('input', function () { G.corte = corte.value; E.dirty = true; });
        var nota = h('textarea', { class: 'td-in', rows: 4, maxlength: 5000, placeholder: 'Opcional. Por ejemplo, cómo medir o cómo le queda este corte.' });
        nota.value = G.cuerpo || '';
        nota.addEventListener('input', function () { G.cuerpo = nota.value; E.dirty = true; });
        guiaCaja.appendChild(h('p', { class: 'td-hint', text: 'Empieza con las medidas de la guía general: cambia solo lo que sea distinto en esta playera.' }));
        guiaCaja.appendChild(campo('Nombre del corte (opcional)', corte, 'Aparece en el título: “Guía de tallas · Oversize”.'));
        guiaCaja.appendChild(window.brumaaaTablaTallas ? window.brumaaaTablaTallas(h, G, TALLAS_G, function () { E.dirty = true; }) : h('p', { class: 'td-err', text: 'No se pudo cargar la tabla. Recarga la página.' }));
        guiaCaja.appendChild(h('span', { class: 'td-lbl', text: 'Notas (opcional)' }));
        if (window.brumaaaBarraFormato) guiaCaja.appendChild(window.brumaaaBarraFormato(h, nota));
        guiaCaja.appendChild(nota);
      }
      guiaChk.addEventListener('change', function () {
        if (guiaChk.checked) P.guia = guardada || copiaGeneral();
        else { guardada = P.guia; P.guia = null; }
        E.dirty = true; pintarGuia();
      });
      pintarGuia();

      var mostrar = null;
      if (!nueva) {
        mostrar = h('input', { type: 'checkbox', checked: !P.archived });
        mostrar.addEventListener('change', function () { P.archived = !mostrar.checked; E.dirty = true; });
      }

      var avisoBox = h('div');
      function pintarAviso() { avisoBox.textContent = ''; aviso().forEach(function (x) { if (x) avisoBox.appendChild(x); }); }
      var guardar = h('button', { type: 'submit', class: 'td-primary' }, nueva ? 'Agregar a la tienda' : 'Guardar cambios');
      function botonGuardar() { guardar.disabled = E.subiendo > 0 || E.guardando; guardar.textContent = E.subiendo > 0 ? 'Esperando fotos…' : E.guardando ? 'Guardando…' : nueva ? 'Agregar a la tienda' : 'Guardar cambios'; }

      var form = h('form', { class: 'pe-form', novalidate: true, onsubmit: function (e) {
        e.preventDefault();
        E.err = ''; E.msg = '';
        var G = P.guia;
        var faltaGuia = !G ? '' : G.columnas.some(function (c) { return !String(c).trim(); }) ? 'Ponle nombre a cada medida de la guía de tallas (o quita las que no uses)'
          : !TALLAS_G.some(function (t) { return (G.filas[t] || []).some(function (v) { return String(v).trim(); }); }) ? 'Llena al menos una medida de la guía de tallas, o desmarca “Esta playera tiene su propia guía de tallas”' : '';
        var falta = !P.name.trim() ? 'Escribe el nombre de la playera' : !(P.price >= 1) ? 'Escribe un precio válido'
          : !P.img.gancho ? 'Falta la foto de la playera colgada' : !P.img.frente ? 'Falta la foto de frente' : !P.img.espalda ? 'Falta la foto de espalda' : faltaGuia;
        if (falta) { E.err = falta; pintarAviso(); avisoBox.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
        E.guardando = true; botonGuardar();
        var body = { name: P.name.trim(), price: P.price, color: P.color, descr: P.descr, material: P.material, theme: P.theme, img: P.img, stock: P.stock, archived: P.archived, guia: P.guia };
        api(nueva ? 'admin/playeras' : 'admin/playeras/' + P.id, { method: nueva ? 'POST' : 'PUT', body: body }).then(function (d) {
          E.lista = d.playeras; E.guiaG = d.guiaGeneral || E.guiaG; E.edit = null; E.dirty = false; E.guardando = false;
          E.msg = nueva ? 'Listo: ' + body.name + ' ya está en la tienda.' : P.archived ? 'Guardado. ' + body.name + ' quedó oculta.' : 'Guardado. Los cambios ya se ven en la tienda.';
          pintarLista(); window.scrollTo(0, 0);
        }, function (er) { E.guardando = false; botonGuardar(); E.err = er.message; pintarAviso(); avisoBox.scrollIntoView({ block: 'center', behavior: 'smooth' }); });
      } },
        h('section', { class: 'pe-sec' }, h('h3', { class: 'td-h3', text: '1. Fotos' }), fotos),
        h('section', { class: 'pe-sec' }, h('h3', { class: 'td-h3', text: '2. Datos' }),
          h('div', { class: 'td-grid' },
            campo('Nombre', texto('name', { maxlength: 40, required: true, placeholder: 'Ej. ORIGEN' }), 'Así aparece en la tienda y en los correos.'),
            campo('Precio (MXN)', texto('price', { type: 'number', min: 1, step: 1, required: true, inputmode: 'numeric' })),
            campo('Color de la prenda', texto('color', { maxlength: 60, placeholder: 'Ej. Beige Hueso' })),
            campo('Material', texto('material', { maxlength: 80 }))),
          campo('Descripción', descr, 'Se ve en los detalles de la playera.')),
        h('section', { class: 'pe-sec' }, h('h3', { class: 'td-h3', text: '3. Fondo en la tienda' }), h('p', { class: 'td-hint', text: 'Es el color de toda la sección cuando esta playera está al frente.' }), fondos),
        h('section', { class: 'pe-sec' }, h('h3', { class: 'td-h3', text: '4. Inventario' }), inv),
        h('section', { class: 'pe-sec' }, h('h3', { class: 'td-h3', text: '5. Guía de tallas' }),
          h('label', { class: 'ad-check' }, guiaChk, h('span', { text: 'Esta playera tiene su propia guía de tallas' })), guiaCaja),
        mostrar ? h('section', { class: 'pe-sec' }, h('h3', { class: 'td-h3', text: '6. ¿Se ve en la tienda?' }),
          h('label', { class: 'ad-check' }, mostrar, h('span', { text: 'Mostrar esta playera en la tienda' })),
          h('p', { class: 'td-hint', text: 'Si la ocultas, deja de aparecer en la tienda pero no se borra: la puedes volver a mostrar cuando quieras.' })) : null,
        avisoBox,
        h('div', { class: 'pe-bar' }, guardar, h('button', { type: 'button', class: 'td-secondary', onclick: salir }, 'Cancelar')),
        !nueva && P.archived ? h('section', { class: 'pe-danger' },
          h('h3', { class: 'td-h3', text: 'Eliminar playera' }),
          h('p', { class: 'td-hint', text: 'Se borra para siempre. Los pedidos que ya se hicieron con ella no se pierden.' }),
          h('button', { type: 'button', class: 'td-secondary', onclick: function () {
            if (!window.confirm('¿Eliminar ' + P.name + ' para siempre? Esto no se puede deshacer.')) return;
            api('admin/playeras/' + P.id, { method: 'DELETE' }).then(function (d) { E.lista = d.playeras; E.guiaG = d.guiaGeneral || E.guiaG; E.edit = null; E.dirty = false; E.msg = P.name + ' se eliminó.'; pintarLista(); window.scrollTo(0, 0); },
              function (er) { E.err = er.message; pintarAviso(); });
          } }, 'Eliminar para siempre')) : null);

      root.appendChild(h('button', { type: 'button', class: 'td-link pe-back', onclick: salir }, '← Volver a playeras'));
      root.appendChild(h('h2', { class: 'pe-h2', text: nueva ? 'Nueva playera' : 'Editar ' + P.name }));
      root.appendChild(h('div', { class: 'pe-layout' }, form, h('aside', { class: 'pe-side' }, h('span', { class: 'td-lbl', text: 'Así se verá en la tienda' }), prev)));
      actualizarPrevia(); pintarAviso(); botonGuardar();
    }

    // El panel pregunta esto antes de cambiar de pestaña
    window.brumaaaPlayerasSalir = function () {
      if (E.edit && E.dirty && !window.confirm('Tienes cambios sin guardar en la playera. ¿Salir de todos modos?')) return false;
      E.edit = null; E.dirty = false; return true;
    };
    window.onbeforeunload = function (e) { if (E.edit && E.dirty) { e.preventDefault(); e.returnValue = ''; return ''; } };
    cargar();
  };
})();
