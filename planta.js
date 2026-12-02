(async function () {
  BV.contacto();
  const main = document.getElementById('ficha');
  const esc = BV.esc;

  // Rutas: /especie/<slug>, /arbol/<codigo>, o planta?e=<slug> / ?id=<codigo>
  const partes = location.pathname.split('/').filter(Boolean);
  const qs = new URLSearchParams(location.search);
  let slug = qs.get('e');
  let codigo = qs.get('id');
  if (partes[0] === 'especie' && partes[1]) slug = decodeURIComponent(partes[1]);
  if (partes[0] === 'arbol' && partes[1]) codigo = decodeURIComponent(partes[1]).toUpperCase();

  const ICO = {
    luz: 'M12 3v2M12 19v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M3 12h2M19 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8',
    riego: 'M12 3c3 4 6 7.5 6 11a6 6 0 0 1-12 0c0-3.5 3-7 6-11z',
    sustrato: 'M3 20h18M6 20c0-4 3-6 6-6s6 2 6 6M12 14V6M12 6c-2-2-5-2-6 0M12 6c2-2 5-2 6 0',
    manejo: 'M6 6a2 2 0 1 0 0 .1M6 18a2 2 0 1 0 0 .1M8 7l12 10M8 17L20 7',
    clima: 'M14 14.8V4a2 2 0 0 0-4 0v10.8a4 4 0 1 0 4 0z'
  };
  const icono = (d) => '<span class="ico"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="' + d + '"/></svg></span>';

  function noEncontrada(msg) {
    document.title = 'Ficha no encontrada · Vivero Bosque Vivo';
    main.innerHTML = '<div class="bloque"><h1 class="titulo-sec" style="font-size:32px">No encontramos esta ficha</h1><p class="muted" style="margin-bottom:20px">' + esc(msg) + '</p><a class="btn btn-verde" href="/catalogo">Ver el catálogo</a></div>';
  }

  const SALUD = { Excelente: '#4E6E37', Buena: '#5E7F45', Regular: '#B5713A', Mala: '#A3311F' };

  function lineaTiempo(ej) {
    const hitos = [];
    if (ej.fecha_propagacion) hitos.push({ fecha: ej.fecha_propagacion, titulo: 'Propagado en el vivero', texto: 'Nace en el vivero Bosque Vivo, en Cochamó.', autor: 'vivero' });
    if (ej.fecha_entrega) hitos.push({ fecha: ej.fecha_entrega, titulo: 'Entregado a su custodio', texto: ej.custodio ? 'Ahora lo cuida ' + ej.custodio + '.' : '', autor: 'vivero' });
    (ej.seguimiento || []).forEach((s) => hitos.push({
      fecha: s.fecha, titulo: s.titulo || (s.autor === 'comunidad' ? 'Reporte de su custodio' : 'Registro del vivero'),
      texto: s.texto || '', altura: s.altura_cm, salud: s.salud, foto: s.foto, autor: s.autor
    }));
    hitos.sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || '')));
    if (!hitos.length) return '<p class="muted">Todavía no hay registros. ¡Sé el primero en contar cómo va este árbol!</p>';
    return '<ol class="linea">' + hitos.map((h) => {
      const foto = BV.urlSegura(h.foto);
      return '<li><span class="punto' + (h.autor === 'comunidad' ? ' com' : '') + '"></span><div>' +
        '<p class="small muted">' + (BV.fecha(h.fecha) || 'Sin fecha') + (h.autor === 'comunidad' ? ' · Comunidad' : ' · Vivero') + '</p>' +
        '<h3>' + esc(h.titulo) + '</h3>' +
        (h.altura || h.salud ? '<p class="chips" style="margin:6px 0">' + (h.altura ? '<span class="chip">' + esc(h.altura) + ' cm de altura</span>' : '') +
          (h.salud ? '<span class="chip" style="background:#fff;border:1px solid ' + (SALUD[h.salud] || '#ccc') + ';color:' + (SALUD[h.salud] || '#333') + '">Salud: ' + esc(h.salud) + '</span>' : '') + '</p>' : '') +
        (h.texto ? '<p>' + esc(h.texto) + '</p>' : '') +
        (foto ? '<img class="linea-foto" src="' + esc(foto) + '" alt="Foto del registro" loading="lazy">' : '') +
        '</div></li>';
    }).join('') + '</ol>';
  }

  function formularioReporte(ej, p) {
    return '<section class="bloque" id="reportar"><h2>Cuéntanos cómo va este árbol</h2>' +
      '<p class="muted" style="margin-bottom:16px">Tu reporte se publica en esta ficha después de que el vivero lo revise.</p>' +
      '<form class="form-reporte" id="form-reporte" novalidate>' +
      '<div class="campo"><label for="r-alias">Tu nombre o apodo</label><input id="r-alias" maxlength="40" required autocomplete="nickname"></div>' +
      '<div class="dos-col"><div class="campo"><label for="r-altura">Altura aproximada (cm)</label><input id="r-altura" type="number" min="1" max="5000" inputmode="numeric"></div>' +
      '<div class="campo"><label for="r-salud">¿Cómo se ve?</label><select id="r-salud"><option>Excelente</option><option selected>Buena</option><option>Regular</option><option>Mala</option></select></div></div>' +
      '<div class="campo"><label for="r-texto">Comentario</label><textarea id="r-texto" maxlength="600" required placeholder="Ej: brotaron hojas nuevas, lo trasplanté al jardín…"></textarea></div>' +
      '<div class="trampa" aria-hidden="true"><label for="r-sitio">No completar</label><input id="r-sitio" tabindex="-1" autocomplete="off"></div>' +
      '<p class="adm-error oculto" id="r-error" role="alert"></p>' +
      '<button class="btn btn-verde" type="submit" id="r-enviar">Enviar reporte</button></form></section>';
  }

  async function enviarReporte(ej, p) {
    const form = document.getElementById('form-reporte');
    const err = document.getElementById('r-error');
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const datos = {
        codigo: ej.codigo, alias: form.querySelector('#r-alias').value.trim(),
        altura_cm: form.querySelector('#r-altura').value ? parseInt(form.querySelector('#r-altura').value, 10) : null,
        salud: form.querySelector('#r-salud').value, texto: form.querySelector('#r-texto').value.trim(),
        sitio: form.querySelector('#r-sitio').value
      };
      if (!datos.alias || !datos.texto) { err.textContent = 'Escribe tu nombre y un comentario.'; err.classList.remove('oculto'); return; }
      const boton = document.getElementById('r-enviar');
      boton.disabled = true;
      try {
        const r = await fetch('/api/reporte', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos) });
        if (r.status === 404 || r.status === 405 || r.status === 501) throw new Error('sin-api');
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error || 'No se pudo enviar.');
        form.outerHTML = '<p class="prep"><strong>¡Gracias!</strong> Recibimos tu reporte. Lo publicaremos en esta ficha después de revisarlo.</p>';
      } catch (e) {
        if (e.message === 'sin-api') {
          // Sin servidor de reportes: se envía por WhatsApp
          const txt = 'Reporte del árbol ' + ej.codigo + ' (' + p.nombre + ')\nNombre: ' + datos.alias + (datos.altura_cm ? '\nAltura: ' + datos.altura_cm + ' cm' : '') + '\nSalud: ' + datos.salud + '\n' + datos.texto;
          if (BV.cfg.WHATSAPP) { location.href = 'https://wa.me/' + encodeURIComponent(BV.cfg.WHATSAPP) + '?text=' + encodeURIComponent(txt); return; }
          err.textContent = 'Por ahora no podemos recibir reportes en línea. Escríbenos por nuestras redes.';
        } else err.textContent = e.message;
        err.classList.remove('oculto');
      } finally { boton.disabled = false; }
    });
  }

  try {
    let ej = null;
    if (codigo) {
      ej = await BV.ejemplar(codigo);
      if (!ej) return noEncontrada('El código ' + codigo + ' no está registrado. Revisa la etiqueta o escríbenos.');
      slug = ej.especie_slug;
    }
    if (!slug) return noEncontrada('Falta indicar la especie.');
    const p = await BV.especie(slug);
    if (!p) return noEncontrada('Esta especie no está en nuestro catálogo.');

    document.title = (ej ? ej.codigo + ' · ' : '') + p.nombre + ' · Vivero Bosque Vivo';
    let foto = BV.urlSegura(p.foto);
    let credito = p.foto_credito || '';
    let enlace = BV.urlSegura(p.foto_enlace);
    if (!foto) {
      const w = await BV.fotoWiki(p.cientifico);
      if (w) { foto = BV.urlSegura(w.foto); credito = w.foto_credito; enlace = BV.urlSegura(w.foto_enlace); }
    }

    const cuidados = [['luz', 'Luz'], ['riego', 'Riego'], ['sustrato', 'Sustrato'], ['manejo', 'Manejo y poda'], ['clima', 'Clima']]
      .filter(([k]) => p[k])
      .map(([k, t]) => '<li>' + icono(ICO[k]) + '<div><h3>' + t + '</h3><p>' + esc(p[k]) + '</p></div></li>').join('');
    const sobre = [['origen', 'Origen y distribución'], ['altura', 'Tamaño adulto'], ['crecimiento', 'Crecimiento'], ['floracion', 'Flores y frutos'], ['fauna', 'Valor para el ecosistema']]
      .filter(([k]) => p[k]).map(([k, t]) => '<div><dt>' + t + '</dt><dd>' + esc(p[k]) + '</dd></div>').join('');
    const usos = (p.usos || []).filter(Boolean).map((u) => '<li>' + esc(u) + '</li>').join('');
    const chips = [];
    if (p.estado_conservacion) chips.push('<span class="chip chip-cobre">' + esc(p.estado_conservacion) + '</span>');
    chips.push('<span class="chip chip-gris">' + esc(p.tipo) + '</span>');
    if (p.medicinal) chips.push('<span class="chip">Medicinal tradicional</span>');

    const ejHtml = ej
      ? '<div class="ejemplar"><div><span>Ejemplar N°</span><strong>' + esc(ej.codigo) + '</strong></div>' +
        (ej.fecha_propagacion ? '<div><span>Propagado el</span><strong>' + BV.fecha(ej.fecha_propagacion) + '</strong></div>' : '') +
        (ej.estado ? '<div><span>Estado</span><strong>' + esc(ej.estado) + '</strong></div>' : '') +
        (ej.custodio ? '<div><span>Custodio</span><strong>' + esc(ej.custodio) + '</strong></div>' : '') +
        (ej.ubicacion ? '<div><span>Dónde crece</span><strong>' + esc(ej.ubicacion) + '</strong></div>' : '') + '</div>'
      : '';

    main.innerHTML =
      '<p class="small"><a href="/catalogo">← Catálogo</a></p>' +
      '<section class="ficha-cab">' + (foto ? '<img src="' + esc(foto) + '" alt="' + (p.foto ? '' : 'Foto referencial de ') + esc(p.nombre) + '">' : '') +
      '<div class="txt"><div class="chips">' + chips.join('') + '</div>' +
      '<h1>' + esc(p.nombre) + '</h1><p class="cientifico"><em>' + esc(p.cientifico) + '</em>' + (p.nombre_alt ? ' · ' + esc(p.nombre_alt) : '') + '</p>' +
      '<p>' + esc(p.descripcion) + '</p>' + ejHtml +
      (p.disponible ? '<p style="margin-top:14px"><strong style="color:#fff">Disponible en el vivero' + (p.precio ? ' · ' + BV.precio(p.precio) : '') + '</strong></p>' : '<p style="margin-top:14px;color:#C9D8BF">Próximamente en el vivero</p>') +
      (credito ? '<p class="credito">' + (enlace ? '<a href="' + esc(enlace) + '" target="_blank" rel="noopener">' + esc(credito) + '</a>' : esc(credito)) + '</p>' : '') +
      '</div></section>' +
      (ej ? '<section class="bloque"><h2>Historia de este árbol</h2>' + lineaTiempo(ej) + '</section>' + formularioReporte(ej, p) : '') +
      (cuidados ? '<section class="bloque"><h2>Cuidados</h2><ul class="cuidados">' + cuidados + '</ul></section>' : '') +
      (sobre ? '<section class="bloque"><h2>Sobre la especie</h2><dl class="sobre">' + sobre + '</dl>' +
        (p.curiosidad ? '<p class="prep"><strong>¿Sabías que…?</strong> ' + esc(p.curiosidad) + '</p>' : '') + '</section>' : '') +
      (usos || p.preparacion ? '<section class="bloque"><h2>' + (p.medicinal ? 'Propiedades y usos tradicionales' : 'Valor y usos') + '</h2>' +
        (usos ? '<ul class="usos">' + usos + '</ul>' : '') +
        (p.preparacion ? '<div class="prep"><strong>Preparación tradicional</strong><p>' + esc(p.preparacion) + '</p></div>' : '') + '</section>' : '') +
      ((p.precaucion || p.medicinal) ? '<section class="alerta"><strong>Importante:</strong> ' + esc(p.precaucion) +
        (p.medicinal ? ' Esta información recoge usos tradicionales y no reemplaza la indicación de un profesional de la salud.' : '') + '</section>' : '') +
      (!ej ? '<section class="registro"><h2>¿Tienes dudas con tu planta?</h2><p>Pregúntale a nuestro asistente o escríbenos y te ayudamos a cuidarla.</p>' +
        '<a class="btn btn-verde" data-wa="' + esc('Hola, tengo una consulta sobre ' + p.nombre) + '" href="/#contacto">Escríbenos por WhatsApp</a></section>' : '');
    BV.contacto();
    if (ej) enviarReporte(ej, p);
  } catch (e) {
    console.error(e);
    noEncontrada('Hubo un problema al cargar la ficha. Intenta de nuevo.');
  }
})();
