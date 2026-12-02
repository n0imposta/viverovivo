// Capa de datos: catálogo en data/plantas.json y ejemplares en data/ejemplares.json (sin base de datos externa).
window.BV = (function () {
  const cfg = window.BV_CONFIG || {};
  const cache = {};
  async function json(ruta) {
    if (!cache[ruta]) {
      cache[ruta] = fetch(ruta, { cache: 'no-cache' }).then((r) => {
        if (!r.ok) throw new Error('No se pudo cargar ' + ruta);
        return r.json();
      });
    }
    return cache[ruta];
  }

  async function especies() {
    return (await json('/data/plantas.json')).slice().sort((a, b) => (a.orden || 0) - (b.orden || 0));
  }
  async function especie(slug) {
    return (await json('/data/plantas.json')).find((p) => p.slug === slug) || null;
  }
  async function ejemplar(codigo) {
    try {
      const e = (await json('/data/ejemplares.json')).find((x) => x.codigo === codigo);
      return e ? { codigo: e.codigo, especie_slug: e.especie_slug, fecha_propagacion: e.fecha_propagacion, estado: e.estado } : null;
    } catch (err) { return null; }
  }

  const MAPA = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, (c) => MAPA[c]); }

  // Solo permite rutas locales o https para imágenes (evita javascript: u otros esquemas).
  function urlSegura(u) {
    if (!u) return '';
    const s = String(u).trim();
    if (s.startsWith('/') && !s.startsWith('//')) return s;
    try { const x = new URL(s); return x.protocol === 'https:' ? x.href : ''; } catch (e) { return ''; }
  }

  function fecha(f) {
    if (!f) return '';
    const d = new Date(f + 'T12:00:00');
    return isNaN(d) ? esc(f) : d.toLocaleDateString('es-CL', { day: 'numeric', month: 'long', year: 'numeric' });
  }

  function precio(p) {
    return (p == null || p === '') ? '' : '$' + Number(p).toLocaleString('es-CL');
  }

  // Enlaces de contacto según config.js
  function contacto() {
    document.querySelectorAll('[data-wa]').forEach((a) => {
      if (cfg.WHATSAPP) a.href = 'https://wa.me/' + encodeURIComponent(cfg.WHATSAPP) + (a.dataset.wa ? '?text=' + encodeURIComponent(a.dataset.wa) : '');
    });
    document.querySelectorAll('[data-ig]').forEach((a) => {
      if (cfg.INSTAGRAM) { a.href = 'https://instagram.com/' + encodeURIComponent(cfg.INSTAGRAM); a.textContent = 'Instagram @' + cfg.INSTAGRAM; }
      else a.parentElement && a.classList.add('oculto');
    });
    document.querySelectorAll('[data-mail]').forEach((a) => {
      if (cfg.EMAIL) { a.href = 'mailto:' + cfg.EMAIL; a.textContent = cfg.EMAIL; }
      else a.classList.add('oculto');
    });
    const y = document.getElementById('anio');
    if (y) y.textContent = new Date().getFullYear();
  }

  const ICONO_HOJA = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2 L17 9 H15 L19 15 H13 V22 H11 V15 H5 L9 9 H7 Z"/></svg>';

  function tarjeta(p) {
    const foto = urlSegura(p.foto);
    const chips = [];
    if (p.estado_conservacion) chips.push('<span class="chip chip-cobre">' + esc(p.estado_conservacion.split('(')[0].trim()) + '</span>');
    chips.push('<span class="chip chip-gris">' + esc(p.tipo) + '</span>');
    if (p.medicinal) chips.push('<span class="chip">Medicinal tradicional</span>');
    chips.push(p.disponible ? '<span class="chip">Disponible</span>' : '<span class="chip chip-gris">Próximamente</span>');
    return '<a class="tarjeta" href="/especie/' + encodeURIComponent(p.slug) + '">' +
      '<div class="tarjeta-img">' + (foto ? '<img src="' + esc(foto) + '" alt="' + esc(p.nombre) + '" loading="lazy">' : ICONO_HOJA) + '</div>' +
      '<div class="tarjeta-cuerpo"><div class="chips">' + chips.join('') + '</div>' +
      '<h3>' + esc(p.nombre) + '</h3><p class="cientifico">' + esc(p.cientifico) + (p.nombre_alt ? ' · ' + esc(p.nombre_alt) : '') + '</p>' +
      '<p class="muted">' + esc(p.descripcion).slice(0, 140) + (String(p.descripcion || '').length > 140 ? '…' : '') + '</p>' +
      (p.disponible && p.precio ? '<p><strong>' + precio(p.precio) + '</strong></p>' : '') +
      '</div></a>';
  }

  function tarjetaDestacada(p) {
    const foto = urlSegura(p.foto);
    return '<a class="tarjeta tarjeta-destacada" href="/especie/' + encodeURIComponent(p.slug) + '">' +
      '<div class="tarjeta-img">' + (foto ? '<img src="' + esc(foto) + '" alt="' + esc(p.nombre) + '" loading="lazy">' : ICONO_HOJA) + '</div>' +
      '<div class="tarjeta-cuerpo"><div class="chips"><span class="chip chip-cobre">Especie insignia · amenazada</span></div>' +
      '<h3>' + esc(p.nombre) + '</h3><p class="cientifico">' + esc(p.cientifico) + '</p>' +
      '<p>' + esc(p.descripcion) + '</p><p><strong style="color:#fff">Ver su ficha de cuidados →</strong></p></div></a>';
  }

  return { cfg, especies, especie, ejemplar, esc, urlSegura, fecha, precio, contacto, tarjeta, tarjetaDestacada, ICONO_HOJA };
})();
