# Vivero Bosque Vivo — sitio web + panel de administración

Sitio estático (HTML, CSS y JavaScript, sin compilación y **sin base de datos externa**) listo para Vercel:

- **Inicio** (`/`), **Catálogo** (`/catalogo`) con 35 especies nativas de Cochamó.
- **Ficha de especie** (`/especie/<slug>`) y **ficha de ejemplar** (`/arbol/BV-0001`), que es la página que abre cada **código QR**.
- **Panel de administración** (`/admin`): editar especies, precios y fotos, registrar ejemplares, descargar e imprimir etiquetas QR.

Los datos viven en dos archivos del propio repositorio:

- `plantas.json`: catálogo de especies.
- `ejemplares.json`: ejemplares con su código QR.

El panel edita esos archivos **directamente en GitHub**. Vercel detecta el cambio y vuelve a publicar el sitio solo, en menos de un minuto.

---

## 1. Publicar en Vercel

1. Crea un repositorio en GitHub (por ejemplo `viverobosquevivo`) y sube **el contenido de esta carpeta**. todos los archivos deben quedar **en la raíz del repositorio**, no dentro de otra carpeta.
2. En Vercel: **Add New… → Project** → importa ese repositorio.
3. Configura así:
   - **Framework Preset:** Other
   - **Root Directory:** `./` (déjalo vacío o en la raíz; **no** elijas `admin`)
   - Build Command y Output Directory: vacíos
4. **Deploy**.

> Si ya tenías el proyecto creado y en la portada aparece el panel sin estilos, ve a **Settings → Build and Deployment → Root Directory**, déjalo en la raíz (`./`) y vuelve a desplegar.

## 2. Configurar el sitio

Edita `config.js` y sube el cambio:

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
- **Fotos:** al subir una imagen (máx. 3 MB) se guarda en `fotos/` del repositorio.
- **Ejemplares y QR:** registra un lote (especie, cantidad, fecha) y se crean los códigos `BV-0001`, `BV-0002`… Puedes descargar cada QR o seleccionar varios e **imprimir etiquetas** (3 por fila, con nombre y código).
- Los cambios quedan como borrador hasta que pulsas **Publicar cambios**. En ese momento se guardan en GitHub y Vercel actualiza el sitio en menos de un minuto.
- **Descargar JSON** te deja un respaldo de los datos.

---

## Opción rápida: servir desde tu PC con ngrok (sin Vercel ni GitHub)

En este modo, `server.js` sirve el sitio y **guarda los datos en tu computador** (`plantas.json` y `ejemplares.json` y `fotos/`). El panel entra con una contraseña local y los cambios se ven al instante.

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


---

## Novedades: seguimiento de árboles, comunidad, asistente y fotos

### Seguimiento de cada árbol (panel → Ejemplares y QR → Seguimiento)
- Registra el **custodio** (nombre público), **dónde crece** (sector general, nunca la dirección exacta) y la fecha de entrega.
- Agrega registros a la **historia del árbol**: fecha, título, altura, salud, nota y foto.
- Todo aparece en la ficha pública del QR (`/arbol/BV-0001`) como una línea de tiempo.

### Reportes de la comunidad
- Quien escanea el QR puede contar cómo va su árbol (altura, salud y comentario).
- Los reportes **no se publican solos**: llegan a **panel → Reportes**, donde los apruebas o los descartas.
- En **Vercel**, los reportes se guardan como *issues* de GitHub con la etiqueta `reporte`. Para activarlo:
  1. Crea un token *fine-grained* solo para tu repositorio con permiso **Issues: Read and write**.
  2. En Vercel → **Settings → Environment Variables** agrega `GITHUB_REPO` (`usuario/repositorio`) y `GITHUB_TOKEN` (ese token) y vuelve a desplegar.
  3. El token con el que entras al panel necesita **Contents** e **Issues** en *Read and write*.
- En tu **PC** (`iniciar.bat`), los reportes se guardan en `reportes.json` y funcionan sin configurar nada.
- Sin configurar, el formulario envía el reporte por WhatsApp (si pusiste tu número en `config.js`).

### Asistente “Pregúntale al bosque”
- Aparece abajo a la derecha en todas las páginas.
- **Funciona de inmediato** con la información del catálogo: cuidados, usos, origen, disponibilidad, y especies para sombra, frío o medicinales.
- **Con IA (opcional):** agrega en Vercel la variable `ANTHROPIC_API_KEY` (clave de console.anthropic.com) y el asistente responderá con Claude usando tu catálogo. Tiene un límite de preguntas por persona para controlar el costo. En tu PC, define la variable antes de abrir el servidor: `set ANTHROPIC_API_KEY=...`.

### Fotos referenciales
- Las especies sin foto propia muestran automáticamente una **foto con licencia libre de Wikimedia Commons**, con el crédito del autor en la ficha, como exige la licencia.
- En el panel, al editar una especie, **“Buscar foto referencial en Wikimedia”** la fija en el catálogo. También puedes subir tus propias fotos, que siempre son mejores.

### La carpeta `api/`
Es la única carpeta del proyecto: Vercel necesita que las funciones (`api/reporte.js`, `api/chat.js` y `api/_nucleo.js`) estén dentro de ella. Si al arrastrar archivos a GitHub no se crea la carpeta, usa **Add file → Create new file**, escribe `api/chat.js` como nombre (la barra crea la carpeta), pega el contenido y guarda. Repite con los otros dos archivos.

## Estructura

Todos los archivos van en la **raíz del repositorio**, salvo la carpeta `api/` (funciones de Vercel). Así se pueden subir arrastrándolos todos juntos en GitHub ("Add file → Upload files"). Las fotos que subas desde el panel quedan en la carpeta `fotos/`, que se crea sola.

## Notas sobre el contenido

- Las especies provienen del *Estudio de línea de base ambiental y social del predio fiscal Las Horquetas, comuna de Cochamó* (ONG Puelo Patagonia, 2020), más boldo y matico, que son especies medicinales del vivero.
- Los usos medicinales están redactados como **usos tradicionales** con precauciones. Revísalos con una fuente de salud antes de publicar.
- **Alerce** (*Fitzroya cupressoides*) es Monumento Natural: solo propágalo con material de origen legal y documentado (consulta a CONAF). Está marcado como “Próximamente”.
- `ejemplares.json` es público, porque el sitio lo lee para mostrar cada QR. No escribas datos personales de clientes en las notas.
