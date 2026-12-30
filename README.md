# Estrategias Oblicuas Bot 📇

Bot de Threads que emula el juego de cartas "Oblique Strategies", diseñado por Brian Eno y Peter Schmidt en 1975.

![image](https://user-images.githubusercontent.com/32349705/117721725-995b6500-b1b6-11eb-89f6-f8a4b28f0922.png)

Publica una carta al azar todos los días a las 10:30, hora de Buenos Aires, en [@estrategias.oblicuas](https://www.threads.net/@estrategias.oblicuas).

## Tech stack

- [Node.js](https://nodejs.org) 20 o superior y [TypeScript](https://www.typescriptlang.org), ejecutado con [tsx](https://www.npmjs.com/package/tsx), sin paso de compilación.
- [satori](https://www.npmjs.com/package/satori) y [satori-html](https://www.npmjs.com/package/satori-html) - Generación de la imagen en SVG a partir de HTML.
- [resvg-js](https://www.npmjs.com/package/@resvg/resvg-js) - Conversión del SVG a PNG.
- [cron](https://www.npmjs.com/package/cron) - Programación de la publicación diaria.
- [dotenv](https://www.npmjs.com/package/dotenv) - Manejo de variables de entorno.
- [ESLint](https://eslint.org) y [Prettier](https://prettier.io) - Convenciones de código. Con [Husky](https://typicode.github.io/husky), se chequean los tipos y se corre ESLint antes de cada commit.

El proyecto partió de [node-ts-starter](https://github.com/HorusGoul/node-ts-starter).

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

3. Generá un archivo `.env` con las [variables de entorno](#variables-de-entorno)

4. Lanzá el modo desarrollador

```bash
$ npm run dev
```

## Variables de entorno

| Variable                | Descripción                                                                                                    |
| ----------------------- | -------------------------------------------------------------------------------------------------------------- |
| `THREADS_USER_ID`       | ID numérico de la cuenta de Threads.                                                                           |
| `THREADS_ACCESS_TOKEN`  | Token de larga duración, con los permisos `threads_basic` y `threads_content_publish`.                         |
| `RAILWAY_PUBLIC_DOMAIN` | Dominio público del bot, sin `https://`. Threads no acepta subir la imagen: la descarga desde ahí.             |
| `THREADS_TOKEN_FILE`    | Archivo donde se guarda el token renovado. Por defecto, `.threads-token.json`.                                 |
| `PORT`                  | Puerto del servidor de imágenes. Por defecto, `8080`.                                                          |
| `PUBLISH_ON_START`      | Con `true`, publica una carta 30 segundos después de cada arranque. Sirve para probar sin esperar a las 10:30. |

El token vence a los 60 días. El bot lo renueva en cada publicación.

## Despliegue en Railway

El bot se despliega con cada cambio en `main`. El servicio necesita:

- Un dominio público que apunte al puerto de `PORT`. Railway define `RAILWAY_PUBLIC_DOMAIN` solo.
- Un volumen montado en `/data` y `THREADS_TOKEN_FILE=/data/threads-token.json`, para no perder el token renovado en cada deploy.
- Serverless apagado. Si el servicio se duerme, no publica.

## Scripts

- `npm run dev`. Corre el proyecto y lo reinicia con cada cambio guardado, sin chequeo de tipos.
- `npm run start`. Corre el proyecto. No funciona en `cmd` de Windows.
- `npm run typecheck`. Chequea los tipos.
- `npm run lint`. Ejecuta ESLint. Con `npm run lint -- --fix` corrige algunos problemas automáticamente.
- `npm run prettify`. Formatea el código con Prettier.
