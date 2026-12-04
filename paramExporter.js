// Penjana Rekod Parameter (.txt) & Laporan Kejuruteraan Lengkap Sedia Cetak (.html)
// 100% Luar Talian — Naratif 8 Bahagian Dari Sifar:
// Falsafah Reka Bentuk, Kamus Aerodinamik, Graf SVG Vektor + Panduan Bacaan,
// Jadual Penuh 20 Stesen LLT, Enjin Matematik & Kiraan Langkah demi Langkah,
// Penanda Aras Industri, What-If, Salah vs. Betul, Limitasi LLT & Panduan CFD
import {
  solveLLT,
  computePolarSweep,
  getLocalChordMm,
  getLocalSweepMm,
  generateAirfoil2D
} from './wingMath.js';

export function buildReportText(p, mount, m, exportType = 'Rekod Parameter & Panduan CFD') {
  const ts = new Date().toLocaleString('ms-MY');
  return `=== REKOD PARAMETER STUDIO CAD SAYAP & AEROFOIL (LLT) ===
Tarikh / Masa : ${ts}
Profil        : ${m.airfoilName}
Jenis Eksport : ${exportType}

1. SPESIFIKASI GEOMETRI SAYAP
   - Rentang Penuh (Span) : ${p.spanMm.toFixed(1)} mm (${m.spanM.toFixed(3)} m)
   - Kord Pangkal (c_root): ${p.rootChordMm.toFixed(1)} mm  |  Taper Ratio: ${p.taperRatio.toFixed(2)}
   - Luas Unjuran (S)     : ${(m.areaM2 * 1e4).toFixed(2)} cm² (${m.areaM2.toFixed(4)} m²)
   - Nisbah Aspek (AR)    : ${m.AR.toFixed(2)}  |  MAC: ${(m.macM * 1000).toFixed(1)} mm
   - Washout / Sweep / Dih: ${p.washoutDeg.toFixed(1)}° / ${p.sweepDeg.toFixed(1)}° / ${p.dihedralDeg.toFixed(1)}°  |  Sideslip β: ${(p.sideslipDeg || 0).toFixed(1)}°
   - Ketebalan Min. TE    : ${p.teMinMm.toFixed(2)} mm

2. TITIK OPERASI & KEPUTUSAN PRANDTL LIFTING-LINE THEORY (20 STESEN)
   - Halaju Aliran (V∞)   : ${p.airSpeed.toFixed(1)} m/s  (Mach = ${m.mach.toFixed(3)})
   - Sudut Serangan (α)   : ${p.alphaDeg.toFixed(1)}°  |  Altitud: ${p.altitudeM} m (ρ = ${m.rho.toFixed(3)} kg/m³)
   - Nombor Reynolds (MAC): ${Math.round(m.reMAC).toLocaleString()}
   - Pekali Angkat (CL)   : ${m.CL.toFixed(4)}
   - Pekali Seretan (CD)  : ${m.CD.toFixed(4)} (CD0 = ${m.CD0.toFixed(4)}, CDi = ${m.CDi.toFixed(4)})
   - Nisbah L/D           : ${m.LD.toFixed(2)}  |  Kecekapan Oswald (e): ${m.oswaldE.toFixed(3)}
   - Daya Angkat (L)      : ${m.liftN.toFixed(2)} N (${m.liftGf.toFixed(0)} gf)
   - Daya Seretan (D)     : ${m.dragN.toFixed(2)} N

3. PENYESUAI TEROWONG ANGIN & CFD
   - Status Mount         : ${mount.enableMount ? `${mount.mountType === 'sting' ? `Sting Ø${mount.stingDiamMm}mm × ${mount.stingLenMm}mm` : `Base Plate tebal ${mount.baseThickMm}mm`}` : 'Tidak Aktif'}
   - Unit Fail STEP/STL   : Milimeter (mm)
   - Mod CFD              : External Flow, Velocity Inlet V∞ = ${p.airSpeed.toFixed(1)} m/s (+X), Force (Y) [Lift] & Force (X) [Drag]`;
}

// --- PENJANA KOMPONEN VISUAL SVG VEKTOR (100% LUAR TALIAN) ---

function buildGaugeHTML(label, valText, pct, zoneStops, hint) {
  const clamped = Math.max(2, Math.min(98, pct));
  return `<div class="gauge-item">
    <div class="gauge-head"><span>${label}</span><strong>${valText}</strong></div>
    <div class="gauge-bar" style="background: linear-gradient(90deg, ${zoneStops});">
      <div class="gauge-pin" style="left:${clamped.toFixed(1)}%;"></div>
    </div>
    <div class="gauge-hint">${hint}</div>
  </div>`;
}

