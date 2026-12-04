// Enjin Matematik Aerodinamik Sayap Statik
// Berasaskan Prandtl Lifting-Line Theory (LLT) — Penyelesaian Siri Fourier (N=20)
// Menyokong NACA 4-Digit, Clark Y, dan Muat Naik Fail Koordinat .dat (Format Selig)

const MU_AIR = 1.81e-5; // Pa·s

export const AIRFOIL_DB = {
  '0012': {
    name: 'NACA 0012 (Simetri)',
    m: 0.0, p: 0.0, t: 0.12,
    alpha0Deg: 0.0,
    a0: 2 * Math.PI * 0.96, // ~6.03 /rad
    clMaxBase: 1.25,
    alphaStallDeg: 13.5,
    cd0Base: 0.0095
  },
  '2412': {
    name: 'NACA 2412 (Kegunaan Am)',
    m: 0.02, p: 0.4, t: 0.12,
    alpha0Deg: -2.1,
    a0: 2 * Math.PI * 0.97,
    clMaxBase: 1.42,
    alphaStallDeg: 14.5,
    cd0Base: 0.0105
  },
  '4412': {
    name: 'NACA 4412 (Daya Angkat Tinggi)',
    m: 0.04, p: 0.4, t: 0.12,
    alpha0Deg: -4.0,
    a0: 2 * Math.PI * 0.97,
    clMaxBase: 1.55,
    alphaStallDeg: 14.0,
    cd0Base: 0.0115
  },
  '6412': {
    name: 'NACA 6412 (Kamber Agresif)',
    m: 0.06, p: 0.4, t: 0.12,
    alpha0Deg: -6.0,
    a0: 2 * Math.PI * 0.95,
    clMaxBase: 1.62,
    alphaStallDeg: 13.0,
    cd0Base: 0.0135
  },
  clarkY: {
    name: 'Clark Y (Standard UAV/Makmal)',
    m: 0.034, p: 0.4, t: 0.117,
    alpha0Deg: -3.2,
    a0: 2 * Math.PI * 0.95,
    clMaxBase: 1.45,
    alphaStallDeg: 14.0,
    cd0Base: 0.0110
  }
};

// Sifat atmosfera mengikut altitud (ISA)
export function getAtmosphere(altitudeM = 0) {
  const h = Math.max(0, Math.min(5000, Number(altitudeM) || 0));
  const tempK = 288.15 - 0.0065 * h;
  const rho = 1.225 * Math.pow(tempK / 288.15, 4.256);
  const speedOfSound = Math.sqrt(1.4 * 287.05 * tempK);
  return { rho, tempK, speedOfSound };
}

// Kekangan geometri supaya model 3D & eksport STEP sentiasa sah
export function enforceConstraints(rawP, rawM = null) {
  const p = { ...rawP };
  p.spanMm = Math.max(80, Math.min(600, Number(p.spanMm) || 240));
  p.rootChordMm = Math.max(30, Math.min(180, Number(p.rootChordMm) || 80));
  p.taperRatio = Math.max(0.25, Math.min(1.0, Number(p.taperRatio) || 1.0));
  p.washoutDeg = Math.max(-5, Math.min(10, Number(p.washoutDeg) || 0));
  p.sweepDeg = Math.max(-15, Math.min(35, Number(p.sweepDeg) || 0));
  p.dihedralDeg = Math.max(-5, Math.min(12, Number(p.dihedralDeg) || 0));
  p.teMinMm = Math.max(0.3, Math.min(1.5, Number(p.teMinMm) || 0.55));
  p.airSpeed = Math.max(3, Math.min(80, Number(p.airSpeed) || 22));
  const rawAlpha = Number(p.alphaDeg);
  p.alphaDeg = Math.max(-8, Math.min(20, Number.isFinite(rawAlpha) ? rawAlpha : 5));
  p.altitudeM = Math.max(0, Math.min(3000, Number(p.altitudeM) || 0));
  const rawBeta = Number(p.sideslipDeg);
  p.sideslipDeg = Math.max(-15, Math.min(15, Number.isFinite(rawBeta) ? rawBeta : 0));

  if (!rawM) return { p };

  const m = { ...rawM };
  m.enableMount = Boolean(m.enableMount);
  m.mountType = m.mountType === 'base' ? 'base' : 'sting';
  m.stingDiamMm = Math.max(4, Math.min(p.rootChordMm * 0.25, Number(m.stingDiamMm) || 8));
  m.stingLenMm = Math.max(25, Math.min(120, Number(m.stingLenMm) || 60));
  m.baseThickMm = Math.max(3, Math.min(15, Number(m.baseThickMm) || 6));
  m.showCfdDomain = Boolean(m.showCfdDomain);
  return { p, m };
}

