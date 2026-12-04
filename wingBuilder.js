// Pembina Geometri 3D Sayap Statik:
// - Lofted Mesh Parametrik + Peta Warna 3D (Zon CL & Stall dari Prandtl LLT)
// - Keratan Bilah (Ribs), Vektor Daya, Garisan Arus (Downwash) & Pusaran Hujung (Wingtip Vortex)
import * as THREE from 'three';
import {
  generateAirfoil2D,
  getLocalChordMm,
  getLocalTwistDeg,
  getLocalSweepMm,
  getLocalDihedralMm
} from './wingMath.js';

function disposeGroup(group) {
  while (group.children.length > 0) {
    const obj = group.children.pop();
    if (obj.geometry) obj.geometry.dispose();
    if (obj.material) {
      if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
      else obj.material.dispose();
    }
  }
}

// Interpolasi data stesen LLT pada kedudukan u (0..1)
function sampleLLTStation(u, stations) {
  if (!stations || stations.length === 0) {
    return { cl: 0, clMaxLocal: 1.3, alphaIndDeg: 0, stalled: false };
  }
  let best = stations[0];
  let minDiff = Math.abs(stations[0].u - u);
  for (let i = 1; i < stations.length; i++) {
    const d = Math.abs(stations[i].u - u);
    if (d < minDiff) {
      minDiff = d;
      best = stations[i];
    }
  }
  return best;
}

// Pemetaan warna fizik: Biru (Lancar) -> Hijau/Kuning (Beban Tinggi) -> Merah (Stall)
function getAeroHeatColor(st) {
  const col = new THREE.Color();
  if (st.stalled) {
    return col.set('#e11d48'); // Merah terang: Stall
  }
  const ratio = Math.max(0, Math.min(1.0, Math.abs(st.cl) / Math.max(0.5, st.clMaxLocal)));
  if (ratio < 0.45) {
    col.lerpColors(new THREE.Color('#2563eb'), new THREE.Color('#06b6d4'), ratio / 0.45);
  } else if (ratio < 0.78) {
    col.lerpColors(new THREE.Color('#06b6d4'), new THREE.Color('#f59e0b'), (ratio - 0.45) / 0.33);
  } else {
    col.lerpColors(new THREE.Color('#f59e0b'), new THREE.Color('#ef4444'), (ratio - 0.78) / 0.22);
  }
  return col;
}

