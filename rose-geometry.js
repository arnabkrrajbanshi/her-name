/**
 * Parametric 3D Hybrid Tea Rose Geometry — 32,000 Multilingual Inscriptions.
 *
 * Emits compact Float32Array buffers ready for zero-copy WebGL instanced rendering:
 *   - EXACTLY 32,000 oriented "I Love You Chandni" inscriptions across 9 languages
 *     distributed across 32 layered petals, bud core, calyx, sepals, curved stem,
 *     thorns, two compound leaves, and a luminous floating whisper halo.
 *   - Smooth triangulated velvet contour meshes (petals, sepals, leaves, stem)
 *     for crisp hardware Z-buffer depth occlusion.
 *
 * Languages (index 0..8):
 *   0: English   1: Hindi    2: Bengali
 *   3: French    4: Nepali   5: Marathi
 *   6: Kannada   7: Tamil    8: Bhojpuri
 */
(function (global) {
  "use strict";

  const TOTAL_INSTANCES = 32000;
  const LANG_COUNT = 9;
  const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
  const TAU = Math.PI * 2;

  const clamp = (v, min, max) => (v < min ? min : v > max ? max : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smoothstep = (e0, e1, x) => {
    const t = clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  };

  function createRng(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function normalize3(x, y, z) {
    const l = Math.hypot(x, y, z) || 1;
    return [x / l, y / l, z / l];
  }

  function cross3(a, b) {
    return [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0],
    ];
  }

  /**
   * Iconic hybrid-tea rose petal surface (plush high-center dome, cupped bowl,
   * gracefully reflexed rounded outer lip).
   */
  function evalPetalPoint(p, u, v, bloom) {
    const {
      theta, t, baseR, baseY, height, maxRadiusAdd,
      halfArc, reflexAmount, lipDrop, ruffleAmp, seed,
    } = p;

    // Lush rounded rose petal silhouette: narrow at calyx, broad & full across upper rim (never pointy!)
    const widthProfile =
      Math.pow(Math.sin(Math.min(1, v) * Math.PI * 0.62), 0.62) *
      (0.88 + 0.14 * smoothstep(0.3, 0.85, v));
    // Softly rounded petal top (gentle arc, not a sharp notch or spear)
    const edgeRound = 1 - 0.12 * Math.pow(Math.abs(u), 2.2) * smoothstep(0.5, 1.0, v);
    const lv = v * edgeRound;
    const bloomOpen = lerp(0.62, 1.18, clamp((bloom - 0.45) / 0.8, 0, 1));

    const cupOut =
      Math.sin(lv * Math.PI * 0.54) *
      maxRadiusAdd *
      bloomOpen *
      lerp(0.65, 1.0, smoothstep(0.0, 0.72, lv));
    const innerTuck =
      (1 - t) * 0.065 * Math.sin(lv * Math.PI) * (1.15 - bloomOpen * 0.35);
    const reflexMask = Math.pow(smoothstep(0.58, 1.0, lv), 1.55);
    const centerBias = 1.0 - 0.45 * u * u;
    const reflexOut = reflexAmount * bloomOpen * reflexMask * centerBias;
    const spoonCurve =
      (1 - u * u) * lerp(0.11, 0.16, t) * widthProfile * (0.45 + 0.55 * lv);
    const lipCurlDown =
      lipDrop * bloomOpen * reflexMask * (0.42 + 0.58 * centerBias);
    const ruffle =
      ruffleAmp * smoothstep(0.45, 1.0, lv) * Math.sin(u * Math.PI * 1.6 + seed);

    const r = Math.max(
      0.028,
      baseR + cupOut - innerTuck + reflexOut + spoonCurve * 0.34 + ruffle * 0.45
    );
    const y =
      baseY +
      height * Math.pow(lv, 0.82) -
      lipCurlDown * 0.65 -
      t * bloomOpen * 0.07 * Math.pow(lv, 2.2) +
      ruffle * 0.22;
    const azim = theta + lerp(0.26, 0.04, t) * lv + u * halfArc * widthProfile;

    return [r * Math.cos(azim), y, r * Math.sin(azim)];
  }

  function evalPetalFrame(p, u, v, bloom) {
    const du = 0.03;
    const dv = 0.025;
    const pos = evalPetalPoint(p, u, v, bloom);
    const pu = evalPetalPoint(p, clamp(u + du, -1, 1), v, bloom);
    const mu = evalPetalPoint(p, clamp(u - du, -1, 1), v, bloom);
    const pv = evalPetalPoint(p, u, clamp(v + dv, 0, 1), bloom);
    const mv = evalPetalPoint(p, u, clamp(v - dv, 0, 1), bloom);

    const T = normalize3(pu[0] - mu[0], pu[1] - mu[1], pu[2] - mu[2]);
    const B = normalize3(pv[0] - mv[0], pv[1] - mv[1], pv[2] - mv[2]);
    let N = normalize3(...cross3(B, T));
    if (N[0] * pos[0] + N[2] * pos[2] < 0) N = [-N[0], -N[1], -N[2]];

    return { pos, T, B, N };
  }

  function evalStemPoint(s) {
    const p0 = [0.0, -0.09, 0.0];
    const p1 = [-0.07, -0.62, 0.03];
    const p2 = [0.13, -1.24, -0.06];
    const p3 = [0.04, -1.9, -0.01];
    const it = 1 - s;
    return [
      it * it * it * p0[0] + 3 * it * it * s * p1[0] + 3 * it * s * s * p2[0] + s * s * s * p3[0],
      it * it * it * p0[1] + 3 * it * it * s * p1[1] + 3 * it * s * s * p2[1] + s * s * s * p3[1],
      it * it * it * p0[2] + 3 * it * it * s * p1[2] + 3 * it * s * s * p2[2] + s * s * s * p3[2],
    ];
  }

  function evalStemTangent(s) {
    const a = evalStemPoint(clamp(s - 0.012, 0, 1));
    const b = evalStemPoint(clamp(s + 0.012, 0, 1));
    return normalize3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  }

  function buildBasis(dir) {
    const upRef = Math.abs(dir[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const side = normalize3(...cross3(upRef, dir));
    return { side, ortho: normalize3(...cross3(dir, side)) };
  }

  /**
   * Build exact 32,000-instance typed buffers + subtle velvet occlusion mesh.
   */
  function buildRoseData(options) {
    const opts = options || {};
    const bloom = typeof opts.bloom === "number" ? opts.bloom : 0.96;
    const petalCount = opts.petalCount || 32;
    const totalCount = opts.count || TOTAL_INSTANCES;
    const rng = createRng(20261226);

    // Instance attribute buffers (SoA / packed for fast WebGL upload)
    const positions = new Float32Array(totalCount * 3);
    const tangents = new Float32Array(totalCount * 3);
    const normals = new Float32Array(totalCount * 3);
    // meta: (scale, langIdx, kindId [0=petal,1=foliage,2=thorn,3=whisper], ao)
    const meta = new Float32Array(totalCount * 4);
    // extra: (glow, phase)
    const extra = new Float32Array(totalCount * 2);

    let ptr = 0;
    function pushInstance(x, y, z, tx, ty, tz, nx, ny, nz, scale, langIdx, kindId, ao, glow, phase) {
      if (ptr >= totalCount) return;
      const i3 = ptr * 3;
      const i4 = ptr * 4;
      const i2 = ptr * 2;
      positions[i3] = x;
      positions[i3 + 1] = y;
      positions[i3 + 2] = z;
      tangents[i3] = tx;
      tangents[i3 + 1] = ty;
      tangents[i3 + 2] = tz;
      normals[i3] = nx;
      normals[i3 + 1] = ny;
      normals[i3 + 2] = nz;
      meta[i4] = scale;
      meta[i4 + 1] = langIdx;
      meta[i4 + 2] = kindId;
      meta[i4 + 3] = ao;
      extra[i2] = glow;
      extra[i2 + 1] = phase;
      ptr++;
    }

    // Velvet occlusion mesh buffers (pos3, norm3, uv2, kind1, t1)
    const mPos = [];
    const mNorm = [];
    const mMeta = []; // (kind [0=petal, 1=foliage], petalT, v)
    function pushTri(a, b, c, na, nb, nc, kind, tVal, va, vb, vc) {
      mPos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      mNorm.push(na[0], na[1], na[2], nb[0], nb[1], nb[2], nc[0], nc[1], nc[2]);
      mMeta.push(kind, tVal, va, kind, tVal, vb, kind, tVal, vc);
    }

    // Build petal descriptors first so we can allocate exact instance budgets
    const petals = [];
    let petalWeightSum = 0;
    for (let i = 0; i < petalCount; i++) {
      const t = i / (petalCount - 1);
      const p = {
        index: i,
        t,
        theta: i * GOLDEN_ANGLE + (rng() - 0.5) * 0.06,
        baseR: lerp(0.038, 0.19, Math.pow(t, 0.85)),
        baseY: lerp(0.16, -0.01, Math.pow(t, 0.95)),
        height: lerp(0.76, 0.62, Math.pow(t, 0.9)) * lerp(0.96, 1.04, rng()),
        maxRadiusAdd: lerp(0.12, 0.56, Math.pow(t, 0.82)),
        halfArc: lerp(1.06, 0.72, Math.pow(t, 0.6)) * lerp(0.97, 1.04, rng()),
        reflexAmount: lerp(0.025, 0.19, smoothstep(0.18, 1.0, t)),
        lipDrop: lerp(0.008, 0.16, smoothstep(0.32, 1.0, t)),
        ruffleAmp: lerp(0.003, 0.018, t),
        seed: rng() * TAU,
      };
      p.areaWeight = lerp(0.45, 1.45, Math.pow(t, 0.75));
      petalWeightSum += p.areaWeight;
      petals.push(p);

      // Build smooth velvet occlusion mesh grid for this petal (shifted slightly inward)
      const segU = 8;
      const segV = 8;
      const gridP = [];
      const gridN = [];
      const gridV = [];
      for (let iv = 0; iv <= segV; iv++) {
        const v = lerp(0.04, 0.98, iv / segV);
        const rowP = [];
        const rowN = [];
        const rowV = [];
        for (let iu = 0; iu <= segU; iu++) {
          const u = lerp(-0.96, 0.96, iu / segU);
          // Smooth top corner rounding
          const cornerTrim = 1 - 0.14 * Math.pow(Math.abs(u), 2.4) * smoothstep(0.7, 1.0, v);
          const f = evalPetalFrame(p, u, v * cornerTrim, bloom);
          // Tiny inward offset so typography cleanly rides on the velvet skin without z-fighting
          rowP.push([
            f.pos[0] - f.N[0] * 0.004,
            f.pos[1] - f.N[1] * 0.004,
            f.pos[2] - f.N[2] * 0.004,
          ]);
          rowN.push(f.N);
          rowV.push(v);
        }
        gridP.push(rowP);
        gridN.push(rowN);
        gridV.push(rowV);
      }
      for (let iv = 0; iv < segV; iv++) {
        for (let iu = 0; iu < segU; iu++) {
          const a = gridP[iv][iu], b = gridP[iv][iu + 1];
          const c = gridP[iv + 1][iu], d = gridP[iv + 1][iu + 1];
          const na = gridN[iv][iu], nb = gridN[iv][iu + 1];
          const nc = gridN[iv + 1][iu], nd = gridN[iv + 1][iu + 1];
          const va = gridV[iv][iu], vb = gridV[iv][iu + 1];
          const vc = gridV[iv + 1][iu], vd = gridV[iv + 1][iu + 1];
          pushTri(a, b, d, na, nb, nd, 0, t, va, vb, vd);
          pushTri(a, d, c, na, nd, nc, 0, t, va, vd, vc);
        }
      }
    }

    // Budget allocations summing EXACTLY to 32,000
    const BUDGET_PETALS = 25600;
    const BUDGET_CORE = 500;
    const BUDGET_CALYX = 650;
    const BUDGET_SEPALS = 1150;
    const BUDGET_STEM = 2050;
    const BUDGET_THORNS = 130;
    const BUDGET_LEAVES = 1560;
    const BUDGET_WHISPERS = totalCount - (
      BUDGET_PETALS + BUDGET_CORE + BUDGET_CALYX +
      BUDGET_SEPALS + BUDGET_STEM + BUDGET_THORNS + BUDGET_LEAVES
    ); // 360

    // -----------------------------------------------------------------------
    // 1. 32 LAYERED ROSE PETALS (25,600 woven micro-inscriptions)
    // -----------------------------------------------------------------------
    let petalUsed = 0;
    for (let i = 0; i < petals.length; i++) {
      const p = petals[i];
      const count =
        i === petals.length - 1
          ? BUDGET_PETALS - petalUsed
          : Math.round((p.areaWeight / petalWeightSum) * BUDGET_PETALS);
      petalUsed += count;

      // Stratified micro-grid with delicate jitter so text feels silk-woven
      const rows = Math.max(8, Math.round(Math.sqrt(count * 0.62)));
      const baseCols = Math.ceil(count / rows);
      let placed = 0;

      for (let r = 0; r < rows && placed < count; r++) {
        const vf = rows === 1 ? 0.5 : r / (rows - 1);
        const vBase = lerp(0.1, 0.992, Math.pow(vf, 0.88));
        const isRim = r >= rows - 2;

        const colsHere = Math.min(baseCols, count - placed);
        for (let c = 0; c < colsHere && placed < count; c++) {
          const uf = colsHere === 1 ? 0.5 : c / (colsHere - 1);
          const u = clamp(lerp(-0.92, 0.92, uf) + (rng() - 0.5) * 0.055, -0.96, 0.96);
          const v = clamp(vBase + (rng() - 0.5) * 0.018, 0.06, 0.998);
          const f = evalPetalFrame(p, u, v, bloom);

          // Consistent tiny outward offset so inscriptions ride smoothly over the velvet mesh
          const offsetN = lerp(0.004, 0.013, rng());
          const x = f.pos[0] + f.N[0] * offsetN;
          const y = f.pos[1] + f.N[1] * offsetN;
          const z = f.pos[2] + f.N[2] * offsetN;

          const ao = clamp(
            lerp(0.32, 1.05, Math.pow(p.t, 0.56) * 0.48 + Math.pow(v, 0.85) * 0.62) +
              (isRim ? 0.28 : 0) +
              Math.abs(u) * 0.12,
            0.22,
            1.28
          );
          const scale = (isRim ? lerp(1.05, 1.4, rng()) : lerp(0.75, 1.22, rng())) * lerp(0.86, 1.15, p.t * 0.55 + v * 0.45);
          const glow = isRim ? lerp(0.55, 1.0, p.t * 0.6 + 0.4) : smoothstep(0.66, 0.99, v) * 0.36;
          const langIdx = (i * 3 + r * 2 + c) % LANG_COUNT;

          pushInstance(x, y, z, f.T[0], f.T[1], f.T[2], f.N[0], f.N[1], f.N[2], scale, langIdx, 0, ao, glow, rng() * TAU);
          placed++;
        }
      }
    }

    // -----------------------------------------------------------------------
    // 2. INNER HIGH-CENTER BUD SWIRL (500 micro-inscriptions)
    // -----------------------------------------------------------------------
    for (let i = 0; i < BUDGET_CORE; i++) {
      const f = i / (BUDGET_CORE - 1);
      const ang = i * GOLDEN_ANGLE * 1.18;
      const r = lerp(0.012, 0.125, Math.pow(f, 0.78)) + (rng() - 0.5) * 0.012;
      const y = lerp(0.93, 0.48, f) + (rng() - 0.5) * 0.02;
      const T = normalize3(-Math.sin(ang), 0.12 * (1 - f), Math.cos(ang));
      const N = normalize3(Math.cos(ang), 0.52, Math.sin(ang));
      const ao = lerp(0.98, 0.24, f);
      pushInstance(
        r * Math.cos(ang), y, r * Math.sin(ang),
        T[0], T[1], T[2], N[0], N[1], N[2],
        lerp(0.66, 0.94, rng()), i % LANG_COUNT, 0, ao, f < 0.28 ? 0.65 : 0.15, rng() * TAU
      );
    }

    // -----------------------------------------------------------------------
    // 3. RECEPTACLE / CALYX CUP (650 green inscriptions)
    // -----------------------------------------------------------------------
    for (let i = 0; i < BUDGET_CALYX; i++) {
      const f = i / (BUDGET_CALYX - 1);
      const y = lerp(-0.04, -0.26, f);
      const rad = lerp(0.245, 0.052, Math.pow(f, 0.8)) + Math.sin(f * Math.PI) * 0.036;
      const ang = i * GOLDEN_ANGLE * 2.1;
      const T = normalize3(-Math.sin(ang), 0.08, Math.cos(ang));
      const N = normalize3(Math.cos(ang), -0.32, Math.sin(ang));
      pushInstance(
        rad * Math.cos(ang), y, rad * Math.sin(ang),
        T[0], T[1], T[2], N[0], N[1], N[2],
        lerp(0.7, 0.96, rng()), i % LANG_COUNT, 1, lerp(0.55, 0.92, f), 0.08, rng() * TAU
      );
    }

    // -----------------------------------------------------------------------
    // 4. FIVE POINTED SEPALS (1,150 green inscriptions + occlusion mesh)
    // -----------------------------------------------------------------------
    const sepalCount = 5;
    const perSepal = Math.floor(BUDGET_SEPALS / sepalCount);
    for (let s = 0; s < sepalCount; s++) {
      const baseAngle = (s / sepalCount) * TAU + 0.3;
      const sepalPts = [];
      for (let iv = 0; iv <= 8; iv++) {
        const v = lerp(0.05, 1.0, iv / 8);
        const we = Math.sin(Math.PI * Math.pow(v, 0.55)) * (1 - v * 0.5);
        const outR = lerp(0.18, 0.72, Math.pow(v, 0.88)) * lerp(0.92, 1.08, bloom * 0.2);
        const sy = lerp(0.03, -0.14, Math.pow(v, 1.15)) + Math.sin(v * Math.PI) * 0.09 - 0.005;
        sepalPts.push([
          [outR * Math.cos(baseAngle - 0.16 * we), sy, outR * Math.sin(baseAngle - 0.16 * we)],
          [outR * Math.cos(baseAngle + 0.16 * we), sy, outR * Math.sin(baseAngle + 0.16 * we)],
        ]);
      }
      const sn = normalize3(Math.cos(baseAngle) * 0.4, -0.82, Math.sin(baseAngle) * 0.4);
      for (let iv = 0; iv < 8; iv++) {
        const a = sepalPts[iv][0], b = sepalPts[iv][1], c = sepalPts[iv + 1][0], d = sepalPts[iv + 1][1];
        pushTri(a, b, d, sn, sn, sn, 1, 0.5, iv / 8, iv / 8, (iv + 1) / 8);
        pushTri(a, d, c, sn, sn, sn, 1, 0.5, iv / 8, (iv + 1) / 8, (iv + 1) / 8);
      }

      for (let k = 0; k < perSepal; k++) {
        const v = lerp(0.08, 0.99, Math.pow(rng(), 0.78));
        const we = Math.sin(Math.PI * Math.pow(v, 0.55)) * (1 - v * 0.5);
        const u = (rng() * 2 - 1) * 0.94;
        const outR = lerp(0.18, 0.72, Math.pow(v, 0.88)) * lerp(0.92, 1.08, bloom * 0.2);
        const sy = lerp(0.03, -0.14, Math.pow(v, 1.15)) + Math.sin(v * Math.PI) * 0.09;
        const ang = baseAngle + u * 0.16 * we;
        const T = normalize3(Math.cos(ang) * 0.72 - Math.sin(ang) * 0.36, -0.25, Math.sin(ang) * 0.72 + Math.cos(ang) * 0.36);
        const N = normalize3(Math.cos(ang) * 0.4, -0.82, Math.sin(ang) * 0.4);
        pushInstance(
          outR * Math.cos(ang), sy + (rng() - 0.5) * 0.008, outR * Math.sin(ang),
          T[0], T[1], T[2], N[0], N[1], N[2],
          lerp(0.68, 0.94, rng()), (s * 2 + k) % LANG_COUNT, 1, lerp(0.56, 1.02, v), v > 0.75 ? 0.22 : 0.06, rng() * TAU
        );
      }
    }

    // -----------------------------------------------------------------------
    // 5. GRACEFUL S-CURVED STEM (2,050 green inscriptions + slim tube mesh)
    // -----------------------------------------------------------------------
    const stemSegs = 22;
    const stemSides = 8;
    const stemRings = [];
    for (let i = 0; i <= stemSegs; i++) {
      const f = i / stemSegs;
      const c = evalStemPoint(f);
      const tan = evalStemTangent(f);
      const { side, ortho } = buildBasis(tan);
      const rad = lerp(0.042, 0.032, f);
      const ring = [];
      for (let a = 0; a <= stemSides; a++) {
        const ang = (a / stemSides) * TAU;
        const nx = side[0] * Math.cos(ang) + ortho[0] * Math.sin(ang);
        const ny = side[1] * Math.cos(ang) + ortho[1] * Math.sin(ang);
        const nz = side[2] * Math.cos(ang) + ortho[2] * Math.sin(ang);
        ring.push({ p: [c[0] + nx * rad, c[1] + ny * rad, c[2] + nz * rad], n: [nx, ny, nz] });
      }
      stemRings.push(ring);
    }
    for (let i = 0; i < stemSegs; i++) {
      for (let a = 0; a < stemSides; a++) {
        const r0 = stemRings[i][a], r1 = stemRings[i][a + 1];
        const r2 = stemRings[i + 1][a], r3 = stemRings[i + 1][a + 1];
        pushTri(r0.p, r1.p, r3.p, r0.n, r1.n, r3.n, 1, 0.25, 0.3, 0.3, 0.3);
        pushTri(r0.p, r3.p, r2.p, r0.n, r3.n, r2.n, 1, 0.25, 0.3, 0.3, 0.3);
      }
    }

    for (let i = 0; i < BUDGET_STEM; i++) {
      const f = i / (BUDGET_STEM - 1);
      const c = evalStemPoint(f);
      const tan = evalStemTangent(f);
      const { side, ortho } = buildBasis(tan);
      const rad = lerp(0.046, 0.036, f);
      const ang = i * GOLDEN_ANGLE * 1.9;
      const cA = Math.cos(ang), sA = Math.sin(ang);
      const nx = side[0] * cA + ortho[0] * sA;
      const ny = side[1] * cA + ortho[1] * sA;
      const nz = side[2] * cA + ortho[2] * sA;
      pushInstance(
        c[0] + nx * rad, c[1] + ny * rad, c[2] + nz * rad,
        tan[0], tan[1], tan[2], nx, ny, nz,
        lerp(0.66, 0.92, rng()), i % LANG_COUNT, 1, lerp(0.6, 0.98, 0.5 + 0.5 * cA), 0.05, rng() * TAU
      );
    }

    // -----------------------------------------------------------------------
    // 6. THREE CRIMSON THORNS (130 inscriptions)
    // -----------------------------------------------------------------------
    const thorns = [
      { s: 0.25, ang: 0.9 },
      { s: 0.5, ang: -2.05 },
      { s: 0.76, ang: 2.35 },
    ];
    for (let i = 0; i < BUDGET_THORNS; i++) {
      const th = thorns[i % thorns.length];
      const base = evalStemPoint(th.s);
      const { side, ortho } = buildBasis(evalStemTangent(th.s));
      const d = normalize3(
        side[0] * Math.cos(th.ang) + ortho[0] * Math.sin(th.ang),
        side[1] * Math.cos(th.ang) + ortho[1] * Math.sin(th.ang) - 0.35,
        side[2] * Math.cos(th.ang) + ortho[2] * Math.sin(th.ang)
      );
      const dist = lerp(0.036, 0.135, Math.pow(rng(), 0.7));
      const j = lerp(0.02, 0.003, dist / 0.14);
      pushInstance(
        base[0] + d[0] * dist + (rng() - 0.5) * j,
        base[1] + d[1] * dist + (rng() - 0.5) * j,
        base[2] + d[2] * dist + (rng() - 0.5) * j,
        d[0], d[1], d[2], d[0], d[1] + 0.4, d[2],
        lerp(0.48, 0.74, rng()), i % LANG_COUNT, 2, lerp(0.62, 1.0, dist / 0.14), 0.14, rng() * TAU
      );
    }

    // -----------------------------------------------------------------------
    // 7. TWO COMPOUND ROSE LEAVES — 6 leaflets (1,560 emerald inscriptions)
    // -----------------------------------------------------------------------
    const leafJobs = [];
    function queueBranch(stemS, az, sgn) {
      const anchor = evalStemPoint(stemS);
      const dx = Math.cos(az), dz = Math.sin(az);
      const tip = [anchor[0] + dx * 0.28, anchor[1] - 0.05, anchor[2] + dz * 0.28];
      const pairBase = [lerp(anchor[0], tip[0], 0.62), lerp(anchor[1], tip[1], 0.62), lerp(anchor[2], tip[2], 0.62)];
      leafJobs.push({ o: tip, az, td: 0.32, len: 0.64, mw: 0.26, roll: 0.14 * sgn, cnt: 350 });
      leafJobs.push({ o: pairBase, az: az + 0.96, td: 0.42, len: 0.44, mw: 0.19, roll: 0.22, cnt: 215 });
      leafJobs.push({ o: pairBase, az: az - 0.96, td: 0.42, len: 0.44, mw: 0.19, roll: -0.22, cnt: 215 });
    }
    queueBranch(0.4, Math.PI * 0.88, -1);
    queueBranch(0.65, -Math.PI * 0.18, 1);

    let leafCounter = 0;
    for (const lf of leafJobs) {
      const fwd = normalize3(Math.cos(lf.az) * Math.cos(lf.td), -Math.sin(lf.td), Math.sin(lf.az) * Math.cos(lf.td));
      const right = normalize3(-Math.sin(lf.az), Math.sin(lf.roll) * 0.3, Math.cos(lf.az));
      const up = normalize3(...cross3(right, fwd));

      const evalLeaf = (u, v) => {
        const wp = Math.sin(Math.PI * Math.pow(v, 0.62));
        const ad = -Math.pow(v, 1.75) * lf.len * 0.22;
        const lat = u * lf.mw * wp;
        const fu = Math.abs(u) * 0.042 * wp;
        const dist = v * lf.len;
        return [
          lf.o[0] + fwd[0] * dist + right[0] * lat + up[0] * (ad + fu),
          lf.o[1] + fwd[1] * dist + right[1] * lat + up[1] * (ad + fu),
          lf.o[2] + fwd[2] * dist + right[2] * lat + up[2] * (ad + fu),
        ];
      };

      // Leaf occlusion mesh
      for (let iv = 0; iv < 7; iv++) {
        const v0 = lerp(0.03, 0.99, iv / 7), v1 = lerp(0.03, 0.99, (iv + 1) / 7);
        const a = evalLeaf(-0.98, v0), b = evalLeaf(0.98, v0);
        const c = evalLeaf(-0.98, v1), d = evalLeaf(0.98, v1);
        pushTri(a, b, d, up, up, up, 1, 0.6, v0, v0, v1);
        pushTri(a, d, c, up, up, up, 1, 0.6, v0, v1, v1);
      }

      for (let k = 0; k < lf.cnt; k++) {
        const v = lerp(0.06, 0.98, Math.pow(rng(), 0.78));
        const u = (rng() * 2 - 1) * 0.94;
        const p = evalLeaf(u, v);
        const T = normalize3(
          right[0] * 0.8 + fwd[0] * 0.35 * (u >= 0 ? 1 : -1),
          right[1] * 0.8 + fwd[1] * 0.35 * (u >= 0 ? 1 : -1),
          right[2] * 0.8 + fwd[2] * 0.35 * (u >= 0 ? 1 : -1)
        );
        pushInstance(
          p[0], p[1] + 0.004, p[2],
          T[0], T[1], T[2], up[0], up[1], up[2],
          lerp(0.68, 0.98, rng()), leafCounter++ % LANG_COUNT, 1,
          lerp(0.54, 1.05, v * 0.7 + Math.abs(u) * 0.3), v > 0.84 ? 0.2 : 0.06, rng() * TAU
        );
      }
    }

    // -----------------------------------------------------------------------
    // 8. LUMINOUS FLOATING WHISPER HALO (fills exact count to 32,000!)
    // -----------------------------------------------------------------------
    const remaining = totalCount - ptr;
    for (let i = 0; i < remaining; i++) {
      const ang = (i / Math.max(1, remaining)) * TAU + (rng() - 0.5) * 0.3;
      const rad = lerp(1.38, 2.85, Math.pow(rng(), 0.78));
      const y = lerp(-1.65, 1.45, rng());
      // First 54 whispers sit closer and larger so all 9 languages read beautifully right on load!
      const isHeroWhisper = i < 54;
      pushInstance(
        rad * Math.cos(ang), y, rad * Math.sin(ang),
        -Math.sin(ang), 0.06 * (rng() - 0.5), Math.cos(ang),
        Math.cos(ang), 0.25, Math.sin(ang),
        isHeroWhisper ? lerp(2.05, 2.65, rng()) : lerp(0.95, 1.55, rng()),
        i % LANG_COUNT,
        3,
        isHeroWhisper ? lerp(0.62, 0.96, rng()) : lerp(0.32, 0.65, rng()),
        isHeroWhisper ? 0.52 : 0.28,
        rng() * TAU
      );
    }

    return {
      instanceCount: ptr,
      positions,
      tangents,
      normals,
      meta,
      extra,
      meshPositions: new Float32Array(mPos),
      meshNormals: new Float32Array(mNorm),
      meshMeta: new Float32Array(mMeta),
      meshVertexCount: mPos.length / 3,
      stats: {
        totalPhrases: ptr,
        languages: LANG_COUNT,
        petalPhrases: BUDGET_PETALS + BUDGET_CORE,
        foliagePhrases: BUDGET_CALYX + BUDGET_SEPALS + BUDGET_STEM + BUDGET_THORNS + BUDGET_LEAVES,
        whispers: remaining,
      },
    };
  }

  global.RoseGeometry = {
    TOTAL_INSTANCES,
    buildRoseData,
  };
})(window);
