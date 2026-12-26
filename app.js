/**
 * Interaction controller and animation loop for the 32,000-inscription
 * multilingual 3D "I Love You Chandni" Rose.
 */
(function () {
  "use strict";

  const canvas = document.getElementById("rose-canvas");
  const btnAuto = document.getElementById("btn-autorotate");
  const btnReset = document.getElementById("btn-reset");
  const btnPanel = document.getElementById("btn-panel-toggle");
  const drawer = document.getElementById("customize-drawer");
  const phraseInput = document.getElementById("phrase-input");
  const bloomSlider = document.getElementById("bloom-slider");
  const bloomValue = document.getElementById("bloom-value");
  const glowSlider = document.getElementById("glow-slider");
  const glowValue = document.getElementById("glow-value");
  const hint = document.getElementById("interaction-hint");
  const viewButtons = Array.from(document.querySelectorAll("[data-view]"));
  const langChips = Array.from(document.querySelectorAll("[data-lang]"));

  let currentBloom = parseFloat(bloomSlider.value) || 0.96;
  let roseData = window.RoseGeometry.buildRoseData({
    bloom: currentBloom,
    petalCount: 32,
    count: 32000,
  });
  const renderer = new window.RoseRenderer(canvas, roseData);

  let hintDismissed = false;
  function dismissHint() {
    if (hintDismissed) return;
    hintDismissed = true;
    hint.classList.add("is-hidden");
  }

  function setActiveViewButton(name) {
    for (const btn of viewButtons) {
      btn.classList.toggle("is-selected", btn.dataset.view === name);
    }
  }

  function setActiveLangChip(key) {
    for (const chip of langChips) {
      chip.classList.toggle("is-selected", chip.dataset.lang === key);
    }
  }

  function setAutoRotate(enabled) {
    renderer.autoRotate = enabled;
    btnAuto.classList.toggle("is-active", enabled);
    btnAuto.setAttribute("aria-pressed", String(enabled));
  }

  // -------------------------------------------------------------------------
  // Pointer / Touch 360° Orbit + Macro Zoom (0.85 .. 8.2)
  // -------------------------------------------------------------------------
  const MIN_ZOOM = 0.85;
  const MAX_ZOOM = 8.2;
  const activePointers = new Map();
  let lastPinchDist = null;
  let lastDragX = 0;
  let lastDragY = 0;
  let lastTapTime = 0;

  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    dismissHint();

    if (activePointers.size === 1) {
      renderer.isDragging = true;
      lastDragX = e.clientX;
      lastDragY = e.clientY;
      renderer.velYaw = 0;
      renderer.velPitch = 0;

      const now = performance.now();
      if (now - lastTapTime < 280) {
        renderer.setCameraPreset("hero");
        setActiveViewButton("hero");
      }
      lastTapTime = now;
    } else if (activePointers.size === 2) {
      renderer.isDragging = false;
      const pts = Array.from(activePointers.values());
      lastPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
    }
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!activePointers.has(e.pointerId)) return;
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointers.size === 1 && renderer.isDragging) {
      const dx = e.clientX - lastDragX;
      const dy = e.clientY - lastDragY;
      lastDragX = e.clientX;
      lastDragY = e.clientY;

      const sensitivity = 0.0068;
      const deltaYaw = -dx * sensitivity;
      const deltaPitch = dy * sensitivity;

      renderer.goalYaw += deltaYaw;
      renderer.goalPitch = Math.max(-1.48, Math.min(1.48, renderer.goalPitch + deltaPitch));

      renderer.velYaw = deltaYaw * 0.48;
      renderer.velPitch = deltaPitch * 0.36;
      setActiveViewButton("");
    } else if (activePointers.size === 2) {
      const pts = Array.from(activePointers.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      if (lastPinchDist !== null && dist > 10) {
        const scale = lastPinchDist / dist;
        renderer.goalDistance = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, renderer.goalDistance * scale));
      }
      lastPinchDist = dist;
    }
  });

  function endPointer(e) {
    activePointers.delete(e.pointerId);
    if (activePointers.size === 0) {
      renderer.isDragging = false;
      lastPinchDist = null;
    } else if (activePointers.size === 1) {
      const remaining = Array.from(activePointers.values())[0];
      lastDragX = remaining.x;
      lastDragY = remaining.y;
      renderer.isDragging = true;
      lastPinchDist = null;
    }
  }

  canvas.addEventListener("pointerup", endPointer);
  canvas.addEventListener("pointercancel", endPointer);

  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      dismissHint();
      const zoomFactor = 1 + e.deltaY * 0.0011;
      renderer.goalDistance = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, renderer.goalDistance * zoomFactor));
    },
    { passive: false }
  );

  // -------------------------------------------------------------------------
  // UI Controls
  // -------------------------------------------------------------------------
  btnAuto.addEventListener("click", () => {
    setAutoRotate(!renderer.autoRotate);
  });

  btnReset.addEventListener("click", () => {
    renderer.setCameraPreset("hero");
    setActiveViewButton("hero");
  });

  for (const btn of viewButtons) {
    btn.addEventListener("click", () => {
      const preset = btn.dataset.view;
      renderer.setCameraPreset(preset);
      setActiveViewButton(preset);
      if (preset === "close" || preset === "top") dismissHint();
    });
  }

  for (const chip of langChips) {
    chip.addEventListener("click", () => {
      const key = chip.dataset.lang;
      phraseInput.value = "";
      renderer.setLanguage(key);
      setActiveLangChip(key);
    });
  }

  btnPanel.addEventListener("click", () => {
    const isOpen = !drawer.hidden;
    drawer.hidden = isOpen;
    btnPanel.setAttribute("aria-expanded", String(!isOpen));
    btnPanel.classList.toggle("is-active", !isOpen);
  });

  let phraseTimer = null;
  phraseInput.addEventListener("input", () => {
    clearTimeout(phraseTimer);
    phraseTimer = setTimeout(() => {
      const text = phraseInput.value.trim();
      if (!text) {
        renderer.setLanguage("all");
        setActiveLangChip("all");
      } else {
        renderer.rebuildAtlas(text);
        renderer.setLanguage("custom");
        setActiveLangChip("");
      }
    }, 110);
  });

  bloomSlider.addEventListener("input", () => {
    currentBloom = parseFloat(bloomSlider.value);
    bloomValue.textContent = `${Math.round(currentBloom * 100)}%`;
    roseData = window.RoseGeometry.buildRoseData({
      bloom: currentBloom,
      petalCount: 32,
      count: 32000,
    });
    renderer.setData(roseData);
  });

  glowSlider.addEventListener("input", () => {
    const g = parseFloat(glowSlider.value);
    glowValue.textContent = `${Math.round(g * 100)}%`;
    renderer.setGlow(g);
  });

  window.addEventListener("keydown", (e) => {
    if (document.activeElement === phraseInput) return;
    if (e.code === "Space") {
      e.preventDefault();
      setAutoRotate(!renderer.autoRotate);
    } else if (e.key === "r" || e.key === "R") {
      renderer.setCameraPreset("hero");
      setActiveViewButton("hero");
    }
  });

  window.addEventListener("resize", () => renderer.resize());

  // Re-bake atlas once Google Noto Serif web fonts finish loading
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      renderer.rebuildAtlas(renderer.customPhrase);
    });
  }

  window.__roseApp = {
    renderer,
    stats: () => roseData.stats,
    setLanguage: (k) => {
      renderer.setLanguage(k);
      setActiveLangChip(k);
    },
    setView: (preset) => {
      renderer.setCameraPreset(preset);
      renderer.yaw = renderer.goalYaw;
      renderer.pitch = renderer.goalPitch;
      renderer.distance = renderer.goalDistance;
      renderer.targetY = renderer.goalTargetY;
      setActiveViewButton(preset);
    },
  };

  setTimeout(dismissHint, 6500);

  let lastTime = performance.now();
  function frame(now) {
    const dt = (now - lastTime) / 1000;
    lastTime = now;
    renderer.update(dt);
    renderer.render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
