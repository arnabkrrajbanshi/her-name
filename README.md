# her-name

I am making stuff for her.

## Every Petal Whispers — 3D "I Love You" Rose

An interactive 360-degree 3D red rose sculpted out of hundreds of miniature glowing **"I Love You"** phrases flowing along layered rose petals, sepals, curved stem, thorns, and leaves.

Zero build step and zero external JS library dependencies — runs directly in any modern browser.

### Files

- [`index.html`](index.html) — Semantic markup and floating controls.
- [`styles.css`](styles.css) — Dark velvet styling, typography, and responsive layout.
- [`rose-geometry.js`](rose-geometry.js) — Parametric golden-angle 3D rose builder (inner furled core, cupped mid-petals, reflexed outer petals, sepals, S-curved stem, thorns, and compound leaves).
- [`renderer.js`](renderer.js) — High-DPI custom 3D Canvas renderer with pre-rendered typography sprite ramps, tangent-aligned perspective projection, depth sorting, double-sided velvet lighting, and rim glow.
- [`app.js`](app.js) — Smooth 360° orbit camera (mouse drag, touch drag, pinch-to-zoom, scroll wheel, inertia), view presets, custom phrase editing, bloom openness slider, and glow control.

### Controls

- **Drag** (mouse or touch) to rotate freely in 360°
- **Scroll** or **pinch** to zoom in and read individual `"I Love You"` phrases
- **Double-click / double-tap** or press **`R`** to reset the camera
- Press **`Space`** or click **Orbit** to pause/resume gentle rotation
- Click **Rose**, **Spiral**, **Profile**, or **Words** for curated camera angles
- Open **Customize** to change the phrase (e.g. add her name), bloom openness, or glow intensity

### Run Locally

Open `index.html` directly in a browser, or serve the folder locally:

```bash
python3 -m http.server 8000
```

Then visit `http://localhost:8000`.