// Pembaca fail .dat (Format Selig) daripada Airfoil Tools
export function parseSeligDat(content, fileName = 'Custom.dat') {
  const lines = content.split(/\r?\n/);
  const pts = [];
  let title = fileName.replace(/\.(dat|txt)$/i, '');

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    if (i === 0 && /[a-zA-Z]/.test(line)) {
      title = line.slice(0, 32);
      continue;
    }
    if (/^[a-zA-Z]/.test(line)) continue;
    const parts = line.split(/\s+/);
    if (parts.length >= 2) {
      const x = parseFloat(parts[0]);
      const y = parseFloat(parts[1]);
      if (!isNaN(x) && !isNaN(y) && x >= -0.05 && x <= 1.05 && Math.abs(y) <= 0.5) {
        pts.push({ x, y });
      }
    }
  }
  if (pts.length < 16) return null;

  // Anggar ketebalan & kamber asas daripada data .dat untuk model LLT
  let maxY = -1, minY = 1;
  pts.forEach((pt) => {
    if (pt.y > maxY) maxY = pt.y;
    if (pt.y < minY) minY = pt.y;
  });
  const estThick = Math.max(0.06, Math.min(0.24, maxY - minY));
  const estCamber = Math.max(-0.02, Math.min(0.08, (maxY + minY) / 2));

  return {
    name: `${title} (.dat)`,
    points: pts,
    estThick,
    estCamber,
    alpha0Deg: -estCamber * 100.0,
    a0: 2 * Math.PI * 0.96,
    clMaxBase: Math.min(1.65, 1.25 + estCamber * 6.5),
    alphaStallDeg: 13.5,
    cd0Base: 0.010 + estThick * 0.015
  };
}

// Penjana koordinat 2D aerofoil (berpusat pada 25% kord = Pusat Aerodinamik)
export function generateAirfoil2D(chordMm, airfoilType, teMinMm = 0.5, customData = null, nPts = 36) {
  if (customData && customData.points && customData.points.length >= 16) {
    return customData.points.map((pt) => ({
      x: (pt.x - 0.25) * chordMm,
      y: pt.y * chordMm
    }));
  }

  const af = AIRFOIL_DB[airfoilType] || AIRFOIL_DB['2412'];
  const { m, p, t } = af;
  const upper = [];
  const lower = [];

  for (let i = 0; i <= nPts; i++) {
    const beta = (i / nPts) * Math.PI;
    const xNorm = 0.5 * (1 - Math.cos(beta));
    const x = (xNorm - 0.25) * chordMm;

    const x2 = xNorm * xNorm;
    const x3 = x2 * xNorm;
    const x4 = x2 * x2;
    const ytBase = 5 * t * chordMm * (
      0.2969 * Math.sqrt(xNorm) -
      0.1260 * xNorm -
      0.3516 * x2 +
      0.2843 * x3 -
      0.1015 * x4
    );
    const yt = Math.max(0, ytBase + 0.5 * teMinMm * x3);

    let yc = 0;
    let dycDx = 0;
    if (m > 0 && p > 0 && p < 1) {
      if (xNorm < p) {
        yc = (m / (p * p)) * (2 * p * xNorm - x2) * chordMm;
        dycDx = (2 * m / (p * p)) * (p - xNorm);
      } else {
        yc = (m / Math.pow(1 - p, 2)) * ((1 - 2 * p) + 2 * p * xNorm - x2) * chordMm;
        dycDx = (2 * m / Math.pow(1 - p, 2)) * (p - xNorm);
      }
    }

    const theta = Math.atan(dycDx);
    upper.push({ x: x - yt * Math.sin(theta), y: yc + yt * Math.cos(theta) });
    lower.push({ x: x + yt * Math.sin(theta), y: yc - yt * Math.cos(theta) });
  }

  const loop = [];
  for (let i = nPts; i >= 0; i--) loop.push(upper[i]);
  for (let i = 1; i <= nPts; i++) loop.push(lower[i]);
  return loop;
}

// Kord & piuhan tempatan pada kedudukan u = y / (b/2) dari 0 (pangkal) ke 1 (hujung)
export function getLocalChordMm(u, p) {
  return p.rootChordMm * (1 - (1 - p.taperRatio) * Math.max(0, Math.min(1, u)));
}

export function getLocalTwistDeg(u, p) {
  // Washout positif menurunkan sudut serangan di hujung bilah
  return -p.washoutDeg * Math.max(0, Math.min(1, u));
}

