# ICARVS

ICARVS is a scroll-driven study of Icarus. The figure moves through five forms, from a photographic plate to marble, facets, wire and a point cloud. A red sun stays fixed as the figure changes. The final scene resolves into the Gavika mark.

## Run locally

```sh
npm ci
npm run dev
```

Open [localhost on port 5130](http://localhost:5130). The development server and production preview both use this port in strict mode.

## Build and preview

```sh
npm run build
npm run preview
```

Vite writes the static site to `dist/`. The four image plates used by the artwork are included in `public/plates/`. The Three.js scene samples them into particles and interpolates their positions and colors in a shader as you scroll. The scene logic is in `src/main.js` and its styling is in `src/style.css`.
