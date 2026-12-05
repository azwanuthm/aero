// Pembina Geometri 3D Sayap Statik (V13):
// - Lofted Mesh Parametrik + Peta Warna 3D (Zon CL & Stall dari Prandtl LLT)
// - Aliran Udara Beranimasi (Partikel Bergerak + Pemisahan Aliran Stall) & Pusaran Hujung
// - Busur Sudut Serangan (α), Tirai Taburan Angkatan 3D (c·CL) & Label Terapung 3D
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
    if (obj.children && obj.children.length > 0) disposeGroup(obj);
    if (obj.geometry) obj.geometry.dispose();
    if (obj.material) {
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); });
      } else {
        if (obj.material.map) obj.material.map.dispose();
        obj.material.dispose();
      }
    }
  }
}

// Penjana Label Terapung 3D (Floating HUD Callout) + Garisan Penunjuk
function addWingFloatingLabel(parent, anchorPos, labelPos, title, subtitle, accentHex = '#38bdf8') {
  const lineGeo = new THREE.BufferGeometry().setFromPoints([anchorPos, labelPos]);
  const lineMat = new THREE.LineBasicMaterial({ color: '#475569', transparent: true, opacity: 0.65 });
  parent.add(new THREE.Line(lineGeo, lineMat));

  const dot = new THREE.Mesh(
    new THREE.SphereGeometry(2.1, 10, 8),
    new THREE.MeshBasicMaterial({ color: accentHex })
  );
  dot.position.copy(anchorPos);
  parent.add(dot);

  const canvas = document.createElement('canvas');
  canvas.width = 460;
  canvas.height = 104;
  const ctx = canvas.getContext('2d');

  const r = 16;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.90)';
  ctx.beginPath();
  ctx.moveTo(r, 4);
  ctx.lineTo(canvas.width - r, 4);
  ctx.quadraticCurveTo(canvas.width - 4, 4, canvas.width - 4, r);
  ctx.lineTo(canvas.width - 4, canvas.height - r);
  ctx.quadraticCurveTo(canvas.width - 4, canvas.height - 4, canvas.width - r, canvas.height - 4);
  ctx.lineTo(r, canvas.height - 4);
  ctx.quadraticCurveTo(4, canvas.height - 4, 4, canvas.height - r);
  ctx.lineTo(4, r);
  ctx.quadraticCurveTo(4, 4, r, 4);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = accentHex;
  ctx.fillRect(10, 14, 7, canvas.height - 28);

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#cbd5e1';
  ctx.font = 'bold 23px Inter, Segoe UI, sans-serif';
  ctx.fillText(title, 28, 42);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px Consolas, monospace';
  ctx.fillText(subtitle, 28, 80);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  const spMat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(spMat);
  sprite.position.copy(labelPos);
  sprite.scale.set(76, 17.5, 1);
  sprite.renderOrder = 1001;
  parent.add(sprite);
}

