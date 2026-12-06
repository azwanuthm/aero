// Modul 4: Dinamik Penerbangan (Flight Dynamics — 3-DOF Point-Mass + Attitude)
// - Auto-Sync dengan ciri aerodinamik sayap Tab 1 (CL_max, L/D, V_stall, Luas S)
// - 4 Senario Manuver Berpandu: Belok Mendatar (Level Turn), Belok Menjunam (Bank Dive),
//   Luncuran/Mendaki (Glide & Climb), dan Ujian Accelerated Stall
// - Visualisasi 3D: Segitiga Pecahan Vektor Daya (L -> L·cosφ + L·sinφ vs W), Jejak Laluan 3D & Label Terapung
import * as THREE from 'three';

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

function addDynFloatingLabel(parent, anchorPos, labelPos, title, subtitle, accentHex = '#38bdf8') {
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
  ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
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
  sprite.scale.set(78, 18.0, 1);
  sprite.renderOrder = 1002;
  parent.add(sprite);
}

// Kira fizik manuver 3-DOF berasaskan data sayap Tab 1
export function computeFlightDynamics(p, m, uav, dyn) {
  const massKg = Math.max(0.10, Math.min(1.0, (uav.massG || 220) / 1000));
  const weightN = massKg * G_ACCEL;

  const bankDeg = Math.max(-68, Math.min(68, Number(dyn.bankDeg) || 0));
  const bankRad = (bankDeg * Math.PI) / 180;
  const absBankRad = Math.abs(bankRad);
  const cosPhi = Math.max(0.25, Math.cos(absBankRad));
  const sinPhi = Math.sin(absBankRad);

  const rawThr = Number(dyn.throttlePct);
  const throttlePct = Math.max(0, Math.min(100, Number.isFinite(rawThr) ? rawThr : 55));
  const holdAlt = Boolean(dyn.holdAlt);

  // Ciri aerodinamik daripada sayap Tab 1
  const clMaxBase = m.stations && m.stations.length > 0 ? m.stations[0].clMaxLocal : 1.35;
  const clMax = Math.max(0.85, 0.90 * clMaxBase);
  const vStall1G = Math.sqrt((2 * weightN) / Math.max(1e-5, m.rho * m.areaM2 * clMax));

  const vAir = Math.max(5, p.airSpeed);
  const qInf = 0.5 * m.rho * vAir * vAir;

  // Beban Sayap (Load Factor n = L / W)
  // - Jika holdAlt (Belok Mendatar / Level Turn): juruterbang tarik Elevator supaya L*cos(phi) = W => n = 1 / cos(phi)
  // - Jika !holdAlt (Bank Dive): juruterbang TIDAK tarik Elevator => L kekal ~ W (n = 1.0), maka L*cos(phi) < W => pesawat menjunam!
  const loadFactorN = holdAlt ? (1.0 / cosPhi) : 1.0;
  const liftN = loadFactorN * weightN;
  const liftVertN = liftN * cosPhi;
  const liftHorizN = liftN * Math.sin(bankRad); // Positif = tarik ke kanan (-Z)

  // Kelajuan stall meningkat mengikut punca kuasa dua Load Factor: V_stall_bank = V_stall_1G * sqrt(n)
  const vStallBank = vStall1G * Math.sqrt(loadFactorN);
  const isAccelStall = vAir < vStallBank * 1.01;
  const stallMarginPct = ((vAir - vStallBank) / Math.max(0.1, vStallBank)) * 100;

  // Pekali daya angkat diperlukan & seretan penuh (termasuk seretan aruhan yang melonjak ~ n^2!)
  const clReq = liftN / Math.max(1e-5, qInf * m.areaM2);
  const cd0Total = m.CD0 + 0.022; // + seretan parasit fiuslaj
  const cdiTurn = (clReq * clReq) / (Math.PI * Math.max(1.5, m.AR) * Math.max(0.4, m.oswaldE));
  const cdTotal = cd0Total + cdiTurn + (isAccelStall ? 0.09 : 0);
  const dragN = qInf * m.areaM2 * cdTotal;
  const ldEff = cdTotal > 1e-5 ? clReq / cdTotal : 0;

  // Tujahan enjin (Throttle 100% ≈ 0.65 × Berat UAV — nisbah T/W realistik bagi fixed-wing UAV)
  const maxThrustN = weightN * 0.65;
  const thrustN = (throttlePct / 100) * maxThrustN;

  // Sudut laluan penerbangan (Flight Path Angle γ):
  // - Dari imbangan tujahan vs seretan: sin(γ_thrust) = (T - D) / W
  // - Tambahan junaman jika !holdAlt & wujud sudut bank (L*cos(phi) < W)
  let sinGamma = (thrustN - dragN) / Math.max(0.1, weightN);
  if (!holdAlt && absBankRad > 0.02) {
    const netVertDeficit = (weightN - liftVertN) / weightN;
    sinGamma -= netVertDeficit * 0.85;
  }
  sinGamma = Math.max(-0.55, Math.min(0.45, sinGamma));
  const gammaRad = Math.asin(sinGamma);
  const gammaDeg = (gammaRad * 180) / Math.PI;
  const climbRateMs = vAir * sinGamma; // Positif = mendaki, Negatif = menjunam (sink rate)

  // Jejari belokan sebenar (R = V^2 / (g * tan(phi))) & Kadar Belokan (deg/s)
  const tanPhi = Math.tan(absBankRad);
  const isTurning = absBankRad > 0.02;
  const turnRadiusM = isTurning ? (vAir * vAir) / (G_ACCEL * tanPhi) : Infinity;
  const turnRateDegS = isTurning ? ((G_ACCEL * tanPhi) / vAir) * (180 / Math.PI) : 0;

  // Anggaran pecutan halaju (m/s^2) jika tidak seimbang (positif = memecut dalam dive, negatif = perlahan dalam climb/turn)
  const accelMs2 = ((thrustN - dragN) / massKg) - G_ACCEL * sinGamma * 0.35;

  // Status manuver
  let statusText = 'LUNCURAN MENDATAR';
  let statusColor = 'emerald';
  if (isAccelStall) {
    statusText = '⛔ ACCELERATED STALL';
    statusColor = 'rose';
  } else if (!holdAlt && isTurning && climbRateMs < -0.5) {
    statusText = 'BANK DIVE (MENJUNAM)';
    statusColor = 'amber';
  } else if (holdAlt && isTurning) {
    statusText = `LEVEL TURN (${loadFactorN.toFixed(2)}G)`;
    statusColor = 'sky';
  } else if (throttlePct <= 5) {
    statusText = `GLIDE (L/D ≈ ${ldEff.toFixed(1)})`;
    statusColor = 'cyan';
  } else if (climbRateMs > 0.4) {
    statusText = 'MENDAKI (CLIMB)';
    statusColor = 'sky';
  } else if (climbRateMs < -0.4) {
    statusText = 'MENURUN (DESCENT)';
    statusColor = 'amber';
  }

  return {
    bankDeg,
    bankRad,
    throttlePct,
    holdAlt,
    weightN,
    liftN,
    liftVertN,
    liftHorizN,
    dragN,
    thrustN,
    loadFactorN,
    vStall1G,
    vStallBank,
    stallMarginPct,
    isAccelStall,
    clReq,
    ldEff,
    gammaDeg,
    gammaRad,
    climbRateMs,
    turnRadiusM,
    turnRateDegS,
    isTurning,
    accelMs2,
    statusText,
    statusColor
  };
}