// Bina satu separuh sayap (side = +1 untuk +Z, -1 untuk -Z) sebagai BufferGeometry tertutup (watertight)
function buildHalfWingGeometry(p, m, customData, side = 1, useHeatmap = false, uavCutout = false) {
  const halfSpan = p.spanMm / 2;
  const nSpan = 28;
  const baseProfile = generateAirfoil2D(1.0, p.airfoilType, p.teMinMm / p.rootChordMm, customData, 32);
  const nProf = baseProfile.length;

  const positions = [];
  const colors = [];
  const indices = [];

  for (let s = 0; s <= nSpan; s++) {
    const u = s / nSpan;
    const z = side * u * halfSpan;
    const chord = getLocalChordMm(u, p);
    const twistRad = (getLocalTwistDeg(u, p) * Math.PI) / 180;
    const sweepX = getLocalSweepMm(u, p);
    const dihedralY = getLocalDihedralMm(u, p);

    const cosT = Math.cos(twistRad);
    const sinT = Math.sin(twistRad);

    const st = sampleLLTStation(u, m.stations);
    const col = useHeatmap ? getAeroHeatColor(st) : new THREE.Color('#2563eb');

    // Dalam mod Tab 3 (UAV), potong pinggir belakang pada 72% kord (x = 0.47*c) di zon Flaps & Aileron
    const inCutout = uavCutout && ((u >= 0.14 && u <= 0.50) || (u >= 0.56 && u <= 0.94));
    const maxLx = 0.47 * chord;

    for (let k = 0; k < nProf; k++) {
      let lx = baseProfile[k].x * chord;
      const ly = baseProfile[k].y * chord;
      if (inCutout && lx > maxLx) {
        lx = maxLx;
      }
      const rx = lx * cosT + ly * sinT + sweepX;
      const ry = -lx * sinT + ly * cosT + dihedralY;
      positions.push(rx, ry, z);
      colors.push(col.r, col.g, col.b);
    }
  }

  for (let s = 0; s < nSpan; s++) {
    for (let k = 0; k < nProf; k++) {
      const kNext = (k + 1) % nProf;
      const a = s * nProf + k;
      const b = s * nProf + kNext;
      const c = (s + 1) * nProf + kNext;
      const d = (s + 1) * nProf + k;
      if (side > 0) {
        indices.push(a, d, c, a, c, b);
      } else {
        indices.push(a, c, d, a, b, c);
      }
    }
  }

  // Tutup hujung sayap (Tip Cap) supaya watertight untuk STL
  const tipStart = nSpan * nProf;
  let cx = 0, cy = 0, cz = side * halfSpan;
  for (let k = 0; k < nProf; k++) {
    cx += positions[(tipStart + k) * 3];
    cy += positions[(tipStart + k) * 3 + 1];
  }
  cx /= nProf;
  cy /= nProf;
  const centerIdx = positions.length / 3;
  positions.push(cx, cy, cz);

  const tipCol = useHeatmap ? getAeroHeatColor(sampleLLTStation(1.0, m.stations)) : new THREE.Color('#2563eb');
  colors.push(tipCol.r, tipCol.g, tipCol.b);

  for (let k = 0; k < nProf; k++) {
    const kNext = (k + 1) % nProf;
    if (side > 0) {
      indices.push(centerIdx, tipStart + kNext, tipStart + k);
    } else {
      indices.push(centerIdx, tipStart + k, tipStart + kNext);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Bina Garisan Arus (Downwash) & Pusaran Hujung Heliks (Wingtip Vortex) berasaskan fizik LLT
function buildFlowVisuals(p, m, flowGroup) {
  disposeGroup(flowGroup);
  flowGroup.userData.vortices = [];

  const halfSpan = p.spanMm / 2;
  const alphaRad = (p.alphaDeg * Math.PI) / 180;

  // 1. Garisan Arus (Streamlines) di 5 kedudukan rentang dengan pesongan downwash sebenar (alpha_i)
  const streamFracs = [-0.78, -0.40, 0.0, 0.40, 0.78];
  const streamMat = new THREE.LineBasicMaterial({
    color: '#0284c7',
    transparent: true,
    opacity: 0.48
  });

  streamFracs.forEach((sf) => {
    const u = Math.abs(sf);
    const z = sf * halfSpan;
    const st = sampleLLTStation(u, m.stations);
    const chord = getLocalChordMm(u, p);
    const sweepX = getLocalSweepMm(u, p);
    const dihedralY = getLocalDihedralMm(u, p);

    // Pesongan aliran ke bawah (downwash) di belakang sayap berkadar dengan alpha_ind
    const downwashRad = (st.alphaIndDeg * Math.PI) / 180;
    const xStart = sweepX - chord * 1.3;
    const xLE = sweepX - chord * 0.25;
    const xTE = sweepX + chord * 0.75;
    const xEnd = xTE + chord * 2.1;

    // Ketinggian pinggir depan & belakang selepas putaran alpha
    const yLE = dihedralY + (chord * 0.25) * Math.sin(alphaRad) + chord * 0.14;
    const yTE = dihedralY - (chord * 0.75) * Math.sin(alphaRad) + chord * 0.06;
    const yWakeEnd = yTE - Math.tan(downwashRad) * (xEnd - xTE) * 1.6;

    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(xStart, dihedralY + chord * 0.08, z),
      new THREE.Vector3(xLE, yLE, z),
      new THREE.Vector3(xTE, yTE, z),
      new THREE.Vector3(xEnd, yWakeEnd, z)
    ]);
    const pts = curve.getPoints(28);
    flowGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), streamMat));
  });

  // 2. Pusaran Hujung (Wingtip Vortices) — hanya wujud apabila |CL| > 0.03
  const absCL = Math.abs(m.CL);
  if (absCL < 0.03) return;

  // Keamatan pusaran berkadar dengan |CL| / AR (selari dengan seretan aruhan CDi)
  const vortexStrength = Math.min(1.6, (absCL / Math.max(2.0, m.AR)) * 5.2);
  const tipChord = getLocalChordMm(1.0, p);
  const tipSweep = getLocalSweepMm(1.0, p);
  const tipDihedral = getLocalDihedralMm(1.0, p);
  const tipTE_X = tipSweep + tipChord * 0.75;
  const tipTE_Y = tipDihedral - tipChord * 0.75 * Math.sin(alphaRad);

  const wakeLen = Math.max(140, p.rootChordMm * 2.4);
  const avgDownwashRad = (m.stations[m.stations.length - 1]?.alphaIndDeg || 0) * (Math.PI / 180);
  const liftSign = m.CL >= 0 ? 1 : -1;

  [-1, 1].forEach((side) => {
    const vortexPivot = new THREE.Group();
    vortexPivot.position.set(tipTE_X, tipTE_Y, side * halfSpan);

    // Arah putaran fizik: tekanan tinggi di bawah melengkung naik & ke dalam di hujung sayap
    // Untuk side=+1 (+Z) dan CL>0: putaran melawan jam (+X axis) -> dir = +1
    const spinDir = side * liftSign;

    const turns = 2.8 + vortexStrength * 1.6;
    const nPts = 90;
    const baseRadius = 3.5 + vortexStrength * 7.5;

    // 2 jalur heliks (teras dalam + luar) untuk visualisasi jelas
    [0, Math.PI].forEach((phaseOffset, idx) => {
      const pts = [];
      for (let i = 0; i <= nPts; i++) {
        const t = i / nPts;
        const x = t * wakeLen;
        // Jejari mengembang sedikit akibat resapan kelikatan (viscous core growth)
        const r = baseRadius * (0.35 + 0.85 * Math.sqrt(t));
        const ang = spinDir * (t * turns * Math.PI * 2) + phaseOffset;
        const y = r * Math.sin(ang) - Math.tan(avgDownwashRad) * x * 0.9;
        const z = r * Math.cos(ang);
        pts.push(new THREE.Vector3(x, y, z));
      }
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({
        color: idx === 0 ? '#0ea5e9' : '#6366f1',
        transparent: true,
        opacity: Math.min(0.85, 0.25 + vortexStrength * 0.45)
      });
      vortexPivot.add(new THREE.Line(geo, mat));
    });

    vortexPivot.userData.spinDir = spinDir;
    vortexPivot.userData.vortexStrength = vortexStrength;
    flowGroup.add(vortexPivot);
    flowGroup.userData.vortices.push(vortexPivot);
  });
}

