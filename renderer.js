/**
 * Hardware-Accelerated WebGL Instanced 3D Renderer for the 32,000-Inscription
 * Multilingual "I Love You Chandni" Rose.
 *
 * Renders:
 *   Pass 1 — Subtle dark velvet 3D petal, calyx, sepal, stem & leaf meshes
 *            with hardware Z-buffer depth writing.
 *   Pass 2 — ALL 32,000 tangent-aligned multilingual "I Love You Chandni" quads
 *            in a SINGLE instanced draw call using a 2048x1024 mipmapped atlas.
 *   Pass 3 — Soft floating stardust glow points.
 */
(function (global) {
  "use strict";

  const LANGUAGES = [
    { key: "en", label: "English", text: "I Love You Chandni", font: 'italic 600 74px "Cormorant Garamond", Georgia, "Times New Roman", serif' },
    { key: "hi", label: "हिंदी", text: "मैं तुमसे प्यार करता हूँ चाँदनी", font: '600 58px "Noto Serif Devanagari", "Kohinoor Devanagari", FreeSerif, serif' },
    { key: "bn", label: "বাংলা", text: "আমি তোমায় ভালোবাসি চাঁদনী", font: '600 58px "Noto Serif Bengali", "Kohinoor Bangla", FreeSerif, serif' },
    { key: "fr", label: "Français", text: "Je t'aime Chandni", font: 'italic 600 74px "Cormorant Garamond", Georgia, "Times New Roman", serif' },
    { key: "ne", label: "नेपाली", text: "म तिमीलाई माया गर्छु चाँदनी", font: '600 58px "Noto Serif Devanagari", "Kohinoor Devanagari", FreeSerif, serif' },
    { key: "mr", label: "मराठी", text: "मी तुझ्यावर प्रेम करतो चांदनी", font: '600 58px "Noto Serif Devanagari", "Kohinoor Devanagari", FreeSerif, serif' },
    { key: "kn", label: "ಕನ್ನಡ", text: "ನಾನು ನಿನ್ನನ್ನು ಪ್ರೀತಿಸುತ್ತೇನೆ ಚಾಂದ್ನಿ", font: '600 50px "Noto Serif Kannada", "Noto Sans Kannada", FreeSerif, serif' },
    { key: "ta", label: "தமிழ்", text: "நான் உன்னை காதலிக்கிறேன் சாந்தினி", font: '600 50px "Noto Serif Tamil", "Noto Sans Tamil", FreeSerif, serif' },
    { key: "bho", label: "भोजपुरी", text: "हम तोहरा से प्यार करीला चाँदनी", font: '600 58px "Noto Serif Devanagari", "Kohinoor Devanagari", FreeSerif, serif' },
  ];

  const ATLAS_W = 2048;
  const ATLAS_H = 1024;
  const ATLAS_COLS = 2;
  const ATLAS_ROWS = 5;
  const CELL_W = ATLAS_W / ATLAS_COLS; // 1024
  const CELL_H = ATLAS_H / ATLAS_ROWS; // ~204.8

  const clamp = (v, min, max) => (v < min ? min : v > max ? max : v);
  const lerp = (a, b, t) => a + (b - a) * t;

  function makePerspective(fovRad, aspect, near, far) {
    const f = 1 / Math.tan(fovRad * 0.5);
    const nf = 1 / (near - far);
    return new Float32Array([
      f / aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (far + near) * nf, -1,
      0, 0, 2 * far * near * nf, 0,
    ]);
  }

  function makeLookAt(ex, ey, ez, tx, ty, tz) {
    let zx = ex - tx, zy = ey - ty, zz = ez - tz;
    let zl = Math.hypot(zx, zy, zz) || 1;
    zx /= zl; zy /= zl; zz /= zl;

    // up = (0, 1, 0)
    let xx = zz, xy = 0, xz = -zx;
    let xl = Math.hypot(xx, xy, xz) || 1;
    xx /= xl; xy /= xl; xz /= xl;

    const yx = zy * xz - zz * xy;
    const yy = zz * xx - zx * xz;
    const yz = zx * xy - zy * xx;

    return {
      view: new Float32Array([
        xx, yx, zx, 0,
        xy, yy, zy, 0,
        xz, yz, zz, 0,
        -(xx * ex + xy * ey + xz * ez),
        -(yx * ex + yy * ey + yz * ez),
        -(zx * ex + zy * ey + zz * ez),
        1,
      ]),
      right: [xx, xy, xz],
      up: [yx, yy, yz],
      forward: [-zx, -zy, -zz],
    };
  }

  function compileShader(gl, type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.error("Shader compile error:", gl.getShaderInfoLog(s));
      gl.deleteShader(s);
      return null;
    }
    return s;
  }

  function createProgram(gl, vsSrc, fsSrc) {
    const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
    if (!vs || !fs) return null;
    const p = gl.createProgram();
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      console.error("Program link error:", gl.getProgramInfoLog(p));
      return null;
    }
    return p;
  }

  // -------------------------------------------------------------------------
  // Shaders
  // -------------------------------------------------------------------------
  const MESH_VS = `
    attribute vec3 aPos;
    attribute vec3 aNorm;
    attribute vec3 aMeta; // (kind, petalT, v)
    uniform mat4 uView;
    uniform mat4 uProj;
    uniform float uTime;
    varying vec3 vNorm;
    varying vec3 vPos;
    varying vec3 vMeta;
    void main() {
      vec3 p = aPos;
      if (aMeta.x < 0.5) {
        float b = 1.0 + sin(uTime * 0.9 + aMeta.y * 6.0) * 0.006;
        p.xz *= b;
      }
      vPos = p;
      vNorm = normalize(aNorm);
      vMeta = aMeta;
      gl_Position = uProj * uView * vec4(p, 1.0);
    }
  `;

  const MESH_FS = `
    precision mediump float;
    uniform vec3 uCamPos;
    uniform vec3 uKeyDir;
    uniform vec3 uRimDir;
    uniform float uGlow;
    varying vec3 vNorm;
    varying vec3 vPos;
    varying vec3 vMeta;
    void main() {
      vec3 V = normalize(uCamPos - vPos);
      vec3 N = normalize(vNorm);
      if (dot(N, V) < 0.0) N = -N;
      float ndl = max(0.0, dot(N, uKeyDir));
      float rim = pow(max(0.0, dot(N, uRimDir)), 1.9);
      float fres = pow(1.0 - max(0.0, dot(N, V)), 2.2);

      vec3 col;
      if (vMeta.x < 0.5) {
        // Deep velvety crimson rose petal backing
        float t = vMeta.y;
        float v = vMeta.z;
        vec3 baseCol = mix(vec3(0.09, 0.008, 0.025), vec3(0.22, 0.016, 0.048), t);
        vec3 midCol  = mix(vec3(0.26, 0.018, 0.055), vec3(0.56, 0.045, 0.115), t);
        vec3 lipCol  = mix(vec3(0.55, 0.055, 0.13), vec3(0.84, 0.12, 0.24), t);
        col = mix(baseCol, midCol, smoothstep(0.05, 0.58, v));
        col = mix(col, lipCol, smoothstep(0.55, 1.0, v));
        col *= (0.48 + 0.56 * ndl);
        col += vec3(0.45, 0.08, 0.16) * rim * (0.35 + 0.4 * uGlow);
        col += vec3(0.32, 0.04, 0.09) * fres * 0.45;
        gl_FragColor = vec4(col, 0.92);
      } else {
        // Deep emerald stem / calyx / leaf backing
        float v = vMeta.z;
        vec3 g0 = vec3(0.025, 0.11, 0.062);
        vec3 g1 = vec3(0.085, 0.27, 0.155);
        col = mix(g0, g1, v * 0.7 + 0.3) * (0.5 + 0.65 * ndl);
        col += vec3(0.08, 0.24, 0.14) * fres * 0.35;
        gl_FragColor = vec4(col, 0.94);
      }
    }
  `;

  const TEXT_VS = `
    attribute vec2 aCorner;   // [-0.5..0.5, -0.5..0.5]
    attribute vec3 aPos;
    attribute vec3 aTangent;
    attribute vec3 aNormal;
    attribute vec4 aMeta;     // (scale, langIdx, kindId, ao)
    attribute vec2 aExtra;    // (glow, phase)

    uniform mat4 uView;
    uniform mat4 uProj;
    uniform vec3 uCamPos;
    uniform vec3 uCamRight;
    uniform vec3 uCamUp;
    uniform vec3 uKeyDir;
    uniform vec3 uRimDir;
    uniform float uTime;
    uniform float uGlow;
    uniform float uLangOverride; // -1.0 = all 9, 0..8 = single lang, 9.0 = custom
    uniform float uAspects[10];

    varying vec2 vUv;
    varying vec3 vColor;
    varying float vAlpha;

    void main() {
      float scale = aMeta.x;
      float rawLang = aMeta.y;
      float kindId = aMeta.z;
      float ao = aMeta.w;
      float glow = aExtra.x;
      float phase = aExtra.y;

      int slot = int(clamp(uLangOverride >= 0.0 ? uLangOverride : rawLang, 0.0, 9.0) + 0.5);
      float aspect = 4.2;
      if (slot == 0) aspect = uAspects[0];
      else if (slot == 1) aspect = uAspects[1];
      else if (slot == 2) aspect = uAspects[2];
      else if (slot == 3) aspect = uAspects[3];
      else if (slot == 4) aspect = uAspects[4];
      else if (slot == 5) aspect = uAspects[5];
      else if (slot == 6) aspect = uAspects[6];
      else if (slot == 7) aspect = uAspects[7];
      else if (slot == 8) aspect = uAspects[8];
      else aspect = uAspects[9];

      vec3 center = aPos;
      vec3 T = normalize(aTangent);
      vec3 N = normalize(aNormal);

      // Gentle living motion
      if (kindId > 2.5) {
        // Floating whisper halo orbits softly
        float drift = sin(uTime * 0.42 + phase) * 0.12;
        center.y += drift;
        float sw = uTime * 0.07;
        float cs = cos(sw), sn = sin(sw);
        center.xz = mat2(cs, -sn, sn, cs) * center.xz;
        T.xz = mat2(cs, -sn, sn, cs) * T.xz;
      } else if (kindId < 0.5) {
        float b = 1.0 + sin(uTime * 0.9 + phase * 0.25) * 0.006;
        center.xz *= b;
      }

      // Compute upright surface-aligned basis facing camera cleanly
      vec3 toCam = normalize(uCamPos - center);
      float vDot = dot(N, toCam);
      float sgn = vDot >= 0.0 ? 1.0 : -1.0;
      vec3 nVis = N * sgn;

      vec3 rightAxis = T;
      if (dot(rightAxis, uCamRight) < 0.0) rightAxis = -rightAxis;

      // For floating whispers, orient smoothly toward camera for effortless reading
      if (kindId > 2.5) {
        rightAxis = normalize(mix(rightAxis, uCamRight, 0.85));
      }
      vec3 upAxis = cross(nVis, rightAxis);
      float ul = length(upAxis);
      upAxis = ul > 0.05 ? upAxis / ul : uCamUp;
      if (dot(upAxis, uCamUp) < 0.0) upAxis = -upAxis;
      if (kindId > 2.5) {
        upAxis = uCamUp;
      }

      // Uniform TRUE cell aspect ratio (CELL_W / CELL_H = 5.0) — zero stretching or squashing!
      float baseH = kindId > 2.5 ? 0.048 : (kindId > 1.5 ? 0.018 : (kindId > 0.5 ? 0.021 : 0.026));
      float h = baseH * scale;
      float w = h * 5.0;

      // Softly cap extreme horizontal width only on tightly curved inner petals
      float maxW = kindId > 2.5 ? 1.15 : 0.28;
      if (w > maxW) {
        float k = maxW / w;
        w = maxW;
        h *= k;
      }

      vec3 worldPos = center + nVis * (kindId < 0.5 ? 0.018 : 0.008) + rightAxis * (aCorner.x * w) + upAxis * (aCorner.y * h);

      // Atlas UV mapping (2 cols x 5 rows)
      float col = mod(float(slot), 2.0);
      float row = floor(float(slot) / 2.0);
      vec2 cellUv = vec2(aCorner.x + 0.5, 0.5 - aCorner.y);
      vUv = vec2((col + cellUv.x) / 2.0, (row + cellUv.y) / 5.0);

      // Double-sided velvet shading
      float ndl = max(0.0, dot(nVis, uKeyDir));
      float rim = pow(max(0.0, dot(nVis, uRimDir)), 1.6);
      float fres = pow(1.0 - max(0.0, abs(vDot)), 1.8);
      float lit = clamp((0.32 + 0.52 * ndl + 0.26 * rim + 0.16 * fres) * ao, 0.16, 1.32);

      if (kindId < 0.5) {
        // Rose petals: rich ruby shadows -> glowing scarlet -> sunlit rose-blush rims
        vec3 darkC = vec3(0.52, 0.04, 0.11);
        vec3 midC  = vec3(0.98, 0.16, 0.32);
        vec3 hiC   = vec3(1.0, 0.72, 0.8);
        vColor = mix(darkC, midC, clamp(lit * 0.94, 0.0, 1.0));
        vColor = mix(vColor, hiC, clamp((lit - 0.62) * 1.45 + glow * 0.34 * uGlow, 0.0, 1.0));
        vAlpha = clamp(0.42 + glow * 0.44, 0.32, 0.94);
      } else if (kindId < 1.5) {
        // Emerald calyx, sepals, stem & leaves
        vec3 gDark = vec3(0.12, 0.38, 0.21);
        vec3 gMid  = vec3(0.32, 0.78, 0.46);
        vec3 gHi   = vec3(0.62, 0.96, 0.74);
        vColor = mix(gDark, gMid, clamp(lit * 0.95, 0.0, 1.0));
        vColor = mix(vColor, gHi, clamp((lit - 0.75) * 1.25, 0.0, 0.8));
        vAlpha = 0.62;
      } else if (kindId < 2.5) {
        // Thorns (garnet-olive)
        vColor = mix(vec3(0.36, 0.1, 0.14), vec3(0.84, 0.3, 0.36), clamp(lit, 0.0, 1.0));
        vAlpha = 0.78;
      } else {
        // Luminous floating whisper halo — readable across all 9 languages right on load!
        float pulse = 0.6 + 0.4 * sin(uTime * 0.9 + phase);
        vColor = mix(vec3(1.0, 0.46, 0.6), vec3(1.0, 0.9, 0.94), pulse);
        vAlpha = clamp(ao * (0.62 + 0.34 * pulse) * (0.68 + 0.32 * uGlow), 0.28, 0.96);
      }

      gl_Position = uProj * uView * vec4(worldPos, 1.0);
    }
  `;

  const TEXT_FS = `
    precision mediump float;
    uniform sampler2D uAtlas;
    varying vec2 vUv;
    varying vec3 vColor;
    varying float vAlpha;
    void main() {
      float texA = texture2D(uAtlas, vUv).a;
      float alpha = texA * vAlpha;
      if (alpha < 0.12) discard;
      gl_FragColor = vec4(vColor, alpha);
    }
  `;

  const DUST_VS = `
    attribute vec3 aPos;
    attribute vec2 aMeta; // (size, phase)
    uniform mat4 uView;
    uniform mat4 uProj;
    uniform float uTime;
    uniform float uDpr;
    varying float vTwinkle;
    void main() {
      vec3 p = aPos;
      p.y += sin(uTime * 0.45 + aMeta.y) * 0.12;
      vec4 vp = uView * vec4(p, 1.0);
      gl_Position = uProj * vp;
      vTwinkle = 0.45 + 0.55 * sin(uTime * 1.4 + aMeta.y * 2.3);
      gl_PointSize = clamp((aMeta.x * 16.0 * uDpr) / max(0.5, -vp.z), 1.5, 9.0);
    }
  `;

  const DUST_FS = `
    precision mediump float;
    uniform float uGlow;
    varying float vTwinkle;
    void main() {
      float d = length(gl_PointCoord - 0.5) * 2.0;
      if (d > 1.0) discard;
      float a = pow(1.0 - d, 2.1) * vTwinkle * (0.28 + 0.42 * uGlow);
      gl_FragColor = vec4(1.0, 0.72, 0.78, a);
    }
  `;

  class RoseRenderer {
    constructor(canvas, data) {
      this.canvas = canvas;
      this.data = data;
      this.gl = canvas.getContext("webgl", {
        antialias: true,
        alpha: true,
        premultipliedAlpha: false,
      }) || canvas.getContext("experimental-webgl", {
        antialias: true,
        alpha: true,
        premultipliedAlpha: false,
      });

      this.extInst = this.gl ? this.gl.getExtension("ANGLE_instanced_arrays") : null;
      this.supported = Boolean(this.gl && this.extInst);

      this.langOverride = -1; // -1 = all 9 languages
      this.customPhrase = "I Love You Chandni";
      this.glowAmount = 0.85;

      // Camera spherical coordinates
      this.yaw = 0.52;
      this.pitch = 0.34;
      this.distance = 4.45;
      this.targetY = -0.4;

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

      this._aspects = new Float32Array(10);
      this._dustCount = 110;

      if (this.supported) {
        this._initGL();
        this.rebuildAtlas(this.customPhrase);
        this.setData(data);
      } else {
        this._showFallback();
      }
      this.resize();
    }

    _showFallback() {
      const ctx = this.canvas.getContext("2d");
      if (!ctx) return;
      ctx.fillStyle = "#ffe6eb";
      ctx.font = 'italic 22px Georgia, serif';
      ctx.textAlign = "center";
      ctx.fillText("WebGL is required to render all 32,000 3D inscriptions.", this.canvas.width / 2, this.canvas.height / 2);
    }

    _initGL() {
      const gl = this.gl;
      this.meshProg = createProgram(gl, MESH_VS, MESH_FS);
      this.textProg = createProgram(gl, TEXT_VS, TEXT_FS);
      this.dustProg = createProgram(gl, DUST_VS, DUST_FS);

      // Shared quad corner buffer (2 triangles = 6 verts)
      this.quadBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuf);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([
          -0.5, -0.5,  0.5, -0.5,  0.5,  0.5,
          -0.5, -0.5,  0.5,  0.5, -0.5,  0.5,
        ]),
        gl.STATIC_DRAW
      );

      // Instance buffers
      this.instPosBuf = gl.createBuffer();
      this.instTanBuf = gl.createBuffer();
      this.instNormBuf = gl.createBuffer();
      this.instMetaBuf = gl.createBuffer();
      this.instExtraBuf = gl.createBuffer();

      // Velvet mesh buffers
      this.meshPosBuf = gl.createBuffer();
      this.meshNormBuf = gl.createBuffer();
      this.meshMetaBuf = gl.createBuffer();

      // Floating stardust points
      const dPos = new Float32Array(this._dustCount * 3);
      const dMeta = new Float32Array(this._dustCount * 2);
      for (let i = 0; i < this._dustCount; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = 1.0 + Math.pow(Math.random(), 0.68) * 2.4;
        dPos[i * 3] = Math.cos(a) * r;
        dPos[i * 3 + 1] = -1.9 + Math.random() * 3.5;
        dPos[i * 3 + 2] = Math.sin(a) * r;
        dMeta[i * 2] = 0.8 + Math.random() * 1.9;
        dMeta[i * 2 + 1] = Math.random() * Math.PI * 2;
      }
      this.dustPosBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.dustPosBuf);
      gl.bufferData(gl.ARRAY_BUFFER, dPos, gl.STATIC_DRAW);
      this.dustMetaBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.dustMetaBuf);
      gl.bufferData(gl.ARRAY_BUFFER, dMeta, gl.STATIC_DRAW);

      // Atlas texture
      this.atlasTex = gl.createTexture();
      this._atlasCanvas = document.createElement("canvas");
      this._atlasCanvas.width = ATLAS_W;
      this._atlasCanvas.height = ATLAS_H;
    }

    /** Draw all 9 languages + 1 custom phrase into the 2048x1024 mipmapped atlas. */
    rebuildAtlas(customText) {
      if (!this.supported) return;
      this.customPhrase = (customText || "").trim() || "I Love You Chandni";

      const c = this._atlasCanvas;
      const ctx = c.getContext("2d");
      ctx.clearRect(0, 0, ATLAS_W, ATLAS_H);
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      const customLen = this.customPhrase.length;
      const customPx = customLen <= 18 ? 72 : clamp(Math.round(72 * (18 / customLen)), 40, 72);
      const entries = [
        ...LANGUAGES,
        {
          key: "custom",
          text: this.customPhrase,
          font: `italic 600 ${customPx}px "Cormorant Garamond", "Noto Serif Devanagari", "Noto Serif Bengali", "Noto Serif Kannada", "Noto Serif Tamil", Georgia, FreeSerif, serif`,
        },
      ];

      for (let i = 0; i < entries.length; i++) {
        const entry = entries[i];
        const col = i % ATLAS_COLS;
        const row = Math.floor(i / ATLAS_COLS);
        const cx = (col + 0.5) * CELL_W;
        const cy = (row + 0.5) * CELL_H;

        ctx.font = entry.font;
        const rawW = ctx.measureText(entry.text).width;
        const maxDrawW = CELL_W - 44;

        ctx.save();
        if (rawW > maxDrawW) {
          const sx = maxDrawW / rawW;
          ctx.translate(cx, cy);
          ctx.scale(sx, sx);
          ctx.fillText(entry.text, 0, 0);
          this._aspects[i] = clamp((rawW * sx) / (CELL_H * 0.62), 1.8, 11.5);
        } else {
          ctx.fillText(entry.text, cx, cy);
          this._aspects[i] = clamp(rawW / (CELL_H * 0.62), 1.8, 11.5);
        }
        ctx.restore();
      }

      const gl = this.gl;
      gl.bindTexture(gl.TEXTURE_2D, this.atlasTex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.generateMipmap(gl.TEXTURE_2D);
    }

    setData(data) {
      this.data = data;
      if (!this.supported) return;
      const gl = this.gl;

      gl.bindBuffer(gl.ARRAY_BUFFER, this.instPosBuf);
      gl.bufferData(gl.ARRAY_BUFFER, data.positions, gl.STATIC_DRAW);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.instTanBuf);
      gl.bufferData(gl.ARRAY_BUFFER, data.tangents, gl.STATIC_DRAW);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.instNormBuf);
      gl.bufferData(gl.ARRAY_BUFFER, data.normals, gl.STATIC_DRAW);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.instMetaBuf);
      gl.bufferData(gl.ARRAY_BUFFER, data.meta, gl.STATIC_DRAW);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.instExtraBuf);
      gl.bufferData(gl.ARRAY_BUFFER, data.extra, gl.STATIC_DRAW);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.meshPosBuf);
      gl.bufferData(gl.ARRAY_BUFFER, data.meshPositions, gl.STATIC_DRAW);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.meshNormBuf);
      gl.bufferData(gl.ARRAY_BUFFER, data.meshNormals, gl.STATIC_DRAW);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.meshMetaBuf);
      gl.bufferData(gl.ARRAY_BUFFER, data.meshMeta, gl.STATIC_DRAW);
    }

    setLanguage(key) {
      if (key === "all") {
        this.langOverride = -1;
      } else if (key === "custom") {
        this.langOverride = 9;
      } else {
        const idx = LANGUAGES.findIndex((l) => l.key === key);
        this.langOverride = idx >= 0 ? idx : -1;
      }
    }

    setGlow(value) {
      this.glowAmount = clamp(value, 0, 1.5);
    }

    setCameraPreset(preset) {
      if (preset === "hero") {
        this.goalYaw = 0.52;
        this.goalPitch = 0.34;
        this.goalDistance = 4.45;
        this.goalTargetY = -0.4;
      } else if (preset === "top") {
        this.goalYaw = this.yaw;
        this.goalPitch = 1.38;
        this.goalDistance = 3.2;
        this.goalTargetY = 0.46;
      } else if (preset === "side") {
        this.goalYaw = 1.52;
        this.goalPitch = 0.08;
        this.goalDistance = 4.6;
        this.goalTargetY = -0.4;
      } else if (preset === "close") {
        this.goalYaw = 0.38;
        this.goalPitch = 0.52;
        this.goalDistance = 1.26;
        this.goalTargetY = 0.54;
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
      if (this.gl) {
        this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      }
    }

    update(dt) {
      const cdt = Math.min(dt, 0.05);
      this.time += cdt;

      if (!this.isDragging) {
        if (this.autoRotate) {
          this.goalYaw += cdt * 0.22;
        }
        this.goalYaw += this.velYaw;
        this.goalPitch = clamp(this.goalPitch + this.velPitch, -1.48, 1.48);
        const damping = Math.pow(0.06, cdt);
        this.velYaw *= damping;
        this.velPitch *= damping;
      }

      const ease = 1 - Math.exp(-8.5 * cdt);
      this.yaw = lerp(this.yaw, this.goalYaw, ease);
      this.pitch = lerp(this.pitch, this.goalPitch, ease);
      this.distance = lerp(this.distance, this.goalDistance, ease);
      this.targetY = lerp(this.targetY, this.goalTargetY, ease);
    }

    render() {
      if (!this.supported) return;
      const gl = this.gl;
      const ext = this.extInst;

      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);

      const cosY = Math.cos(this.yaw), sinY = Math.sin(this.yaw);
      const cosP = Math.cos(this.pitch), sinP = Math.sin(this.pitch);
      const camX = this.distance * cosP * sinY;
      const camY = this.targetY + this.distance * sinP;
      const camZ = this.distance * cosP * cosY;

      const cam = makeLookAt(camX, camY, camZ, 0, this.targetY, 0);
      const proj = makePerspective(0.76, this.viewW / this.viewH, 0.12, 24.0);

      // Camera-blended lighting keeps all 360° rich and sculpted
      const rx = cam.right[0], ry = cam.right[1], rz = cam.right[2];
      const ux = cam.up[0], uy = cam.up[1], uz = cam.up[2];
      const fx = cam.forward[0], fy = cam.forward[1], fz = cam.forward[2];
      const key = [rx * 0.52 + ux * 0.72 - fx * 0.45, ry * 0.52 + uy * 0.72 - fy * 0.45, rz * 0.52 + uz * 0.72 - fz * 0.45];
      const rim = [-rx * 0.78 + ux * 0.44 + fx * 0.45, -ry * 0.78 + uy * 0.44 + fy * 0.45, -rz * 0.78 + uz * 0.44 + fz * 0.45];

      // -------------------------------------------------------------------
      // Pass 1: Dark Velvet Occlusion Meshes
      // -------------------------------------------------------------------
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(true);
      gl.useProgram(this.meshProg);

      const mp = this.meshProg;
      gl.uniformMatrix4fv(gl.getUniformLocation(mp, "uView"), false, cam.view);
      gl.uniformMatrix4fv(gl.getUniformLocation(mp, "uProj"), false, proj);
      gl.uniform3f(gl.getUniformLocation(mp, "uCamPos"), camX, camY, camZ);
      gl.uniform3fv(gl.getUniformLocation(mp, "uKeyDir"), key);
      gl.uniform3fv(gl.getUniformLocation(mp, "uRimDir"), rim);
      gl.uniform1f(gl.getUniformLocation(mp, "uTime"), this.time);
      gl.uniform1f(gl.getUniformLocation(mp, "uGlow"), this.glowAmount);

      const bindStaticAttr = (prog, name, buf, size) => {
        const loc = gl.getAttribLocation(prog, name);
        if (loc < 0) return;
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
        ext.vertexAttribDivisorANGLE(loc, 0);
      };

      bindStaticAttr(mp, "aPos", this.meshPosBuf, 3);
      bindStaticAttr(mp, "aNorm", this.meshNormBuf, 3);
      bindStaticAttr(mp, "aMeta", this.meshMetaBuf, 3);
      gl.drawArrays(gl.TRIANGLES, 0, this.data.meshVertexCount);

      // -------------------------------------------------------------------
      // Pass 2: ALL 32,000 Multilingual "I Love You Chandni" Instances!
      // -------------------------------------------------------------------
      gl.useProgram(this.textProg);
      const tp = this.textProg;
      gl.uniformMatrix4fv(gl.getUniformLocation(tp, "uView"), false, cam.view);
      gl.uniformMatrix4fv(gl.getUniformLocation(tp, "uProj"), false, proj);
      gl.uniform3f(gl.getUniformLocation(tp, "uCamPos"), camX, camY, camZ);
      gl.uniform3fv(gl.getUniformLocation(tp, "uCamRight"), cam.right);
      gl.uniform3fv(gl.getUniformLocation(tp, "uCamUp"), cam.up);
      gl.uniform3fv(gl.getUniformLocation(tp, "uKeyDir"), key);
      gl.uniform3fv(gl.getUniformLocation(tp, "uRimDir"), rim);
      gl.uniform1f(gl.getUniformLocation(tp, "uTime"), this.time);
      gl.uniform1f(gl.getUniformLocation(tp, "uGlow"), this.glowAmount);
      gl.uniform1f(gl.getUniformLocation(tp, "uLangOverride"), this.langOverride);
      gl.uniform1fv(gl.getUniformLocation(tp, "uAspects"), this._aspects);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.atlasTex);
      gl.uniform1i(gl.getUniformLocation(tp, "uAtlas"), 0);

      bindStaticAttr(tp, "aCorner", this.quadBuf, 2);

      const bindInstAttr = (prog, name, buf, size) => {
        const loc = gl.getAttribLocation(prog, name);
        if (loc < 0) return;
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
        ext.vertexAttribDivisorANGLE(loc, 1);
      };

      bindInstAttr(tp, "aPos", this.instPosBuf, 3);
      bindInstAttr(tp, "aTangent", this.instTanBuf, 3);
      bindInstAttr(tp, "aNormal", this.instNormBuf, 3);
      bindInstAttr(tp, "aMeta", this.instMetaBuf, 4);
      bindInstAttr(tp, "aExtra", this.instExtraBuf, 2);

      // Alpha-blended hardware depth pass (disable depth write only? No, keep crisp Z occlusion)
      gl.depthMask(false);
      ext.drawArraysInstancedANGLE(gl.TRIANGLES, 0, 6, this.data.instanceCount);

      // -------------------------------------------------------------------
      // Pass 3: Soft Stardust Embers
      // -------------------------------------------------------------------
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.useProgram(this.dustProg);
      const dp = this.dustProg;
      gl.uniformMatrix4fv(gl.getUniformLocation(dp, "uView"), false, cam.view);
      gl.uniformMatrix4fv(gl.getUniformLocation(dp, "uProj"), false, proj);
      gl.uniform1f(gl.getUniformLocation(dp, "uTime"), this.time);
      gl.uniform1f(gl.getUniformLocation(dp, "uDpr"), this.dpr);
      gl.uniform1f(gl.getUniformLocation(dp, "uGlow"), this.glowAmount);
      bindStaticAttr(dp, "aPos", this.dustPosBuf, 3);
      bindStaticAttr(dp, "aMeta", this.dustMetaBuf, 2);
      gl.drawArrays(gl.POINTS, 0, this._dustCount);

      gl.depthMask(true);
    }
  }

  global.RoseLanguages = LANGUAGES;
  global.RoseRenderer = RoseRenderer;
})(window);