// Skematik Planform (Kiri) + Perbandingan Keratan Pangkal vs Hujung (Kanan)
function buildPlanformSVG(p, customData) {
  const W = 820, H = 185;
  const cx = 250, cy = 96;
  const halfSpan = p.spanMm / 2;
  const scale = Math.min(205 / halfSpan, 82 / p.rootChordMm);

  const ptsR = [], ptsL = [];
  const uList = [0, 0.25, 0.5, 0.75, 1.0];
  uList.forEach((u) => {
    const z = u * halfSpan * scale;
    const c = getLocalChordMm(u, p) * scale;
    const sw = getLocalSweepMm(u, p) * scale;
    ptsR.push(`${(cx + z).toFixed(1)},${(cy - 0.25 * c + sw).toFixed(1)}`);
    ptsL.unshift(`${(cx - z).toFixed(1)},${(cy - 0.25 * c + sw).toFixed(1)}`);
  });
  for (let i = uList.length - 1; i >= 0; i--) {
    const u = uList[i];
    const z = u * halfSpan * scale;
    const c = getLocalChordMm(u, p) * scale;
    const sw = getLocalSweepMm(u, p) * scale;
    ptsR.push(`${(cx + z).toFixed(1)},${(cy + 0.75 * c + sw).toFixed(1)}`);
  }
  for (let i = 0; i < uList.length; i++) {
    const u = uList[i];
    const z = u * halfSpan * scale;
    const c = getLocalChordMm(u, p) * scale;
    const sw = getLocalSweepMm(u, p) * scale;
    ptsL.push(`${(cx - z).toFixed(1)},${(cy + 0.75 * c + sw).toFixed(1)}`);
  }

  // Keratan Pangkal (Root) & Hujung (Tip) pada sudut geometri sebenar
  const rootPts = generateAirfoil2D(p.rootChordMm, p.airfoilType, p.teMinMm, customData, 24);
  const tipChord = getLocalChordMm(1.0, p);
  const tipPts = generateAirfoil2D(tipChord, p.airfoilType, p.teMinMm, customData, 24);
  const afScale = 95 / Math.max(40, p.rootChordMm);

  const drawAf = (pts, acX, acY, deg) => {
    const rad = (-deg * Math.PI) / 180;
    const c = Math.cos(rad), s = Math.sin(rad);
    return pts.map(({ x, y }) => {
      const rx = (x * c - y * s) * afScale + acX;
      const ry = -(x * s + y * c) * afScale + acY;
      return `${rx.toFixed(1)},${ry.toFixed(1)}`;
    }).join(' ');
  };

  const rootPoly = drawAf(rootPts, 555, 96, p.alphaDeg);
  const tipPoly = drawAf(tipPts, 715, 96, p.alphaDeg - p.washoutDeg);

  return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;">
    <text x="${cx}" y="22" text-anchor="middle" font-size="11" font-weight="700" fill="#0f172a">Pandangan Atas (Planform): Span ${p.spanMm}mm | Taper ${p.taperRatio.toFixed(2)} | Sweep ${p.sweepDeg}°</text>
    <line x1="${cx}" y1="32" x2="${cx}" y2="165" stroke="#cbd5e1" stroke-dasharray="4,4"/>
    <polygon points="${ptsR.join(' ')}" fill="#93c5fd" fill-opacity="0.72" stroke="#1d4ed8" stroke-width="1.8"/>
    <polygon points="${ptsL.join(' ')}" fill="#93c5fd" fill-opacity="0.72" stroke="#1d4ed8" stroke-width="1.8"/>
    ${Math.abs(p.sweepDeg) > 5 ? (() => {
      const swRad = (p.sweepDeg * Math.PI) / 180;
      const uMid = 0.52;
      const ox = cx + uMid * halfSpan * scale;
      const oy = cy - 0.10 * getLocalChordMm(uMid, p) * scale + getLocalSweepMm(uMid, p) * scale;
      const vLen = 36;
      // Aliran V_inf datang dari atas ke bawah (+Y dalam SVG planform)
      const vxEnd = ox;
      const vyEnd = oy + vLen;
      // Komponen Normal (Vn) berserenjang dengan pinggir depan
      const vnX = ox - vLen * Math.cos(swRad) * Math.sin(swRad);
      const vnY = oy + vLen * Math.cos(swRad) * Math.cos(swRad);
      const vtLabel = p.sweepDeg > 0 ? 'Vt (ke hujung)' : 'Vt (ke pangkal)';
      return `
        <line x1="${ox.toFixed(1)}" y1="${oy.toFixed(1)}" x2="${vxEnd.toFixed(1)}" y2="${vyEnd.toFixed(1)}" stroke="#1e3a8a" stroke-width="2"/>
        <line x1="${ox.toFixed(1)}" y1="${oy.toFixed(1)}" x2="${vnX.toFixed(1)}" y2="${vnY.toFixed(1)}" stroke="#0d9488" stroke-width="2.2"/>
        <line x1="${vnX.toFixed(1)}" y1="${vnY.toFixed(1)}" x2="${vxEnd.toFixed(1)}" y2="${vyEnd.toFixed(1)}" stroke="#d97706" stroke-width="2.2" stroke-dasharray="3,2"/>
        <circle cx="${ox.toFixed(1)}" cy="${oy.toFixed(1)}" r="2.5" fill="#0f172a"/>
        <text x="${(ox + 6).toFixed(1)}" y="${(oy + 12).toFixed(1)}" font-size="8.5" font-weight="700" fill="#1e3a8a">V∞</text>
        <text x="${(vnX - 18).toFixed(1)}" y="${(vnY + 8).toFixed(1)}" font-size="8.5" font-weight="700" fill="#0d9488">Vn</text>
        <text x="${((vnX + vxEnd) / 2 + (p.sweepDeg > 0 ? 4 : -42)).toFixed(1)}" y="${(vyEnd + 11).toFixed(1)}" font-size="8.2" font-weight="700" fill="#b45309">${vtLabel}</text>
      `;
    })() : ''}
    <text x="${cx}" y="174" text-anchor="middle" font-size="9.5" fill="#475569">0% Pangkal (c = ${p.rootChordMm}mm) ➔ 100% Hujung (c = ${tipChord.toFixed(1)}mm)</text>

    <line x1="485" y1="14" x2="485" y2="172" stroke="#e2e8f0" stroke-width="1.5"/>
    <text x="645" y="22" text-anchor="middle" font-size="11" font-weight="700" fill="#0f172a">Keratan Pangkal vs. Hujung (Kesan Washout)</text>

    <line x1="515" y1="96" x2="625" y2="96" stroke="#cbd5e1" stroke-dasharray="3,3"/>
    <polygon points="${rootPoly}" fill="#bfdbfe" stroke="#1d4ed8" stroke-width="1.6"/>
    <text x="570" y="152" text-anchor="middle" font-size="10" font-weight="700" fill="#0f172a">Pangkal (Root)</text>
    <text x="570" y="166" text-anchor="middle" font-size="9.5" fill="#1d4ed8">α_geom = ${p.alphaDeg.toFixed(1)}°</text>

    <line x1="675" y1="96" x2="785" y2="96" stroke="#cbd5e1" stroke-dasharray="3,3"/>
    <polygon points="${tipPoly}" fill="#fde68a" stroke="#d97706" stroke-width="1.6"/>
    <text x="730" y="152" text-anchor="middle" font-size="10" font-weight="700" fill="#0f172a">Hujung (Tip)</text>
    <text x="730" y="166" text-anchor="middle" font-size="9.5" fill="#b45309">α_geom = ${(p.alphaDeg - p.washoutDeg).toFixed(1)}°</text>
  </svg>`;
}

// Graf 1: Taburan Angkatan (c·CL), CL Tempatan & Eliptikal Ideal (0% Root -> 100% Tip)
function buildSpanLiftSVG(m) {
  const W = 820, H = 232;
  const padL = 56, padR = 54, padT = 32, padB = 40;
  const pW = W - padL - padR, pH = H - padT - padB;
  const st = m.stations;
  const maxCcl = Math.max(0.01, ...st.map((s) => Math.abs(s.cCl))) * 1.15;
  const maxCl = Math.max(0.5, ...st.map((s) => Math.abs(s.cl))) * 1.15;

  const xOf = (u) => padL + u * pW;
  const yCcl = (v) => padT + pH - (Math.max(0, v) / maxCcl) * pH;
  const yCl = (v) => padT + pH - (Math.max(0, v) / maxCl) * pH;

  const pathCcl = st.map((s, i) => `${i === 0 ? 'M' : 'L'}${xOf(s.u).toFixed(1)},${yCcl(s.cCl).toFixed(1)}`).join(' ');
  const pathCl = st.map((s, i) => `${i === 0 ? 'M' : 'L'}${xOf(s.u).toFixed(1)},${yCl(s.cl).toFixed(1)}`).join(' ');

  const rootVal = Math.max(0.001, st[0].cCl);
  const ellipPts = [];
  for (let i = 0; i <= 25; i++) {
    const u = i / 25;
    ellipPts.push(`${i === 0 ? 'M' : 'L'}${xOf(u).toFixed(1)},${yCcl(rootVal * Math.sqrt(Math.max(0, 1 - u * u))).toFixed(1)}`);
  }

  let peakClSt = st[0];
  st.forEach((s) => { if (s.cl > peakClSt.cl) peakClSt = s; });

  const xTicks = [0, 0.25, 0.5, 0.75, 1.0].map((v) => `
    <line x1="${xOf(v).toFixed(1)}" y1="${padT}" x2="${xOf(v).toFixed(1)}" y2="${padT + pH}" stroke="#e2e8f0" stroke-width="1"/>
    <text x="${xOf(v).toFixed(1)}" y="${padT + pH + 15}" text-anchor="middle" font-size="9.5" fill="#475569">${Math.round(v * 100)}%${v === 0 ? ' (Root)' : (v === 1 ? ' (Tip)' : '')}</text>
  `).join('');

  const yTicks = [0, 0.5, 1.0].map((f) => {
    const y = padT + pH - f * pH;
    return `
      <line x1="${padL}" y1="${y.toFixed(1)}" x2="${padL + pW}" y2="${y.toFixed(1)}" stroke="#e2e8f0" stroke-width="1"/>
      <text x="${padL - 7}" y="${(y + 3).toFixed(1)}" text-anchor="end" font-size="9" fill="#1d4ed8">${(maxCcl * f).toFixed(3)}</text>
      <text x="${padL + pW + 7}" y="${(y + 3).toFixed(1)}" text-anchor="start" font-size="9" fill="#ea580c">${(maxCl * f).toFixed(2)}</text>
    `;
  }).join('');

  return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="background:#fff;border:1px solid #cbd5e1;border-radius:8px;">
    <rect x="${xOf(0.70).toFixed(1)}" y="${padT}" width="${(xOf(1.0) - xOf(0.70)).toFixed(1)}" height="${pH}" fill="#fef2f2"/>
    <text x="${xOf(0.85).toFixed(1)}" y="${padT + 13}" text-anchor="middle" font-size="9" font-weight="700" fill="#b91c1c">Zon Pemantauan Tip Stall (70–100%)</text>
    ${xTicks}${yTicks}
    <line x1="${padL}" y1="${padT + pH}" x2="${padL + pW}" y2="${padT + pH}" stroke="#94a3b8"/>
    <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + pH}" stroke="#94a3b8"/>
    <path d="${ellipPts.join(' ')}" fill="none" stroke="#64748b" stroke-width="1.8" stroke-dasharray="5,4"/>
    <path d="${pathCcl}" fill="none" stroke="#1d4ed8" stroke-width="2.5"/>
    <path d="${pathCl}" fill="none" stroke="#ea580c" stroke-width="2.1" stroke-dasharray="4,2"/>
    <circle cx="${xOf(peakClSt.u).toFixed(1)}" cy="${yCl(peakClSt.cl).toFixed(1)}" r="4.2" fill="#ea580c" stroke="#fff" stroke-width="1.5"/>
    <text x="${Math.min(padL + pW - 65, Math.max(padL + 65, xOf(peakClSt.u))).toFixed(1)}" y="${Math.max(padT + 14, yCl(peakClSt.cl) - 8).toFixed(1)}" text-anchor="middle" font-size="9" font-weight="700" fill="#c2410c">Puncak CL=${peakClSt.cl.toFixed(2)} @ ${Math.round(peakClSt.u * 100)}%</text>
    <text x="${padL + pW / 2}" y="${H - 6}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#334155">Kedudukan Separa-Rentang y / (b/2) — Dari Pangkal (Kiri) ke Hujung (Kanan)</text>
    <text x="14" y="${padT + pH / 2}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#1d4ed8" transform="rotate(-90 14 ${padT + pH / 2})">c·CL (m)</text>
    <text x="${W - 12}" y="${padT + pH / 2}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#ea580c" transform="rotate(90 ${W - 12} ${padT + pH / 2})">CL Tempatan</text>
    <text x="${padL}" y="18" font-size="10.5" font-weight="700" fill="#0f172a">Graf 1: Taburan Angkatan (c·CL), CL Tempatan &amp; Eliptikal Ideal (e = ${m.oswaldE.toFixed(3)})</text>
    <text x="${W - padR}" y="18" text-anchor="end" font-size="9.5" font-weight="700">
      <tspan fill="#1d4ed8">━ c·CL Sebenar</tspan>
      <tspan fill="#64748b" dx="10">┅ Eliptikal</tspan>
      <tspan fill="#ea580c" dx="10">┈ CL Tempatan</tspan>
    </text>
  </svg>`;
}