// Interpolasi data stesen LLT pada kedudukan u (0..1)
function sampleLLTStation(u, stations) {
  if (!stations || stations.length === 0) {
    return { cl: 0, clMaxLocal: 1.3, alphaIndDeg: 0, stalled: false, cCl: 0 };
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
    return col.set('#e11d48');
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

// Bina Garisan Arus Beranimasi (Partikel + Pemisahan Aliran Stall) & Pusaran Hujung Heliks
function buildFlowVisuals(p, m, flowGroup) {
  disposeGroup(flowGroup);
  flowGroup.userData.vortices = [];
  flowGroup.userData.flowBeads = [];

  const halfSpan = p.spanMm / 2;
  const alphaRad = (p.alphaDeg * Math.PI) / 180;

  // 1. Garisan Arus (Streamlines) di 5 kedudukan rentang + Partikel Bergerak
  const streamFracs = [-0.78, -0.40, 0.0, 0.40, 0.78];
  const smoothMat = new THREE.LineBasicMaterial({ color: '#0284c7', transparent: true, opacity: 0.46 });
  const stallMat = new THREE.LineBasicMaterial({ color: '#f43f5e', transparent: true, opacity: 0.68 });
  const beadGeo = new THREE.SphereGeometry(1.75, 8, 6);
  const beadSmoothMat = new THREE.MeshBasicMaterial({ color: '#0ea5e9' });
  const beadStallMat = new THREE.MeshBasicMaterial({ color: '#f43f5e' });

  streamFracs.forEach((sf, sIdx) => {
    const u = Math.abs(sf);
    const z = sf * halfSpan;
    const st = sampleLLTStation(u, m.stations);
    const chord = getLocalChordMm(u, p);
    const sweepX = getLocalSweepMm(u, p);
    const dihedralY = getLocalDihedralMm(u, p);

    const downwashRad = (st.alphaIndDeg * Math.PI) / 180;
    const xStart = sweepX - chord * 1.35;
    const xLE = sweepX - chord * 0.25;
    const xMid = sweepX + chord * 0.25;
    const xTE = sweepX + chord * 0.75;
    const xEnd = xTE + chord * 2.05;

    const yLE = dihedralY + (chord * 0.25) * Math.sin(alphaRad) + chord * 0.14;
    const yTE = dihedralY - (chord * 0.75) * Math.sin(alphaRad) + chord * 0.06;
    const yWakeEnd = yTE - Math.tan(downwashRad) * (xEnd - xTE) * 1.6;

    let ctrlPts;
    if (st.stalled) {
      // Pemisahan aliran (Flow Separation): aliran terangkat & berombak gelora di belakang 35% kord
      const sepLift = chord * 0.24;
      const wAmp = chord * 0.09;
      ctrlPts = [
        new THREE.Vector3(xStart, dihedralY + chord * 0.08, z),
        new THREE.Vector3(xLE, yLE + chord * 0.04, z),
        new THREE.Vector3(xMid, yLE + sepLift, z),
        new THREE.Vector3(xTE, yTE + sepLift * 0.85 - wAmp, z),
        new THREE.Vector3(xTE + chord * 0.65, yTE + sepLift * 0.5 + wAmp, z),
        new THREE.Vector3(xTE + chord * 1.35, yWakeEnd + sepLift * 0.25 - wAmp * 0.8, z),
        new THREE.Vector3(xEnd, yWakeEnd + wAmp * 0.5, z)
      ];
    } else {
      ctrlPts = [
        new THREE.Vector3(xStart, dihedralY + chord * 0.08, z),
        new THREE.Vector3(xLE, yLE, z),
        new THREE.Vector3(xMid, (yLE + yTE) * 0.5 + chord * 0.09, z),
        new THREE.Vector3(xTE, yTE, z),
        new THREE.Vector3(xEnd, yWakeEnd, z)
      ];
    }

    const curve = new THREE.CatmullRomCurve3(ctrlPts);
    const pts = curve.getPoints(st.stalled ? 36 : 28);
    flowGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), st.stalled ? stallMat : smoothMat));

    // 3 partikel aliran meluncur sepanjang setiap garisan arus
    for (let b = 0; b < 3; b++) {
      const bead = new THREE.Mesh(beadGeo, st.stalled ? beadStallMat : beadSmoothMat);
      const t0 = ((b / 3) + sIdx * 0.13) % 1.0;
      bead.position.copy(curve.getPointAt(t0));
      flowGroup.add(bead);
      flowGroup.userData.flowBeads.push({
        mesh: bead,
        curve,
        t: t0,
        stalled: st.stalled
      });
    }
  });

  // 2. Pusaran Hujung (Wingtip Vortices) — responsif terhadap |CL| / AR (selari CDi)
  const absCL = Math.abs(m.CL);
  if (absCL < 0.03) return;

  const vortexStrength = Math.min(1.8, (absCL / Math.max(2.0, m.AR)) * 5.6);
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

    const spinDir = side * liftSign;
    const turns = 2.8 + vortexStrength * 1.6;
    const nPts = 90;
    const baseRadius = 3.2 + vortexStrength * 8.0;

    [0, Math.PI].forEach((phaseOffset, idx) => {
      const pts = [];
      for (let i = 0; i <= nPts; i++) {
        const t = i / nPts;
        const x = t * wakeLen;
        const r = baseRadius * (0.32 + 0.88 * Math.sqrt(t));
        const ang = spinDir * (t * turns * Math.PI * 2) + phaseOffset;
        const y = r * Math.sin(ang) - Math.tan(avgDownwashRad) * x * 0.9;
        const z = r * Math.cos(ang);
        pts.push(new THREE.Vector3(x, y, z));
      }
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({
        color: idx === 0 ? '#0ea5e9' : '#6366f1',
        transparent: true,
        opacity: Math.min(0.88, 0.25 + vortexStrength * 0.45)
      });
      vortexPivot.add(new THREE.Line(geo, mat));
    });

    vortexPivot.userData.spinDir = spinDir;
    vortexPivot.userData.vortexStrength = vortexStrength;
    flowGroup.add(vortexPivot);
    flowGroup.userData.vortices.push(vortexPivot);
  });
}

