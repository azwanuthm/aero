// Modul 3: Integrasi Pesawat Fixed-Wing UAV (Skala RC 150g–500g) — V4 Realistik
// - Fiuslaj aerodinamik licin (LatheGeometry) + Kanopi + Propeller Hidung Berputar
// - Penstabil Ekor Mendatar & Menegak berprofil NACA 0009 tirus & bersapu
// - Permukaan Kawalan Baji Tirus (Flaps, Aileron, Elevator, Rudder) sepadan dengan sweep/taper/dihedral
// - Pautan Fizik: Elevator -> Pitch Hidung -> Sudut Serangan Efektif (α_eff)
// - Penanda CG + 3 Paksi Putaran (Roll, Pitch, Yaw) + Vektor Daya Kawalan + Aliran Angin Dinamik
import * as THREE from 'three';
import {
  AIRFOIL_DB,
  getLocalChordMm,
  getLocalSweepMm,
  getLocalDihedralMm,
  getLocalTwistDeg
} from './wingMath.js';

const G_ACCEL = 9.80665;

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

// Kira sudut serangan efektif pesawat apabila Elevator ditarik/ditolak
export function getEffectiveUavAlpha(p, uav) {
  // Tarik Elevator (+) -> hidung mendongak naik -> α meningkat
  const elevPitchDeg = (uav.elevatorDeg || 0) * 0.45;
  return Math.max(-8, Math.min(20, p.alphaDeg + elevPitchDeg));
}

// Kira prestasi penerbangan UAV berdasarkan keputusan LLT (pada α efektif) + Flaps + Berat UAV
export function computeUAVFlight(p, m, uav) {
  const massKg = Math.max(0.10, Math.min(1.0, (uav.massG || 220) / 1000));
  const weightN = massKg * G_ACCEL;

  // Kesan Flaps (0° hingga 30°): menaikkan kamber efektif -> tambah CL & CL_max, tetapi tambah CD
  const flapFrac = Math.max(0, Math.min(1, (uav.flapsDeg || 0) / 30));
  const deltaCL = 0.55 * flapFrac;
  const deltaCD = 0.045 * flapFrac * flapFrac + 0.012 * flapFrac;
  const deltaCLmax = 0.48 * flapFrac;

  // Seretan parasit tambahan daripada fiuslaj & ekor UAV (CD_fuse ≈ 0.022)
  const cdFuse = 0.022;

  const clEff = m.CL + deltaCL;
  const cdTotal = m.CD + deltaCD + cdFuse;
  const ldTotal = cdTotal > 1e-5 ? clEff / cdTotal : 0;

  const liftTotalN = m.qInf * m.areaM2 * clEff;
  const dragTotalN = m.qInf * m.areaM2 * cdTotal;
  const powerReqW = dragTotalN * p.airSpeed;

  const clMaxBase = m.stations && m.stations.length > 0 ? m.stations[0].clMaxLocal : 1.35;
  const clMaxEff = Math.max(0.8, 0.88 * clMaxBase + deltaCLmax);

  const vStall = Math.sqrt((2 * weightN) / Math.max(1e-5, m.rho * m.areaM2 * clMaxEff));
  const stallMarginPct = ((p.airSpeed - vStall) / Math.max(0.1, vStall)) * 100;

  const isStalled = m.stalledCount >= 4 || p.airSpeed < vStall * 0.98;
  let flightState = 'MENDATAR (CRUISE)';
  let stateColor = 'emerald';
  if (isStalled) {
    flightState = 'STALL';
    stateColor = 'rose';
  } else if (liftTotalN > weightN * 1.06) {
    flightState = 'MENDAKI (CLIMB)';
    stateColor = 'sky';
  } else if (liftTotalN < weightN * 0.94) {
    flightState = 'MENURUN (GLIDE)';
    stateColor = 'amber';
  }

  const aileronDegraded = m.tipStallRisk || m.stalledCount >= 5;

  // Kedudukan Dinamik Pusat Tekanan (CP) berasaskan Teori Aerofoil Nipis + Flaps + Stall:
  // x_cp / c = 0.25 - Cm_ac / CL_eff  (Cm_ac < 0 bagi profil berkamber & apabila Flaps turun)
  const afInfo = AIRFOIL_DB[p.airfoilType];
  const camberM = afInfo ? afInfo.m : 0.02;
  const cmAcBase = -2.4 * camberM;
  const cmFlap = -0.18 * flapFrac;
  const cmTotal = cmAcBase + cmFlap;

  let xCpNorm = 0.25;
  if (Math.abs(cmTotal) > 0.002) {
    // Apabila CL meningkat, CP mara ke hadapan menghampiri 25% kord; apabila Flaps turun, CP undur ke belakang
    const clDenom = Math.max(0.22, Math.abs(clEff));
    xCpNorm = 0.25 - cmTotal / clDenom;
  }
  // Anjakan CP ke belakang apabila mengalami stall (aliran terpisah di permukaan atas)
  if (isStalled) {
    xCpNorm = Math.max(xCpNorm, 0.42);
  }
  xCpNorm = Math.max(0.22, Math.min(0.62, xCpNorm));

  // CG ditetapkan pada 20% kord (sedikit di hadapan AC 25% -> margin statik positif & stabil)
  const xCgNorm = 0.20;

  return {
    massKg,
    weightN,
    clEff,
    cdTotal,
    ldTotal,
    liftTotalN,
    dragTotalN,
    powerReqW,
    clMaxEff,
    vStall,
    stallMarginPct,
    isStalled,
    flightState,
    stateColor,
    aileronDegraded,
    alphaEffUav: p.alphaDeg,
    xCgNorm,
    xCpNorm,
    cmTotal
  };
}

