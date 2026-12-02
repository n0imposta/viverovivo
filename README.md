# Vivero Bosque Vivo — sitio web + panel de administración

Sitio estático (HTML, CSS y JavaScript, sin compilación y **sin base de datos externa**) listo para Vercel:

- **Inicio** (`/`), **Catálogo** (`/catalogo`) con 35 especies nativas de Cochamó.
- **Ficha de especie** (`/especie/<slug>`) y **ficha de ejemplar** (`/arbol/BV-0001`), que es la página que abre cada **código QR**.
- **Panel de administración** (`/admin`): editar especies, precios y fotos, registrar ejemplares, descargar e imprimir etiquetas QR.

Los datos viven en dos archivos del propio repositorio:

- `data/plantas.json`: catálogo de especies.
- `data/ejemplares.json`: ejemplares con su código QR.

El panel edita esos archivos **directamente en GitHub**. Vercel detecta el cambio y vuelve a publicar el sitio solo, en menos de un minuto.

---

## 1. Publicar en Vercel

1. Crea un repositorio en GitHub (por ejemplo `viverobosquevivo`) y sube **el contenido de esta carpeta**. `index.html`, `vercel.json` y las carpetas `admin`, `assets` y `data` deben quedar **en la raíz del repositorio**, no dentro de otra carpeta.
2. En Vercel: **Add New… → Project** → importa ese repositorio.
3. Configura así:
   - **Framework Preset:** Other
   - **Root Directory:** `./` (déjalo vacío o en la raíz; **no** elijas `admin`)
   - Build Command y Output Directory: vacíos
4. **Deploy**.

> Si ya tenías el proyecto creado y en la portada aparece el panel sin estilos, ve a **Settings → Build and Deployment → Root Directory**, déjalo en la raíz (`./`) y vuelve a desplegar.

## 2. Configurar el sitio

Edita `assets/js/config.js` y sube el cambio:

```js
window.BV_CONFIG = {
  GITHUB_REPO: 'n0imposta/viverobosquevivo',
  GITHUB_BRANCH: 'main',
  GITHUB_CARPETA: '',                            // vacío si index.html está en la raíz del repo
  SITE_URL: 'https://viverobosquevivo.vercel.app', // se imprime en los QR
  WHATSAPP: '569XXXXXXXX',
  INSTAGRAM: 'bosquevivo',
  EMAIL: 'contacto@bosquevivo.cl'
};
```

> Define `SITE_URL` **antes** de imprimir etiquetas. Si después cambias a un dominio propio, los QR ya impresos seguirán apuntando al dominio antiguo (puedes redirigirlo desde Vercel).

## 3. Crear el token para el panel

El panel entra con un **token de GitHub** que solo puede modificar este repositorio:

1. GitHub → **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
2. **Repository access:** *Only select repositories* → elige tu repositorio.
3. **Permissions → Repository permissions → Contents:** *Read and write*. Nada más.
4. Ponle una fecha de vencimiento (por ejemplo, 1 año) y genera el token.
5. Entra a `https://tu-sitio.vercel.app/admin`, escribe `usuario/repositorio` y pega el token.

El token queda solo en tu navegador. Con “Recordar en este equipo” se guarda en ese computador; si no, se borra al cerrar la pestaña. **No lo compartas ni lo escribas en `config.js`.** Si se filtra, revócalo en GitHub y crea otro.

## 4. Usar el panel

- **Especies:** edita textos, cuidados, usos, precio, disponibilidad y foto. Solo una especie es la insignia (★).
- **Fotos:** al subir una imagen (máx. 3 MB) se guarda en `assets/img/fotos/` del repositorio.
- **Ejemplares y QR:** registra un lote (especie, cantidad, fecha) y se crean los códigos `BV-0001`, `BV-0002`… Puedes descargar cada QR o seleccionar varios e **imprimir etiquetas** (3 por fila, con nombre y código).
- Los cambios quedan como borrador hasta que pulsas **Publicar cambios**. En ese momento se guardan en GitHub y Vercel actualiza el sitio en menos de un minuto.
- **Descargar JSON** te deja un respaldo de los datos.

---

## Opción rápida: servir desde tu PC con ngrok (sin Vercel ni GitHub)

En este modo, `server.js` sirve el sitio y **guarda los datos en tu computador** (`data/*.json` y `assets/img/fotos/`). El panel entra con una contraseña local y los cambios se ven al instante.

1. Instala **Node.js LTS** desde https://nodejs.org.
2. Instala **ngrok**: `winget install ngrok.ngrok`. Luego, una sola vez, configura tu token: `ngrok config add-authtoken TU_TOKEN`.
3. Haz doble clic en **`iniciar.bat`**:
   - La primera vez te pide crear la contraseña del panel (mínimo 10 caracteres).
   - Abre el servidor en `http://localhost:8080` y el túnel de ngrok.
   - La dirección pública aparece en la línea **Forwarding** (por ejemplo `https://xxxx.ngrok-free.app`).
4. Entra a `https://xxxx.ngrok-free.app/admin` con tu contraseña.

Ten en cuenta:
- El sitio está en línea **solo mientras tu PC esté encendido** y las dos ventanas abiertas.
- En el plan gratuito de ngrok la dirección cambia cada vez que lo inicias, salvo que reserves tu dominio gratuito en el panel de ngrok (Domains). En ese caso usa `ngrok http --url=tu-dominio.ngrok-free.app 8080` y ponlo en `SITE_URL`. **No imprimas QR con una dirección que va a cambiar.**
- El servidor solo escucha en tu propio equipo (127.0.0.1) y no publica `server.js`, `admin-clave.json` ni otros archivos internos. El panel bloquea la IP por 15 minutos después de 5 intentos fallidos.
- Para cambiar la contraseña: `node server.js clave`.
- Si después quieres pasar a Vercel, sube los mismos archivos: el sitio y tus datos funcionan igual.

## Estructura

```
index.html, catalogo.html, planta.html, 404.html
server.js, iniciar.bat   servidor local para tu PC (con ngrok)
admin/             panel (index.html, admin.js, admin.css)
assets/css         estilos
assets/js          config.js, api.js y scripts de cada página
assets/img         fotos del vivero (y fotos/ para las que subas desde el panel)
assets/vendor      qrcode-generator
data/              plantas.json y ejemplares.json
vercel.json        rutas limpias, rewrites y cabeceras de seguridad (CSP)
```

## Notas sobre el contenido

- Las especies provienen del *Estudio de línea de base ambiental y social del predio fiscal Las Horquetas, comuna de Cochamó* (ONG Puelo Patagonia, 2020), más boldo y matico, que son especies medicinales del vivero.
- Los usos medicinales están redactados como **usos tradicionales** con precauciones. Revísalos con una fuente de salud antes de publicar.
- **Alerce** (*Fitzroya cupressoides*) es Monumento Natural: solo propágalo con material de origen legal y documentado (consulta a CONAF). Está marcado como “Próximamente”.
- `data/ejemplares.json` es público, porque el sitio lo lee para mostrar cada QR. No escribas datos personales de clientes en las notas.