// Bina Busur Sudut Serangan (α) di Pangkal Sayap (jelas dalam pandangan Sisi & Isometrik)
function buildAlphaArc(p, vectorsGroup) {
  const alphaDeg = p.alphaDeg || 0;
  const alphaRad = (alphaDeg * Math.PI) / 180;
  const refLen = p.rootChordMm * 0.95;

  // Garis mendatar arah aliran masuk (V_inf) pada tengah pangkal (Z = 0)
  const horizGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-refLen * 0.55, 0, 0),
    new THREE.Vector3(refLen * 0.85, 0, 0)
  ]);
  vectorsGroup.add(new THREE.Line(horizGeo, new THREE.LineBasicMaterial({ color: '#64748b', transparent: true, opacity: 0.6 })));

  // Garis kord pangkal (diputar mengikut -alphaRad)
  const cosA = Math.cos(alphaRad), sinA = Math.sin(alphaRad);
  const chordGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-refLen * 0.55 * cosA, refLen * 0.55 * sinA, 0),
    new THREE.Vector3(refLen * 0.85 * cosA, -refLen * 0.85 * sinA, 0)
  ]);
  vectorsGroup.add(new THREE.Line(chordGeo, new THREE.LineBasicMaterial({ color: '#2563eb', transparent: true, opacity: 0.75 })));

  if (Math.abs(alphaDeg) >= 0.5) {
    const arcR = refLen * 0.52;
    const arcPts = [];
    const steps = 16;
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * alphaRad;
      // Di bahagian depan (muncung, -X), sudut positif mengangkat LE ke +Y
      arcPts.push(new THREE.Vector3(-arcR * Math.cos(a), arcR * Math.sin(a), 0));
    }
    const arcGeo = new THREE.BufferGeometry().setFromPoints(arcPts);
    const arcColor = alphaDeg > 12 ? '#e11d48' : '#f59e0b';
    vectorsGroup.add(new THREE.Line(arcGeo, new THREE.LineBasicMaterial({ color: arcColor })));
  }
}