// Profil aerofoil simetri NACA 0009 untuk penstabil ekor mendatar & menegak
function naca0009Points(chord, nPts = 16) {
  const t = 0.09;
  const upper = [], lower = [];
  for (let i = 0; i <= nPts; i++) {
    const beta = (i / nPts) * Math.PI;
    const xn = 0.5 * (1 - Math.cos(beta));
    const yt = 5 * t * chord * (
      0.2969 * Math.sqrt(xn) - 0.1260 * xn - 0.3516 * xn * xn +
      0.2843 * Math.pow(xn, 3) - 0.1015 * Math.pow(xn, 4)
    );
    upper.push({ x: xn * chord, y: yt });
    lower.push({ x: xn * chord, y: -yt });
  }
  const loop = [];
  for (let i = nPts; i >= 0; i--) loop.push(upper[i]);
  for (let i = 1; i <= nPts; i++) loop.push(lower[i]);
  return loop;
}

// Bina permukaan ekor berprofil NACA 0009 yang tirus & bersapu
function buildLoftedTailGeo(rootChord, tipChord, spanLen, sweepBack, vertical = false, side = 1) {
  const prof0 = naca0009Points(1.0, 14);
  const nProf = prof0.length;
  const positions = [];
  const indices = [];

  for (let s = 0; s <= 1; s++) {
    const c = s === 0 ? rootChord : tipChord;
    const sw = s === 0 ? 0 : sweepBack;
    const dist = s === 0 ? 0 : spanLen * side;
    for (let k = 0; k < nProf; k++) {
      const lx = prof0[k].x * c + sw;
      const ly = prof0[k].y * c;
      if (vertical) {
        positions.push(lx, dist, ly);
      } else {
        positions.push(lx, ly, dist);
      }
    }
  }

  for (let k = 0; k < nProf; k++) {
    const kNext = (k + 1) % nProf;
    const a = k, b = kNext, c = nProf + kNext, d = nProf + k;
    indices.push(a, d, c, a, c, b);
  }
  // Tip cap
  const tipStart = nProf;
  let cx = 0, cy = 0, cz = 0;
  for (let k = 0; k < nProf; k++) {
    cx += positions[(tipStart + k) * 3];
    cy += positions[(tipStart + k) * 3 + 1];
    cz += positions[(tipStart + k) * 3 + 2];
  }
  const cIdx = positions.length / 3;
  positions.push(cx / nProf, cy / nProf, cz / nProf);
  for (let k = 0; k < nProf; k++) {
    const kNext = (k + 1) % nProf;
    indices.push(cIdx, tipStart + kNext, tipStart + k);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Bina permukaan kawalan berbentuk baji tirus (Tapered Wedge) dalam koordinat tempatan engsel
// Engsel berada pada x = 0, melintang sepanjang paksi Z dari -len/2 ke +len/2
function buildTaperedWedgeGeo(chordIn, chordOut, thickIn, thickOut, len, sweepDeltaX = 0, vertical = false) {
  const z0 = -len / 2;
  const z1 = len / 2;
  const te = 0.55;

  const x0 = -sweepDeltaX * 0.5;
  const x1 = sweepDeltaX * 0.5;
  const v = [
    [x0, thickIn / 2, z0],
    [x0, -thickIn / 2, z0],
    [x0 + chordIn, te / 2, z0],
    [x0 + chordIn, -te / 2, z0],
    [x1, thickOut / 2, z1],
    [x1, -thickOut / 2, z1],
    [x1 + chordOut, te / 2, z1],
    [x1 + chordOut, -te / 2, z1]
  ];

  const pos = [];
  v.forEach(([x, y, z]) => {
    if (vertical) pos.push(x, z, y);
    else pos.push(x, y, z);
  });

  const idx = [
    // Atas
    0, 2, 6, 0, 6, 4,
    // Bawah
    1, 5, 7, 1, 7, 3,
    // Depan (engsel)
    0, 4, 5, 0, 5, 1,
    // Belakang (TE)
    2, 3, 7, 2, 7, 6,
    // Tutup sisi z0
    0, 1, 3, 0, 3, 2,
    // Tutup sisi z1
    4, 6, 7, 4, 7, 5
  ];

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// Bina Fiuslaj UAV aerodinamik licin (lebih berisi di tengah & selaras dengan pangkal sayap)
function buildAerodynamicFuselage(noseX, tailX, maxR) {
  const len = tailX - noseX;
  const pts = [];
  const profile = [
    [0.00, 0.00],
    [0.04, 0.46],
    [0.10, 0.78],
    [0.18, 0.98],
    [0.30, 1.08],
    [0.46, 1.05],
    [0.60, 0.84],
    [0.75, 0.55],
    [0.90, 0.35],
    [1.00, 0.25],
    [1.02, 0.00]
  ];
  profile.forEach(([frac, rFrac]) => {
    pts.push(new THREE.Vector2(rFrac * maxR, frac * len));
  });
  const geo = new THREE.LatheGeometry(pts, 28);
  geo.rotateZ(-Math.PI / 2);
  geo.scale(1.0, 1.08, 0.92);
  // Naikkan sedikit supaya bahagian atas fiuslaj menyatu rapat dengan perut sayap
  geo.translate(noseX, -maxR * 0.16, 0);
  return geo;
}

// Bina Pelana Sayap (Wing Saddle / Fairing) yang memeluk keseluruhan pangkal sayap (root chord)
function buildWingFairing(p, fuseR) {
  const wLen = p.rootChordMm * 1.12;
  const wThick = Math.max(8, p.rootChordMm * 0.14);
  const wWidth = fuseR * 1.72;
  const geo = new THREE.BoxGeometry(wLen, wThick, wWidth);
  // Bucu hadapan & belakang sedikit menirus secara visual melalui kedudukan berpusat pada pangkal sayap
  geo.translate(p.rootChordMm * 0.24, -wThick * 0.18, 0);
  return geo;
}

// Tambah garisan sempadan gelap (outline) pada permukaan kawalan supaya jelas dilihat pada sudut 0°
function addControlOutline(parent, geo) {
  const edges = new THREE.EdgesGeometry(geo, 22);
  const line = new THREE.LineSegments(
    edges,
    new THREE.LineBasicMaterial({ color: '#0f172a', transparent: true, opacity: 0.72 })
  );
  parent.add(line);
}

// Bina Penanda Pusat Graviti (CG) & 3 Paksi Putaran (Roll, Pitch, Yaw)
function buildCGAndAxes(p, uav, flight, airframe) {
  const halfSpan = p.spanMm / 2;
  const axisLenX = Math.max(130, p.spanMm * 0.58);
  const axisLenZ = halfSpan * 1.18;
  const axisLenY = Math.max(70, p.spanMm * 0.34);

  // Penanda CG (Pusat Graviti — Kuning/Hitam) & CP (Pusat Tekanan — Sian/Biru) dengan mod X-Ray (sentiasa kelihatan)
  const cgGroup = new THREE.Group();
  const cgSphere = new THREE.Mesh(
    new THREE.SphereGeometry(5.2, 16, 12),
    new THREE.MeshBasicMaterial({ color: '#facc15', depthTest: false, transparent: true, opacity: 0.95 })
  );
  cgSphere.renderOrder = 999;
  const cgRing = new THREE.Mesh(
    new THREE.TorusGeometry(6.8, 1.2, 10, 24),
    new THREE.MeshBasicMaterial({ color: '#0f172a', depthTest: false, transparent: true, opacity: 0.95 })
  );
  cgRing.renderOrder = 1000;
  // Kedudukan CG tetap pada 20% kord (x = -0.05 * c dari AC 25%)
  const cgOffsetX = (flight.xCgNorm - 0.25) * p.rootChordMm;
  cgGroup.position.set(cgOffsetX, 0, 0);
  cgGroup.add(cgSphere, cgRing);
  airframe.add(cgGroup);

  // Kedudukan CP Dinamik: bergerak mengikut kamber, α, Flaps & Stall
  const cpOffsetX = (flight.xCpNorm - 0.25) * p.rootChordMm;
  const cpSphere = new THREE.Mesh(
    new THREE.SphereGeometry(4.4, 16, 12),
    new THREE.MeshBasicMaterial({ color: '#06b6d4', depthTest: false, transparent: true, opacity: 0.95 })
  );
  cpSphere.position.set(cpOffsetX, 0, 0);
  cpSphere.renderOrder = 999;
  const cpRing = new THREE.Mesh(
    new THREE.TorusGeometry(5.8, 1.0, 10, 24),
    new THREE.MeshBasicMaterial({ color: '#1d4ed8', depthTest: false, transparent: true, opacity: 0.95 })
  );
  cpRing.position.set(cpOffsetX, 0, 0);
  cpRing.renderOrder = 1000;
  airframe.add(cpSphere, cpRing);

  const ailActive = Math.abs(uav.aileronDeg || 0) > 0.5;
  const elevActive = Math.abs(uav.elevatorDeg || 0) > 0.5;
  const rudActive = Math.abs(uav.rudderDeg || 0) > 0.5;

  const makeAxis = (p1, p2, color, active) => {
    const geo = new THREE.BufferGeometry().setFromPoints([p1, p2]);
    const mat = new THREE.LineBasicMaterial({
      color,
      transparent: true,
      opacity: active ? 0.95 : 0.28
    });
    return new THREE.Line(geo, mat);
  };

  // Paksi Roll (X - Oren)
  airframe.add(makeAxis(new THREE.Vector3(-axisLenX, 0, 0), new THREE.Vector3(axisLenX, 0, 0), '#f59e0b', ailActive));
  // Paksi Pitch (Z - Merah Jambu)
  airframe.add(makeAxis(new THREE.Vector3(0, 0, -axisLenZ), new THREE.Vector3(0, 0, axisLenZ), '#ec4899', elevActive));
  // Paksi Yaw (Y - Ungu)
  airframe.add(makeAxis(new THREE.Vector3(0, -axisLenY * 0.65, 0), new THREE.Vector3(0, axisLenY, 0), '#8b5cf6', rudActive));
}

// Bina Garisan Aliran Angin Dinamik (Animasi bergerak ke belakang mengikut V_inf)
function buildWindStreaks(p, uavGroup) {
  const windGroup = new THREE.Group();
  const span = p.spanMm;
  const streakLen = Math.max(38, p.rootChordMm * 0.65);
  const mat = new THREE.LineBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.35 });

  const seeds = [
    [-160, 28, -span * 0.45], [-40, -18, -span * 0.25], [80, 36, 0],
    [-120, -24, span * 0.28], [20, 22, span * 0.48], [-190, 8, -span * 0.12],
    [110, -14, span * 0.15], [-80, 44, -span * 0.35], [40, -32, span * 0.38],
    [-150, -8, span * 0.52]
  ];

  const lines = [];
  seeds.forEach(([x, y, z]) => {
    const geo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(streakLen, 0, 0)
    ]);
    const line = new THREE.Line(geo, mat);
    line.position.set(x, y, z);
    windGroup.add(line);
    lines.push(line);
  });

  uavGroup.add(windGroup);
  uavGroup.userData.windStreaks = lines;
}


