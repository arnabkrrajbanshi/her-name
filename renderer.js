/**
 * High-DPI Custom 3D Canvas Renderer for the "I Love You" Rose.
 *
 * Combines subtle depth-sorted velvet petal/leaf contour meshes (for crisp
 * 3D occlusion and unmistakable rose silhouette) with dense tangent-aligned
 * miniature "I Love You" typography sprites, double-sided lighting, inner
 * bud ambient occlusion, and warm crimson rim glow.
 */
(function (global) {
  "use strict";

  const PETAL_PALETTE = [
    "#470512",
    "#680719",
    "#8b0a21",
    "#af0f29",
    "#d01836",
    "#ea2444",
    "#ff3b5b",
    "#ff5673",
    "#ff768e",
    "#ff99ab",
    "#ffbcc8",
    "#ffe1e7",
  ];

  const FOLIAGE_PALETTE = [
    "#0f351f",
    "#1a5232",
    "#267045",
    "#35915b",
    "#4fb577",
    "#7ad89d",
  ];

  const THORN_PALETTE = [
    "#3e141b",
    "#6e212a",
    "#9f333d",
  ];

  const WHISPER_PALETTE = [
    "#df526d",
    "#ffa8b8",
  ];

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function normalize3(x, y, z) {
    const l = Math.hypot(x, y, z) || 1;
    return [x / l, y / l, z / l];
  }

  /** Build crisp offscreen text sprites for a color ramp. */
  function createSpriteSet(text, palette, fontSpec, glowStrength, superScale) {
    const measureCanvas = document.createElement("canvas");
    const mctx = measureCanvas.getContext("2d");
    mctx.font = fontSpec;
    const metrics = mctx.measureText(text);
    const padX = Math.ceil(glowStrength > 0 ? 18 * superScale : 6 * superScale);
    const padY = Math.ceil(glowStrength > 0 ? 14 * superScale : 5 * superScale);
    const textW = Math.ceil(metrics.width);
    const textH = Math.ceil(28 * superScale);
    const w = Math.max(24, textW + padX * 2);
    const h = Math.max(16, textH + padY * 2);

    const sprites = [];
    for (let i = 0; i < palette.length; i++) {
      const color = palette[i];
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const ctx = c.getContext("2d");
      ctx.font = fontSpec;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      if (glowStrength > 0) {
        ctx.shadowColor = color;
        ctx.shadowBlur = glowStrength * superScale;
        ctx.fillStyle = color;
        ctx.fillText(text, w * 0.5, h * 0.5);
        ctx.shadowBlur = glowStrength * 0.32 * superScale;
      }

      ctx.fillStyle = color;
      ctx.fillText(text, w * 0.5, h * 0.5);
      sprites.push(c);
    }

    return {
      sprites,
      width: w,
      height: h,
      aspect: w / h,
    };
  }

  class RoseRenderer {
    constructor(canvas, data) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d", { alpha: true });
      this.data = data;
      this.phrase = "I Love You";
      this.glowAmount = 0.85;

      // Camera spherical coordinates
      this.yaw = 0.55;
      this.pitch = 0.30;
      this.distance = 5.0;
      this.targetY = -0.34;

      this.goalYaw = this.yaw;
      this.goalPitch = this.pitch;
      this.goalDistance = this.distance;
      this.goalTargetY = this.targetY;

      this.velYaw = 0;
      this.velPitch = 0;

      this.autoRotate = true;
      this.isDragging = false;
      this.time = 0;
      this.dpr = 1;
      this.viewW = 800;
      this.viewH = 600;

      this.keyLight = normalize3(0.55, 0.82, 0.62);

      this._renderQueue = [];
      this._sprites = null;
      this.rebuildSprites(this.phrase);
      this.resize();
    }

    rebuildSprites(text) {
      const cleaned = (text || "").trim() || "I Love You";
      this.phrase = cleaned;

      const superScale = 1.6;
      const basePx = cleaned.length <= 12 ? 22 : clamp(22 * (12 / cleaned.length), 13, 22);
      const fontSpec = `italic 600 ${Math.round(basePx * superScale)}px "Cormorant Garamond", Georgia, "Times New Roman", serif`;

      this._sprites = {
        petal: createSpriteSet(cleaned, PETAL_PALETTE, fontSpec, 0, superScale),
        petalGlow: createSpriteSet(cleaned, PETAL_PALETTE.slice(5), fontSpec, 10, superScale),
        foliage: createSpriteSet(cleaned, FOLIAGE_PALETTE, fontSpec, 0, superScale),
        thorn: createSpriteSet(cleaned, THORN_PALETTE, fontSpec, 0, superScale),
        whisper: createSpriteSet(cleaned, WHISPER_PALETTE, fontSpec, 6, superScale),
      };
    }

    setData(data) {
      this.data = data;
    }

    setGlow(value) {
      this.glowAmount = clamp(value, 0, 1.5);
    }

    setCameraPreset(preset) {
      if (preset === "hero") {
        this.goalYaw = 0.55;
        this.goalPitch = 0.30;
        this.goalDistance = 5.0;
        this.goalTargetY = -0.34;
      } else if (preset === "top") {
        this.goalYaw = this.yaw;
        this.goalPitch = 1.38;
        this.goalDistance = 3.25;
        this.goalTargetY = 0.42;
      } else if (preset === "side") {
        this.goalYaw = 1.52;
        this.goalPitch = 0.06;
        this.goalDistance = 4.9;
        this.goalTargetY = -0.34;
      } else if (preset === "close") {
        this.goalYaw = 0.38;
        this.goalPitch = 0.48;
        this.goalDistance = 2.05;
        this.goalTargetY = 0.44;
      }
      this.velYaw = 0;
      this.velPitch = 0;
    }

    resize() {
      const rect = this.canvas.getBoundingClientRect();
      this.viewW = Math.max(1, rect.width || window.innerWidth);
      this.viewH = Math.max(1, rect.height || window.innerHeight);
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.round(this.viewW * this.dpr);
      this.canvas.height = Math.round(this.viewH * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }

    update(dt) {
      const clampedDt = Math.min(dt, 0.05);
      this.time += clampedDt;

      if (!this.isDragging) {
        if (this.autoRotate) {
          this.goalYaw += clampedDt * 0.25;
        }
        this.goalYaw += this.velYaw;
        this.goalPitch = clamp(this.goalPitch + this.velPitch, -1.48, 1.48);
        const damping = Math.pow(0.06, clampedDt);
        this.velYaw *= damping;
        this.velPitch *= damping;
      }

      const ease = 1 - Math.exp(-8.5 * clampedDt);
      this.yaw = lerp(this.yaw, this.goalYaw, ease);
      this.pitch = lerp(this.pitch, this.goalPitch, ease);
      this.distance = lerp(this.distance, this.goalDistance, ease);
      this.targetY = lerp(this.targetY, this.goalTargetY, ease);
    }

    render() {
      const ctx = this.ctx;
      const w = this.viewW;
      const h = this.viewH;
      const cx = w * 0.5;
      const cy = h * 0.5;

      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // Camera basis
      const cosYaw = Math.cos(this.yaw);
      const sinYaw = Math.sin(this.yaw);
      const cosPitch = Math.cos(this.pitch);
      const sinPitch = Math.sin(this.pitch);

      const camX = this.distance * cosPitch * sinYaw;
      const camY = this.targetY + this.distance * sinPitch;
      const camZ = this.distance * cosPitch * cosYaw;

      const fwdX = -cosPitch * sinYaw;
      const fwdY = -sinPitch;
      const fwdZ = -cosPitch * cosYaw;

      const rightX = cosYaw;
      const rightY = 0;
      const rightZ = -sinYaw;

      const upX = -sinPitch * sinYaw;
      const upY = cosPitch;
      const upZ = -sinPitch * cosYaw;

      const minDim = Math.min(w, h);
      const fovScale = minDim * 0.96;

      const project = (wx, wy, wz) => {
        const rx = wx - camX;
        const ry = wy - camY;
        const rz = wz - camZ;
        const vz = rx * fwdX + ry * fwdY + rz * fwdZ;
        if (vz < 0.25) return null;
        const p = fovScale / vz;
        return {
          x: cx + (rx * rightX + ry * rightY + rz * rightZ) * p,
          y: cy - (rx * upX + ry * upY + rz * upZ) * p,
          z: vz,
          p,
        };
      };

      // Atmospheric rose halo behind the blossom
      const halo = project(0, 0.36, 0);
      if (halo) {
        const hr = Math.max(95, 1.38 * halo.p);
        const bgGlow = ctx.createRadialGradient(halo.x, halo.y, hr * 0.08, halo.x, halo.y, hr);
        const gAlpha = 0.28 * clamp(this.glowAmount, 0.15, 1.3);
        bgGlow.addColorStop(0, `rgba(196, 20, 52, ${gAlpha.toFixed(3)})`);
        bgGlow.addColorStop(0.42, `rgba(108, 8, 28, ${(gAlpha * 0.45).toFixed(3)})`);
        bgGlow.addColorStop(1, "rgba(22, 2, 7, 0)");
        ctx.fillStyle = bgGlow;
        ctx.beginPath();
        ctx.arc(halo.x, halo.y, hr, 0, Math.PI * 2);
        ctx.fill();
      }

      // Floating stardust embers
      const dust = this.data.dust;
      const t = this.time;
      for (let i = 0; i < dust.length; i++) {
        const d = dust[i];
        const pt = project(d.x, d.y + Math.sin(t * d.speed + d.phase) * 0.12, d.z);
        if (!pt || pt.x < -16 || pt.x > w + 16 || pt.y < -16 || pt.y > h + 16) continue;
        const twinkle = 0.52 + 0.48 * Math.sin(t * d.speed * 1.8 + d.phase * 2.1);
        const a = d.alpha * twinkle * clamp(this.glowAmount + 0.2, 0.2, 1.2);
        const rad = clamp(d.size * (3.1 / pt.z), 0.7, 3.4);
        ctx.fillStyle = d.warm
          ? `rgba(255, 202, 212, ${a.toFixed(3)})`
          : `rgba(255, 92, 122, ${(a * 0.88).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, rad, 0, Math.PI * 2);
        ctx.fill();
      }

      // Blended world + camera key/rim lighting so the rose glows richly from all 360°
      const lk = normalize3(
        this.keyLight[0] * 0.42 + (rightX * 0.55 + upX * 0.72 - fwdX * 0.42) * 0.58,
        this.keyLight[1] * 0.42 + (rightY * 0.55 + upY * 0.72 - fwdY * 0.42) * 0.58,
        this.keyLight[2] * 0.42 + (rightZ * 0.55 + upZ * 0.72 - fwdZ * 0.42) * 0.58
      );
      const lr = normalize3(
        -rightX * 0.78 + upX * 0.45 + fwdX * 0.45,
        -rightY * 0.78 + upY * 0.45 + fwdY * 0.45,
        -rightZ * 0.78 + upZ * 0.45 + fwdZ * 0.45
      );

      // Subtle emerald backbone line behind the stem words
      if (this.data.stemCurve && this.data.stemCurve.length > 1) {
        ctx.save();
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        let started = false;
        let avgZ = 0;
        let count = 0;
        for (let i = 0; i < this.data.stemCurve.length; i++) {
          const sp = this.data.stemCurve[i];
          const p = project(sp[0], sp[1], sp[2]);
          if (!p) continue;
          if (!started) {
            ctx.moveTo(p.x, p.y);
            started = true;
          } else {
            ctx.lineTo(p.x, p.y);
          }
          avgZ += p.z;
          count++;
        }
        if (started && count > 0) {
          const z = avgZ / count;
          ctx.strokeStyle = "rgba(18, 62, 36, 0.72)";
          ctx.lineWidth = clamp((0.068 * fovScale) / z, 4, 22);
          ctx.stroke();
        }
        ctx.restore();
      }

      // -------------------------------------------------------------------
      // Build depth-sorted draw queue (velvet meshes + typography phrases)
      // -------------------------------------------------------------------
      const queue = this._renderQueue;
      let qLen = 0;
      const breatheAmt = 0.007;

      // 1. Velvet petal, sepal, and leaf meshes
      const meshes = this.data.meshes || [];
      for (let i = 0; i < meshes.length; i++) {
        const m = meshes[i];
        const b = m.kind === "petal" ? 1 + Math.sin(t * 0.9 + (m.petalIndex || 0) * 0.45) * breatheAmt : 1;
        const cp = project(m.center[0] * b, m.center[1], m.center[2] * b);
        if (!cp) continue;

        const pts = [];
        let ok = true;
        for (let k = 0; k < m.points.length; k++) {
          const v = m.points[k];
          const pv = project(v[0] * b, v[1], v[2] * b);
          if (!pv) {
            ok = false;
            break;
          }
          pts.push(pv);
        }
        if (!ok || pts.length < 3) continue;

        const baseP = project(m.basePt[0] * b, m.basePt[1], m.basePt[2] * b) || cp;
        const tipP = project(m.tipPt[0] * b, m.tipPt[1], m.tipPt[2] * b) || cp;

        // Subtle shading on velvet surface
        const viewDot = m.normal[0] * (-fwdX) + m.normal[1] * (-fwdY) + m.normal[2] * (-fwdZ);
        const sgn = viewDot >= 0 ? 1 : -1;
        const ndl = Math.max(0, m.normal[0] * sgn * lk[0] + m.normal[1] * sgn * lk[1] + m.normal[2] * sgn * lk[2]);
        const rim = Math.pow(Math.max(0, m.normal[0] * sgn * lr[0] + m.normal[1] * sgn * lr[1] + m.normal[2] * sgn * lr[2]), 1.8);

        let entry = queue[qLen];
        if (!entry) {
          entry = {};
          queue[qLen] = entry;
        }
        entry.type = 2; // velvet contour mesh
        entry.z = cp.z + 0.032; // sit cleanly just behind its own text phrases
        entry.kind = m.kind;
        entry.t = m.t || 0.5;
        entry.pts = pts;
        entry.baseP = baseP;
        entry.tipP = tipP;
        entry.ndl = ndl;
        entry.rim = rim;
        entry.viewDot = viewDot;
        qLen++;
      }

      // 2. Miniature "I Love You" typography sprites
      const items = this.data.items;
      const basePhraseWorldLen = this.phrase.length <= 12 ? 0.25 : 0.29;

      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        let wx = it.x;
        let wy = it.y;
        let wz = it.z;

        if (it.kind === "whisper") {
          wy += Math.sin(t * it.driftSpeed + it.phase) * it.driftAmp;
          const sw = t * 0.06;
          const ca = Math.cos(sw);
          const sa = Math.sin(sw);
          const nx0 = wx * ca - wz * sa;
          const nz0 = wx * sa + wz * ca;
          wx = nx0;
          wz = nz0;
        } else if (it.kind === "petal") {
          const b = 1 + Math.sin(t * 0.9 + it.phase * 0.25) * breatheAmt;
          wx *= b;
          wz *= b;
        }

        const sp = project(wx, wy, wz);
        if (!sp || sp.x < -120 || sp.x > w + 120 || sp.y < -70 || sp.y > h + 70) continue;

        // Tangent projection for surface-aligned orientation
        const halfLen = basePhraseWorldLen * 0.5 * it.scale;
        const ep = project(wx + it.tx * halfLen, wy + it.ty * halfLen, wz + it.tz * halfLen);
        if (!ep) continue;

        let dx = ep.x - sp.x;
        let dy = ep.y - sp.y;
        const projHalfLen = Math.hypot(dx, dy);
        if (dx < 0) {
          dx = -dx;
          dy = -dy;
        }
        const angle = Math.atan2(dy, dx);

        // Double-sided velvet normal lighting
        const viewDot = it.nx * (-fwdX) + it.ny * (-fwdY) + it.nz * (-fwdZ);
        const faceSign = viewDot >= 0 ? 1 : -1;
        const nX = it.nx * faceSign;
        const nY = it.ny * faceSign;
        const nZ = it.nz * faceSign;

        const ndlKey = Math.max(0, nX * lk[0] + nY * lk[1] + nZ * lk[2]);
        const ndlRim = Math.pow(Math.max(0, nX * lr[0] + nY * lr[1] + nZ * lr[2]), 1.6);
        const fresnel = Math.pow(1 - Math.abs(viewDot), 1.85);
        const innerTint = viewDot < 0 ? 0.9 : 1.0;

        const naturalW = basePhraseWorldLen * it.scale * sp.p;
        const drawW = clamp(lerp(naturalW * 0.68, projHalfLen * 2.1, 0.52), 18, 220);
        const depthNorm = clamp((sp.z - (this.distance - 1.4)) / 2.8, 0, 1);

        let alpha = 0.94;
        let brightness = 0.5;
        let glowPass = false;

        if (it.kind === "petal") {
          const rimBoost = it.isRim ? 0.28 : 0;
          brightness =
            (0.28 + 0.5 * ndlKey + 0.22 * ndlRim + 0.14 * fresnel + rimBoost) *
            it.ao *
            innerTint;
          brightness = clamp(brightness, 0.08, 1.0);
          alpha = lerp(0.98, 0.52, depthNorm * 0.62);
          if (it.isRim) alpha = Math.max(alpha, 0.9);
          if (it.glow > 0.28 && this.glowAmount > 0.08 && brightness > 0.44) {
            glowPass = true;
          }
        } else if (it.kind === "foliage") {
          brightness = (0.34 + 0.56 * ndlKey + 0.18 * ndlRim) * it.ao;
          brightness = clamp(brightness, 0.12, 1.0);
          alpha = lerp(0.96, 0.56, depthNorm * 0.68);
        } else if (it.kind === "thorn") {
          brightness = (0.3 + 0.62 * ndlKey) * it.ao;
          brightness = clamp(brightness, 0.14, 1.0);
          alpha = lerp(0.92, 0.54, depthNorm * 0.68);
        } else {
          const pulse = 0.55 + 0.45 * Math.sin(t * 0.85 + it.phase);
          brightness = clamp(0.45 + 0.55 * pulse, 0, 1);
          alpha = it.ao * 0.48 * pulse * lerp(1.0, 0.35, depthNorm);
          glowPass = this.glowAmount > 0.25;
        }

        let entry = queue[qLen];
        if (!entry) {
          entry = {};
          queue[qLen] = entry;
        }
        entry.type = 0;
        entry.z = sp.z;
        entry.sx = sp.x;
        entry.sy = sp.y;
        entry.angle = angle;
        entry.drawW = drawW;
        entry.kind = it.kind;
        entry.brightness = brightness;
        entry.alpha = alpha;
        entry.glowPass = glowPass;
        entry.glowWeight = it.glow || 0;
        qLen++;
      }

      queue.length = qLen;
      queue.sort(compareByDepthDesc);

      // -------------------------------------------------------------------
      // Render sorted queue
      // -------------------------------------------------------------------
      const sprites = this._sprites;

      for (let i = 0; i < qLen; i++) {
        const e = queue[i];

        if (e.type === 2) {
          // Subtle velvet petal / leaf contour silhouette for deep 3D layering
          ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
          const pts = e.pts;
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          for (let k = 1; k < pts.length; k++) {
            ctx.lineTo(pts[k].x, pts[k].y);
          }
          ctx.closePath();

          const grad = ctx.createLinearGradient(e.baseP.x, e.baseP.y, e.tipP.x, e.tipP.y);
          if (e.kind === "petal") {
            const lit = clamp(0.32 + 0.46 * e.ndl + 0.25 * e.rim, 0.2, 1.0);
            const tBias = lerp(0.55, 1.0, e.t);
            const rTop = Math.round(lerp(92, 178, lit * tBias));
            const gTop = Math.round(lerp(6, 26, lit * tBias));
            const bTop = Math.round(lerp(20, 48, lit * tBias));
            const rBase = Math.round(lerp(28, 62, e.t));
            const gBase = Math.round(lerp(2, 6, e.t));
            const bBase = Math.round(lerp(8, 16, e.t));

            grad.addColorStop(0, `rgba(${rBase}, ${gBase}, ${bBase}, 0.58)`);
            grad.addColorStop(0.58, `rgba(${Math.round(rTop * 0.72)}, ${Math.round(gTop * 0.65)}, ${Math.round(bTop * 0.7)}, 0.44)`);
            grad.addColorStop(1, `rgba(${rTop}, ${gTop}, ${bTop}, 0.34)`);
            ctx.globalAlpha = 1;
            ctx.fillStyle = grad;
            ctx.fill();

            // Delicate hairline highlight tracing the curved lip of each petal
            ctx.strokeStyle = `rgba(${Math.min(255, rTop + 65)}, ${Math.min(200, gTop + 62)}, ${Math.min(220, bTop + 72)}, ${(0.16 + 0.22 * e.rim).toFixed(3)})`;
            ctx.lineWidth = 0.8;
            ctx.stroke();
          } else {
            // Emerald leaf/sepal velvet backing
            const lit = clamp(0.35 + 0.55 * e.ndl, 0.25, 1.0);
            const g1 = Math.round(lerp(36, 74, lit));
            const g2 = Math.round(lerp(56, 114, lit));
            grad.addColorStop(0, `rgba(10, ${g1}, ${Math.round(g1 * 0.58)}, 0.58)`);
            grad.addColorStop(1, `rgba(20, ${g2}, ${Math.round(g2 * 0.6)}, 0.4)`);
            ctx.globalAlpha = 1;
            ctx.fillStyle = grad;
            ctx.fill();
            ctx.strokeStyle = "rgba(86, 188, 126, 0.2)";
            ctx.lineWidth = 0.75;
            ctx.stroke();
          }
          continue;
        }

        let set;
        if (e.kind === "petal") set = sprites.petal;
        else if (e.kind === "foliage") set = sprites.foliage;
        else if (e.kind === "thorn") set = sprites.thorn;
        else set = sprites.whisper;

        const maxIdx = set.sprites.length - 1;
        const idx = clamp(Math.round(e.brightness * maxIdx), 0, maxIdx);
        const img = set.sprites[idx];
        const drawH = e.drawW / set.aspect;

        const cosA = Math.cos(e.angle);
        const sinA = Math.sin(e.angle);
        ctx.setTransform(
          cosA * this.dpr,
          sinA * this.dpr,
          -sinA * this.dpr,
          cosA * this.dpr,
          e.sx * this.dpr,
          e.sy * this.dpr
        );

        if (e.glowPass && this.glowAmount > 0.05) {
          ctx.globalCompositeOperation = "lighter";
          const gSet = sprites.petalGlow;
          const gIdx = clamp(Math.round(e.brightness * (gSet.sprites.length - 1)), 0, gSet.sprites.length - 1);
          ctx.globalAlpha = clamp(e.alpha * e.glowWeight * 0.42 * this.glowAmount, 0, 0.52);
          const gw = e.drawW * 1.1;
          const gh = gw / gSet.aspect;
          ctx.drawImage(gSet.sprites[gIdx], -gw * 0.5, -gh * 0.5, gw, gh);
          ctx.globalCompositeOperation = "source-over";
        }

        ctx.globalAlpha = e.alpha;
        ctx.drawImage(img, -e.drawW * 0.5, -drawH * 0.5, e.drawW, drawH);
      }

      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    }
  }

  function compareByDepthDesc(a, b) {
    return b.z - a.z;
  }

  global.RoseRenderer = RoseRenderer;
})(window);
