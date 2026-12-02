(async function () {
  BV.contacto();
  const main = document.getElementById('ficha');
  const esc = BV.esc;

  // Rutas: /especie/<slug>, /arbol/<codigo>, o planta.html?e=<slug> / ?id=<codigo>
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

    document.title = p.nombre + ' · Ficha de cuidados · Vivero Bosque Vivo';
    const foto = BV.urlSegura(p.foto);
    const cuidados = [['luz', 'Luz'], ['riego', 'Riego'], ['sustrato', 'Sustrato'], ['manejo', 'Manejo y poda'], ['clima', 'Clima']]
      .filter(([k]) => p[k])
      .map(([k, t]) => '<li>' + icono(ICO[k]) + '<div><h3>' + t + '</h3><p>' + esc(p[k]) + '</p></div></li>').join('');
    const usos = (p.usos || []).filter(Boolean).map((u) => '<li>' + esc(u) + '</li>').join('');
    const chips = [];
    if (p.estado_conservacion) chips.push('<span class="chip chip-cobre">' + esc(p.estado_conservacion) + '</span>');
    chips.push('<span class="chip chip-gris">' + esc(p.tipo) + '</span>');
    if (p.medicinal) chips.push('<span class="chip">Medicinal tradicional</span>');

    const ejHtml = ej
      ? '<div class="ejemplar"><div><span>Ejemplar N°</span><strong>' + esc(ej.codigo) + '</strong></div>' +
        (ej.fecha_propagacion ? '<div><span>Propagado el</span><strong>' + BV.fecha(ej.fecha_propagacion) + '</strong></div>' : '') +
        (ej.estado ? '<div><span>Estado</span><strong>' + esc(ej.estado) + '</strong></div>' : '') + '</div>'
      : '';

    const waTxt = ej ? 'Hola, quiero registrar mi árbol ' + ej.codigo + ' (' + p.nombre + ')' : 'Hola, tengo una consulta sobre ' + p.nombre;

    main.innerHTML =
      '<p class="small"><a href="/catalogo">← Catálogo</a></p>' +
      '<section class="ficha-cab">' + (foto ? '<img src="' + esc(foto) + '" alt="' + esc(p.nombre) + '">' : '') +
      '<div class="txt"><div class="chips">' + chips.join('') + '</div>' +
      '<h1>' + esc(p.nombre) + '</h1><p class="cientifico"><em>' + esc(p.cientifico) + '</em>' + (p.nombre_alt ? ' · ' + esc(p.nombre_alt) : '') + '</p>' +
      '<p>' + esc(p.descripcion) + '</p>' + ejHtml +
      (p.disponible ? '<p style="margin-top:14px"><strong style="color:#fff">Disponible en el vivero' + (p.precio ? ' · ' + BV.precio(p.precio) : '') + '</strong></p>' : '<p style="margin-top:14px;color:#C9D8BF">Próximamente en el vivero</p>') +
      '</div></section>' +
      (cuidados ? '<section class="bloque"><h2>Cuidados</h2><ul class="cuidados">' + cuidados + '</ul></section>' : '') +
      (usos || p.preparacion ? '<section class="bloque"><h2>' + (p.medicinal ? 'Propiedades y usos tradicionales' : 'Valor y usos') + '</h2>' +
        (usos ? '<ul class="usos">' + usos + '</ul>' : '') +
        (p.preparacion ? '<div class="prep"><strong>Preparación tradicional</strong><p>' + esc(p.preparacion) + '</p></div>' : '') + '</section>' : '') +
      ((p.precaucion || p.medicinal) ? '<section class="alerta"><strong>Importante:</strong> ' + esc(p.precaucion) +
        (p.medicinal ? ' Esta información recoge usos tradicionales y no reemplaza la indicación de un profesional de la salud.' : '') + '</section>' : '') +
      '<section class="registro"><h2>' + (ej ? 'Registra tu árbol y suma puntos' : '¿Tienes dudas con tu planta?') + '</h2>' +
      '<p>' + (ej ? 'Recibe recordatorios de cuidado por temporada y canjea puntos por plantines, sustratos o talleres.' : 'Escríbenos y te ayudamos a cuidarla.') + '</p>' +
      '<a class="btn btn-verde" data-wa="' + esc(waTxt) + '" href="/#contacto">' + (ej ? 'Registrar mi árbol' : 'Escríbenos por WhatsApp') + '</a></section>';
    BV.contacto();
  } catch (e) {
    console.error(e);
    noEncontrada('Hubo un problema al cargar la ficha. Intenta de nuevo.');
  }
})();