// Penjana Label Terapung 3D (Floating HUD Callout ala Studio CAD) + Garisan Penunjuk
function addFloatingLabel(parent, anchorPos, labelPos, title, subtitle, accentHex = '#38bdf8') {
  // Garisan penunjuk halus + titik sauh
  const lineGeo = new THREE.BufferGeometry().setFromPoints([anchorPos, labelPos]);
  const lineMat = new THREE.LineBasicMaterial({ color: '#475569', transparent: true, opacity: 0.65 });
  parent.add(new THREE.Line(lineGeo, lineMat));

  const dot = new THREE.Mesh(
    new THREE.SphereGeometry(2.0, 10, 8),
    new THREE.MeshBasicMaterial({ color: accentHex })
  );
  dot.position.copy(anchorPos);
  parent.add(dot);

  // Lukis kad label gelap beresolusi tinggi pada Canvas 2D
  const canvas = document.createElement('canvas');
  canvas.width = 440;
  canvas.height = 104;
  const ctx = canvas.getContext('2d');

  // Latar belakang bulat gelap (Slate-900)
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

  // Jalur aksen warna di kiri kad
  ctx.fillStyle = accentHex;
  ctx.fillRect(10, 14, 7, canvas.height - 28);

  // Sempadan halus
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Teks Baris 1 (Tajuk) & Baris 2 (Nilai Dinamik)
  ctx.fillStyle = '#cbd5e1';
  ctx.font = 'bold 24px Inter, Segoe UI, sans-serif';
  ctx.fillText(title, 28, 42);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 27px Consolas, monospace';
  ctx.fillText(subtitle, 28, 80);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  const spMat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(spMat);
  sprite.position.copy(labelPos);
  sprite.scale.set(78, 18.5, 1);
  sprite.renderOrder = 1001;
  parent.add(sprite);
}