// Bina Visualisasi 3D Modul 4: Pecahan Vektor Daya (L, L·cosφ, L·sinφ, W) + Jejak Laluan 3D Melengkung
export function rebuildDynamics3D(p, d, viewer, visible, showLabels3D = true) {
  const { dynGroup } = viewer;
  disposeGroup(dynGroup);
  if (!visible) return;

  const scaleF = 24;
  const lenW = Math.max(28, Math.min(110, d.weightN * scaleF));
  const lenL = Math.max(28, Math.min(145, d.liftN * scaleF));
  const lenLv = Math.max(12, Math.min(130, d.liftVertN * scaleF));
  const lenLh = Math.min(130, Math.abs(d.liftHorizN) * scaleF);

  const origin = new THREE.Vector3(0, 4, 0);

  // 1. Berat (Weight, W) — tegak ke bawah (Kelabu Gelap)
  dynGroup.add(new THREE.ArrowHelper(new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, -4, 0), lenW, 0x334155, 11, 7));

  // 2. Jumlah Daya Angkat (L) — condong mengikut sudut bank φ
  // Konvensyen: bankDeg > 0 (Bank Kanan) -> sayap kanan (-Z) turun -> vektor Lift condong ke kanan (-Z)
  const liftDir = new THREE.Vector3(0, Math.cos(d.bankRad), -Math.sin(d.bankRad)).normalize();
  dynGroup.add(new THREE.ArrowHelper(liftDir, origin, lenL, d.isAccelStall ? 0xe11d48 : 0x10b981, 13, 8));

  // 3. Pecahan Vektor L·cos(φ) (Menegak) & L·sin(φ) (Daya Memusat Mendatar) apabila wujud sudut bank
  if (Math.abs(d.bankDeg) >= 2) {
    // L·cos(φ) menegak ke atas (Biru Sian)
    dynGroup.add(new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), origin, lenLv, 0x0ea5e9, 10, 6));

    // L·sin(φ) mendatar ke arah pusat belokan (Oren)
    const horizDir = new THREE.Vector3(0, 0, d.bankDeg > 0 ? -1 : 1);
    const topLv = new THREE.Vector3(0, 4 + lenLv, 0);
    dynGroup.add(new THREE.ArrowHelper(horizDir, topLv, lenLh, 0xf59e0b, 10, 6));

    // Garisan putus-putus melengkapkan segi empat daya
    const tipL = origin.clone().addScaledVector(liftDir, lenL);
    const dashGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 4, tipL.z),
      tipL
    ]);
    dynGroup.add(new THREE.Line(dashGeo, new THREE.LineBasicMaterial({ color: '#94a3b8', transparent: true, opacity: 0.45 })));
  }

  // 4. Jejak Laluan Penerbangan Jangkaan (Garis Putus-Putus 3D + Anak Panah Arah)
  const pathPts = [];
  const nSeg = 36;
  const arcLenTotal = 250;
  // Skala jejari visual supaya perubahan bank 15° -> 60° nampak sangat ketara pada skrin
  const visCurv = Math.abs(d.bankDeg) >= 2 ? (Math.tan(Math.abs(d.bankRad)) / 185) : 0;
  const turnSign = d.bankDeg >= 0 ? -1 : 1; // Bank Kanan (+deg) -> melengkung ke -Z

  for (let i = -10; i <= nSeg; i++) {
    const s = (i / nSeg) * arcLenTotal;
    // s > 0 ialah di hadapan hidung (-X): bila mendaki (gamma > 0), y mesti NAIK (+Y)!
    const y = s * Math.sin(d.gammaRad) * 0.90;
    let x, z;
    if (visCurv > 1e-5) {
      const Rvis = 1 / visCurv;
      const theta = s / Rvis;
      x = -Rvis * Math.sin(theta);
      z = turnSign * Rvis * (1 - Math.cos(theta));
    } else {
      x = -s;
      z = 0;
    }
    pathPts.push(new THREE.Vector3(x, y, z));
  }

  const pathCurve = new THREE.CatmullRomCurve3(pathPts);
  const pathColor = d.isAccelStall ? '#f43f5e' : (d.isTurning ? '#f59e0b' : '#0284c7');
  const dashMat = new THREE.MeshBasicMaterial({ color: pathColor, transparent: true, opacity: 0.78 });

  // Lukis 14 segmen putus-putus 3D di sepanjang lengkung jangkaan laluan
  const nDashes = 14;
  for (let k = 0; k < nDashes; k++) {
    const t0 = k / nDashes;
    const t1 = Math.min(0.98, t0 + (0.58 / nDashes));
    const subPts = [
      pathCurve.getPointAt(t0),
      pathCurve.getPointAt((t0 + t1) * 0.5),
      pathCurve.getPointAt(t1)
    ];
    const subCurve = new THREE.CatmullRomCurve3(subPts);
    dynGroup.add(new THREE.Mesh(new THREE.TubeGeometry(subCurve, 4, 1.8, 6, false), dashMat));
  }

  // Anak panah kecil di hujung hadapan laluan jangkaan supaya arah gerak sangat jelas
  const tipPt = pathCurve.getPointAt(0.98);
  const tipTan = pathCurve.getTangentAt(0.98).normalize();
  dynGroup.add(new THREE.ArrowHelper(tipTan, tipPt.clone().addScaledVector(tipTan, -12), 18, new THREE.Color(pathColor).getHex(), 11, 6.5));

  // 5. Label Terapung 3D Dinamik (kawal dengan toggle Label 3D)
  if (showLabels3D) {
    const tipL = origin.clone().addScaledVector(liftDir, lenL * 0.85);
    addDynFloatingLabel(
      dynGroup,
      tipL,
      new THREE.Vector3(-40, Math.max(82, lenL + 22), d.bankDeg >= 0 ? -55 : 55),
      `BEBAN SAYAP & STATUS (${d.loadFactorN.toFixed(2)}G)`,
      `L=${d.liftN.toFixed(2)}N | V_stall=${d.vStallBank.toFixed(1)} m/s`,
      d.isAccelStall ? '#f43f5e' : '#10b981'
    );

    if (Math.abs(d.bankDeg) >= 2) {
      const midCentrip = new THREE.Vector3(0, 4 + lenLv, (d.bankDeg > 0 ? -1 : 1) * lenLh * 0.65);
      addDynFloatingLabel(
        dynGroup,
        midCentrip,
        new THREE.Vector3(38, 4 + lenLv + 26, (d.bankDeg > 0 ? -1 : 1) * (lenLh + 45)),
        `DAYA MEMUSAT (L·sin ${Math.abs(d.bankDeg)}°)`,
        `R=${d.turnRadiusM.toFixed(0)}m | ${d.turnRateDegS.toFixed(1)}°/s`,
        '#f59e0b'
      );
    }

    const pathAhead = pathCurve.getPointAt(0.75);
    addDynFloatingLabel(
      dynGroup,
      pathAhead,
      new THREE.Vector3(pathAhead.x - 10, pathAhead.y + 34, pathAhead.z + 20),
      `LALUAN (${d.gammaDeg >= 0 ? '+' : ''}${d.gammaDeg.toFixed(1)}°)`,
      `Kadar Naik: ${d.climbRateMs >= 0 ? '+' : ''}${d.climbRateMs.toFixed(1)} m/s`,
      '#38bdf8'
    );
  }
}
