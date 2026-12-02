// Vercel: asistente con IA (Claude). Requiere la variable de entorno ANTHROPIC_API_KEY.
// Sin la variable, responde 501 y el sitio usa el asistente básico que funciona en el navegador.
'use strict';
const { limitar, responderIA } = require('./_nucleo.js');

let cache = { t: 0, plantas: null };

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido' });
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return res.status(501).json({ error: 'Asistente IA no configurado' });

  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'x';
  if (!limitar('chat:' + ip, 20, 10 * 60 * 1000)) return res.status(429).json({ error: 'Muchas preguntas seguidas. Espera unos minutos.' });

  let cuerpo = req.body;
  if (typeof cuerpo === 'string') { try { cuerpo = JSON.parse(cuerpo); } catch (e) { cuerpo = null; } }
  const mensaje = cuerpo && typeof cuerpo.mensaje === 'string' ? cuerpo.mensaje.trim() : '';
  if (!mensaje || mensaje.length > 500) return res.status(400).json({ error: 'Escribe una pregunta de hasta 500 caracteres.' });

  try {
    if (!cache.plantas || Date.now() - cache.t > 5 * 60 * 1000) {
      cache = { t: Date.now(), plantas: await (await fetch('https://' + req.headers.host + '/plantas.json')).json() };
    }
    const respuesta = await responderIA(cache.plantas, mensaje, cuerpo.historial, key);
    return res.status(200).json({ respuesta });
  } catch (e) {
    return res.status(502).json({ error: 'El asistente no está disponible en este momento.' });
  }
};