// Bina Model 3D Pesawat UAV Penuh
export function rebuildUAV3D(p, m, uav, flight, viewer, visible, opts = {}) {
  const { uavGroup } = viewer;
  disposeGroup(uavGroup);
  uavGroup.userData.propPivot = null;
  uavGroup.userData.windStreaks = [];

  if (!visible) return;

  const airframe = new THREE.Group();
  airframe.rotation.order = 'YZX';

  // Pautan Fizik Sebenar:
  // Pitch (Z) menggunakan α efektif (p.alphaDeg + kesan Elevator)
  // Roll (X): aileronDeg > 0 -> Roll Kanan (sayap kanan -Z turun) -> rotation.x negatif
  // Yaw (Y): rudderDeg > 0 -> Yaw Kanan (hidung -X ke kanan -Z) -> rotation.y negatif
  const alphaEffRad = (flight.alphaEffUav * Math.PI) / 180;
  const rollRad = opts.overrideRollRad !== undefined ? opts.overrideRollRad : (-(uav.aileronDeg || 0) * 0.65 * Math.PI) / 180;
  const yawRad = opts.overrideYawRad !== undefined ? opts.overrideYawRad : (-(uav.rudderDeg || 0) * 0.50 * Math.PI) / 180;
  airframe.rotation.set(rollRad, yawRad, -alphaEffRad);
  uavGroup.add(airframe);

  // Skala automatik fiuslaj & ekor mengikut saiz sayap Tab 1
  const fuseLen = Math.max(200, p.spanMm * 0.84);
  const fuseR = Math.max(10, p.rootChordMm * 0.155);
  const noseX = -p.rootChordMm * 1.05;
  const tailX = noseX + fuseLen;

  const isTrans = opts.transparentFuse !== false;
  const fuseMat = new THREE.MeshStandardMaterial({
    color: isTrans ? '#cbd5e1' : '#f1f5f9',
    roughness: 0.25,
    metalness: 0.12,
    transparent: isTrans,
    opacity: isTrans ? 0.34 : 1.0,
    depthWrite: !isTrans
  });
  const accentMat = new THREE.MeshStandardMaterial({ color: '#1e3a8a', roughness: 0.35, metalness: 0.2 });
  const tailMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.4, metalness: 0.1 });
  const hingeMat = new THREE.LineBasicMaterial({ color: '#0f172a', transparent: true, opacity: 0.65 });

  const ctrlAilMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.32 }); // Oren: Aileron
  const ctrlFlapMat = new THREE.MeshStandardMaterial({ color: '#10b981', roughness: 0.32 }); // Hijau: Flaps
  const ctrlElevMat = new THREE.MeshStandardMaterial({ color: '#ec4899', roughness: 0.32 }); // Merah Jambu: Elevator
  const ctrlRudMat = new THREE.MeshStandardMaterial({ color: '#8b5cf6', roughness: 0.32 });  // Ungu: Rudder

  // 1. Fiuslaj Aerodinamik Licin + Kanopi Kokpit + Spinner & Propeller Hidung
  const fuseGeo = buildAerodynamicFuselage(noseX, tailX, fuseR);
  airframe.add(new THREE.Mesh(fuseGeo, fuseMat));

  // Pelana Sayap (Wing Saddle / Fairing) menyatukan pangkal sayap dengan fiuslaj
  const fairingGeo = buildWingFairing(p, fuseR);
  airframe.add(new THREE.Mesh(fairingGeo, fuseMat));
  if (isTrans) {
    airframe.add(new THREE.LineSegments(
      new THREE.EdgesGeometry(fuseGeo, 28),
      new THREE.LineBasicMaterial({ color: '#64748b', transparent: true, opacity: 0.28 })
    ));
    airframe.add(new THREE.LineSegments(
      new THREE.EdgesGeometry(fairingGeo, 20),
      new THREE.LineBasicMaterial({ color: '#475569', transparent: true, opacity: 0.38 })
    ));
  }

  // Kanopi kokpit licin terbenam
  const canopyGeo = new THREE.SphereGeometry(fuseR * 0.78, 20, 14);
  canopyGeo.scale(2.3, 0.72, 0.78);
  canopyGeo.translate(noseX + fuseLen * 0.22, fuseR * 0.44, 0);
  airframe.add(new THREE.Mesh(canopyGeo, new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.12, metalness: 0.6 })));

  // Spinner & Propeller 2-Bilah di hidung (berputar dalam gelung animate)
  const propPivot = new THREE.Group();
  propPivot.position.set(noseX - 2, -fuseR * 0.16, 0);
  const spinnerGeo = new THREE.ConeGeometry(fuseR * 0.46, fuseR * 0.95, 20);
  spinnerGeo.rotateZ(Math.PI / 2);
  spinnerGeo.translate(-fuseR * 0.45, 0, 0);
  propPivot.add(new THREE.Mesh(spinnerGeo, accentMat));

  const propLen = Math.max(46, p.rootChordMm * 0.68);
  const bladeGeo = new THREE.BoxGeometry(1.4, propLen, 5.5);
  const propMesh = new THREE.Mesh(bladeGeo, new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.3 }));
  propMesh.position.x = -2;
  propPivot.add(propMesh);
  airframe.add(propPivot);
  uavGroup.userData.propPivot = propPivot;

  // 2. Penstabil Mendatar (Horizontal Tail — NACA 0009 Tirus & Bersapu) + Elevator Baji Tirus
  const hHalfSpan = p.spanMm * 0.19;
  const hRootC = p.rootChordMm * 0.42;
  const hTipC = hRootC * 0.62;
  const hSweep = hRootC * 0.28;
  const hTailStart = tailX - hRootC * 0.95;

  [-1, 1].forEach((side) => {
    // Bahagian tetap penstabil (0%..70% kord)
    const stabGeo = buildLoftedTailGeo(hRootC * 0.70, hTipC * 0.70, hHalfSpan, hSweep, false, side);
    stabGeo.translate(hTailStart, 0, 0);
    airframe.add(new THREE.Mesh(stabGeo, tailMat));

    // Elevator tirus di pinggir belakang (70%..100% kord)
    const elevHingeX = hTailStart + hRootC * 0.70 + hSweep * 0.5;
    const elevPivot = new THREE.Group();
    elevPivot.position.set(elevHingeX, 0, side * hHalfSpan * 0.5);
    // Elevator (+) -> TE naik (+Y) -> daya menolak ekor ke bawah -> Hidung naik
    elevPivot.rotation.z = ((uav.elevatorDeg || 0) * Math.PI) / 180;

    const cIn = side > 0 ? hRootC * 0.32 : hTipC * 0.32;
    const cOut = side > 0 ? hTipC * 0.32 : hRootC * 0.32;
    const swDelta = side > 0 ? hSweep * 0.35 : -hSweep * 0.35;
    const elevGeo = buildTaperedWedgeGeo(cIn, cOut, hRootC * 0.055, hTipC * 0.055, hHalfSpan * 0.92, swDelta, false);
    elevPivot.add(new THREE.Mesh(elevGeo, ctrlElevMat));
    addControlOutline(elevPivot, elevGeo);
    airframe.add(elevPivot);
  });

  // 3. Penstabil Menegak (Vertical Fin — NACA 0009 Tirus & Bersapu) + Rudder Baji Tirus
  const vHeight = p.spanMm * 0.17;
  const vRootC = p.rootChordMm * 0.46;
  const vTipC = vRootC * 0.55;
  const vSweep = vRootC * 0.42;
  const vTailStart = tailX - vRootC * 0.98;

  const finGeo = buildLoftedTailGeo(vRootC * 0.68, vTipC * 0.68, vHeight, vSweep, true, 1);
  finGeo.translate(vTailStart, 0, 0);
  airframe.add(new THREE.Mesh(finGeo, tailMat));

  const rudPivot = new THREE.Group();
  rudPivot.position.set(vTailStart + vRootC * 0.68 + vSweep * 0.5, vHeight * 0.5, 0);
  // Rudder (+) -> TE gerak ke Kanan (-Z) -> daya menolak ekor ke Kiri (+Z) -> Hidung pusing Kanan
  rudPivot.rotation.y = ((uav.rudderDeg || 0) * Math.PI) / 180;
  const rudGeo = buildTaperedWedgeGeo(vRootC * 0.34, vTipC * 0.34, vRootC * 0.055, vTipC * 0.055, vHeight * 0.92, vSweep * 0.32, true);
  rudPivot.add(new THREE.Mesh(rudGeo, ctrlRudMat));
  addControlOutline(rudPivot, rudGeo);
  airframe.add(rudPivot);

  // 4. Flaps & Aileron Baji Tirus (Menyatu dengan Sweep, Taper & Dihedral Sayap Utama)
  const halfSpan = p.spanMm / 2;
  const addWingControlSurface = (uIn, uOut, side, deflRad, mat) => {
    const cIn = getLocalChordMm(uIn, p);
    const cOut = getLocalChordMm(uOut, p);
    const swIn = getLocalSweepMm(uIn, p);
    const swOut = getLocalSweepMm(uOut, p);
    const dihIn = getLocalDihedralMm(uIn, p);
    const dihOut = getLocalDihedralMm(uOut, p);
    const twIn = (getLocalTwistDeg(uIn, p) * Math.PI) / 180;
    const twOut = (getLocalTwistDeg(uOut, p) * Math.PI) / 180;

    // Kedudukan tepat 3D hujung engsel pada 72% kord (x = +0.47*c dari 25% AC), sepadan 100% dengan wingBuilder.js
    const lxIn = 0.47 * cIn;
    const lxOut = 0.47 * cOut;
    const pIn = new THREE.Vector3(
      lxIn * Math.cos(twIn) + swIn,
      -lxIn * Math.sin(twIn) + dihIn,
      side * uIn * halfSpan
    );
    const pOut = new THREE.Vector3(
      lxOut * Math.cos(twOut) + swOut,
      -lxOut * Math.sin(twOut) + dihOut,
      side * uOut * halfSpan
    );

    // Susun titik dari Z kecil (p0) ke Z besar (p1) supaya paksi engsel tempatan (+Z) seragam di kedua-dua belah sayap
    const p0 = side > 0 ? pIn : pOut;
    const p1 = side > 0 ? pOut : pIn;
    const c0Raw = side > 0 ? cIn : cOut;
    const c1Raw = side > 0 ? cOut : cIn;

    const pMid = new THREE.Vector3().addVectors(p0, p1).multiplyScalar(0.5);
    const hingeVec = new THREE.Vector3().subVectors(p1, p0);
    const hingeLen = hingeVec.length();

    // Bina kerangka ortonormal tepat di atas garisan engsel 3D (merangkumi Dihedral, Sweep & Washout serentak)
    const basisZ = hingeVec.clone().normalize(); // Paksi engsel sebenar (+Z)
    const twMid = 0.5 * (twIn + twOut);
    const chordDir = new THREE.Vector3(Math.cos(twMid), -Math.sin(twMid), 0).normalize();
    const basisY = new THREE.Vector3().crossVectors(basisZ, chordDir).normalize();
    const basisX = new THREE.Vector3().crossVectors(basisY, basisZ).normalize();

    const rotMat = new THREE.Matrix4().makeBasis(basisX, basisY, basisZ);

    const pivot = new THREE.Group();
    pivot.position.copy(pMid);
    pivot.quaternion.setFromRotationMatrix(rotMat);

    // Kumpulan anak yang berputar tepat mengelilingi paksi engsel tempatan (+Z)
    const hingeGroup = new THREE.Group();
    hingeGroup.rotation.z = deflRad;
    pivot.add(hingeGroup);

    // Kord normal kepada garisan engsel (laras kosinus sapuan supaya pinggir belakang selari dengan hujung sayap)
    const cosHingeSweep = Math.max(0.5, Math.abs(basisX.x));
    const c0 = c0Raw * 0.28 * cosHingeSweep;
    const c1 = c1Raw * 0.28 * cosHingeSweep;
    const t0 = c0Raw * 0.065;
    const t1 = c1Raw * 0.065;

    const wedgeGeo = buildTaperedWedgeGeo(c0, c1, t0, t1, hingeLen, 0, false);
    hingeGroup.add(new THREE.Mesh(wedgeGeo, mat));
    addControlOutline(hingeGroup, wedgeGeo);

    // Garisan engsel gelap tepat di sepanjang paksi engsel 3D
    const hLineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, t0 * 0.55, -hingeLen / 2),
      new THREE.Vector3(0, t1 * 0.55, hingeLen / 2)
    ]);
    hingeGroup.add(new THREE.Line(hLineGeo, hingeMat));
    airframe.add(pivot);
  };

  [-1, 1].forEach((side) => {
    // Flaps (14%..50% span) — sentiasa menunduk ke bawah (-Y) serentak
    const flapRad = (-(uav.flapsDeg || 0) * Math.PI) / 180;
    addWingControlSurface(0.14, 0.50, side, flapRad, ctrlFlapMat);

    // Aileron (56%..94% span) — berlawanan arah kiri (+Z) & kanan (-Z)
    // aileronDeg > 0 (Roll Kanan): side=-1 (Kanan) TE naik (+), side=+1 (Kiri) TE turun (-)
    const ailRad = (-side * (uav.aileronDeg || 0) * Math.PI) / 180;
    addWingControlSurface(0.56, 0.94, side, ailRad, ctrlAilMat);
  });

  // 5. Penanda CG + 3 Paksi Putaran (Roll, Pitch, Yaw)
  buildCGAndAxes(p, uav, flight, airframe);

  // 6. Vektor Daya Tempatan pada Permukaan Kawalan (Momen Putaran mengelilingi CG)
  const elevDeg = uav.elevatorDeg || 0;
  if (Math.abs(elevDeg) > 0.5) {
    // Elevator (+) -> tolak ekor ke bawah (-Y) -> hidung dongak naik!
    const fDir = new THREE.Vector3(0, elevDeg > 0 ? -1 : 1, 0);
    const fLen = 14 + Math.abs(elevDeg) * 1.4;
    airframe.add(new THREE.ArrowHelper(fDir, new THREE.Vector3(tailX, 0, 0), fLen, 0xec4899, 9, 5.5));
  }

  const ailDeg = uav.aileronDeg || 0;
  if (Math.abs(ailDeg) > 0.5) {
    const fLen = 14 + Math.abs(ailDeg) * 1.3;
    const zPos = 0.78 * halfSpan;
    const swA = getLocalSweepMm(0.78, p) + 0.3 * getLocalChordMm(0.78, p);
    const dihA = getLocalDihedralMm(0.78, p);
    // Kanan (-Z): tolak bawah bila ailDeg > 0; Kiri (+Z): tolak atas
    airframe.add(new THREE.ArrowHelper(new THREE.Vector3(0, ailDeg > 0 ? -1 : 1, 0), new THREE.Vector3(swA, dihA, -zPos), fLen, 0xf59e0b, 9, 5.5));
    airframe.add(new THREE.ArrowHelper(new THREE.Vector3(0, ailDeg > 0 ? 1 : -1, 0), new THREE.Vector3(swA, dihA, zPos), fLen, 0xf59e0b, 9, 5.5));
  }

  const rudDeg = uav.rudderDeg || 0;
  if (Math.abs(rudDeg) > 0.5) {
    // Rudder (+) -> tolak ekor ke Kiri (+Z) -> hidung pusing Kanan
    const fDir = new THREE.Vector3(0, 0, rudDeg > 0 ? 1 : -1);
    const fLen = 14 + Math.abs(rudDeg) * 1.3;
    airframe.add(new THREE.ArrowHelper(fDir, new THREE.Vector3(tailX, vHeight * 0.5, 0), fLen, 0x8b5cf6, 9, 5.5));
  }

  // 7. Vektor 4 Daya Penerbangan Utama (Lift, Weight, Thrust, Drag) — disembunyikan di Tab 4 supaya tidak bertindih dengan pecahan daya Dinamik
  const scaleForce = 22;
  const liftLen = Math.max(18, Math.min(125, Math.abs(flight.liftTotalN) * scaleForce));
  const weightLen = Math.max(18, Math.min(125, flight.weightN * scaleForce));
  const dragLen = Math.max(16, Math.min(105, flight.dragTotalN * scaleForce * 2.4));

  if (opts.showForces !== false) {
    uavGroup.add(new THREE.ArrowHelper(new THREE.Vector3(0, flight.liftTotalN >= 0 ? 1 : -1, 0), new THREE.Vector3(0, 8, 0), liftLen, 0x10b981, 12, 7));
    uavGroup.add(new THREE.ArrowHelper(new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, -8, 0), weightLen, 0x334155, 12, 7));
    uavGroup.add(new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(p.rootChordMm * 0.55, 0, 0), dragLen, 0xef4444, 10, 6));
    uavGroup.add(new THREE.ArrowHelper(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(noseX - fuseR * 1.3, -fuseR * 0.16, 0), dragLen, 0x0284c7, 10, 6));
  }

  // 8. Label Terapung 3D (Floating HUD Callouts — kawal dengan toggle Label 3D)
  if (opts.showLabels3D !== false) {
  const liftAccent = flight.isStalled ? '#f43f5e' : (flight.flightState.includes('MENDAKI') ? '#38bdf8' : '#10b981');
  addFloatingLabel(
    uavGroup,
    new THREE.Vector3(0, liftLen * 0.75, 0),
    new THREE.Vector3(-42, Math.max(78, liftLen + 18), -32),
    `LIFT & STATUS (${flight.flightState.split(' ')[0]})`,
    `L=${flight.liftTotalN.toFixed(2)}N | W=${flight.weightN.toFixed(2)}N`,
    liftAccent
  );

  const cgX = (flight.xCgNorm - 0.25) * p.rootChordMm;
  const cpX = (flight.xCpNorm - 0.25) * p.rootChordMm;
  addFloatingLabel(
    airframe,
    new THREE.Vector3(cpX, 4, 0),
    new THREE.Vector3(cgX + 35, 58, 35),
    'KESTABILAN CG vs CP',
    `CG ${Math.round(flight.xCgNorm * 100)}% | CP ${Math.round(flight.xCpNorm * 100)}% c`,
    '#facc15'
  );

  const tipZ = halfSpan * 0.82;
  const tipSw = getLocalSweepMm(0.82, p);
  const tipDih = getLocalDihedralMm(0.82, p);
  addFloatingLabel(
    airframe,
    new THREE.Vector3(tipSw + p.rootChordMm * 0.35, tipDih, -tipZ),
    new THREE.Vector3(tipSw - 18, tipDih + 36, -tipZ - 34),
    flight.aileronDegraded ? '⚠ AMARAN TIP STALL' : 'KAWALAN SAYAP',
    `FLAP ${uav.flapsDeg}° | AIL ${uav.aileronDeg > 0 ? '+' : ''}${uav.aileronDeg}°`,
    flight.aileronDegraded ? '#f43f5e' : '#f59e0b'
  );

  addFloatingLabel(
    airframe,
    new THREE.Vector3(tailX, vHeight * 0.65, 0),
    new THREE.Vector3(tailX + 26, vHeight + 34, 24),
    'KAWALAN EKOR (PITCH/YAW)',
    `ELEV ${uav.elevatorDeg > 0 ? '+' : ''}${uav.elevatorDeg}° | RUD ${uav.rudderDeg > 0 ? '+' : ''}${uav.rudderDeg}°`,
    '#ec4899'
  );
  }

  // 9. Garisan Aliran Angin Dinamik
  buildWindStreaks(p, uavGroup);
}