// Bina Tirai Taburan Angkatan 3D (3D Lift Distribution Curtain: c·CL di atas sayap)
function buildLiftCurtain3D(p, m, vectorsGroup) {
  if (!m.stations || m.stations.length < 2) return;
  const halfSpan = p.spanMm / 2;
  const alphaRad = (p.alphaDeg * Math.PI) / 180;
  const maxCcl = Math.max(0.005, ...m.stations.map((s) => Math.abs(s.cCl)));
  const maxH = Math.max(36, p.rootChordMm * 0.62);

  [-1, 1].forEach((side) => {
    const positions = [];
    const ridgePts = [];
    const indices = [];
    const n = m.stations.length;

    for (let i = 0; i < n; i++) {
      const st = m.stations[i];
      const u = st.u;
      const z = side * u * halfSpan;
      const sw = getLocalSweepMm(u, p);
      const dih = getLocalDihedralMm(u, p);
      const h = (Math.max(0, st.cCl) / maxCcl) * maxH;

      // Pangkal tirai pada 25% kord (AC) sayap yang telah diputar alpha
      const bx = sw * Math.cos(alphaRad);
      const by = dih - sw * Math.sin(alphaRad) + 4;
      positions.push(bx, by, z);
      positions.push(bx, by + h, z);
      ridgePts.push(new THREE.Vector3(bx, by + h, z));
    }

    for (let i = 0; i < n - 1; i++) {
      const b0 = i * 2, t0 = i * 2 + 1;
      const b1 = (i + 1) * 2, t1 = (i + 1) * 2 + 1;
      indices.push(b0, b1, t1, b0, t1, t0);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const mat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    vectorsGroup.add(new THREE.Mesh(geo, mat));
    vectorsGroup.add(new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(ridgePts),
      new THREE.LineBasicMaterial({ color: '#0284c7' })
    ));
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
    const windDir = new THREE.Vector3(Math.cos(betaRad), 0, Math.sin(betaRad)).normalize();
    const windOrigin = new THREE.Vector3(-p.rootChordMm * 1.15 * Math.cos(betaRad), 0, -p.rootChordMm * 1.15 * Math.sin(betaRad));
    vectorsGroup.add(new THREE.ArrowHelper(windDir, windOrigin, refLen * 0.80, 0x0284c7, 12, 7));

    // Busur Sudut Serangan (α) di pangkal sayap
    if (!uavCutout) {
      buildAlphaArc(p, vectorsGroup);
    }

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

      vectorsGroup.add(new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), origin, vLen, 0x1d4ed8, 9, 5));
      const vnDir = new THREE.Vector3(Math.cos(swRad), 0, -Math.sin(swRad)).normalize();
      const vnLen = vLen * Math.cos(swRad);
      vectorsGroup.add(new THREE.ArrowHelper(vnDir, origin, vnLen, 0x0d9488, 9, 5));
      const vtDir = new THREE.Vector3(Math.sin(swRad), 0, Math.cos(swRad)).normalize();
      const vtLen = Math.abs(vLen * Math.sin(swRad));
      const vtSign = p.sweepDeg >= 0 ? 1 : -1;
      vectorsGroup.add(new THREE.ArrowHelper(vtDir.clone().multiplyScalar(vtSign), origin.clone().addScaledVector(vnDir, vnLen), vtLen, 0xf59e0b, 8, 5));
    }
  }

  // Tirai Taburan Angkatan 3D (opsyenal melalui kotak semak Tab 1)
  if (!uavCutout && opts.showLiftCurtain) {
    buildLiftCurtain3D(p, m, vectorsGroup);
  }

  // Label Terapung 3D untuk Tab 1 (boleh toggle on/off pada bar atas tengah)
  if (!uavCutout && opts.showLabels3D !== false) {
    const halfSpan = p.spanMm / 2;
    const isStall = m.stalledCount >= 3;

    // 1) Atas Pangkal: DAYA ANGKAT & L/D
    const liftH = Math.max(40, Math.min(110, Math.abs(m.CL) * 55));
    addWingFloatingLabel(
      vectorsGroup,
      new THREE.Vector3(0, liftH * 0.65, 0),
      new THREE.Vector3(-28, liftH + 28, -22),
      isStall ? `⚠ STALL (${m.stalledCount}/20) • α=${p.alphaDeg.toFixed(1)}°` : `DAYA ANGKAT & L/D • α=${p.alphaDeg.toFixed(1)}°`,
      `L=${m.liftN.toFixed(2)}N | CL=${m.CL.toFixed(2)} | L/D=${m.LD.toFixed(1)}`,
      isStall ? '#f43f5e' : '#10b981'
    );

    // 2) Hujung Sayap: PUSARAN HUJUNG (CDi & Oswald e)
    const tipSw = getLocalSweepMm(1.0, p);
    const tipDih = getLocalDihedralMm(1.0, p);
    const tipC = getLocalChordMm(1.0, p);
    addWingFloatingLabel(
      vectorsGroup,
      new THREE.Vector3(tipSw + tipC * 0.75, tipDih, halfSpan),
      new THREE.Vector3(tipSw + tipC * 0.75 + 26, tipDih + 36, halfSpan + 22),
      'PUSARAN HUJUNG (CDi)',
      `CDi=${m.CDi.toFixed(4)} | Oswald e=${m.oswaldE.toFixed(2)}`,
      '#0ea5e9'
    );

    // 3) Titik Puncak CL Dinamik (Amaran Tip Stall vs Zon Pangkal Selamat)
    const uPeak = Math.max(0.05, Math.min(0.95, m.peakClU || 0.1));
    const pkSw = getLocalSweepMm(uPeak, p);
    const pkDih = getLocalDihedralMm(uPeak, p);
    const tipDanger = m.tipStallRisk || uPeak > 0.70;
    addWingFloatingLabel(
      vectorsGroup,
      new THREE.Vector3(pkSw, pkDih + 5, -uPeak * halfSpan),
      new THREE.Vector3(pkSw - 24, pkDih + 42, -uPeak * halfSpan - 26),
      tipDanger ? '⚠ RISIKO TIP STALL' : 'ZON PUNCAK CL (SELAMAT)',
      `Puncak @ ${Math.round(uPeak * 100)}% span | Re=${Math.round(m.reMAC / 1000)}k`,
      tipDanger ? '#f43f5e' : '#f59e0b'
    );

    // 4) Label Kontekstual: muncul hanya jika Sideslip (β) atau Sweep (>5°) aktif
    if (Math.abs(p.sideslipDeg || 0) >= 0.5 && m.lateral) {
      const l = m.lateral;
      const isOk = l.lateralStatus.includes('STABIL (');
      addWingFloatingLabel(
        vectorsGroup,
        new THREE.Vector3(-p.rootChordMm * 0.55, 4, 0),
        new THREE.Vector3(-p.rootChordMm * 1.15, 48, 36),
        `ANGIN SISI β=${p.sideslipDeg > 0 ? '+' : ''}${p.sideslipDeg}° (${isOk ? 'STABIL' : l.lateralStatus})`,
        `Kiri ${l.liftLeftN.toFixed(2)}N | Kanan ${l.liftRightN.toFixed(2)}N`,
        isOk ? '#10b981' : '#f43f5e'
      );
    } else if (Math.abs(p.sweepDeg || 0) > 5 && m.lateral) {
      const swMid = getLocalSweepMm(0.52, p);
      const dihMid = getLocalDihedralMm(0.52, p);
      addWingFloatingLabel(
        vectorsGroup,
        new THREE.Vector3(swMid, dihMid + 12, 0.52 * halfSpan),
        new THREE.Vector3(swMid - 28, dihMid + 54, 0.52 * halfSpan + 16),
        `VEKTOR SWEEP (${p.sweepDeg > 0 ? '+' : ''}${p.sweepDeg.toFixed(0)}°)`,
        `Vn=${m.lateral.vNormal.toFixed(1)} | Vt=${Math.abs(m.lateral.vSpanwise).toFixed(1)} m/s`,
        '#0d9488'
      );
    }
  }

  if (opts.showFlow) {
    buildFlowVisuals(p, m, flowGroup);
  } else {
    disposeGroup(flowGroup);
    flowGroup.userData.vortices = [];
    flowGroup.userData.flowBeads = [];
  }
}
