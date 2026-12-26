# Concept Cartographer Frontend

Interactive 3D web viewport for **Concept Cartographer** — explore semantic embedding manifolds, run high-dimensional vector arithmetic, and visualize persistent homology (TDA) loops in the browser.

Following a **thin-frontend, contract-first** architecture, this React application owns 3D rendering, animations, UI controls, and URL state sync only. All embeddings, vector math, PCA/UMAP projections, and topological computations run in the FastAPI backend, and TypeScript API types in [`src/api/schema.d.ts`](src/api/schema.d.ts) are generated directly from the backend's `/openapi.json`.

## Features

- **Instanced 3D Point Cloud:** Renders concept nodes with Three.js `InstancedMesh`, deterministic category colors, hover tooltips, orbit camera controls, and smooth damped interpolation between **UMAP** and **PCA** projections.
- **Vector Arithmetic Explorer:** Click spheres in `+ Add` (emerald) or `- Subtract` (rose) mode to build equations (e.g., `A - B + C`), plot the projected resultant vector as a glowing gold marker with trajectories, and inspect the top-5 cosine nearest neighbors.
- **Persistent Homology (TDA) Overlay:** Toggle 1D (`H1`) topological loops and filter them in real time with the persistence threshold (`ε`) slider.
- **Live Custom Corpus Mapping:** Paste `10–300` newline-separated concepts or upload a `.txt` / `.md` file to embed and map a custom dataset, tracking backend Server-Sent Events (`Embedding` → `Manifold` → `Topology`).
- **Shareable URL State:** Syncs dataset ID, projection mode, TDA toggle, and persistence threshold to URL query parameters with one-click **Share View** copy.

## Tech Stack

- **Framework & Build:** React 19, Vite 8, TypeScript 5.9 (strict mode)
- **3D Engine:** Three.js, `@react-three/fiber` (v9), `@react-three/drei` (v10)
- **State & Styling:** Zustand 5, Tailwind CSS 4 (`@tailwindcss/vite`)
- **API Types:** `openapi-typescript` (generated from FastAPI `/openapi.json`)

## Prerequisites

- Node.js `^20.19.0` or `>=22.12.0` (with `npm`)
- A running **Concept Cartographer API** backend (defaults to `http://localhost:8000`)

## Quick Start

Install dependencies:

```bash
npm install
```

Start the Vite development server (`http://localhost:5173`):

```bash
npm run dev
```

Ensure the backend's `ALLOWED_ORIGINS` includes `http://localhost:5173` (its default).

## Configuration

Create a `.env.local` file (gitignored via `*.local`) to point the frontend at a non-default backend:

| Variable | Default | Description |
| --- | --- | --- |
| `VITE_API_URL` | `http://localhost:8000` | Base URL of the FastAPI backend (trailing slashes are trimmed automatically). |

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Vite dev server with HMR on `http://localhost:5173`. |
| `npm run build` | Type-check (`tsc -b`) and build the production bundle into `dist/`. |
| `npm run preview` | Preview the production `dist/` build locally. |
| `npm run sync-types` | Regenerate `src/api/schema.d.ts` from `http://localhost:8000/openapi.json`. |
| `npx tsc --noEmit` | Run strict TypeScript type-checking without emitting files. |

### OpenAPI Type Sync

Whenever backend Pydantic schemas change, run the FastAPI server locally on port `8000` and execute:

```bash
npm run sync-types
```

Do not hand-edit [`src/api/schema.d.ts`](src/api/schema.d.ts); re-run `sync-types` instead.

## URL Query Parameters

Viewport state is synchronized with the browser URL via [`src/hooks/useUrlSync.ts`](src/hooks/useUrlSync.ts):

| Parameter | Values | Default | Description |
| --- | --- | --- | --- |
| `dataset` | string | `coffee` | Dataset ID to fetch (`coffee` or cached `custom-<8-hex>`). |
| `algo` | `umap` \| `pca` | `umap` | Active 3D projection space. |
| `tda` | `1` \| `0` | `1` | Toggle visibility of 1D persistent homology loops. |
| `eps` | number `>= 0` | `0` | Minimum persistence threshold for displayed loops. |

## Project Structure

```text
frontend/
├── src/
│   ├── api/
│   │   ├── client.ts                # Typed fetch & SSE client for the FastAPI backend
│   │   └── schema.d.ts              # Generated OpenAPI TypeScript schema definitions
│   ├── components/
│   │   ├── ControlPanel.tsx         # Projection switch, TDA controls, custom corpus & Share View
│   │   ├── CustomCorpusModal.tsx    # Textarea / .txt & .md upload modal with SSE progress tracker
│   │   ├── EquationBar.tsx          # +/- vector arithmetic builder and top-5 neighbor results
│   │   └── Scene3D.tsx              # R3F Canvas, InstancedMesh point cloud, loops & math overlay
│   ├── hooks/
│   │   └── useUrlSync.ts            # Two-way sync between Zustand state and URL search params
│   ├── lib/
│   │   └── colors.ts                # Deterministic category palette (reserves green/red/gold)
│   ├── store/
│   │   └── useCartographerStore.ts  # Zustand store for dataset, projection, TDA & arithmetic state
│   ├── App.tsx                      # Root layout, dataset legend HUD, status banner & overlays
│   ├── index.css                    # Tailwind CSS v4 stylesheet
│   ├── main.tsx                     # React 19 entrypoint
│   └── vite-env.d.ts                # Vite client type definitions
├── index.html
├── package.json
├── tsconfig.json
├── tsconfig.app.json
├── tsconfig.node.json
└── vite.config.ts
```

## Production Build & Deployment (Cloudflare Pages)

Vite inlines `VITE_*` environment variables at build time:

```bash
VITE_API_URL=https://api.example.com npm run build
```

[`public/_redirects`](public/_redirects) configures SPA fallback routing (`/* /index.html 200`) for Cloudflare Pages.

### Deploying to `https://carto.acalmo.me`

1. In the Cloudflare dashboard, go to **Workers & Pages → Create → Pages → Connect to Git** and select `acamalvarez/concept-cartographer-web`.
2. Configure build settings:
   - **Production branch:** `main`
   - **Root directory:** `/` *(default)*
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
   - **Environment variables:**
     - `NODE_VERSION` = `22`
     - `VITE_API_URL` = `https://<your-cloud-run-service>.a.run.app`
3. Open **Custom domains → Set up a custom domain** and add `carto.acalmo.me` (creates a `CNAME` record `carto` → `<project>.pages.dev` with automatic TLS).
4. Ensure the Cloud Run backend's `ALLOWED_ORIGINS` includes `https://carto.acalmo.me`.
