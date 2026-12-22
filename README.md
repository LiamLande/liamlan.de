# Boathouse portfolio

A portfolio you can walk around: the Trondhjems Roklub boathouse on Jonsvannet, a single scull to row, and a computer with a CV and research folder.

## Run it

```bash
npm install
npm run dev
```

`npm run build` writes the finished site to `dist/`. It is static, so Vercel, Netlify or GitHub Pages can host it.

Every push to `main` builds the site and publishes it to GitHub Pages at liamlan.de (`.github/workflows/deploy.yml`).

## Make it yours

| What | Where |
|---|---|
| Name, tagline, email, links, club colours, boathouse sign | `src/site.ts` |
| CV | Add `content/CV.pdf`, or edit `content/CV.md` (the PDF wins if both exist) |
| CV photo | `content/CV.jpg` |
| Projects | `content/Projects/` |
| Research | Drop `.pdf` or `.md` files in `content/Research/`; the folder appears on the desktop once it has a file |
| Rowing | `content/Rowing/` |
| A new desktop folder | Make any new folder in `content/` |

Only put files in `content/` that you are happy to publish.

## Controls

- **On foot:** WASD, Shift to run, drag or left and right arrows to look, E to use things.
- **Rowing:** Space (or W) at the catch, A and D to steer, hold C to look ahead, R to go back to the dock.
- **Touch:** on-screen stick and buttons.

## How it is put together

- `src/game/rowing.ts`: stroke timing, boat physics, and the rower's body position
- `src/game/rig.ts`: the rower's own arms and legs, seen from inside
- `src/game/World.tsx`: the frame loop, walking, cameras
- `src/game/Boathouse.tsx`, `Interior.tsx`, `Yard.tsx`, `Dock.tsx`, `Scull.tsx`: the buildings and the boat
- `src/game/Terrain.tsx`, `Forest.tsx`, `Shore.tsx`, `Water.tsx`, `Sky.tsx`: the place
- `public/scene/`: textures, terrain and trees, made by `tools/scene/` from source files that are not in this repo
- `src/os/`: the desktop, which is ordinary React and works without 3D

## Credits

- Terrain heights: © Kartverket, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), adapted
- Textures, sky and scanned objects: [Poly Haven](https://polyhaven.com/), CC0