// Graf 2: Keluk Polar Aerodinamik (CL & L/D vs alpha)
function buildPolarSVG(p, m, customData) {
  const W = 820, H = 230;
  const padL = 56, padR = 54, padT = 32, padB = 40;
  const pW = W - padL - padR, pH = H - padT - padB;
  const polar = computePolarSweep(p, customData);

  const minA = -4, maxA = 16;
  const maxCL = 1.6, minCL = -0.4;
  const maxLD = Math.max(15, ...polar.map((q) => q.LD)) * 1.12;

  const xOf = (a) => padL + ((a - minA) / (maxA - minA)) * pW;
  const yCL = (v) => padT + pH - ((Math.max(minCL, Math.min(maxCL, v)) - minCL) / (maxCL - minCL)) * pH;
  const yLD = (v) => padT + pH - (Math.max(0, v) / maxLD) * pH;

  const pathCL = polar.map((q, i) => `${i === 0 ? 'M' : 'L'}${xOf(q.alpha).toFixed(1)},${yCL(q.CL).toFixed(1)}`).join(' ');
  const pathLD = polar.map((q, i) => `${i === 0 ? 'M' : 'L'}${xOf(q.alpha).toFixed(1)},${yLD(q.LD).toFixed(1)}`).join(' ');
  const xCur = xOf(p.alphaDeg);

  let bestLD = polar[0];
  polar.forEach((q) => { if (q.LD > bestLD.LD) bestLD = q; });

  const xTicks = [-4, 0, 4, 8, 12, 16].map((a) => `
    <line x1="${xOf(a).toFixed(1)}" y1="${padT}" x2="${xOf(a).toFixed(1)}" y2="${padT + pH}" stroke="#e2e8f0" stroke-width="1"/>
    <text x="${xOf(a).toFixed(1)}" y="${padT + pH + 15}" text-anchor="middle" font-size="9.5" fill="#475569">${a}°</text>
  `).join('');

  const yTicks = [0, 0.5, 1.0, 1.5].map((clVal) => {
    const y = yCL(clVal);
    return `
      <line x1="${padL}" y1="${y.toFixed(1)}" x2="${padL + pW}" y2="${y.toFixed(1)}" stroke="${clVal === 0 ? '#cbd5e1' : '#e2e8f0'}" stroke-width="1"/>
      <text x="${padL - 7}" y="${(y + 3).toFixed(1)}" text-anchor="end" font-size="9" fill="#1d4ed8">${clVal.toFixed(1)}</text>
    `;
  }).join('');

  const ldTicks = [0, 0.5, 1.0].map((f) => {
    const y = padT + pH - f * pH;
    return `<text x="${padL + pW + 7}" y="${(y + 3).toFixed(1)}" text-anchor="start" font-size="9" fill="#059669">${(maxLD * f).toFixed(0)}</text>`;
  }).join('');

  return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="background:#fff;border:1px solid #cbd5e1;border-radius:8px;">
    ${xTicks}${yTicks}${ldTicks}
    <line x1="${padL}" y1="${padT + pH}" x2="${padL + pW}" y2="${padT + pH}" stroke="#94a3b8"/>
    <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + pH}" stroke="#94a3b8"/>
    <line x1="${xCur.toFixed(1)}" y1="${padT}" x2="${xCur.toFixed(1)}" y2="${padT + pH}" stroke="#0f172a" stroke-dasharray="4,3"/>
    <path d="${pathCL}" fill="none" stroke="#1d4ed8" stroke-width="2.5"/>
    <path d="${pathLD}" fill="none" stroke="#059669" stroke-width="2.2" stroke-dasharray="5,3"/>
    <circle cx="${xCur.toFixed(1)}" cy="${yCL(m.CL).toFixed(1)}" r="4.5" fill="#1d4ed8" stroke="#fff" stroke-width="1.5"/>
    <circle cx="${xCur.toFixed(1)}" cy="${yLD(m.LD).toFixed(1)}" r="4.5" fill="#059669" stroke="#fff" stroke-width="1.5"/>
    <text x="${xOf(bestLD.alpha).toFixed(1)}" y="${Math.max(padT + 14, yLD(bestLD.LD) - 7).toFixed(1)}" text-anchor="middle" font-size="9" font-weight="700" fill="#047857">Puncak L/D ≈ ${bestLD.LD.toFixed(1)} @ ${bestLD.alpha}°</text>
    <text x="${padL + pW / 2}" y="${H - 6}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#334155">Sudut Serangan α (Darjah °) — Titik Operasi Semasa: α = ${p.alphaDeg.toFixed(1)}°</text>
    <text x="14" y="${padT + pH / 2}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#1d4ed8" transform="rotate(-90 14 ${padT + pH / 2})">Pekali Angkat (CL)</text>
    <text x="${W - 12}" y="${padT + pH / 2}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#059669" transform="rotate(90 ${W - 12} ${padT + pH / 2})">Nisbah L/D</text>
    <text x="${padL}" y="18" font-size="10.5" font-weight="700" fill="#0f172a">Graf 2: Keluk Polar Aerodinamik (CL &amp; Nisbah L/D vs. Sudut Serangan α)</text>
    <text x="${W - padR}" y="18" text-anchor="end" font-size="9.5" font-weight="700">
      <tspan fill="#1d4ed8">━ CL</tspan>
      <tspan fill="#059669" dx="10">┅ Nisbah L/D</tspan>
    </text>
  </svg>`;
}

// Analisis Kepekaan "What-If" (3 simulasi mini automatik)
function buildWhatIfRows(p, m, customData) {
  const cases = [
    { label: 'Tambah +2.0° Washout', mod: { ...p, washoutDeg: Math.min(10, p.washoutDeg + 2) } },
    { label: 'Naikkan +2.0° Sudut Serangan (α)', mod: { ...p, alphaDeg: Math.min(18, p.alphaDeg + 2) } },
    { label: 'Panjangkan +25% Rentang (Span)', mod: { ...p, spanMm: Math.min(600, Math.round(p.spanMm * 1.25)) } }
  ];
  const pct = (n, o) => {
    if (!o || Math.abs(o) < 1e-6) return '0%';
    const d = ((n - o) / Math.abs(o)) * 100;
    return `<span style="color:${d >= 0 ? '#047857' : '#b91c1c'};font-weight:700;">${d >= 0 ? '+' : ''}${d.toFixed(1)}%</span>`;
  };
  return cases.map((c) => {
    const r = solveLLT(c.mod, customData);
    return `<tr>
      <td><strong>${c.label}</strong></td>
      <td>${r.CL.toFixed(3)} (${pct(r.CL, m.CL)})</td>
      <td>${r.CD.toFixed(4)} (${pct(r.CD, m.CD)})</td>
      <td>${r.LD.toFixed(1)} (${pct(r.LD, m.LD)})</td>
      <td>${r.liftN.toFixed(2)} N (${pct(r.liftN, m.liftN)})</td>
    </tr>`;
  }).join('');
}


// --- PENJANA PROFIL NIAT REKA BENTUK (DESIGN INTENT) & AUDIT REALITI ---

function buildDesignIntentHTML(p, m) {
  // 1. Misi Daya Angkat & Kecekapan
  let mission = 'Ujian Terowong Angin Asas (Kajian Hubungan Linear CL vs. α)';
  if (m.AR >= 6.5) mission = 'Sayap Luncuran Cekap / UAV Jarak Jauh (AR Tinggi — Seretan Aruhan Minimum)';
  else if (p.airfoilType === '4412' || p.airfoilType === '6412') mission = 'Sayap Daya Angkat Tinggi / STOL (Kamber Besar untuk Kelajuan Rendah)';
  else if (p.airfoilType === '2412' || p.airfoilType === 'clarkY') mission = 'Sayap Kegunaan Am / UAV Latihan (Seimbang antara Angkat & Kecekapan)';

  // 2. Strategi Keselamatan Stall
  let stallStrat = '';
  if (p.washoutDeg >= 1.5) {
    stallStrat = `Menggunakan Washout ${p.washoutDeg.toFixed(1)}° bersama Taper ${p.taperRatio.toFixed(2)} untuk memastikan pangkal (root) stall dahulu sebelum hujung (melindungi kawalan aileron).`;
  } else if (p.taperRatio <= 0.55) {
    stallStrat = `Taper Ratio kecil (${p.taperRatio.toFixed(2)}) tanpa Washout mencukupi (${p.washoutDeg.toFixed(1)}°) — berisiko memindahkan beban puncak ke hujung sayap (tip stall).`;
  } else {
    stallStrat = `Planform hampir segiempat (Taper ${p.taperRatio.toFixed(2)}, Washout ${p.washoutDeg.toFixed(1)}°) yang secara semula jadi memulakan stall di bahagian pangkal.`;
  }

  // 3. Kestabilan Sisi (Dihedral) & Aliran 3D (Sweep)
  let latStrat = '';
  if (p.dihedralDeg > 0.5) {
    latStrat += `Dihedral positif (+${p.dihedralDeg.toFixed(1)}°) memberikan sifat menegak sendiri (self-leveling) apabila ditempuh angin lintang. `;
  } else if (p.dihedralDeg < -0.5) {
    latStrat += `Anhedral (${p.dihedralDeg.toFixed(1)}°) mengutamakan kelincahan olengan berbanding kestabilan menegak sendiri. `;
  } else {
    latStrat += `Dihedral neutral (0°) tanpa kesan pemulihan olengan automatik. `;
  }
  if (p.sweepDeg > 5) {
    const vn = m.lateral ? m.lateral.vNormal.toFixed(1) : (p.airSpeed * Math.cos((p.sweepDeg * Math.PI) / 180)).toFixed(1);
    const vt = m.lateral ? Math.abs(m.lateral.vSpanwise).toFixed(1) : Math.abs(p.airSpeed * Math.sin((p.sweepDeg * Math.PI) / 180)).toFixed(1);
    latStrat += `Sapuan ke belakang (+${p.sweepDeg.toFixed(1)}°) memecahkan aliran kepada V<sub>n</sub> = ${vn} m/s (angkat) dan V<sub>t</sub> = ${vt} m/s yang meluncur <strong>ke arah hujung sayap (outboard)</strong>—menambah kestabilan sisi tetapi menebalkan lapisan sempadan di hujung (risiko tip stall).`;
  } else if (p.sweepDeg < -5) {
    const vn = m.lateral ? m.lateral.vNormal.toFixed(1) : (p.airSpeed * Math.cos((p.sweepDeg * Math.PI) / 180)).toFixed(1);
    const vt = m.lateral ? Math.abs(m.lateral.vSpanwise).toFixed(1) : Math.abs(p.airSpeed * Math.sin((p.sweepDeg * Math.PI) / 180)).toFixed(1);
    latStrat += `Sapuan ke depan (${p.sweepDeg.toFixed(1)}°) memecahkan aliran kepada V<sub>n</sub> = ${vn} m/s (angkat) dan V<sub>t</sub> = ${vt} m/s yang meluncur <strong>ke arah pangkal (inboard)</strong>—melindungi hujung sayap (aileron) daripada tip stall, namun memerlukan struktur lebih tegar melawan lenturan piuhan (aeroelastic divergence).`;
  } else {
    latStrat += `Sayap lurus (Sweep ${p.sweepDeg.toFixed(1)}°) memaksimumkan komponen halaju normal (V<sub>n</sub> ≈ V<sub>∞</sub>) tanpa kehilangan daya angkat daripada faktor cos(Λ)—paling cekap untuk kelajuan subsonik rendah.`;
  }

  // 4. Kebolehlaksanaan Fizikal
  const mfgStrat = `Rentang ${p.spanMm} mm &amp; kord pangkal ${p.rootChordMm} mm (AR = ${m.AR.toFixed(2)}) dengan ketebalan pinggir belakang TE = ${p.teMinMm.toFixed(2)} mm (${p.teMinMm >= 0.50 ? 'sedia untuk cetakan 3D FDM &amp; terowong angin' : 'agak nipis bagi cetakan 3D FDM — disyorkan ≥ 0.50 mm'}).`;

  return `<div class="intent-box">
    <h3>Profil Niat Reka Bentuk Anda (Design Intent Summary)</h3>
    <ul>
      <li><strong>Misi Aerodinamik:</strong> ${mission}</li>
      <li><strong>Strategi Keselamatan Stall:</strong> ${stallStrat}</li>
      <li><strong>Kestabilan Sisi &amp; Aliran 3D:</strong> ${latStrat}</li>
      <li><strong>Kebolehlaksanaan Makmal &amp; Pembuatan:</strong> ${mfgStrat}</li>
    </ul>
  </div>`;
}

function buildDesignAuditHTML(p, m) {
  const items = [];

  // Audit 1: Analisis Spesifik 4 Rejim Sapuan (Sweep)
  const cosSw = Math.cos((p.sweepDeg * Math.PI) / 180);
  const vnLossPct = ((1 - cosSw) * 100).toFixed(1);
  if (p.sweepDeg >= 18 && m.mach < 0.3) {
    items.push({
      ok: false,
      title: `Sapuan Belakang Agresif (+${p.sweepDeg.toFixed(1)}°) pada Subsonik Rendah (Mach ${m.mach.toFixed(3)})`,
      body: `Pada kelajuan UAV/makmal (${p.airSpeed.toFixed(1)} m/s), tiada seretan gelombang transonik untuk dilewatkan. Sapuan +${p.sweepDeg.toFixed(1)}° mengurangkan halaju normal penjana daya angkat sebanyak <strong>${vnLossPct}%</strong> (cosΛ = ${cosSw.toFixed(3)}) dan mendorong aliran spanwise (V<sub>t</sub>) ke hujung sayap, meningkatkan risiko tip stall.`
    });
  } else if (p.sweepDeg < -5) {
    items.push({
      ok: true,
      title: `Sapuan ke Depan / Forward Sweep (${p.sweepDeg.toFixed(1)}°, cosΛ = ${cosSw.toFixed(3)})`,
      body: `Aliran spanwise (V<sub>t</sub>) bergerak <strong>ke arah pangkal (inboard)</strong>, menjadikan hujung sayap dan aileron lebih tahan stall pada α tinggi (kehilangan V<sub>n</sub> hanya ${vnLossPct}%). Komprominya: sayap sapuan depan mengalami kesan dihedral negatif kecil semasa angin lintang dan menanggung beban piuhan struktur lebih tinggi.`
    });
  } else if (p.sweepDeg > 5) {
    items.push({
      ok: true,
      title: `Sapuan Belakang Sederhana (+${p.sweepDeg.toFixed(1)}°, cosΛ = ${cosSw.toFixed(3)})`,
      body: `Kehilangan halaju normal (V<sub>n</sub>) masih kecil (${vnLossPct}%). Sapuan belakang sederhana ini turut bertindak sebagai "dihedral efektif" yang membantu menstabilkan olengan semasa angin lintang, dengan kesan aliran outboard yang masih terkawal.`
    });
  } else {
    items.push({
      ok: true,
      title: `Sayap Lurus Optimum (${p.sweepDeg.toFixed(1)}° pada Mach ${m.mach.toFixed(3)})`,
      body: `Hampir 100% aliran udara (${(cosSw * 100).toFixed(1)}%) melalui kord secara berserenjang (V<sub>n</sub> ≈ V<sub>∞</sub>). Ini adalah konfigurasi paling cekap untuk kelajuan subsonik rendah, makmal terowong angin, dan UAV endurance.`
    });
  }

  // Audit 2: Dihedral / Anhedral
  if (p.dihedralDeg < -0.5) {
    items.push({
      ok: false,
      title: `Dihedral Negatif / Anhedral (${p.dihedralDeg.toFixed(1)}°)`,
      body: `Sayap ini kehilangan sifat menegak sendiri (self-leveling) semasa angin lintang. Jika diuji dengan sideslip β ≠ 0°, ia menghasilkan momen olengan tidak stabil (sesuai hanya untuk pesawat tempur lincah dengan kawalan aktif).`
    });
  } else if (p.dihedralDeg >= 1.5) {
    items.push({
      ok: true,
      title: `Kestabilan Sisi Dihedral Positif (+${p.dihedralDeg.toFixed(1)}°)`,
      body: `Menjana momen pemulihan automatik (self-leveling) apabila ditempuh angin lintang (β ≠ 0°), sesuai untuk UAV latihan dan glider yang stabil.`
    });
  }

  // Audit 3: Taper vs Washout
  if (p.taperRatio <= 0.50 && p.washoutDeg < 1.5) {
    items.push({
      ok: false,
      title: `Nisbah Tirus Agresif (${p.taperRatio.toFixed(2)}) Tanpa Washout Mencukupi (${p.washoutDeg.toFixed(1)}°)`,
      body: `Kord hujung yang terlalu kecil menaikkan beban C<sub>L</sub> tempatan ke arah zon 70%–100%. Tambah Washout 2°–3° untuk memastikan pangkal stall dahulu.`
    });
  } else if (m.oswaldE >= 0.90) {
    items.push({
      ok: true,
      title: `Kecekapan Planform Tinggi (Oswald e = ${m.oswaldE.toFixed(3)})`,
      body: `Gabungan Taper (${p.taperRatio.toFixed(2)}) dan Washout (${p.washoutDeg.toFixed(1)}°) menghasilkan taburan daya angkat yang rapat dengan profil eliptikal ideal.`
    });
  }

  // Audit 4: Titik operasi vs CD0/CDi balance
  if (m.stalledCount >= 3) {
    items.push({
      ok: false,
      title: `Titik Operasi Melampaui Had Stall (α = ${p.alphaDeg.toFixed(1)}°)`,
      body: `Sebanyak ${m.stalledCount}/20 stesen mengalami pemisahan aliran. Turunkan α untuk kembali ke zon linear yang cekap.`
    });
  } else if (m.CD0 > m.CDi * 2.5 && m.CL > 0.05) {
    items.push({
      ok: true,
      title: `Zon Dominan C<sub>D0</sub> (Ruang Peningkatan L/D)`,
      body: `Seretan profil (C<sub>D0</sub> = ${m.CD0.toFixed(4)}) jauh lebih besar daripada seretan aruhan (C<sub>Di</sub> = ${m.CDi.toFixed(4)}). Menaikkan sedikit α menghampiri titik C<sub>D0</sub> ≈ C<sub>Di</sub> akan melonjakkan nisbah L/D.`
    });
  }

  return `<div class="grid-2">${items.map((it) => `
    <div class="${it.ok ? 'card-good' : 'card-bad'}">
      <h4>${it.ok ? '✓' : '⚠'} ${it.title}</h4>
      <p>${it.body}</p>
    </div>
  `).join('')}</div>`;
}

export function buildHTMLReport(p, mount, m, customData = null) {
  const ts = new Date().toLocaleString('ms-MY');
  const tipChordMm = getLocalChordMm(1.0, p);
  const statusShort = (!m.diagnostics || m.diagnostics.length === 0)
    ? '<span style="color:#059669">✓ SEIMBANG</span>'
    : (m.diagnostics.some((x) => x.level === 'error')
      ? '<span style="color:#dc2626">⛔ STALL / KRITIKAL</span>'
      : '<span style="color:#d97706">⚠ AMARAN RINGAN</span>');

  const diagHTML = (!m.diagnostics || m.diagnostics.length === 0)
    ? `<div class="ok-box">✓ Reka Bentuk Seimbang — Aliran lancar bebas stall dan semua parameter berada dalam julat ujian terowong angin yang sihat.</div>`
    : m.diagnostics.map((item) => `<div class="${item.level === 'error' ? 'err-box' : 'warn-box'}">${item.level === 'error' ? '⛔' : '⚠'} ${item.text}</div>`).join('');

  // Jadual Penuh 20 Stesen dengan Bar Mikro & Sorotan Puncak / Stall
  const maxDL = Math.max(0.1, ...m.stations.map((s) => Math.abs(s.dLdy)));
  let peakIdx = 0;
  m.stations.forEach((s, idx) => { if (s.dLdy > m.stations[peakIdx].dLdy) peakIdx = idx; });

  const rowsHTML = m.stations.map((s, idx) => {
    const barW = Math.max(2, Math.min(100, (Math.max(0, s.dLdy) / maxDL) * 100)).toFixed(0);
    const isPeak = idx === peakIdx && !s.stalled;
    const rowCls = s.stalled ? 'row-stall' : (isPeak ? 'row-peak' : '');
    const badge = s.stalled
      ? '<span class="tag-warn">Stall</span>'
      : (isPeak ? '<span class="tag-peak">Puncak</span>' : '<span class="tag-ok">Lancar</span>');
    return `<tr class="${rowCls}">
      <td>${idx + 1}</td>
      <td><strong>${Math.round(s.u * 100)}%</strong> (${s.yMm.toFixed(1)})</td>
      <td>${s.chordMm.toFixed(1)}</td>
      <td>${s.alphaGeomDeg.toFixed(1)}°</td>
      <td>${s.alphaIndDeg.toFixed(2)}°</td>
      <td><strong>${s.alphaEffDeg.toFixed(1)}°</strong></td>
      <td>${Math.round(s.Re).toLocaleString()}</td>
      <td>${s.cl.toFixed(3)}</td>
      <td style="min-width:95px;">
        <div class="micro-wrap"><div class="micro-bar" style="width:${barW}%"></div><span>${s.dLdy.toFixed(2)}</span></div>
      </td>
      <td>${badge}</td>
    </tr>`;
  }).join('');

  const gaugesHTML = `
    ${buildGaugeHTML('Kecekapan Oswald (e)', m.oswaldE.toFixed(3), m.oswaldE * 100, '#ef4444 0%, #f59e0b 65%, #10b981 85%, #10b981 100%', 'Sasaran eliptikal ideal: 0.85 – 1.00 (semakin tinggi, seretan aruhan makin kecil)')}
    ${buildGaugeHTML('Nisbah Angkat-Seretan (L/D)', m.LD.toFixed(1), (m.LD / 30) * 100, '#f59e0b 0%, #3b82f6 40%, #10b981 75%, #10b981 100%', 'Sayap ujian makmal: 8–18 | Sayap UAV/Glider cekap: 18–30+')}
    ${buildGaugeHTML('Nisbah Aspek (AR)', m.AR.toFixed(2), (m.AR / 10) * 100, '#f59e0b 0%, #3b82f6 35%, #10b981 70%, #10b981 100%', 'AR tinggi melemahkan kesan pusaran hujung (tip vortex) dan menurunkan CDi')}
    ${buildGaugeHTML('Nombor Reynolds (MAC)', Math.round(m.reMAC).toLocaleString(), (m.reMAC / 250000) * 100, '#ef4444 0%, #f59e0b 25%, #10b981 50%, #10b981 100%', 'Terowong angin subsonik makmal lazim: 50,000 – 250,000+')}
  `;

  const st1 = m.stations[0];
  const st20 = m.stations[m.stations.length - 1];
  const negIdx = m.stations.findIndex((s) => s.alphaEffDeg < -0.05 && s.cl > 0.01);
  const stEx = negIdx >= 0 ? m.stations[negIdx] : st1;
  const stExNum = negIdx >= 0 ? negIdx + 1 : 1;
  const cdiSharePct = m.CD > 1e-6 ? ((m.CDi / m.CD) * 100).toFixed(1) : '0.0';
  const cd0SharePct = m.CD > 1e-6 ? ((m.CD0 / m.CD) * 100).toFixed(1) : '0.0';
  const minCellMm = (p.rootChordMm / 120).toFixed(2);

  return `<!DOCTYPE html>
