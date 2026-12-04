# Astro Starter Kit: Basics

```sh
npm create astro@latest -- --template basics
```

> 🧑‍🚀 **Seasoned astronaut?** Delete this file. Have fun!

## 🚀 Project Structure

Inside of your Astro project, you'll see the following folders and files:

```text
/
├── public/
│   └── favicon.svg
├── src
│   ├── assets
│   │   └── astro.svg
│   ├── components
│   │   └── Welcome.astro
│   ├── layouts
│   │   └── Layout.astro
│   └── pages
│       └── index.astro
└── package.json
```

To learn more about the folder structure of an Astro project, refer to [our guide on project structure](https://docs.astro.build/en/basics/project-structure/).

## 🧞 Commands

All commands are run from the root of the project, from a terminal:

| Command                   | Action                                           |
| :------------------------ | :----------------------------------------------- |
| `npm install`             | Installs dependencies                            |
| `npm run dev`             | Starts local dev server at `localhost:4321`      |
| `npm run build`           | Build your production site to `./dist/`          |
| `npm run preview`         | Preview your build locally, before deploying     |
| `npm run astro ...`       | Run CLI commands like `astro add`, `astro check` |
| `npm run astro -- --help` | Get help using the Astro CLI                     |

## 👀 Want to learn more?

Feel free to check [our documentation](https://docs.astro.build) or jump into our [Discord server](https://astro.build/chat).

## Cliente 3D (`/jugar`, beta solo admins)

`npm run build` compila primero el cliente 3D (`scripts/build-client3d.mjs`): los JS y `config.json` van a
`public/jugar/` y el `index.html` a `src/generated/jugar.html`, que `src/pages/jugar/index.ts` entrega solo a admins.
En local usa la carpeta hermana `../client-3d`; `npm run build:site` compila solo el sitio.

Variables en Vercel: `CLIENT3D_REPO=d3vh4n5/mu-client-3d`, `GH_TOKEN` (token de solo lectura a ese repo),
`CLIENT3D_SERIAL` (serial del cliente) y opcionales `CLIENT3D_REF` (default `main`) y `CLIENT3D_API`
(default `https://api.mucampana.com`). Cada push a `main` del cliente dispara un deploy del front con un Deploy Hook.
