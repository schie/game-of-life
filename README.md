# Infinite Game of Life

A React + Web Worker + WebGL implementation of [Conway's Game of Life](https://en.wikipedia.org/wiki/Conway%27s_Game_of_Life) with an unbounded grid and a draggable HUD for controls and stats. Pan and zoom freely, paint cells while paused, then watch patterns ripple across the board at your chosen speed.

![Infinite Game of Life demo](GOL.gif)

## Features

- WebGL point rendering keeps large fields smooth while you explore.
- D3 zoom/pan with clamped drag to keep the HUD out of the way.
- Pause to paint cells (left click to add, right click/Alt to erase), or step one tick at a time.
- Adjustable tick speed and random seed density so you can tweak the simulation feel.
- Live chart of recent generations and alive counts, plus a quick clear/reset.
- Simulation runs in a Web Worker to keep the UI responsive.

## Getting Started

1. Install dependencies (Node 18+ recommended):
   ```bash
   npm install
   ```
2. Start the dev server:
   ```bash
   npm run dev
   ```
   The HUD shows the app version pulled from `npm_package_version`.

## Scripts

- `npm run build` — Type-check then create a production build.
- `npm run preview` — Serve the production build locally.
- `npm run lint` — ESLint over the project.

## Controls & Tips

- **Run/Pause** toggles the simulation; **Step** advances a single tick (when paused).
- **Randomize** seeds only the visible area using the current density slider; **Clear** wipes the board.
- **Paint** when paused: left click adds life, right click or `Alt` removes. Drag to scribble.
- **Zoom/Pan** anywhere—there are no edges. Use the history chart to spot stability or growth.

## Deployment notes

The Vite `base` path auto-derives from `GITHUB_REPOSITORY`, but you can override with `VITE_BASE_PATH` for custom hosting.
