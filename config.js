// Configuración del sitio Vivero Bosque Vivo (sin base de datos externa).
// Los datos viven en data/plantas.json y data/ejemplares.json dentro del repositorio.
// El panel /admin publica los cambios en GitHub y Vercel vuelve a desplegar solo.
window.BV_CONFIG = {
  GITHUB_REPO: '',        // ej: 'n0imposta/viverobosquevivo'  (usuario/repositorio)
  GITHUB_BRANCH: 'main',  // rama que despliega Vercel
  GITHUB_CARPETA: '',     // carpeta del sitio dentro del repo; vacío si index.html está en la raíz
  SITE_URL: '',           // ej: 'https://viverobosquevivo.vercel.app' (se usa en los códigos QR)
  WHATSAPP: '',           // solo números con código país, ej: '56912345678'
  INSTAGRAM: '',          // usuario sin @
  EMAIL: ''
};