export function rebuildWing3D(p, m, customData, viewer, opts) {
  const { wingGroup, ribsGroup, vectorsGroup, flowGroup } = viewer;
  disposeGroup(wingGroup);
  disposeGroup(ribsGroup);
  disposeGroup(vectorsGroup);

  const useHeatmap = Boolean(opts.showHeatmap);
  const wingMat = new THREE.MeshStandardMaterial({
    color: useHeatmap ? '#ffffff' : '#2563eb',
    vertexColors: useHeatmap,
    roughness: 0.38,
    metalness: 0.10,
    side: THREE.DoubleSide
  });

  const uavCutout = Boolean(opts.uavCutout);
  const rightGeo = buildHalfWingGeometry(p, m, customData, 1, useHeatmap, uavCutout);
  const leftGeo = buildHalfWingGeometry(p, m, customData, -1, useHeatmap, uavCutout);
  wingGroup.add(new THREE.Mesh(rightGeo, wingMat));
  wingGroup.add(new THREE.Mesh(leftGeo, wingMat));

  const alphaRad = (p.alphaDeg * Math.PI) / 180;
  wingGroup.rotation.z = -alphaRad;
  ribsGroup.rotation.z = -alphaRad;

  if (opts.showRibs) {
    const ribMat = new THREE.LineBasicMaterial({ color: '#0f172a', transparent: true, opacity: 0.50 });
    const baseProfile = generateAirfoil2D(1.0, p.airfoilType, p.teMinMm / p.rootChordMm, customData, 32);
    const stations = [-1.0, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1.0];
    const halfSpan = p.spanMm / 2;

    stations.forEach((s) => {
      const u = Math.abs(s);
      const z = s * halfSpan;
      const chord = getLocalChordMm(u, p);
      const twistRad = (getLocalTwistDeg(u, p) * Math.PI) / 180;
      const sweepX = getLocalSweepMm(u, p);
      const dihedralY = getLocalDihedralMm(u, p);
      const cosT = Math.cos(twistRad), sinT = Math.sin(twistRad);

      const pts = baseProfile.map((pt) => {
        const lx = pt.x * chord;
        const ly = pt.y * chord;
        return new THREE.Vector3(
          lx * cosT + ly * sinT + sweepX,
          -lx * sinT + ly * cosT + dihedralY,
          z
        );
      });
      pts.push(pts[0].clone());
      ribsGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), ribMat));
    });
  }

  if (opts.showVectors) {
    const refLen = Math.max(40, p.rootChordMm * 0.9);
    const betaRad = ((p.sideslipDeg || 0) * Math.PI) / 180;
    // Arah angin masuk: β > 0 -> datang dari kanan (-Z) menuju kiri (+Z)
    const windDir = new THREE.Vector3(Math.cos(betaRad), 0, Math.sin(betaRad)).normalize();
    const windOrigin = new THREE.Vector3(-p.rootChordMm * 1.15 * Math.cos(betaRad), 0, -p.rootChordMm * 1.15 * Math.sin(betaRad));
    vectorsGroup.add(new THREE.ArrowHelper(windDir, windOrigin, refLen * 0.80, 0x0284c7, 12, 7));

    // Jika ada Angin Sisi (Sideslip β), papar 2 anak panah Lift berasingan (Kiri vs Kanan) untuk tunjuk kesan Dihedral/Sweep!
    if (Math.abs(p.sideslipDeg || 0) >= 0.5 && m.lateral) {
      const halfSpan = p.spanMm / 2;
      const zOff = halfSpan * 0.48;
      const swMid = getLocalSweepMm(0.48, p);
      const dihMid = getLocalDihedralMm(0.48, p);
      const baseScale = 24;
      const lenR = Math.max(18, Math.min(115, Math.abs(m.lateral.liftRightN) * baseScale));
      const lenL = Math.max(18, Math.min(115, Math.abs(m.lateral.liftLeftN) * baseScale));
      const dirR = new THREE.Vector3(0, m.lateral.liftRightN >= 0 ? 1 : -1, 0);
      const dirL = new THREE.Vector3(0, m.lateral.liftLeftN >= 0 ? 1 : -1, 0);
      // Kanan (-Z) & Kiri (+Z)
      vectorsGroup.add(new THREE.ArrowHelper(dirR, new THREE.Vector3(swMid, dihMid, -zOff), lenR, 0x10b981, 12, 7));
      vectorsGroup.add(new THREE.ArrowHelper(dirL, new THREE.Vector3(swMid, dihMid, zOff), lenL, 0x059669, 12, 7));
    } else {
      const liftLen = Math.max(25, Math.min(120, Math.abs(m.CL) * 55));
      const liftDir = new THREE.Vector3(0, m.CL >= 0 ? 1 : -1, 0);
      vectorsGroup.add(new THREE.ArrowHelper(liftDir, new THREE.Vector3(0, 0, 0), liftLen, 0x10b981, 14, 8));
    }

    const dragLen = Math.max(18, Math.min(90, m.CD * 280));
    vectorsGroup.add(new THREE.ArrowHelper(windDir, new THREE.Vector3(0, 0, 0), dragLen, 0xef4444, 10, 6));

    // Segitiga Vektor Halaju Sweep (V_inf -> V_n normal + V_t spanwise) apabila |Sweep| > 5°
    if (Math.abs(p.sweepDeg || 0) > 5) {
      const swRad = (p.sweepDeg * Math.PI) / 180;
      const halfSpan = p.spanMm / 2;
      const uMid = 0.52;
      const ox = getLocalSweepMm(uMid, p) - getLocalChordMm(uMid, p) * 0.22;
      const oy = getLocalDihedralMm(uMid, p) + getLocalChordMm(uMid, p) * 0.16;
      const oz = uMid * halfSpan;
      const vLen = Math.max(38, p.rootChordMm * 0.72);
      const origin = new THREE.Vector3(ox, oy, oz);

      // V_inf (Biru Gelap: +X)
      vectorsGroup.add(new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), origin, vLen, 0x1d4ed8, 9, 5));
      // V_n (Hijau Sian: Normal kepada pinggir depan -> jana daya angkat)
      const vnDir = new THREE.Vector3(Math.cos(swRad), 0, -Math.sin(swRad)).normalize();
      const vnLen = vLen * Math.cos(swRad);
      vectorsGroup.add(new THREE.ArrowHelper(vnDir, origin, vnLen, 0x0d9488, 9, 5));
      // V_t (Oren: Selari rentang / Spanwise flow menuju hujung sayap)
      const vtDir = new THREE.Vector3(Math.sin(swRad), 0, Math.cos(swRad)).normalize();
      const vtLen = Math.abs(vLen * Math.sin(swRad));
      const vtSign = p.sweepDeg >= 0 ? 1 : -1;
      vectorsGroup.add(new THREE.ArrowHelper(vtDir.clone().multiplyScalar(vtSign), origin.clone().addScaledVector(vnDir, vnLen), vtLen, 0xf59e0b, 8, 5));
    }
  }

  if (opts.showFlow) {
    buildFlowVisuals(p, m, flowGroup);
  } else {
    disposeGroup(flowGroup);
    flowGroup.userData.vortices = [];
  }
}
