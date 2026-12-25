/* brumaaa · panel: acomodar una foto dentro de un cuadro antes de subirla.
   window.brumaaaRecorte(origen) → Promise<Blob | null>
   origen: un archivo elegido o la dirección de una foto que ya está en la tienda.
   Devuelve la foto cuadrada (JPG) o null si se canceló. */
(function () {
  'use strict';
  var LADO = 1600; // tamaño final en pixeles
  var FONDOS = [
    { c: '#DED7C8', n: 'Turtledove' }, { c: '#AF9294', n: 'Deauville Mauve' }, { c: '#613F4C', n: 'Crushed Violets' },
    { c: '#643A4C', n: 'Eggplant' }, { c: '#352B30', n: 'Black Hole' }
  ];

  function h(tag, attrs) {
    var el = document.createElement(tag);
    for (var k in attrs || {}) {
      var v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'text') el.textContent = v;
      else if (k === 'class') el.className = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    (function poner(lista) {
      for (var i = 0; i < lista.length; i++) {
        var c = lista[i];
        if (c == null || c === false) continue;
        if (Array.isArray(c)) poner(c); else el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
      }
    })(Array.prototype.slice.call(arguments, 2));
    return el;
  }

  function cargar(origen) {
    return new Promise(function (ok, no) {
      var im = new Image(), url = null;
      im.onload = function () { ok(im); if (url) setTimeout(function () { URL.revokeObjectURL(url); }, 1000); };
      im.onerror = function () { if (url) URL.revokeObjectURL(url); no(new Error('No se pudo abrir la foto. Prueba con JPG o PNG.')); };
      if (typeof origen === 'string') im.src = origen;
      else { url = URL.createObjectURL(origen); im.src = url; }
    });
  }

  window.brumaaaRecorte = function (origen) {
    return cargar(origen).then(function (im) {
      return new Promise(function (listo) {
        var W = im.naturalWidth, H = im.naturalHeight;
        // Escala relativa al cuadro: 1 = la foto completa cabe (con margen); "llenar" = cubre todo el cuadro
        var llenar = Math.max(W, H) / Math.min(W, H);
        var S = { z: llenar, x: 0, y: 0, fondo: FONDOS[0].c };
        var vista = h('canvas', { class: 'rc-canvas', width: 720, height: 720, tabindex: '0', role: 'img', 'aria-label': 'Foto en el cuadro. Arrástrala para moverla; con las flechas del teclado también se mueve.' });
        var ctx = vista.getContext('2d');
        var zoom = h('input', { type: 'range', class: 'rc-zoom', min: '0', max: '1000', step: '1', 'aria-label': 'Tamaño de la foto' });
        var ZMIN = 1, ZMAX = Math.max(llenar * 3, 3);
        function zDeRango(v) { return ZMIN * Math.pow(ZMAX / ZMIN, v / 1000); }
        function rangoDeZ(z) { return Math.round(1000 * Math.log(z / ZMIN) / Math.log(ZMAX / ZMIN)); }

        // Tamaño de la foto dentro de un cuadro de lado L
        function medidas(L) {
          var base = L / Math.max(W, H) * S.z;
          return { w: W * base, h: H * base };
        }
        // No deja que la foto se salga más de lo necesario: si es más grande que el cuadro, no quedan huecos
        function limitar() {
          var m = medidas(1);
          var mx = Math.abs(m.w - 1) / 2, my = Math.abs(m.h - 1) / 2;
          S.x = Math.max(-mx, Math.min(mx, S.x));
          S.y = Math.max(-my, Math.min(my, S.y));
        }
        function dibujar(c, L) {
          var x = c.getContext('2d'), m = medidas(L);
          x.fillStyle = S.fondo; x.fillRect(0, 0, L, L);
          x.imageSmoothingQuality = 'high';
          x.drawImage(im, (L - m.w) / 2 + S.x * L, (L - m.h) / 2 + S.y * L, m.w, m.h);
        }
        function pintar() { limitar(); dibujar(vista, vista.width); zoom.value = String(rangoDeZ(S.z)); fondos.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-c') === S.fondo ? 'true' : 'false'); }); }

        // Arrastrar con el mouse o el dedo; pellizcar para acercar en celular
        var puntos = {}, inicio = null;
        function lado() { return vista.getBoundingClientRect().width || 1; }
        vista.addEventListener('pointerdown', function (e) {
          vista.setPointerCapture(e.pointerId);
          puntos[e.pointerId] = { x: e.clientX, y: e.clientY };
          inicio = null;
        });
        vista.addEventListener('pointermove', function (e) {
          var p = puntos[e.pointerId]; if (!p) return;
          var ids = Object.keys(puntos);
          if (ids.length === 2) {
            var o = puntos[ids[0] == e.pointerId ? ids[1] : ids[0]];
            var d = Math.hypot(e.clientX - o.x, e.clientY - o.y);
            if (!inicio) inicio = { d: d, z: S.z };
            else S.z = Math.max(ZMIN, Math.min(ZMAX, inicio.z * d / Math.max(1, inicio.d)));
          } else {
            S.x += (e.clientX - p.x) / lado(); S.y += (e.clientY - p.y) / lado();
          }
          p.x = e.clientX; p.y = e.clientY;
          pintar();
        });
        function soltar(e) { delete puntos[e.pointerId]; inicio = null; }
        vista.addEventListener('pointerup', soltar); vista.addEventListener('pointercancel', soltar);
        vista.addEventListener('wheel', function (e) { e.preventDefault(); S.z = Math.max(ZMIN, Math.min(ZMAX, S.z * Math.exp(-e.deltaY / 500))); pintar(); }, { passive: false });
        vista.addEventListener('keydown', function (e) {
          var paso = e.shiftKey ? 0.05 : 0.01, k = e.key;
          if (k === 'ArrowLeft') S.x -= paso; else if (k === 'ArrowRight') S.x += paso;
          else if (k === 'ArrowUp') S.y -= paso; else if (k === 'ArrowDown') S.y += paso;
          else if (k === '+' || k === '=') S.z = Math.min(ZMAX, S.z * 1.05); else if (k === '-') S.z = Math.max(ZMIN, S.z / 1.05);
          else return;
          e.preventDefault(); pintar();
        });
        zoom.addEventListener('input', function () { S.z = zDeRango(+zoom.value); pintar(); });

        var fondos = h('div', { class: 'rc-fondos', role: 'group', 'aria-label': 'Color del margen' }, FONDOS.map(function (f) {
          return h('button', { type: 'button', class: 'rc-fondo', 'data-c': f.c, style: 'background:' + f.c, 'aria-label': 'Margen ' + f.n, title: f.n, onclick: function () { S.fondo = f.c; pintar(); } });
        }));

        var dlg = h('dialog', { class: 'td rc', 'aria-labelledby': 'rcTit' });
        function cerrar(v) { if (!dlg.open) return; dlg.close(); dlg.remove(); listo(v); }
        dlg.addEventListener('cancel', function (e) { e.preventDefault(); cerrar(null); });
        var usar = h('button', { type: 'button', class: 'td-primary', onclick: function () {
          usar.disabled = true; usar.textContent = 'Preparando…';
          var L = Math.min(LADO, Math.max(600, Math.round(Math.min(W, H) * S.z))), c = document.createElement('canvas');
          c.width = c.height = L; dibujar(c, L);
          c.toBlob(function (b) { cerrar(b); }, 'image/jpeg', 0.92);
        } }, 'Usar foto');
        dlg.appendChild(h('div', { class: 'rc-in' },
          h('h2', { class: 'td-h3 rc-h', id: 'rcTit', text: 'Acomodar foto' }),
          h('p', { class: 'td-hint', text: 'Así se verá en la tienda. Arrástrala para moverla y usa la barra para hacerla más grande o más chica.' }),
          h('div', { class: 'rc-marco' }, vista),
          h('label', { class: 'rc-fila' }, h('span', { class: 'td-lbl', text: 'Tamaño' }), zoom),
          h('div', { class: 'rc-rap' },
            h('button', { type: 'button', class: 'td-secondary rc-mini', onclick: function () { S.z = llenar; S.x = S.y = 0; pintar(); } }, 'Llenar el cuadro'),
            h('button', { type: 'button', class: 'td-secondary rc-mini', onclick: function () { S.z = 1; S.x = S.y = 0; pintar(); } }, 'Foto completa')),
          h('div', { class: 'rc-fila' }, h('span', { class: 'td-lbl', text: 'Margen' }), fondos),
          h('div', { class: 'rc-bar' }, usar, h('button', { type: 'button', class: 'td-secondary', onclick: function () { cerrar(null); } }, 'Cancelar'))));
        document.body.appendChild(dlg);
        pintar();
        dlg.showModal();
        vista.focus();
      });
    });
  };
})();