<html lang="ms">
<head>
  <meta charset="UTF-8" />
  <title>Laporan Pembelajaran &amp; Kejuruteraan Sayap — ${m.airfoilName}</title>
  <style>
    body { font-family: 'Segoe UI', Inter, Arial, sans-serif; color: #1e293b; max-width: 960px; margin: 20px auto; padding: 0 22px 48px; line-height: 1.58; background: #fff; font-size: 12.6px; }
    .hero { background: linear-gradient(135deg, #0f172a, #1d4ed8); color: #fff; border-radius: 12px; padding: 20px 24px; margin-bottom: 16px; }
    .hero h1 { font-size: 20px; margin: 0 0 4px; color: #fff; }
    .hero .meta { font-size: 12px; color: #dbeafe; margin: 0; }
    .print-btn { float: right; background: #fff; color: #1d4ed8; border: none; padding: 8px 14px; border-radius: 6px; font-weight: 800; cursor: pointer; font-size: 12px; }
    .print-btn:hover { background: #eff6ff; }
    .kpi-grid { display: grid; grid-template-columns: repeat(6, 1fr); gap: 8px; margin-bottom: 16px; }
    .kpi-card { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px 9px; text-align: center; }
    .kpi-card .k-lbl { font-size: 9.8px; text-transform: uppercase; color: #64748b; font-weight: 700; }
    .kpi-card .k-val { font-size: 13.8px; font-weight: 800; color: #0f172a; margin-top: 2px; }
    h2 { font-size: 13.5px; margin-top: 22px; padding-bottom: 4px; border-bottom: 2px solid #2563eb; color: #1d4ed8; text-transform: uppercase; letter-spacing: 0.4px; }
    h3 { font-size: 12.6px; margin: 13px 0 5px; color: #0f172a; }
    p { margin: 5px 0 9px; }
    ul, ol { margin: 5px 0 10px; padding-left: 20px; }
    li { margin-bottom: 4px; }
    .bridge { font-style: italic; color: #475569; border-left: 3px solid #94a3b8; padding-left: 10px; margin: 8px 0 12px; font-size: 12.2px; }
    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 8px; }
    .card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 13px; }
    .card h4 { margin: 0 0 4px; font-size: 12.2px; color: #1d4ed8; }
    .card-bad { background: #fef2f2; border: 1px solid #fecaca; border-radius: 8px; padding: 10px 13px; }
    .card-bad h4 { margin: 0 0 4px; font-size: 12.2px; color: #b91c1c; }
    .card-good { background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 8px; padding: 10px 13px; }
    .card-good h4 { margin: 0 0 4px; font-size: 12.2px; color: #047857; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 11.4px; }
    th, td { border: 1px solid #cbd5e1; padding: 5px 7px; text-align: left; vertical-align: middle; }
    th { background: #f1f5f9; font-weight: 700; color: #0f172a; }
    .row-peak td { background: #eff6ff !important; font-weight: 600; }
    .row-stall td { background: #fef2f2 !important; }
    .row-sum td { background: #f1f5f9 !important; font-weight: 800; border-top: 2px solid #64748b; }
    .micro-wrap { position: relative; background: #f1f5f9; border-radius: 3px; padding: 1px 5px; overflow: hidden; }
    .micro-bar { position: absolute; left: 0; top: 0; bottom: 0; background: #bfdbfe; z-index: 0; }
    .micro-wrap span { position: relative; z-index: 1; font-weight: 700; color: #0f172a; }
    .gauge-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 8px; }
    .gauge-item { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 9px 12px; }
    .gauge-head { display: flex; justify-content: space-between; font-size: 11.5px; margin-bottom: 5px; }
    .gauge-bar { position: relative; height: 10px; border-radius: 99px; }
    .gauge-pin { position: absolute; top: -3px; width: 4px; height: 16px; background: #0f172a; border: 1.5px solid #fff; border-radius: 2px; transform: translateX(-50%); }
    .gauge-hint { font-size: 10px; color: #64748b; margin-top: 4px; }
    .calc-box { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 11px 15px; margin-top: 8px; font-size: 12px; }
    .intent-box { background: linear-gradient(135deg, #eff6ff, #f8fafc); border: 1.5px solid #93c5fd; border-left: 5px solid #1d4ed8; border-radius: 8px; padding: 11px 14px; margin: 10px 0 12px; font-size: 12px; }
    .intent-box h3 { margin: 0 0 6px; color: #1e3a8a; font-size: 12.6px; }
    .study-box { background: #f0f9ff; border: 1px solid #bae6fd; border-radius: 8px; padding: 10px 14px; margin-top: 8px; font-size: 12px; }
    .read-box { background: #eff6ff; border-left: 4px solid #2563eb; padding: 8px 12px; border-radius: 6px; margin: 6px 0 12px; font-size: 11.8px; color: #1e3a8a; }
    .mono { font-family: Consolas, 'Courier New', monospace; font-weight: 700; color: #0f172a; background: #e2e8f0; padding: 1px 4px; border-radius: 3px; }
    .ok-box { background: #ecfdf5; border: 1px solid #a7f3d0; color: #065f46; padding: 8px 12px; border-radius: 6px; font-weight: 600; margin-top: 6px; }
    .warn-box { background: #fffbeb; border: 1px solid #fde68a; color: #92400e; padding: 8px 12px; border-radius: 6px; font-weight: 600; margin-top: 6px; }
    .err-box { background: #fef2f2; border: 1px solid #fecaca; color: #991b1b; padding: 8px 12px; border-radius: 6px; font-weight: 600; margin-top: 6px; }
    .tag-ok { background: #dcfce7; color: #166534; padding: 1px 6px; border-radius: 99px; font-weight: 700; font-size: 10px; }
    .tag-peak { background: #dbeafe; color: #1d4ed8; padding: 1px 6px; border-radius: 99px; font-weight: 700; font-size: 10px; }
    .tag-warn { background: #fee2e2; color: #991b1b; padding: 1px 6px; border-radius: 99px; font-weight: 700; font-size: 10px; }
    .svg-wrap { margin: 8px 0; break-inside: avoid; }
    .page-break { page-break-before: always; }
    @media print {
      .print-btn { display: none; }
      body { margin: 0; padding: 0; font-size: 10.2pt; }
      .hero { background: #0f172a !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .gauge-bar, .micro-bar, .row-peak td, .row-stall td, .read-box, .study-box, .card-bad, .card-good { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .card, .calc-box, .study-box, .svg-wrap, .read-box { break-inside: avoid; }
    }
  </style>
</head>
<body>
  <div class="hero">
    <button class="print-btn" onclick="window.print()">Cetak / Simpan PDF</button>
    <h1>Laporan Pembelajaran &amp; Kejuruteraan Sayap Statik (Prandtl LLT &amp; CFD)</h1>
    <p class="meta">Dijana pada: ${ts} &nbsp;|&nbsp; Profil: <strong>${m.airfoilName}</strong> &nbsp;|&nbsp; V<sub>∞</sub> = ${p.airSpeed.toFixed(1)} m/s, α = ${p.alphaDeg.toFixed(1)}°, Span = ${p.spanMm} mm</p>
  </div>

  <!-- KAD RINGKASAN EKSEKUTIF -->
  <div class="kpi-grid">
    <div class="kpi-card"><div class="k-lbl">Daya Angkat (L)</div><div class="k-val">${m.liftN.toFixed(2)} N</div></div>
    <div class="kpi-card"><div class="k-lbl">Daya Seretan (D)</div><div class="k-val">${m.dragN.toFixed(2)} N</div></div>
    <div class="kpi-card"><div class="k-lbl">C<sub>L</sub> / C<sub>D</sub></div><div class="k-val">${m.CL.toFixed(2)} / ${m.CD.toFixed(3)}</div></div>
    <div class="kpi-card"><div class="k-lbl">Nisbah L/D</div><div class="k-val">${m.LD.toFixed(1)}</div></div>
    <div class="kpi-card"><div class="k-lbl">Oswald (e)</div><div class="k-val">${m.oswaldE.toFixed(3)}</div></div>
    <div class="kpi-card"><div class="k-lbl">Status Aliran</div><div class="k-val" style="font-size:11px;">${statusShort}</div></div>
  </div>

  <!-- BAHAGIAN 1: FALSAFAH & NIAT REKA BENTUK -->
  <h2>1. Niat Reka Bentuk &amp; Mengapa Aerodinamik Sayap Penting?</h2>
  ${buildDesignIntentHTML(p, m)}
  <p>Setiap pesawat, dron sayap kaku (<em>fixed-wing UAV</em>), dan bilah turbin bergantung pada satu cabaran kejuruteraan yang sama: <strong>menjana daya angkat (Lift) secukupnya untuk mengatasi graviti sambil membayar "cukai" daya seretan (Drag) yang serendah mungkin</strong>, tanpa mengorbankan kestabilan kawalan. Empat prinsip fizikal di bawah menerangkan mengapa sayap anda dibentuk sedemikian:</p>
  <div class="grid-2">
    <div class="card">
      <h4>1.1 Bentuk Aerofoil &amp; Kamber (Menjana Daya Angkat)</h4>
      <p>Papan rata yang dicondongkan memang menghasilkan daya angkat, tetapi mencetuskan seretan tekanan yang besar. Profil melengkung (<em>cambered airfoil</em>) mempercepatkan aliran udara di permukaan atas untuk merendahkan tekanan, membolehkan sayap menjana daya angkat tinggi secara lancar—malah pada sudut serangan 0°.</p>
    </div>
    <div class="card">
      <h4>1.2 Realiti Sayap 3D (Pusaran Hujung / Tip Vortex)</h4>
      <p>Pada sayap 3D terhingga, udara bertekanan tinggi di bawah sayap sentiasa "bocor" melengkung naik di hujung sayap ke kawasan tekanan rendah di atas. Kebocoran ini membentuk <strong>pusaran hujung (tip vortex)</strong> yang menolak aliran udara ke bawah (<em>downwash</em>) dan mencipta <strong>Seretan Aruhan (C<sub>Di</sub>)</strong>.</p>
    </div>
    <div class="card">
      <h4>1.3 Kompromi Planform (Nisbah Aspek &amp; Tirus)</h4>
      <p>Sayap yang panjang dan ramping (Nisbah Aspek <em>AR</em> tinggi seperti <em>glider</em>) melemahkan kesan pusaran hujung lalu mengurangkan C<sub>Di</sub> secara drastik. Namun, sayap terlalu panjang sukar dimuatkan ke dalam terowong angin makmal dan menanggung beban lenturan struktur yang tinggi di pangkal.</p>
    </div>
    <div class="card">
      <h4>1.4 Keselamatan Kawalan (Peranan Washout)</h4>
      <p>Permukaan kawalan olengan (<em>aileron</em>) terletak di hujung sayap. Jurutera sengaja memiuh hujung sayap sedikit ke bawah (<strong>Washout</strong>) supaya pangkal sayap mencapai had <em>stall</em> terlebih dahulu, memastikan juruterbang kekal mempunyai kawalan apabila kelajuan jatuh.</p>
    </div>
  </div>
  <div class="svg-wrap">${buildPlanformSVG(p, customData)}</div>

  <!-- BAHAGIAN 2: KAMUS AERODINAMIK DARI SIFAR -->
  <h2 class="page-break">2. Kamus Aerodinamik "Dari Sifar" (Definisi &amp; Simbol)</h2>
  <p class="bridge">Sebelum kita membedah graf dan jadual pengiraan, jadual di bawah merumuskan makna fizikal bagi setiap simbol yang digunakan di dalam laporan ini supaya anda dapat membaca keputusan seperti seorang jurutera aerodinamik.</p>
  <table>
    <tr><th style="width:24%">Istilah / Simbol</th><th style="width:76%">Definisi Fizikal &amp; Kepentingannya dalam Reka Bentuk Sayap</th></tr>
    <tr><td><strong>Rentang (Span, <em>b</em>) &amp; Kord (<em>c</em>)</strong></td><td><strong><em>b</em></strong> ialah lebar penuh sayap dari hujung kiri ke hujung kanan (${p.spanMm} mm). <strong><em>c</em></strong> ialah jarak garis lurus dari muncung depan (<em>leading edge</em>) ke ekor belakang (<em>trailing edge</em>). <strong>MAC</strong> (<em>Mean Aerodynamic Chord</em>) ialah purata kord berwajaran (${(m.macM * 1000).toFixed(1)} mm) yang digunakan sebagai panjang rujukan Reynolds.</td></tr>
    <tr><td><strong>Nisbah Aspek (<em>AR</em>) &amp; <em>Taper Ratio</em></strong></td><td><strong><em>AR = b² / S</em></strong> mengukur betapa rampingnya sayap (semasa: ${m.AR.toFixed(2)}). <strong><em>Taper Ratio (λ = c<sub>tip</sub> / c<sub>root</sub>)</em></strong> mengukur pengecilan hujung sayap (1.0 = segiempat; 0.45–0.65 mendekati kecekapan eliptikal).</td></tr>
    <tr><td><strong>Washout, Sweep &amp; Dihedral</strong></td><td><strong>Washout</strong> = sudut piuhan menunduk di hujung sayap untuk elak <em>tip stall</em>. <strong>Sweep (Λ)</strong> = sudut sapuan sayap ke belakang (<strong>+</strong>: aliran <em>spanwise</em> ke hujung, lazim pada jet laju) atau ke depan (<strong>−</strong>: aliran ke pangkal, aileron lebih tahan <em>stall</em>). <strong>Dihedral (Γ)</strong> = sudut condong sayap ke atas untuk kestabilan olengan (<em>self-leveling</em>).</td></tr>
    <tr><td><strong>α<sub>geom</sub>, α<sub>ind</sub> &amp; α<sub>eff</sub></strong></td><td><strong>α<sub>geom</sub></strong> ialah sudut fizikal sayap terhadap aliran masuk. Pusaran hujung mencipta sudut aliran ke bawah (<em>downwash</em>, <strong>α<sub>ind</sub></strong>). Maka sudut sebenar yang "dirasai" oleh aerofoil ialah <strong>Sudut Serangan Efektif: α<sub>eff</sub> = α<sub>geom</sub> − α<sub>ind</sub></strong>.</td></tr>
    <tr><td><strong>Sudut Angkat Sifar (α<sub>0</sub>)</strong></td><td>Sudut serangan di mana aerofoil menghasilkan daya angkat tepat sifar (C<sub>L</sub> = 0). Bagi profil simetri (NACA 0012), α<sub>0</sub> = 0°. Bagi profil semasa anda (${m.airfoilName}), α<sub>0</sub> ≈ <strong>${m.alpha0Deg.toFixed(1)}°</strong>${m.alpha0Deg < -0.1 ? ' (negatif kerana kamber positif)' : ' (simetri)'}.</td></tr>
    <tr><td><strong>C<sub>L</sub>, C<sub>D0</sub> &amp; C<sub>Di</sub></strong></td><td><strong>C<sub>L</sub></strong> = pekali daya angkat tak berdimensi. Jumlah seretan <strong>C<sub>D</sub> = C<sub>D0</sub> + C<sub>Di</sub></strong> terdiri daripada <strong>C<sub>D0</sub></strong> (geseran kulit &amp; seretan tekanan profil) dan <strong>C<sub>Di</sub></strong> (seretan aruhan akibat penjanaan daya angkat 3D).</td></tr>
    <tr><td><strong>Nisbah L/D &amp; Kecekapan Oswald (<em>e</em>)</strong></td><td><strong>L/D = C<sub>L</sub> / C<sub>D</sub></strong> mengukur kecekapan aerodinamik (berapa unit daya angkat diperoleh bagi setiap 1 unit seretan). <strong>Faktor Oswald (<em>e</em>)</strong> mengukur betapa dekatnya taburan beban sayap anda kepada taburan eliptikal ideal (<em>e</em> = 1.0).</td></tr>
    <tr><td><strong>Nombor Reynolds (<em>Re</em>)</strong></td><td>Nisbah daya inersia kepada daya kelikatan (<em>Re = ρ·V<sub>∞</sub>·MAC / μ</em>). Pada <em>Re</em> rendah (&lt; 50,000), aliran udara terlalu likat dan mudah terpisah (<em>laminar separation bubble</em>), meningkatkan seretan.</td></tr>
    <tr><td><strong>Stall &amp; Tip Stall</strong></td><td><strong>Stall</strong> berlaku apabila α<sub>eff</sub> melebihi had kritikal (~${m.alphaStallDeg.toFixed(1)}°), menyebabkan aliran terpisah daripada permukaan atas sayap dan daya angkat jatuh mendadak. <strong>Tip Stall</strong> bermaksud hujung sayap (zon 70%–100%) mengalami <em>stall</em> dahulu, menyebabkan kehilangan kawalan olengan.</td></tr>
    <tr><td><strong>Angin Sisi / <em>Sideslip</em> (β) &amp; Vektor <em>Sweep</em> (V<sub>n</sub>, V<sub>t</sub>)</strong></td><td><strong>β</strong> ialah sudut angin lintang dari sisi. Apabila β ≠ 0°, <em>Dihedral</em> positif menghasilkan daya angkat lebih tinggi pada sayap menghadap angin untuk menegakkan semula pesawat (<em>self-leveling</em>). Bagi sayap bersapu (<em>Sweep</em> Λ), halaju terpecah kepada <strong>V<sub>n</sub> = V<sub>∞</sub>·cosΛ</strong> (menjana daya angkat) dan <strong>V<sub>t</sub> = V<sub>∞</sub>·sinΛ</strong> (aliran <em>spanwise</em> ke hujung bagi Λ &gt; 0, atau ke pangkal bagi Λ &lt; 0).</td></tr>
    <tr><td><strong>Altitud &amp; Ketumpatan Udara (ρ)</strong></td><td>Semakin tinggi altitud, udara semakin nipis (ρ menyusut daripada 1.225 kg/m³ di aras laut kepada ${m.rho.toFixed(3)} kg/m³ pada ${p.altitudeM} m). Oleh kerana <em>L ∝ ρ·V²</em>, udara nipis mengurangkan daya angkat dan Nombor Reynolds pada kelajuan yang sama.</td></tr>
    <tr><td><strong>Pusat Graviti (CG) vs. Pusat Tekanan (CP)</strong></td><td><strong>CG</strong> ialah pusat jisim pesawat yang kekal tetap semasa permukaan kawalan bergerak. <strong>CP</strong> ialah titik tumpuan daya angkat yang bergerak secara dinamik mengikut α, kamber, dan <em>flaps</em> (diuji secara interaktif di Tab 3: Pesawat UAV).</td></tr>
  </table>

  <!-- BAHAGIAN 3: MEMBACA PETA KESIHATAN SAYAP -->
  <h2 class="page-break">3. Membaca Peta Kesihatan Sayap (Graf Vektor &amp; Panduan Bacaan)</h2>
  <p class="bridge">Dengan istilah asas yang kini jelas, mari kita lihat bagaimana reka bentuk sayap anda berkelakuan secara visual sepanjang rentang (Graf 1) dan merentasi julat sudut serangan (Graf 2).</p>

  <div class="svg-wrap">${buildSpanLiftSVG(m)}</div>
  <div class="read-box">
    <strong>Cara Membaca Graf 1 (3 Langkah Pantas):</strong>
    (1) <strong>Arah Paksi:</strong> Kiri (0%) ialah pangkal sayap (<em>root</em>) dan kanan (100%) ialah hujung sayap (<em>tip</em>). Semua garisan wajib jatuh ke 0 di 100% kerana kebocoran tekanan di hujung.
    (2) <strong>Jurang Biru vs. Kelabu:</strong> Semakin rapat garisan biru (<em>c·C<sub>L</sub></em>) menindih garisan kelabu (Eliptikal), semakin tinggi nilai Oswald <em>e</em> dan semakin rendah seretan aruhan.
    (3) <strong>Puncak Garisan Oren vs. Zon Merah Muda:</strong> Titik tertinggi garisan oren (<em>C<sub>L</sub></em> tempatan) menandakan bahagian yang akan <em>stall</em> dahulu. Pastikan puncaknya berada di kiri (pangkal), <em>bukan</em> membonjol di dalam kotak merah muda (Zon Pemantauan Tip Stall).
  </div>

  <div class="svg-wrap">${buildPolarSVG(p, m, customData)}</div>
  <div class="read-box">
    <strong>Cara Membaca Graf 2 (Keluk Polar):</strong>
    (1) <strong>Garisan Biru (C<sub>L</sub>):</strong> Naik secara linear mengikut sudut serangan α, kemudian melengkung jatuh apabila memasuki zon <em>stall</em>. Persilangannya dengan paksi C<sub>L</sub> = 0 menunjukkan sudut angkat sifar (α<sub>0</sub>).
    (2) <strong>Garisan Hijau Putus-Putus (L/D):</strong> Menunjukkan titik "paling jimat tenaga". Perhatikan bahawa puncak L/D biasanya berlaku pada sudut serangan sederhana (sekitar 4°–7°), jauh sebelum sudut <em>stall</em>!
  </div>

  <!-- BAHAGIAN 4: BEDAH DATA 20 STESEN -->
  <h2 class="page-break">4. Bedah Data 20 Stesen Lifting-Line &amp; Fenomena Fizik</h2>
  <p class="bridge">Graf 1 di atas sebenarnya dijana daripada 20 hirisan (stesen) pengiraan sepanjang separa-rentang sayap anda. Jadual di bawah memaparkan nombor terperinci bagi setiap hirisan dari pangkal (#1) hingga ke hujung (#20).</p>
  <table>
    <tr>
      <th>#</th><th>y/(b/2) (mm)</th><th>Kord (mm)</th><th>α<sub>geom</sub></th><th>α<sub>ind</sub></th>
      <th>α<sub>eff</sub></th><th>Reynolds</th><th>C<sub>L</sub></th><th>dL/dy (N/m)</th><th>Status</th>
    </tr>
    ${rowsHTML}
    <tr class="row-sum">
      <td colspan="7" style="text-align:right;">KEPUTUSAN INTEGRASI SAYAP PENUH (KIRI + KANAN, S = ${(m.areaM2 * 1e4).toFixed(1)} cm²):</td>
      <td>C<sub>L</sub> = ${m.CL.toFixed(3)}</td>
      <td colspan="2">L = ${m.liftN.toFixed(2)} N | D = ${m.dragN.toFixed(2)} N</td>
    </tr>
  </table>

  <div class="study-box">
    <h3>Perhatikan Dua Fenomena Fizik Penting dalam Jadual Ini:</h3>
    <ul>
      <li><strong>Mengapa α<sub>eff</sub> Negatif Masih Boleh Menghasilkan C<sub>L</sub> Positif?</strong> Dalam teori aerofoil, daya angkat tempatan berkadar dengan jarak sudut efektif daripada sudut angkat sifar: <em>c<sub>l</sub> ≈ a<sub>0</sub> · (α<sub>eff</sub> − α<sub>0</sub>)</em>. Bagi profil berkamber seperti ${m.airfoilName} (α<sub>0</sub> ≈ ${m.alpha0Deg.toFixed(1)}°), selagi α<sub>eff</sub> lebih besar daripada ${m.alpha0Deg.toFixed(1)}° (contoh nyata dalam jadual anda di <strong>Stesen #${stExNum}</strong>: α<sub>eff</sub> = ${stEx.alphaEffDeg.toFixed(1)}°, masih lebih besar daripada ${m.alpha0Deg.toFixed(1)}°), daya angkat tetap bernilai positif (<strong>C<sub>L</sub> = ${stEx.cl.toFixed(3)}</strong>).</li>
      <li><strong>Mengapa C<sub>L</sub> Sentiasa Menjunam ke Sifar di Stesen #20 (100% Hujung)?</strong> Di hujung sayap (${st20.yMm.toFixed(1)} mm), tekanan tinggi di bawah dan tekanan rendah di atas bertemu serta-merta, memaksa perbezaan tekanan dan peredaran vorteks (Γ) jatuh kepada sifar—maka C<sub>L</sub> di Stesen #20 mengecil kepada <strong>${st20.cl.toFixed(3)}</strong>.</li>
    </ul>
  </div>

  <!-- BAHAGIAN 5: ENJIN MATEMATIK & KIRAAN LANGKAH DEMI LANGKAH -->
  <h2 class="page-break">5. Di Sebalik Enjin Matematik (Prandtl LLT) &amp; Pengiraan Langkah demi Langkah</h2>
  <p class="bridge">Aplikasi ini bukan "kotak hitam". Berikut ialah bagaimana enjin matematik Prandtl Lifting-Line Theory (LLT) menukarkan dimensi sayap anda kepada daya angkat dan seretan dalam masa kurang daripada 1 milisaat.</p>

  <div class="study-box">
    <h3>Bagaimana Enjin Prandtl LLT Menyelesaikan Sayap 3D Anda:</h3>
    <ol>
      <li><strong>Model Vorteks 3D:</strong> Sayap dimodelkan sebagai satu garisan vorteks terikat (<em>bound vortex</em>) pada 25% kord dengan kekuatan Γ(y), bersambung dengan helaian pusaran bebas (<em>trailing vortex sheet</em>) di belakang sayap.</li>
      <li><strong>Penyelesaian Siri Fourier 20-Harmonik:</strong> Taburan Γ(θ) diwakili oleh 20 harmonik ganjil (<em>n = 1, 3, ..., 39</em>) dan diselesaikan melalui sistem matriks linear 20×20 (penghapusan Gauss-Jordan) untuk mencari pekali <em>A<sub>1</sub>, A<sub>3</sub>, ..., A<sub>39</sub></em>.</li>
      <li><strong>Penambahan Fizik Likat &amp; Stall:</strong> Oleh kerana teori LLT tulen bersifat tidak likat, enjin menambah pekali geseran profil <em>C<sub>D0</sub>(Re)</em> mengikut Nombor Reynolds tempatan serta semakan had <em>stall</em> (<em>α<sub>eff</sub> &gt; α<sub>stall</sub></em> atau <em>c<sub>l</sub> &gt; C<sub>L,max</sub></em>).</li>
    </ol>
  </div>

  <div class="calc-box">
    <h3>Pengiraan Langkah demi Langkah (Menggunakan Angka Reka Bentuk Anda):</h3>
    <p><strong>1) Geometri Unjuran &amp; Nisbah Aspek:</strong><br/>
      Rentang <em>b</em> = <span class="mono">${m.spanM.toFixed(3)} m</span>, c<sub>root</sub> = <span class="mono">${(p.rootChordMm / 1000).toFixed(3)} m</span>, c<sub>tip</sub> = <span class="mono">${(tipChordMm / 1000).toFixed(3)} m</span><br/>
      Luas Sayap <em>S</em> = 0.5 · (c<sub>root</sub> + c<sub>tip</sub>) · b = <span class="mono">${m.areaM2.toFixed(4)} m²</span> (${(m.areaM2 * 1e4).toFixed(1)} cm²) &nbsp;|&nbsp;
      Nisbah Aspek <em>AR</em> = b² / S = <span class="mono">${m.AR.toFixed(2)}</span></p>
    <p><strong>2) Tekanan Dinamik &amp; Nombor Reynolds (Altitud ${p.altitudeM} m, ρ = ${m.rho.toFixed(3)} kg/m³):</strong><br/>
      Tekanan Dinamik <em>q<sub>∞</sub></em> = 0.5 · ρ · V<sub>∞</sub>² = 0.5 × ${m.rho.toFixed(3)} × ${p.airSpeed.toFixed(1)}² = <span class="mono">${m.qInf.toFixed(1)} Pa</span><br/>
      Reynolds (MAC = ${(m.macM * 1000).toFixed(1)} mm) <em>Re</em> = (ρ · V<sub>∞</sub> · MAC) / μ = <span class="mono">${Math.round(m.reMAC).toLocaleString()}</span> &nbsp;|&nbsp; Mach = <span class="mono">${m.mach.toFixed(3)}</span>${p.altitudeM > 0 ? `<br/><span style="color:#475569;font-size:11px;">↳ <em>Kesan Altitud (${p.altitudeM} m):</em> Ketumpatan udara menyusut <strong>${(((1.225 - m.rho) / 1.225) * 100).toFixed(1)}%</strong> berbanding aras laut (1.225 kg/m³), sekali gus merendahkan tekanan dinamik q<sub>∞</sub> dan daya angkat.</span>` : ''}</p>
    <p><strong>3) Pecahan Seretan &amp; Daya Aerodinamik Keseluruhan:</strong><br/>
      Seretan Aruhan <em>C<sub>Di</sub></em> = C<sub>L</sub>² / (π · AR · e) = ${m.CL.toFixed(3)}² / (π × ${m.AR.toFixed(2)} × ${m.oswaldE.toFixed(3)}) = <span class="mono">${m.CDi.toFixed(4)}</span> (${cdiSharePct}% jumlah seretan)<br/>
      Jumlah Seretan <em>C<sub>D</sub></em> = C<sub>D0</sub> (${m.CD0.toFixed(4)}, ${cd0SharePct}%) + C<sub>Di</sub> (${m.CDi.toFixed(4)}) = <span class="mono">${m.CD.toFixed(4)}</span> &nbsp;|&nbsp; Nisbah <em>L/D</em> = <span class="mono">${m.LD.toFixed(2)}</span><br/>
      Daya Angkat <em>L</em> = q<sub>∞</sub> · S · C<sub>L</sub> = <span class="mono">${m.liftN.toFixed(2)} N (${m.liftGf.toFixed(0)} gf)</span> &nbsp;|&nbsp;
      Daya Seretan <em>D</em> = q<sub>∞</sub> · S · C<sub>D</sub> = <span class="mono">${m.dragN.toFixed(2)} N</span><br/>
      <span style="color:#475569;font-size:11px;">↳ <em>Gerak Hati C<sub>D0</sub> vs. C<sub>Di</sub>:</em> Puncak kecekapan (L/D maksimum) lazimnya tercapai apabila C<sub>D0</sub> ≈ C<sub>Di</sub> (nisbah 50% / 50%). Semasa: ${cd0SharePct}% profil vs. ${cdiSharePct}% aruhan.</span></p>
    ${m.lateral ? (() => {
      const cosSw = Math.cos((p.sweepDeg * Math.PI) / 180);
      const vnLoss = ((1 - cosSw) * 100).toFixed(1);
      const vtDirTxt = p.sweepDeg > 0.5 ? 'ke hujung sayap / outboard' : (p.sweepDeg < -0.5 ? 'ke pangkal sayap / inboard' : 'tiada aliran spanwise');
      return `<p><strong>4) Kestabilan Sisi (Dihedral ${p.dihedralDeg.toFixed(1)}° &amp; Sweep ${p.sweepDeg.toFixed(1)}°) pada Sideslip β = ${(p.sideslipDeg || 0).toFixed(1)}°:</strong><br/>
      Pecahan Halaju <em>Sweep</em>: V<sub>n</sub> = V<sub>∞</sub>·cos(${p.sweepDeg.toFixed(1)}°) = <span class="mono">${m.lateral.vNormal.toFixed(1)} m/s</span> (faktor cosΛ = ${cosSw.toFixed(3)}, penyusutan V<sub>n</sub>: ${vnLoss}%), V<sub>t</sub> = <span class="mono">${Math.abs(m.lateral.vSpanwise).toFixed(1)} m/s</span> (${vtDirTxt})<br/>
      Imbangan Sayap Kiri vs. Kanan: L<sub>kiri</sub> = <span class="mono">${m.lateral.liftLeftN.toFixed(2)} N</span> &nbsp;|&nbsp; L<sub>kanan</sub> = <span class="mono">${m.lateral.liftRightN.toFixed(2)} N</span> &nbsp;|&nbsp; Status Sisi: <span class="mono">${m.lateral.lateralStatus}</span>${Math.abs(p.sideslipDeg || 0) < 0.5 ? '<br/><span style="color:#475569;font-size:11px;">↳ <em>Nota:</em> Pada β = 0° (aliran lurus simetri), L<sub>kiri</sub> = L<sub>kanan</sub>. Cuba uji dengan gelangsar Angin Sisi (β ≠ 0°) di Tab 1 untuk melihat tindak balas pemulihan Dihedral &amp; Sweep.</span>' : ''}</p>`;
    })() : ''}
  </div>

  <!-- BAHAGIAN 6: GERAK HATI JURUTERA -->
  <h2 class="page-break">6. Membina Gerak Hati Jurutera (Sanity Check, What-If &amp; Salah vs. Betul)</h2>
  <p class="bridge">Angka yang tepat sahaja tidak mencukupi—seorang jurutera mesti tahu menilai sama ada reka bentuknya sihat, memahami kesan perubahan satu parameter (trade-off), dan mengelakkan kesilapan reka bentuk klasik.</p>

  <h3>6.1 Penanda Aras Industri (Sanity Check Gauges)</h3>
  <div class="gauge-grid">${gaugesHTML}</div>

  <h3>6.2 Analisis Kepekaan "Apa Akan Jadi Jika...?" (What-If Trade-Off)</h3>
  <p>Jadual ini menjalankan 3 simulasi mini secara automatik ke atas sayap semasa anda untuk menunjukkan kesan sebab-akibat setiap pelarasan:</p>
  <table>
    <tr><th>Perubahan Eksperimen</th><th>C<sub>L</sub></th><th>C<sub>D</sub></th><th>Nisbah L/D</th><th>Daya Angkat (N)</th></tr>
    ${buildWhatIfRows(p, m, customData)}
  </table>
  <p style="font-size:11.2px;color:#475569;margin-top:5px;"><em>Pengajaran Trade-Off:</em> Menambah <strong>Washout</strong> mengorbankan sedikit daya angkat demi keselamatan kawalan (<em>anti tip-stall</em>); menaikkan <strong>α</strong> menambah angkat tetapi turut menaikkan seretan aruhan; manakala memanjangkan <strong>Span (+25%)</strong> meningkatkan <em>AR</em> untuk menurunkan <em>C<sub>Di</sub></em> dan melonjakkan <em>L/D</em>.</p>

  <h3>6.3 Perbandingan "Salah vs. Betul" (Perangkap Lazim Pelajar)</h3>
  <div class="grid-2">
    <div class="card-bad">
      <h4>✗ SALAH: Taper Ratio Terlalu Kecil (0.30) Tanpa Washout</h4>
      <p>Meniruskan hujung sayap secara melampau demi kelihatan "aerodinamik" menyebabkan C<sub>L</sub> tempatan memuncak di hujung sayap. Hujung akan <em>stall</em> dahulu (<em>tip stall</em>) dan meragut kawalan aileron.</p>
    </div>
    <div class="card-good">
      <h4>✓ BETUL: Taper 0.50–0.65 + Washout 2°–3°</h4>
      <p>Gabungan ini mengekalkan kecekapan Oswald tinggi (<em>e &gt; 0.95</em>) sambil menolak puncak C<sub>L</sub> kembali ke pangkal supaya sayap memberi amaran awal sebelum <em>stall</em> penuh berlaku.</p>
    </div>
    <div class="card-bad">
      <h4>✗ SALAH: Mengejar C<sub>L</sub> Maksimum pada α Terlalu Tinggi</h4>
      <p>Menaikkan sudut serangan ke 12°–14° memang membesarkan daya angkat, tetapi seretan aruhan meningkat mengikut kuasa dua (<em>C<sub>Di</sub> ∝ C<sub>L</sub>²</em>), menjatuhkan nisbah L/D dengan teruk.</p>
    </div>
    <div class="card-good">
      <h4>✓ BETUL: Beroperasi Dekat Puncak L/D (α ≈ 4°–7°)</h4>
      <p>Pada zon ini, C<sub>D0</sub> dan C<sub>Di</sub> berada dalam keseimbangan optimum—menghasilkan kecekapan luncuran terbaik dengan margin keselamatan yang luas daripada had <em>stall</em>.</p>
    </div>
    <div class="card-bad">
      <h4>✗ SALAH: Sapuan Belakang 30° pada UAV Kelajuan Rendah</h4>
      <p>Meniru bentuk jet pejuang pada kelajuan 20 m/s mengurangkan halaju normal penjana daya angkat (V<sub>n</sub> = V<sub>∞</sub>·cosΛ) sebanyak ~13% dan mendorong aliran <em>spanwise</em> ke hujung sayap tanpa faedah transonik.</p>
    </div>
    <div class="card-good">
      <h4>✓ BETUL: Sayap Lurus / Sapuan Sederhana + Dihedral 2°–5°</h4>
      <p>Mengekalkan 98%–100% komponen V<sub>n</sub> untuk daya angkat maksimum, sambil sudut Dihedral positif memberikan kestabilan olengan automatik (<em>self-leveling</em>) semasa angin lintang.</p>
    </div>
  </div>

  <h3>6.4 Audit Niat Reka Bentuk vs. Realiti Fizik (Design Intent Check)</h3>
  ${buildDesignAuditHTML(p, m)}

  <h3>6.5 Diagnostik Automatik Reka Bentuk Anda</h3>
  ${diagHTML}

  <!-- BAHAGIAN 7: KEJUJURAN MODEL & JAMBATAN KE CFD -->
  <h2 class="page-break">7. Kejujuran Model: Andaian Fizikal, Limitasi LLT &amp; Jambatan ke CFD</h2>
  <p class="bridge">Mengapa kita masih perlu mengeksport fail .STEP ke SolidWorks Flow Simulation atau ANSYS selepas mendapat jawapan daripada LLT? Bahagian ini menjelaskan batasan model analitikal 1D/kuasi-3D dan bagaimana CFD melengkapkannya.</p>

  <div class="study-box">
    <h3>Andaian &amp; Limitasi Enjin Prandtl LLT:</h3>
    <ul>
      <li><strong>Aliran Mantap &amp; Tak Termampat:</strong> Sah bagi kelajuan subsonik rendah (<em>Mach &lt; 0.30</em>). Tidak memodelkan gelombang kejutan atau kesan kebolehmampatan tinggi.</li>
      <li><strong>Kesan Sapuan Tinggi &amp; Nisbah Aspek Rendah:</strong> Ketepatan LLT mula merosot apabila <em>Sweep &gt; 25°</em> atau <em>AR &lt; 3.0</em> kerana wujudnya aliran silang rentang (<em>spanwise cross-flow</em>) 3D yang ketara.</li>
      <li><strong>Tiada Gangguan Pemegang &amp; Dinding Terowong:</strong> Pengiraan LLT tidak mengambil kira seretan parasit daripada <em>Sting Mount / Base Plate</em> atau kesan sekatan dinding terowong angin (<em>wind tunnel wall blockage</em>).</li>
      <li><strong>Jangkaan Perbezaan vs. CFD / Eksperimen:</strong> Perbezaan sekitar <strong>5%–15%</strong> pada Daya Angkat dan <strong>10%–25%</strong> pada Daya Seretan berbanding simulasi CFD 3D penuh adalah <strong>normal secara fizikal</strong> dan merupakan bahan perbincangan utama laporan makmal anda.</li>
    </ul>
  </div>

  <h3>Panduan Persediaan Simulasi CFD (SolidWorks Flow Simulation / ANSYS Fluent)</h3>
  <ol>
    <li><strong>Import Pepejal NURBS (.STEP):</strong> Gunakan butang <em>STEP: Multi-Body CFD</em> untuk mengimport Sayap, Penyesuai (${mount.enableMount ? mount.mountType : 'Tiada'}), dan Domain Aliran dalam unit <strong>milimeter (mm)</strong> sebagai <em>Solid Bodies</em> tulen (bukan <em>Graphic Body</em>).</li>
    <li><strong>Domain Aliran Luar:</strong> Pastikan sempadan sekurang-kurangnya <strong>5× kord</strong> di hadapan/atas/bawah dan <strong>10× kord</strong> di belakang (+X) supaya olakan pusaran (<em>wake</em>) terbentuk sepenuhnya.</li>
    <li><strong>Syarat Sempadan:</strong> Tetapkan <em>Velocity Inlet</em> = <strong>${p.airSpeed.toFixed(1)} m/s</strong> pada arah +X (atau laraskan komponen halaju mengikut α = ${p.alphaDeg.toFixed(1)}° jika sayap tidak diputar) dan <em>Pressure Outlet</em> = 101,325 Pa.</li>
    <li><strong>Model Gelora &amp; Mesh:</strong> Pada <em>Re</em> = ${Math.round(m.reMAC).toLocaleString()}, gunakan <strong>Laminar and Turbulent</strong> (SWFS) atau <strong>k-ω SST</strong> (ANSYS) dengan saiz sel berhampiran pinggir depan/belakang ≤ <strong>${minCellMm} mm</strong> serta lapisan prisma (<em>inflation layers</em>) pada permukaan sayap.</li>
    <li><strong>Matlamat (Goals):</strong> Rekod <em>Surface Goal</em> bagi <strong>Force (Y)</strong> [Daya Angkat, L] dan <strong>Force (X)</strong> [Daya Seretan, D] pada permukaan sayap sehingga bacaan menumpu (<em>converged</em>).</li>
  </ol>
  <div class="read-box">
    <strong>Jambatan ke Pesawat Penuh (Tab 3: Pesawat UAV):</strong> Semua parameter sayap dalam laporan ini menentukan kelakuan sebuah pesawat lengkap—<em>C<sub>L,max</sub></em> menetapkan kelajuan minimum sebelum jatuh (<em>V<sub>stall</sub></em>), jumlah seretan <em>D</em> menentukan kuasa bateri/enjin (<em>P = D·V</em>), <em>tip stall</em> menentukan sama ada <em>aileron</em> masih berfungsi, dan perubahan α atau <em>flaps</em> menggerakkan Pusat Tekanan (<em>CP</em>) berbanding Pusat Graviti (<em>CG</em>).
  </div>

  <!-- BAHAGIAN 8: PENGESAHAN MAKMAL & REFLEKSI -->
  <h2>8. Jadual Pengesahan Makmal &amp; Soalan Refleksi Pelajar</h2>
  <table>
    <tr><th>Metrik Prestasi</th><th>Ramalan LLT (Aplikasi)</th><th>Keputusan CFD / Terowong Angin</th><th>Perbezaan (%) &amp; Punca Fizikal</th></tr>
    <tr><td>Daya Angkat, L (N)</td><td>${m.liftN.toFixed(2)} N</td><td></td><td></td></tr>
    <tr><td>Daya Seretan, D (N)</td><td>${m.dragN.toFixed(2)} N</td><td></td><td></td></tr>
    <tr><td>Pekali C<sub>L</sub> / C<sub>D</sub></td><td>${m.CL.toFixed(3)} / ${m.CD.toFixed(4)}</td><td></td><td></td></tr>
    <tr><td>Nisbah Kecekapan (L/D)</td><td>${m.LD.toFixed(2)}</td><td></td><td></td></tr>
  </table>

  <div class="study-box" style="margin-top:10px;">
    <h3>Soalan Panduan Perbincangan Laporan Makmal</h3>
    <ol>
      <li>Merujuk <strong>Graf 1</strong> dan <strong>Jadual 20 Stesen</strong>, mengapakah garisan <em>c·C<sub>L</sub></em> wajib jatuh ke sifar di hujung sayap (100%), dan bagaimanakah kedudukan puncak garisan oren (<em>C<sub>L</sub></em> tempatan) menentukan keselamatan <em>tip stall</em> sayap anda?</li>
      <li>Merujuk <strong>Graf 2 (Keluk Polar)</strong>, pada sudut serangan berapakah nisbah <em>L/D</em> mencapai puncak, dan mengapakah nisbah <em>L/D</em> merosot walaupun <em>C<sub>L</sub></em> masih terus meningkat sebelum <em>stall</em>?</li>
      <li>Merujuk jadual <strong>What-If Trade-Off</strong> (Bahagian 6.2), terangkan kompromi fizikal yang berlaku apabila rentang sayap (<em>Span</em>) dipanjangkan sebanyak +25% terhadap <em>C<sub>Di</sub></em> dan <em>L/D</em>.</li>
      <li>Selepas menjalankan simulasi CFD 3D atau ujian terowong angin, bincangkan punca fizikal utama bagi perbezaan peratusan antara ramalan LLT dan keputusan CFD anda (rujuk had model dalam Bahagian 7).</li>
      <li><strong>Justifikasi Niat Reka Bentuk (Design Intent):</strong> Nyatakan misi utama sayap anda (cth: ujian terowong angin asas, UAV luncuran jarak jauh, atau STOL). Berdasarkan keputusan <em>L/D</em>, taburan Graf 1, dan kestabilan sisi (<em>Dihedral/Sweep</em>), adakah geometri akhir anda berjaya memenuhi niat reka bentuk tersebut? Jika tidak, parameter manakah yang akan anda ubah dan mengapa?</li>
    </ol>
  </div>
</body>
</html>`;
}

export function downloadHTMLReport(p, mount, m, customData = null) {
  const html = buildHTMLReport(p, mount, m, customData);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Laporan_Sayap_${p.airfoilType}_AR${m.AR.toFixed(1)}.html`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
