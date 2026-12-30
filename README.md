# Estrategias Oblicuas Bot 📇

Bot de Threads que emula el juego de cartas "Oblique Strategies", diseñado por Brian Eno y Peter Schmidt en 1975.

![image](https://user-images.githubusercontent.com/32349705/117721725-995b6500-b1b6-11eb-89f6-f8a4b28f0922.png)

For an english version, refer to README_en.md file.

## Tech stack

### Repositorio base

- [node-ts-starter](https://github.com/HorusGoul/node-ts-starter) - Proyecto base para generar aplicaciones en Node con TypeScript.

### Librerías

- [satori](https://www.npmjs.com/package/satori) - Generación de imágenes a partir de texto y HTML.
- [@resvg/resvg-js](https://www.npmjs.com/package/@resvg/resvg-js) - Rasterizado del SVG generado por satori a PNG.
- [cron](https://www.npmjs.com/package/cron) - Agendado de la publicación diaria.
- [prettier](https://www.npmjs.com/package/prettier) - Para mantener convenciones de estilo en el código.
- [dotenv](https://www.npmjs.com/package/dotenv) - Manejo de variables de entorno.

La API de Threads se consume con el `fetch` nativo de Node: no hace falta un cliente externo.

## Cómo publica en Threads

La [API de publicación de Threads](https://developers.facebook.com/docs/threads/reference/publishing/) trabaja en dos pasos y **no acepta upload binario**: hay que pasarle una `image_url` pública, que Meta descarga desde sus propios servidores. El bot resuelve eso sirviendo la card él mismo:

1. Genera la card en memoria (`satori` + `resvg`).
2. La publica en una URL efímera y no adivinable, `/media/<uuid>.png`, servida por el propio proceso.
3. Crea el contenedor: `POST /{THREADS_USER_ID}/threads` con `media_type=IMAGE`, `image_url` y `alt_text` (la frase de la card, para lectores de pantalla).
4. Espera a que el contenedor llegue a `FINISHED` y publica: `POST /{THREADS_USER_ID}/threads_publish` con el `creation_id`.
5. Descarta la imagen de memoria, haya publicado o haya fallado.

La imagen nunca toca el disco y sólo vive lo que dura la publicación, con un TTL de 15 minutos como red de seguridad.

### La URL tiene que ser pública

`IMAGE_HOST_PUBLIC_URL` es el origen desde el que Meta va a descargar la card, así que tiene que resolver **desde afuera** de la máquina donde corre el bot: un dominio con TLS apuntado al puerto del bot, sea por la plataforma de hosting, un reverse proxy o un túnel. El servidor expone también `GET /health`, que responde `ok`, para verificar que el origen es alcanzable sin esperar a la publicación del día.

Las specs que impone Meta las cumple el render actual: PNG de 1024 × 512 px (el ancho admitido va de 320 a 1440 px), muy por debajo de los 8 MB, y el límite de ~250 posts cada 24 h queda lejos con una publicación diaria.

## Configuración

Variables de entorno, en un archivo `.env` o cargadas por la plataforma de hosting:

| Variable                  | Requerida | Default                     | Descripción                                                                                             |
| ------------------------- | --------- | --------------------------- | ------------------------------------------------------------------------------------------------------- |
| `THREADS_USER_ID`         | Sí        | —                           | ID de la cuenta de Threads que publica.                                                                 |
| `THREADS_ACCESS_TOKEN`    | Sí        | —                           | Token de larga duración con el que arranca el bot.                                                      |
| `IMAGE_HOST_PUBLIC_URL`   | Sí\*      | `RAILWAY_PUBLIC_DOMAIN`     | Origen público desde el que Meta descarga la card, p. ej. `https://bot.ejemplo.com`.                    |
| `IMAGE_HOST_PORT`         | No        | `PORT` o `8080`             | Puerto en el que el bot sirve las imágenes.                                                             |
| `IMAGE_HOST_BIND_ADDRESS` | No        | `0.0.0.0`                   | Interfaz en la que escucha.                                                                             |
| `THREADS_TOKEN_FILE`      | No        | `.threads-token.json`       | Dónde se guarda el token refrescado. Tiene que ser almacenamiento persistente.                          |
| `THREADS_API_BASE_URL`    | No        | `https://graph.threads.net` | Útil para apuntar a un mock en pruebas.                                                                 |
| `ENABLED_PLATFORMS`       | No        | `threads`                   | Plataformas activas, separadas por coma.                                                                |
| `PUBLISH_ON_START`        | No        | `false`                     | Con `true`, publica una card extra 30 segundos después de cada arranque. Sólo para verificar un deploy. |

\* En Railway se deduce sola de `RAILWAY_PUBLIC_DOMAIN`.

### App de Meta y token

1. Creá una app de Meta con el caso de uso `threads_content_publish` y vinculá la cuenta de Threads que va a publicar.
2. Obtené un token de larga duración (60 días) y su `THREADS_USER_ID`, y ponelos en el `.env`.
3. De ahí en más el bot se encarga: renueva el token cuando le quedan menos de 10 días y guarda el nuevo en `THREADS_TOKEN_FILE`.

El refresco **tiene que persistirse**. `THREADS_ACCESS_TOKEN` nunca se actualiza solo, así que si el archivo se pierde en cada reinicio el bot vuelve siempre a ese token y deja de publicar 60 días después de emitido. Un token recién emitido no se puede refrescar hasta cumplir 24 h de vida: el bot avisa por log y reintenta al día siguiente.

## Despliegue en Railway

El plan Hobby alcanza, con tres cuidados:

- **Generá el dominio público.** En Settings → Networking → Public Networking → Generate Domain, apuntado al puerto del bot. Railway inyecta `PORT` y `RAILWAY_PUBLIC_DOMAIN`, y el bot los toma de ahí, así que no hace falta configurar `IMAGE_HOST_PUBLIC_URL` a mano. Sin dominio, Meta no puede descargar la card y la publicación falla.
- **Dejá App Sleep apagado.** El agendado vive dentro del proceso: si el servicio se duerme, sólo lo despierta tráfico HTTP entrante, y la publicación diaria no se dispara.
- **Montá un volumen para el token.** El filesystem del servicio es efímero y se pierde en cada redeploy. Montá un volumen y apuntá el token ahí, por ejemplo `THREADS_TOKEN_FILE=/data/threads-token.json`. Sin eso, el refresco del token no sobrevive a un deploy.

### Verificar el primer deploy

Para no esperar a las 10:30, desplegá con `PUBLISH_ON_START=true`: el bot publica una card 30 segundos después de arrancar, margen para que Railway le enrute el tráfico público. Seguí el resultado en los logs y **borrá la variable apenas lo confirmes**: mientras esté activa, cada reinicio o redeploy publica de nuevo.

### Redeploys

Un redeploy justo durante la publicación descarta la imagen que estaba en memoria y el post de ese día falla; el bot lo loguea y vuelve a intentar al día siguiente.

## Para comenzar

1. Cloná este repositorio y posate en el directorio principal

```bash
$ git clone https://github.com/rolivencia/bot-estrategias-oblicuas tu-proyecto
$ cd tu-proyecto
```

2. Instalá las dependencias

```bash
$ npm install
```

3. Generá un archivo `.env` con las variables requeridas

```
THREADS_USER_ID=XXXXXXXXXXXXXXX
THREADS_ACCESS_TOKEN=XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX
IMAGE_HOST_PUBLIC_URL=https://bot.ejemplo.com
```

4. Lanzá el modo desarrollador

```bash
$ npm run dev
```

## Sumar otra plataforma

Publicar en otra red social es escribir una clase que implemente `Publisher` (`src/publishers/publisher.ts`) y registrarla en `src/publishers/index.ts`. `bot.ts` genera la card una sola vez y la reparte entre las plataformas habilitadas, aislando fallos: si una se cae, las demás publican igual.

## Preconfiguración

Este proyecto incluye, preconfiguradas, las siguientes herramientas

- TypeScript
- ESLint
- Prettier
- Husky, con un hook de pre-commit para correr ESLint y chequear el código base
- Scripts de npm útiles para desarrollar y probar el proyecto

## Scripts

- `npm run dev`. Corre el proyecto en modo desarrollador, sin chequeo de tipos y con hot reload por cada cambio guardado mientras el script es ejecutado
- `npm run start`. Corre el proyecto.
- `npm run typecheck`. Chequea los tipos dentro del proyecto. Se ejecuta automáticamente, vía husky, antes de cada commit.
- `npm run lint`. Ejecuta ESLint. Puede agregarse el parámetro `--fix` para corregir algunos problemas automáticamente.
- `npm run prettify`. Formatea el código con Prettier.