export function getLocalSweepMm(u, p) {
  const halfSpan = p.spanMm / 2;
  return Math.tan((p.sweepDeg * Math.PI) / 180) * (halfSpan * Math.max(0, Math.min(1, u)));
}

export function getLocalDihedralMm(u, p) {
  const halfSpan = p.spanMm / 2;
  return Math.tan((p.dihedralDeg * Math.PI) / 180) * (halfSpan * Math.max(0, Math.min(1, u)));
}

// Penyelesai sistem linear Gauss-Jordan (A * x = b)
function solveLinearSystem(A, b) {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let i = 0; i < n; i++) {
    let maxRow = i;
    for (let k = i + 1; k < n; k++) {
      if (Math.abs(M[k][i]) > Math.abs(M[maxRow][i])) maxRow = k;
    }
    [M[i], M[maxRow]] = [M[maxRow], M[i]];
    const pivot = M[i][i] || 1e-12;
    for (let j = i; j <= n; j++) M[i][j] /= pivot;
    for (let k = 0; k < n; k++) {
      if (k !== i) {
        const factor = M[k][i];
        for (let j = i; j <= n; j++) M[k][j] -= factor * M[i][j];
      }
    }
  }
  return M.map((row) => row[n]);
}

// Enjin Prandtl Lifting-Line Theory (LLT) — 20 Stesen Separa-Rentang
export function solveLLT(rawP, customData = null) {
  const { p } = enforceConstraints(rawP);
  const { rho, speedOfSound } = getAtmosphere(p.altitudeM);
  const af = customData || AIRFOIL_DB[p.airfoilType] || AIRFOIL_DB['2412'];

  const b = p.spanMm / 1000; // Rentang penuh (m)
  const cRoot = p.rootChordMm / 1000;
  const cTip = cRoot * p.taperRatio;
  const S = 0.5 * (cRoot + cTip) * b; // Luas unjuran sayap (m²)
  const AR = (b * b) / S; // Nisbah Aspek
  const mac = (2 / 3) * cRoot * ((1 + p.taperRatio + p.taperRatio * p.taperRatio) / (1 + p.taperRatio));
  const qInf = 0.5 * rho * p.airSpeed * p.airSpeed;
  const mach = p.airSpeed / speedOfSound;
  const reMAC = (rho * p.airSpeed * mac) / MU_AIR;

  // Pembetulan sapuan ringkas untuk cerun daya angkat efektif
  const cosSweep = Math.cos((p.sweepDeg * Math.PI) / 180);
  const a0Eff = af.a0 * cosSweep;
  const alpha0Rad = (af.alpha0Deg * Math.PI) / 180;

  // Siri Fourier Ganjil (Simetri Kiri-Kanan): N = 20 stesen dari hujung ke tengah
  const N = 20;
  const thetas = [];
  const matA = [];
  const vecB = [];

  for (let i = 0; i < N; i++) {
    // theta dari pi/(2N) hingga pi/2 (tengah sayap)
    const theta = ((i + 0.5) / N) * (Math.PI / 2);
    thetas.push(theta);
    const u = Math.cos(theta); // u = 0 di pangkal, 1 di hujung
    const cLocal = getLocalChordMm(u, p) / 1000;
    const mu = (cLocal * a0Eff) / (4 * b);
    const alphaGeomRad = ((p.alphaDeg + getLocalTwistDeg(u, p)) * Math.PI) / 180;

    const row = [];
    for (let j = 0; j < N; j++) {
      const n = 2 * j + 1; // Harmonik ganjil: 1, 3, 5, ..., 39
      const sinNt = Math.sin(n * theta);
      row.push(sinNt * (Math.sin(theta) + n * mu));
    }
    matA.push(row);
    vecB.push(mu * (alphaGeomRad - alpha0Rad) * Math.sin(theta));
  }

  const A = solveLinearSystem(matA, vecB);

  // Kira CL & CDi keseluruhan dari pekali Fourier
  const CL_linear = Math.PI * AR * A[0];
  let delta = 0;
  for (let j = 1; j < N; j++) {
    const n = 2 * j + 1;
    if (Math.abs(A[0]) > 1e-9) {
      delta += n * Math.pow(A[j] / A[0], 2);
    }
  }
  const oswaldE = Math.max(0.35, Math.min(1.0, 1 / (1 + delta)));
  const CDi = (CL_linear * CL_linear) / (Math.PI * AR * oswaldE);

  // Bina 20 stesen tersusun dari pangkal (u≈0) ke hujung (u≈1)
  const stations = [];
  let stalledCount = 0;
  let tipStallRisk = false;
  let maxLocalCl = -99;
  let peakClU = 0;

  for (let idx = N - 1; idx >= 0; idx--) {
    const theta = thetas[idx];
    const u = Math.cos(theta);
    const yMm = u * (p.spanMm / 2);
    const chordMm = getLocalChordMm(u, p);
    const cLocal = chordMm / 1000;
    const twistDeg = getLocalTwistDeg(u, p);
    const alphaGeomDeg = p.alphaDeg + twistDeg;

    let gammaNorm = 0;
    let alphaIndRad = 0;
    for (let j = 0; j < N; j++) {
      const n = 2 * j + 1;
      const sinNt = Math.sin(n * theta);
      gammaNorm += A[j] * sinNt;
      alphaIndRad += n * A[j] * (sinNt / Math.max(1e-4, Math.sin(theta)));
    }

    const alphaIndDeg = (alphaIndRad * 180) / Math.PI;
    const alphaEffDeg = alphaGeomDeg - alphaIndDeg;
    const clLocal = (4 * b * gammaNorm) / cLocal;
    const ReLocal = (rho * p.airSpeed * cLocal) / MU_AIR;

    // Faktor Reynolds terhadap CL_max
    const reFactor = Math.min(1.0, Math.pow(Math.max(15000, ReLocal) / 200000, 0.12));
    const clMaxLocal = af.clMaxBase * (0.85 + 0.15 * reFactor);
    const stalled = alphaEffDeg > af.alphaStallDeg || clLocal > clMaxLocal;

    if (stalled) {
      stalledCount++;
      if (u > 0.65) tipStallRisk = true;
    }
    if (clLocal > maxLocalCl) {
      maxLocalCl = clLocal;
      peakClU = u;
    }

    // Seretan profil tempatan (geseran Low-Re + tekanan)
    const cd0Local = af.cd0Base + 1100 / Math.pow(Math.max(15000, ReLocal), 0.90) + 0.008 * Math.pow(Math.max(0, Math.abs(alphaEffDeg) - 4) / 10, 2);
    const cdiLocal = clLocal * alphaIndRad;
    const dLdy = qInf * cLocal * clLocal; // N/m

    stations.push({
      u,
      yMm,
      chordMm,
      twistDeg,
      alphaGeomDeg,
      alphaIndDeg,
      alphaEffDeg,
      cl: clLocal,
      clMaxLocal,
      cd0: cd0Local,
      cdi: cdiLocal,
      Re: ReLocal,
      cCl: cLocal * clLocal,
      dLdy,
      stalled
    });
  }

  // Integrasi seretan profil & pelarasan pasca-stall lembut
  const avgCd0 = stations.reduce((acc, s) => acc + s.cd0 * s.chordMm, 0) / stations.reduce((acc, s) => acc + s.chordMm, 0);
  const stallFrac = stalledCount / N;
  const CL = stallFrac > 0 ? CL_linear * (1 - 0.35 * stallFrac) : CL_linear;
  const CDstall = stallFrac > 0 ? 0.12 * stallFrac * stallFrac : 0;
  const CD = avgCd0 + CDi + CDstall;
  const LD = CD > 1e-5 ? CL / CD : 0;

  const liftN = qInf * S * CL;
  const dragN = qInf * S * CD;
  const liftGf = (liftN / 9.80665) * 1000;

  // Enjin Diagnostik Kejuruteraan
  const diagnostics = [];
  if (stalledCount >= 4) {
    diagnostics.push({ level: 'error', text: `Stall meluas (${stalledCount}/20 stesen): Sudut serangan α=${p.alphaDeg.toFixed(1)}° melebihi had aerofoil. Turunkan α untuk memulihkan aliran laminar.` });
  } else if (tipStallRisk) {
    diagnostics.push({ level: 'warn', text: `Risiko Tip Stall dikesan di hujung sayap (u > 65%): Tambah Washout (+2°–3°) atau naikkan Taper Ratio supaya pangkal stall dahulu.` });
  } else if (peakClU > 0.72 && p.taperRatio < 0.5) {
    diagnostics.push({ level: 'warn', text: `Puncak CL tempatan berhampiran hujung (${Math.round(peakClU * 100)}% span): Nisbah tirus terlalu kecil tanpa washout mencukupi.` });
  }

  if (reMAC < 50000) {
    diagnostics.push({ level: 'warn', text: `Nombor Reynolds rendah (Re=${Math.round(reMAC).toLocaleString()} < 50k): Aliran mudah terpisah (laminar separation bubble). Naikkan halaju terowong angin atau kord.` });
  }

  if (AR < 2.5) {
    diagnostics.push({ level: 'warn', text: `Nisbah Aspek rendah (AR=${AR.toFixed(2)}): Seretan aruhan (CDi) tinggi kerana kesan pusaran hujung (tip vortex) dominan.` });
  }

  if (p.teMinMm < 0.45) {
    diagnostics.push({ level: 'warn', text: `Pinggir belakang nipis (TE=${p.teMinMm.toFixed(2)}mm): Risiko koyak semasa cetakan 3D FDM (disyorkan ≥ 0.50mm).` });
  }

  // Analisis Kestabilan Sisi (Dihedral + Sweep) apabila wujud Angin Sisi / Sideslip (β)
  // Konvensyen: β > 0 -> angin datang dari kanan (-Z) menuju ke kiri (+Z)
  const betaRad = (p.sideslipDeg * Math.PI) / 180;
  const dihRad = (p.dihedralDeg * Math.PI) / 180;
  const swpRad = (p.sweepDeg * Math.PI) / 180;

  // Kesan Dihedral: Δα ≈ ± β * sin(Γ) pada sayap menghadap angin (kanan untuk β>0)
  const deltaAlphaDihDeg = (betaRad * Math.sin(dihRad) * 180) / Math.PI;
  const clSlopePerDeg = (a0Eff / (1 + a0Eff / (Math.PI * Math.max(1.5, AR) * oswaldE))) * (Math.PI / 180);
  const deltaClDih = clSlopePerDeg * deltaAlphaDihDeg;

  // Kesan Sweep (Dihedral Efektif): sayap menghadap angin dapat halaju normal lebih tinggi
  // V_n_right / V_inf = cos(Λ - β), V_n_left / V_inf = cos(Λ + β)
  const cosRight = Math.cos(swpRad - betaRad);
  const cosLeft = Math.cos(swpRad + betaRad);
  const sweepRatioDiff = (cosRight * cosRight - cosLeft * cosLeft) / Math.max(0.2, cosSweep * cosSweep);
  const deltaClSweep = 0.5 * CL * sweepRatioDiff;

  const clRight = CL + deltaClDih + deltaClSweep;
  const clLeft = CL - deltaClDih - deltaClSweep;
  const liftRightN = qInf * (S * 0.5) * clRight;
  const liftLeftN = qInf * (S * 0.5) * clLeft;
  // Momen pemulihan (Restoring Roll): jika β > 0 (angin dari kanan), sayap kanan perlu lift lebih tinggi (liftRightN > liftLeftN)
  const rollDiffN = liftRightN - liftLeftN;
  let lateralStatus = 'SIMETRI';
  if (Math.abs(p.sideslipDeg) >= 0.5) {
    const isRestoring = (p.sideslipDeg > 0 && rollDiffN > 0.01) || (p.sideslipDeg < 0 && rollDiffN < -0.01);
    const isNeutral = Math.abs(rollDiffN) <= 0.01;
    lateralStatus = isNeutral ? 'NEUTRAL' : (isRestoring ? 'STABIL (SELF-LEVELING)' : 'TIDAK STABIL');
  }

  // Pecahan Halaju Sweep (Vn normal, Vt selari rentang)
  const vNormal = p.airSpeed * Math.cos(swpRad);
  const vSpanwise = p.airSpeed * Math.sin(swpRad);

  return {
    airfoilName: af.name,
    alphaStallDeg: af.alphaStallDeg,
    alpha0Deg: af.alpha0Deg,
    rho, qInf, mach,
    spanM: b, areaM2: S, AR, macM: mac, reMAC,
    CL, CD, CD0: avgCd0, CDi, LD, oswaldE,
    liftN, dragN, liftGf,
    stalledCount, tipStallRisk, peakClU,
    stations,
    diagnostics,
    lateral: {
      betaDeg: p.sideslipDeg,
      liftLeftN,
      liftRightN,
      rollDiffN,
      lateralStatus,
      vNormal,
      vSpanwise
    }
  };
}

// Jana titik keluk polar CL vs alpha (-4° hingga 16°) untuk graf 2D & laporan
export function computePolarSweep(p, customData = null) {
  const pts = [];
  for (let a = -4; a <= 16; a += 1) {
    const res = solveLLT({ ...p, alphaDeg: a }, customData);
    pts.push({
      alpha: a,
      CL: res.CL,
      CD: res.CD,
      CD0: res.CD0,
      CDi: res.CDi,
      LD: res.LD,
      liftN: res.liftN,
      dragN: res.dragN,
      stalled: res.stalledCount >= 3
    });
  }
  return pts;
}
