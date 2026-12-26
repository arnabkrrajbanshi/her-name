# her-name

I am making stuff for her.

## For Chandni — 32,000 Multilingual "I Love You Chandni" 3D Rose

An interactive 360-degree 3D red rose woven from **exactly 32,000** oriented miniature **"I Love You Chandni"** inscriptions in **9 languages**, rendered at 60 FPS with hardware-accelerated WebGL instancing and zero external JavaScript dependencies.

### Languages Included

| Language | Inscription |
| --- | --- |
| English | I Love You Chandni |
| Hindi | मैं तुमसे प्यार करता हूँ चाँदनी |
| Bengali | আমি তোমায় ভালোবাসি চাঁদনী |
| French | Je t'aime Chandni |
| Nepali | म तिमीलाई माया गर्छु चाँदनी |
| Marathi | मी तुझ्यावर प्रेम करतो चांदनी |
| Kannada | ನಾನು ನಿನ್ನನ್ನು ಪ್ರೀತಿಸುತ್ತೇನೆ ಚಾಂದ್ನಿ |
| Tamil | நான் உன்னை காதலிக்கிறேன் சாந்தினி |
| Bhojpuri | हम तोहरा से प्यार करीला चाँदनी |

### Files

- [`index.html`](index.html) — Semantic markup, Noto Serif Indic web fonts, inline rose favicon, and floating control dock.
- [`styles.css`](styles.css) — Dark velvet radial aesthetic, responsive layout, and language chip styling.
- [`rose-geometry.js`](rose-geometry.js) — Generates **exact 32,000** typed `Float32Array` 3D instances across 32 layered petals, high-center bud core, calyx, 5 sepals, curved stem, thorns, 2 compound leaves, and a floating whisper halo, plus velvet occlusion meshes.
- [`renderer.js`](renderer.js) — Zero-dependency WebGL instanced renderer (`ANGLE_instanced_arrays`) with a `2048×1024` mipmapped 9-language + custom texture atlas, hardware Z-buffer depth occlusion, double-sided lighting, and rim glow.
- [`app.js`](app.js) — 360° drag/touch/pinch/wheel orbit camera (macro zoom down to individual inscriptions), view presets, language filter chips, custom phrase input, bloom slider, and glow control.

### Controls

- **Drag** (mouse or touch) to spin freely in 360°
- **Scroll** or **pinch** to zoom right into the petals and read all 9 languages
- **Double-click / double-tap** or press **`R`** to reset
- Press **`Space`** or click **Orbit** to pause/resume gentle rotation
- Click **Customize** to focus the entire rose on any single language or type your own custom phrase

### Run Locally

```bash
python3 -m http.server 8000
```

Then visit `http://localhost:8000`.
