// Vercel: recibe reportes de la comunidad y los deja como "issue" en GitHub para que el vivero los revise.
// Variables de entorno en Vercel: GITHUB_REPO (usuario/repositorio) y GITHUB_TOKEN (token con permiso Issues: Read and write).
'use strict';
const { limitar, validarReporte } = require('./_nucleo.js');

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido' });
  const repo = process.env.GITHUB_REPO;
  const token = process.env.GITHUB_TOKEN;
  if (!repo || !token) return res.status(501).json({ error: 'Reportes no configurados' });

  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'x';
  if (!limitar('rep:' + ip, 5, 60 * 60 * 1000)) return res.status(429).json({ error: 'Demasiados reportes. Intenta más tarde.' });

  let cuerpo = req.body;
  if (typeof cuerpo === 'string') { try { cuerpo = JSON.parse(cuerpo); } catch (e) { cuerpo = null; } }
  const v = validarReporte(cuerpo);
  if (v.trampa) return res.status(200).json({ ok: true });
  if (v.error) return res.status(400).json({ error: v.error });
  const r = v.ok;

  // El código debe existir en el catálogo publicado
  try {
    const base = 'https://' + req.headers.host;
    const ej = await (await fetch(base + '/ejemplares.json', { cache: 'no-store' })).json();
    if (!ej.some((e) => e.codigo === r.codigo)) return res.status(404).json({ error: 'Ese árbol no está registrado.' });
  } catch (e) { /* si falla la verificación, igual queda para revisión manual */ }

  const gh = await fetch('https://api.github.com/repos/' + repo + '/issues', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json', 'X-GitHub-Api-Version': '2022-11-28' },
    body: JSON.stringify({
      title: 'Reporte ' + r.codigo + ' · ' + r.alias,
      labels: ['reporte'],
      body: 'Reporte de la comunidad enviado desde la ficha QR. Revísalo en el panel /admin → Reportes.\n\n```json\n' + JSON.stringify(r, null, 2) + '\n```'
    })
  });
  if (!gh.ok) return res.status(502).json({ error: 'No pudimos guardar tu reporte. Intenta más tarde.' });
  return res.status(200).json({ ok: true });
};
