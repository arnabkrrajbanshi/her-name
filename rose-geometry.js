/**
 * Parametric 3D Hybrid Tea Rose Geometry sculpted from dense miniature
 * "I Love You" phrases flowing cleanly along every petal, sepal, stem, and leaf.
 *
 * Also emits smooth perimeter meshes for subtle dark velvet depth occlusion
 * so foreground petals cleanly layer over background petals in 360° space.
 *
 * Coordinate system (right-handed):
 *   +Y: up (toward top of rosebud)
 *   -Y: down (along stem)
 *   Origin (0, 0, 0) sits right where the calyx cradles the bottom of the bloom.
 */
(function (global) {
  "use strict";

  const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5)); // ~137.508 deg
  const TAU = Math.PI * 2;

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep(edge0, edge1, x) {
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function createRng(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function normalize3(x, y, z) {
    const len = Math.hypot(x, y, z) || 1;
    return [x / len, y / len, z / len];
  }

  function cross3(a, b) {
    return [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0],
    ];
  }

  /**
   * Evaluate a point on a tightly cupped, iconic hybrid-tea rose petal.
   *
   * @param {object} p      Petal descriptor
   * @param {number} u      Across-petal coord in [-1, 1]
   * @param {number} v      Base-to-tip coord in [0, 1]
   * @param {number} bloom  Openness multiplier (0.45 tight bud .. 1.25 full bloom)
   * @returns {number[]} [x, y, z]
   */
  function evalPetalPoint(p, u, v, bloom) {
    const {
      theta,
      t,
      baseR,
      baseY,
      height,
      maxRadiusAdd,
      halfArc,
      reflexAmount,
      lipDrop,
      ruffleAmp,
      seed,
    } = p;

    // Rounded obovate petal width profile — narrow at calyx, lush & wide across upper cup
    const widthProfile =
      Math.pow(Math.sin(Math.PI * Math.pow(v, 0.54)), 0.72) *
      (0.86 + 0.24 * smoothstep(0.28, 0.78, v));

    // Gentle heart-shaped curve at top edge (rounded peak in center, soft curve at wings)
    const edgeRound = 1 - 0.08 * Math.pow(Math.abs(u), 2.8) * smoothstep(0.55, 1.0, v);
    const lv = v * edgeRound;

    // Smooth bloom factor (0.58 tight bud -> 1.16 lush full bloom)
    const bloomOpen = lerp(0.58, 1.18, clamp((bloom - 0.45) / 0.8, 0, 1));

    // Goblet radial swell: curves steeply UP from base, cups gently around core,
    // then gracefully rolls outward only on the upper lip (classic rose silhouette!).
    const cupOut =
      Math.sin(lv * Math.PI * 0.56) *
      maxRadiusAdd *
      bloomOpen *
      lerp(0.62, 1.0, smoothstep(0.0, 0.72, lv));

    // Tight inward hug near the middle of inner petals
    const innerTuck =
      (1 - t) * 0.055 * Math.sin(lv * Math.PI) * (1.15 - bloomOpen * 0.35);

    // Classic reflexed top lip rolling gracefully outward near v > 0.64
    const reflexMask = Math.pow(smoothstep(0.56, 1.0, lv), 1.65);
    const centerBias = 1.0 - 0.52 * u * u;
    const reflexOut = reflexAmount * bloomOpen * reflexMask * centerBias;

    // Gentle inward spoon cupping across u so petals wrap smoothly around the bud
    const spoonCurve = (1 - u * u) * lerp(0.09, 0.14, t) * widthProfile * (0.45 + 0.55 * lv);

    // Soft lip droop on outer guard petals
    const lipCurlDown = lipDrop * bloomOpen * reflexMask * (0.45 + 0.55 * centerBias);

    // Subtle organic wave along rim
    const ruffle =
      ruffleAmp * smoothstep(0.45, 1.0, lv) * Math.sin(u * Math.PI * 1.6 + seed);

    // Final radial & vertical position
    const r = Math.max(0.025, baseR + cupOut - innerTuck + reflexOut + spoonCurve * 0.32 + ruffle * 0.5);
    const y =
      baseY +
      height * Math.pow(lv, 0.86) -
      lipCurlDown * 0.62 -
      t * bloomOpen * 0.06 * Math.pow(lv, 2.2) +
      ruffle * 0.25;

    // Subtle twist gives inner core a lush overlapping spiral swirl
    const spiralTwist = lerp(0.28, 0.04, t) * lv;
    const azim = theta + spiralTwist + u * halfArc * widthProfile;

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
    if (N[0] * pos[0] + N[2] * pos[2] < 0) {
      N = [-N[0], -N[1], -N[2]];
    }

    return { pos, T, B, N };
  }

  /** Build a smooth closed perimeter contour for subtle velvet petal depth shading. */
  function buildPetalContour(p, bloom) {
    const leftEdge = [];
    const rightEdge = [];
    const stepsV = 8;
    for (let i = 0; i <= stepsV; i++) {
      const v = lerp(0.06, 0.9, i / stepsV);
      leftEdge.push(evalPetalPoint(p, -0.96, v, bloom));
      rightEdge.push(evalPetalPoint(p, 0.96, v, bloom));
    }
    // Smooth rounded semicircular top rim (avoids sharp corners on rose petals)
    const topArc = [];
    const stepsTop = 10;
    for (let i = 0; i <= stepsTop; i++) {
      const angle = lerp(Math.PI, 0, i / stepsTop);
      const u = Math.cos(angle) * 0.94;
      const v = 0.9 + Math.sin(angle) * 0.1;
      topArc.push(evalPetalPoint(p, u, v, bloom));
    }
    const points = [...leftEdge, ...topArc, ...rightEdge.reverse()];
    const center = evalPetalFrame(p, 0, 0.56, bloom);
    const basePt = evalPetalPoint(p, 0, 0.08, bloom);
    const tipPt = evalPetalPoint(p, 0, 0.98, bloom);

    return {
      kind: "petal",
      t: p.t,
      petalIndex: p.index,
      points,
      center: center.pos,
      normal: center.N,
      basePt,
      tipPt,
    };
  }

  /** Smooth S-curved stem descending directly out of the calyx base. */
  function evalStemPoint(s) {
    const p0 = [0.0, -0.06, 0.0];
    const p1 = [-0.07, -0.62, 0.03];
    const p2 = [0.13, -1.24, -0.06];
    const p3 = [0.04, -1.92, -0.01];

    const it = 1 - s;
    return [
      it * it * it * p0[0] + 3 * it * it * s * p1[0] + 3 * it * s * s * p2[0] + s * s * s * p3[0],
      it * it * it * p0[1] + 3 * it * it * s * p1[1] + 3 * it * s * s * p2[1] + s * s * s * p3[1],
      it * it * it * p0[2] + 3 * it * it * s * p1[2] + 3 * it * s * s * p2[2] + s * s * s * p3[2],
    ];
  }

  function evalStemTangent(s) {
    const eps = 0.012;
    const a = evalStemPoint(clamp(s - eps, 0, 1));
    const b = evalStemPoint(clamp(s + eps, 0, 1));
    return normalize3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  }

  function buildBasis(dir) {
    const upRef = Math.abs(dir[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const side = normalize3(...cross3(upRef, dir));
    const ortho = normalize3(...cross3(dir, side));
    return { side, ortho };
  }

  function buildRoseData(options) {
    const opts = options || {};
    const bloom = typeof opts.bloom === "number" ? opts.bloom : 0.96;
    const petalCount = opts.petalCount || 32;
    const rng = createRng(20261226);

    const items = [];
    const meshes = [];
    const stemCurve = [];

    // Sample stem polyline for subtle dark-emerald core ribbon
    for (let i = 0; i <= 22; i++) {
      stemCurve.push(evalStemPoint(i / 22));
    }

    // -----------------------------------------------------------------------
    // 1. LAYERED HYBRID TEA ROSE PETALS (32 petals, golden-angle phyllotaxis)
    // -----------------------------------------------------------------------
    for (let i = 0; i < petalCount; i++) {
      const t = i / (petalCount - 1); // 0 = innermost bud, 1 = outer guard petals
      const theta = i * GOLDEN_ANGLE + (rng() - 0.5) * 0.06;

      const petal = {
        index: i,
        t,
        theta,
        baseR: lerp(0.038, 0.19, Math.pow(t, 0.85)),
        baseY: lerp(0.16, -0.01, Math.pow(t, 0.95)),
        // Plush high-center dome: inner petals rise taller than outer petals!
        height: lerp(0.76, 0.62, Math.pow(t, 0.9)) * lerp(0.96, 1.04, rng()),
        maxRadiusAdd: lerp(0.12, 0.56, Math.pow(t, 0.82)),
        halfArc: lerp(1.06, 0.72, Math.pow(t, 0.6)) * lerp(0.97, 1.04, rng()),
        reflexAmount: lerp(0.025, 0.19, smoothstep(0.18, 1.0, t)),
        lipDrop: lerp(0.008, 0.16, smoothstep(0.32, 1.0, t)),
        ruffleAmp: lerp(0.003, 0.018, t),
        seed: rng() * TAU,
      };

      meshes.push(buildPetalContour(petal, bloom));

      // Balanced crisp rows so individual "I Love You" phrases stay legible without mud
      const rows = Math.round(lerp(4, 7, t));
      for (let r = 0; r < rows; r++) {
        const vf = rows === 1 ? 0.5 : r / (rows - 1);
        const v = lerp(0.24, 0.96, Math.pow(vf, 0.84));
        const isRim = r === rows - 1;

        const leftPt = evalPetalPoint(petal, -0.92, v, bloom);
        const rightPt = evalPetalPoint(petal, 0.92, v, bloom);
        const arcSpan = Math.hypot(
          rightPt[0] - leftPt[0],
          rightPt[1] - leftPt[1],
          rightPt[2] - leftPt[2]
        );

        const targetSpacing = lerp(0.19, 0.245, t) * (isRim ? 0.94 : 1.0);
        const cols = clamp(Math.round(arcSpan / targetSpacing), 1, isRim ? 5 : 4);
        const stagger = r % 2 === 1 && cols > 1 ? 0.14 / cols : 0;

        for (let c = 0; c < cols; c++) {
          let u;
          if (cols === 1) {
            u = 0;
          } else {
            u = lerp(-0.8, 0.8, c / (cols - 1));
            if (c > 0 && c < cols - 1) u += stagger;
          }

          const frame = evalPetalFrame(petal, clamp(u, -0.84, 0.84), v, bloom);
          const edgeBoost = Math.abs(u) * 0.14;

          // Deep ruby heart shadows, luminous scarlet/rose-blush rims
          const ao = clamp(
            lerp(0.32, 1.02, Math.pow(t, 0.58) * 0.48 + Math.pow(v, 0.88) * 0.65) +
              (isRim ? 0.26 : 0) +
              edgeBoost,
            0.22,
            1.22
          );

          const scale = lerp(0.68, 0.94, t * 0.52 + v * 0.48) * (isRim ? 1.06 : 0.96);

          items.push({
            x: frame.pos[0],
            y: frame.pos[1],
            z: frame.pos[2],
            tx: frame.T[0],
            ty: frame.T[1],
            tz: frame.T[2],
            nx: frame.N[0],
            ny: frame.N[1],
            nz: frame.N[2],
            scale: scale * lerp(0.95, 1.05, rng()),
            kind: "petal",
            petalT: t,
            u,
            v,
            isRim,
            ao,
            glow: isRim ? lerp(0.55, 1.0, t * 0.6 + 0.4) : smoothstep(0.66, 0.98, v) * 0.3,
            phase: rng() * TAU,
          });
        }
      }
    }

    // -----------------------------------------------------------------------
    // 2. INNER HIGH-CENTER BUD SWIRL
    // -----------------------------------------------------------------------
    const coreCount = 22;
    for (let i = 0; i < coreCount; i++) {
      const f = i / (coreCount - 1);
      const angle = i * GOLDEN_ANGLE * 1.12;
      const r = lerp(0.015, 0.105, Math.pow(f, 0.82));
      const y = lerp(0.9, 0.56, f);
      const T = normalize3(-Math.sin(angle), 0.14 * (1 - f), Math.cos(angle));
      const N = normalize3(Math.cos(angle), 0.52, Math.sin(angle));

      items.push({
        x: r * Math.cos(angle),
        y,
        z: r * Math.sin(angle),
        tx: T[0],
        ty: T[1],
        tz: T[2],
        nx: N[0],
        ny: N[1],
        nz: N[2],
        scale: lerp(0.46, 0.62, f),
        kind: "petal",
        petalT: 0.04,
        u: 0,
        v: lerp(0.95, 0.4, f),
        isRim: f < 0.4,
        ao: lerp(0.92, 0.26, f),
        glow: f < 0.3 ? 0.55 : 0.1,
        phase: rng() * TAU,
      });
    }

    // -----------------------------------------------------------------------
    // 3. RECEPTACLE (emerald calyx directly cradling petal bases — zero gap!)
    // -----------------------------------------------------------------------
    const recRings = 6;
    for (let r = 0; r < recRings; r++) {
      const f = r / (recRings - 1); // 0 nestled inside base of petals -> 1 tapering into stem
      const y = lerp(0.06, -0.22, f);
      const rad = lerp(0.24, 0.052, Math.pow(f, 0.82)) + Math.sin(f * Math.PI) * 0.036;
      const count = Math.round(lerp(10, 4, f));

      for (let c = 0; c < count; c++) {
        const ang = (c / count) * TAU + r * 0.48;
        const T = normalize3(-Math.sin(ang), 0.08, Math.cos(ang));
        const N = normalize3(Math.cos(ang), -0.32, Math.sin(ang));

        items.push({
          x: rad * Math.cos(ang),
          y,
          z: rad * Math.sin(ang),
          tx: T[0],
          ty: T[1],
          tz: T[2],
          nx: N[0],
          ny: N[1],
          nz: N[2],
          scale: lerp(0.58, 0.48, f),
          kind: "foliage",
          ao: lerp(0.52, 0.84, f),
          glow: 0.08,
          phase: rng() * TAU,
        });
      }
    }

    // -----------------------------------------------------------------------
    // 4. FIVE POINTED SEPALS (hugging the underside of outer petals seamlessly)
    // -----------------------------------------------------------------------
    const sepalCount = 5;
    for (let s = 0; s < sepalCount; s++) {
      const baseAngle = (s / sepalCount) * TAU + 0.3;
      const sepalLeft = [];
      const sepalRight = [];
      const rows = 6;

      for (let r = 0; r < rows; r++) {
        const v = lerp(0.08, 1.0, r / (rows - 1));
        const widthEnv = Math.sin(Math.PI * Math.pow(v, 0.55)) * (1 - v * 0.5);
        const outR = lerp(0.18, 0.72, Math.pow(v, 0.88)) * lerp(0.92, 1.08, bloom * 0.2);
        const sy = lerp(0.03, -0.14, Math.pow(v, 1.15)) + Math.sin(v * Math.PI) * 0.09;

        const angL = baseAngle - 0.16 * widthEnv;
        const angR = baseAngle + 0.16 * widthEnv;
        sepalLeft.push([outR * Math.cos(angL), sy, outR * Math.sin(angL)]);
        sepalRight.push([outR * Math.cos(angR), sy, outR * Math.sin(angR)]);

        const cols = v < 0.58 ? 2 : 1;
        for (let c = 0; c < cols; c++) {
          const u = cols === 1 ? 0 : c === 0 ? -0.46 : 0.46;
          const ang = baseAngle + u * 0.22 * widthEnv;
          const x = outR * Math.cos(ang);
          const z = outR * Math.sin(ang);
          const T = normalize3(
            Math.cos(ang) * 0.72 - Math.sin(ang) * 0.36,
            -0.25,
            Math.sin(ang) * 0.72 + Math.cos(ang) * 0.36
          );
          const N = normalize3(Math.cos(ang) * 0.4, -0.82, Math.sin(ang) * 0.4);

          items.push({
            x,
            y: sy,
            z,
            tx: T[0],
            ty: T[1],
            tz: T[2],
            nx: N[0],
            ny: N[1],
            nz: N[2],
            scale: lerp(0.6, 0.46, v),
            kind: "foliage",
            ao: lerp(0.58, 1.02, v),
            glow: v > 0.75 ? 0.22 : 0.06,
            phase: rng() * TAU,
          });
        }
      }

      const sepalCenter = [
        0.42 * Math.cos(baseAngle),
        -0.02,
        0.42 * Math.sin(baseAngle),
      ];
      meshes.push({
        kind: "foliage",
        points: [...sepalLeft, ...sepalRight.reverse()],
        center: sepalCenter,
        normal: normalize3(Math.cos(baseAngle) * 0.4, -0.82, Math.sin(baseAngle) * 0.4),
        basePt: sepalLeft[0],
        tipPt: sepalLeft[sepalLeft.length - 1],
      });
    }

    // -----------------------------------------------------------------------
    // 5. GRACEFUL S-CURVED STEM & THORNS
    // -----------------------------------------------------------------------
    const stemSteps = 30;
    for (let i = 0; i < stemSteps; i++) {
      const f = i / (stemSteps - 1);
      const center = evalStemPoint(f);
      const tan = evalStemTangent(f);
      const { side, ortho } = buildBasis(tan);
      const stemRad = lerp(0.044, 0.036, f);
      const around = 3;

      for (let a = 0; a < around; a++) {
        const ang = (a / around) * TAU + i * 0.72;
        const cosA = Math.cos(ang);
        const sinA = Math.sin(ang);
        const nx = side[0] * cosA + ortho[0] * sinA;
        const ny = side[1] * cosA + ortho[1] * sinA;
        const nz = side[2] * cosA + ortho[2] * sinA;

        items.push({
          x: center[0] + nx * stemRad,
          y: center[1] + ny * stemRad,
          z: center[2] + nz * stemRad,
          tx: tan[0],
          ty: tan[1],
          tz: tan[2],
          nx,
          ny,
          nz,
          scale: lerp(0.58, 0.52, f),
          kind: "foliage",
          ao: lerp(0.62, 0.96, 0.5 + 0.5 * cosA),
          glow: 0.06,
          phase: rng() * TAU,
        });
      }
    }

    const thorns = [
      { s: 0.25, ang: 0.9 },
      { s: 0.5, ang: -2.05 },
      { s: 0.76, ang: 2.35 },
    ];
    for (const th of thorns) {
      const base = evalStemPoint(th.s);
      const tan = evalStemTangent(th.s);
      const { side, ortho } = buildBasis(tan);
      const dir = normalize3(
        side[0] * Math.cos(th.ang) + ortho[0] * Math.sin(th.ang),
        side[1] * Math.cos(th.ang) + ortho[1] * Math.sin(th.ang) - 0.35,
        side[2] * Math.cos(th.ang) + ortho[2] * Math.sin(th.ang)
      );
      for (let k = 0; k < 2; k++) {
        const d = lerp(0.055, 0.125, k);
        items.push({
          x: base[0] + dir[0] * d,
          y: base[1] + dir[1] * d,
          z: base[2] + dir[2] * d,
          tx: dir[0],
          ty: dir[1],
          tz: dir[2],
          nx: dir[0],
          ny: dir[1] + 0.4,
          nz: dir[2],
          scale: lerp(0.46, 0.36, k),
          kind: "thorn",
          ao: lerp(0.65, 1.0, k),
          glow: 0.1,
          phase: rng() * TAU,
        });
      }
    }

    // -----------------------------------------------------------------------
    // 6. COMPOUND ROSE LEAVES (rich emerald mesh + dense woven words)
    // -----------------------------------------------------------------------
    function addLeaflet(origin, dirAngleAzim, tiltDown, length, maxWidth, roll) {
      const cosA = Math.cos(dirAngleAzim);
      const sinA = Math.sin(dirAngleAzim);
      const forward = normalize3(
        cosA * Math.cos(tiltDown),
        -Math.sin(tiltDown),
        sinA * Math.cos(tiltDown)
      );
      const right = normalize3(-sinA, Math.sin(roll) * 0.3, cosA);
      const up = normalize3(...cross3(right, forward));

      const evalLeafPt = (u, v) => {
        const widthProfile = Math.sin(Math.PI * Math.pow(v, 0.62));
        const archDrop = -Math.pow(v, 1.75) * length * 0.22;
        const lateral = u * maxWidth * widthProfile;
        const foldUp = Math.abs(u) * 0.042 * widthProfile;
        const dist = v * length;
        return [
          origin[0] + forward[0] * dist + right[0] * lateral + up[0] * (archDrop + foldUp),
          origin[1] + forward[1] * dist + right[1] * lateral + up[1] * (archDrop + foldUp),
          origin[2] + forward[2] * dist + right[2] * lateral + up[2] * (archDrop + foldUp),
        ];
      };

      const leftPts = [];
      const rightPts = [];
      for (let i = 0; i <= 6; i++) {
        const v = lerp(0.05, 0.98, i / 6);
        leftPts.push(evalLeafPt(-0.98, v));
        rightPts.push(evalLeafPt(0.98, v));
      }
      meshes.push({
        kind: "foliage",
        points: [...leftPts, ...rightPts.reverse()],
        center: evalLeafPt(0, 0.5),
        normal: up,
        basePt: evalLeafPt(0, 0.05),
        tipPt: evalLeafPt(0, 0.98),
      });

      const rows = 6;
      for (let r = 0; r < rows; r++) {
        const v = lerp(0.14, 0.95, r / (rows - 1));
        const widthProfile = Math.sin(Math.PI * Math.pow(v, 0.62));
        const cols = widthProfile > 0.7 ? 3 : widthProfile > 0.36 ? 2 : 1;

        for (let c = 0; c < cols; c++) {
          const u = cols === 1 ? 0 : lerp(-0.68, 0.68, c / (cols - 1));
          const pt = evalLeafPt(u, v);
          const T = normalize3(
            right[0] * 0.8 + forward[0] * 0.35 * Math.sign(u || 1),
            right[1] * 0.8 + forward[1] * 0.35 * Math.sign(u || 1),
            right[2] * 0.8 + forward[2] * 0.35 * Math.sign(u || 1)
          );
          items.push({
            x: pt[0],
            y: pt[1],
            z: pt[2],
            tx: T[0],
            ty: T[1],
            tz: T[2],
            nx: up[0],
            ny: up[1],
            nz: up[2],
            scale: lerp(0.54, 0.44, v),
            kind: "foliage",
            ao: lerp(0.56, 1.04, v * 0.7 + Math.abs(u) * 0.3),
            glow: v > 0.82 ? 0.16 : 0.06,
            phase: rng() * TAU,
          });
        }
      }
    }

    function addLeafBranch(stemS, azimuth, sideSign) {
      const anchor = evalStemPoint(stemS);
      const petioleLen = 0.28;
      const dx = Math.cos(azimuth);
      const dz = Math.sin(azimuth);
      const tip = [anchor[0] + dx * petioleLen, anchor[1] - 0.05, anchor[2] + dz * petioleLen];

      for (let i = 1; i <= 2; i++) {
        const f = i / 3;
        items.push({
          x: lerp(anchor[0], tip[0], f),
          y: lerp(anchor[1], tip[1], f),
          z: lerp(anchor[2], tip[2], f),
          tx: dx,
          ty: -0.18,
          tz: dz,
          nx: 0,
          ny: 1,
          nz: 0,
          scale: 0.46,
          kind: "foliage",
          ao: 0.72,
          glow: 0,
          phase: rng() * TAU,
        });
      }

      addLeaflet(tip, azimuth, 0.32, 0.62, 0.25, 0.14 * sideSign);
      const pairBase = [
        lerp(anchor[0], tip[0], 0.62),
        lerp(anchor[1], tip[1], 0.62),
        lerp(anchor[2], tip[2], 0.62),
      ];
      addLeaflet(pairBase, azimuth + 0.96, 0.42, 0.42, 0.18, 0.22);
      addLeaflet(pairBase, azimuth - 0.96, 0.42, 0.42, 0.18, -0.22);
    }

    addLeafBranch(0.4, Math.PI * 0.88, -1);
    addLeafBranch(0.65, -Math.PI * 0.18, 1);

    // -----------------------------------------------------------------------
    // 7. DELICATE FLOATING WHISPERS & STARDUST EMBERS
    // -----------------------------------------------------------------------
    const whisperCount = 18;
    for (let i = 0; i < whisperCount; i++) {
      const ang = rng() * TAU;
      const rad = lerp(1.38, 2.45, rng());
      const y = lerp(-1.4, 1.38, rng());
      items.push({
        x: rad * Math.cos(ang),
        y,
        z: rad * Math.sin(ang),
        tx: -Math.sin(ang),
        ty: 0.06 * (rng() - 0.5),
        tz: Math.cos(ang),
        nx: Math.cos(ang),
        ny: 0.28,
        nz: Math.sin(ang),
        scale: lerp(0.5, 0.74, rng()),
        kind: "whisper",
        ao: lerp(0.28, 0.62, rng()),
        glow: 0.32,
        phase: rng() * TAU,
        driftSpeed: lerp(0.18, 0.38, rng()),
        driftAmp: lerp(0.05, 0.13, rng()),
      });
    }

    const dust = [];
    const dustCount = 72;
    for (let i = 0; i < dustCount; i++) {
      const ang = rng() * TAU;
      const rad = lerp(0.85, 2.9, Math.pow(rng(), 0.72));
      dust.push({
        x: rad * Math.cos(ang),
        y: lerp(-1.95, 1.65, rng()),
        z: rad * Math.sin(ang),
        size: lerp(0.7, 2.2, rng()),
        alpha: lerp(0.14, 0.52, rng()),
        phase: rng() * TAU,
        speed: lerp(0.22, 0.68, rng()),
        warm: rng() > 0.35,
      });
    }

    return {
      items,
      meshes,
      stemCurve,
      dust,
      stats: {
        totalPhrases: items.length,
        petalPhrases: items.filter((it) => it.kind === "petal").length,
        foliagePhrases: items.filter((it) => it.kind === "foliage" || it.kind === "thorn").length,
        petalMeshes: meshes.filter((m) => m.kind === "petal").length,
      },
    };
  }

  global.RoseGeometry = {
    buildRoseData,
  };
})(window);
