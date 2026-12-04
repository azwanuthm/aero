// Penjana Rekod Parameter (.txt) & Laporan Kejuruteraan Lengkap Sedia Cetak (.html)
// 100% Luar Talian: Graf SVG Vektor, Skematik 2D Sayap, Jadual 20 Stesen LLT,
// Penanda Aras Industri (Sanity Check Gauges), Analisis "What-If" & Panduan CFD
import {
  solveLLT,
  computePolarSweep,
  getLocalChordMm,
  getLocalSweepMm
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
   - Washout / Sweep / Dih: ${p.washoutDeg.toFixed(1)}° / ${p.sweepDeg.toFixed(1)}° / ${p.dihedralDeg.toFixed(1)}°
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

function buildPlanformSVG(p) {
  const W = 820, H = 165;
  const cx = 410, cy = 85;
  const halfSpan = p.spanMm / 2;
  const scale = Math.min(340 / halfSpan, 110 / p.rootChordMm);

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

  return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;">
    <text x="${cx}" y="20" text-anchor="middle" font-size="11.5" font-weight="700" fill="#0f172a">Pandangan Atas Sayap (Planform) — Span ${p.spanMm} mm | Taper ${p.taperRatio.toFixed(2)} | Sweep ${p.sweepDeg}°</text>
    <line x1="${cx}" y1="30" x2="${cx}" y2="152" stroke="#cbd5e1" stroke-dasharray="4,4"/>
    <polygon points="${ptsR.join(' ')}" fill="#93c5fd" fill-opacity="0.72" stroke="#1d4ed8" stroke-width="1.8"/>
    <polygon points="${ptsL.join(' ')}" fill="#93c5fd" fill-opacity="0.72" stroke="#1d4ed8" stroke-width="1.8"/>
    <text x="${cx}" y="155" text-anchor="middle" font-size="9.5" fill="#475569">Pangkal (Root Chord = ${p.rootChordMm} mm)</text>
  </svg>`;
}

function buildSpanLiftSVG(m) {
  const W = 820, H = 225;
  const padL = 54, padR = 50, padT = 30, padB = 38;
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
  for (let i = 0; i <= 20; i++) {
    const u = i / 20;
    ellipPts.push(`${i === 0 ? 'M' : 'L'}${xOf(u).toFixed(1)},${yCcl(rootVal * Math.sqrt(Math.max(0, 1 - u * u))).toFixed(1)}`);
  }

  return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="background:#fff;border:1px solid #cbd5e1;border-radius:8px;">
    <rect x="${xOf(0.70).toFixed(1)}" y="${padT}" width="${(xOf(1.0) - xOf(0.70)).toFixed(1)}" height="${pH}" fill="#fef2f2"/>
    <text x="${xOf(0.85).toFixed(1)}" y="${padT + 13}" text-anchor="middle" font-size="9" font-weight="700" fill="#b91c1c">Zon Risiko Tip Stall</text>
    <line x1="${padL}" y1="${padT + pH}" x2="${padL + pW}" y2="${padT + pH}" stroke="#94a3b8"/>
    <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + pH}" stroke="#94a3b8"/>
    <path d="${ellipPts.join(' ')}" fill="none" stroke="#64748b" stroke-width="1.8" stroke-dasharray="5,4"/>
    <path d="${pathCcl}" fill="none" stroke="#1d4ed8" stroke-width="2.5"/>
    <path d="${pathCl}" fill="none" stroke="#ea580c" stroke-width="2" stroke-dasharray="4,2"/>
    <text x="${padL + pW / 2}" y="${H - 6}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#334155">Kedudukan Separa-Rentang (y / (b/2))</text>
    <text x="${padL}" y="17" font-size="10.5" font-weight="700" fill="#0f172a">Graf 1: Taburan Angkatan (c·CL), CL Tempatan &amp; Eliptikal Ideal (e = ${m.oswaldE.toFixed(3)})</text>
    <text x="${W - padR}" y="17" text-anchor="end" font-size="9.5" font-weight="700">
      <tspan fill="#1d4ed8">━ c·CL Sebenar</tspan>
      <tspan fill="#64748b" dx="10">┅ Eliptikal</tspan>
      <tspan fill="#ea580c" dx="10">┈ CL Tempatan</tspan>
    </text>
  </svg>`;
}

function buildPolarSVG(p, m, customData) {
  const W = 820, H = 225;
  const padL = 54, padR = 54, padT = 30, padB = 38;
  const pW = W - padL - padR, pH = H - padT - padB;
  const polar = computePolarSweep(p, customData);

  const minA = -4, maxA = 16;
  const maxCL = 1.6, minCL = -0.4;
  const maxLD = Math.max(15, ...polar.map((q) => q.LD)) * 1.1;

  const xOf = (a) => padL + ((a - minA) / (maxA - minA)) * pW;
  const yCL = (v) => padT + pH - ((Math.max(minCL, Math.min(maxCL, v)) - minCL) / (maxCL - minCL)) * pH;
  const yLD = (v) => padT + pH - (Math.max(0, v) / maxLD) * pH;

  const pathCL = polar.map((q, i) => `${i === 0 ? 'M' : 'L'}${xOf(q.alpha).toFixed(1)},${yCL(q.CL).toFixed(1)}`).join(' ');
  const pathLD = polar.map((q, i) => `${i === 0 ? 'M' : 'L'}${xOf(q.alpha).toFixed(1)},${yLD(q.LD).toFixed(1)}`).join(' ');
  const xCur = xOf(p.alphaDeg);

  return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="background:#fff;border:1px solid #cbd5e1;border-radius:8px;">
    <line x1="${padL}" y1="${padT + pH}" x2="${padL + pW}" y2="${padT + pH}" stroke="#94a3b8"/>
    <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + pH}" stroke="#94a3b8"/>
    <line x1="${xCur.toFixed(1)}" y1="${padT}" x2="${xCur.toFixed(1)}" y2="${padT + pH}" stroke="#0f172a" stroke-dasharray="4,3"/>
    <path d="${pathCL}" fill="none" stroke="#1d4ed8" stroke-width="2.5"/>
    <path d="${pathLD}" fill="none" stroke="#059669" stroke-width="2.2" stroke-dasharray="5,3"/>
    <circle cx="${xCur.toFixed(1)}" cy="${yCL(m.CL).toFixed(1)}" r="4.5" fill="#1d4ed8" stroke="#fff" stroke-width="1.5"/>
    <circle cx="${xCur.toFixed(1)}" cy="${yLD(m.LD).toFixed(1)}" r="4.5" fill="#059669" stroke="#fff" stroke-width="1.5"/>
    <text x="${padL + pW / 2}" y="${H - 6}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#334155">Sudut Serangan α (Darjah °) — Titik Semasa: α = ${p.alphaDeg.toFixed(1)}°</text>
    <text x="${padL}" y="17" font-size="10.5" font-weight="700" fill="#0f172a">Graf 2: Keluk Polar Aerodinamik (CL &amp; Nisbah L/D vs Sudut Serangan α)</text>
    <text x="${W - padR}" y="17" text-anchor="end" font-size="9.5" font-weight="700">
      <tspan fill="#1d4ed8">━ CL</tspan>
      <tspan fill="#059669" dx="10">┅ Nisbah L/D</tspan>
    </text>
  </svg>`;
}

function buildWhatIfRows(p, m, customData) {
  const cases = [
    { label: 'Tambah +2° Washout', mod: { ...p, washoutDeg: Math.min(10, p.washoutDeg + 2) } },
    { label: 'Naikkan +2° Sudut Serangan (α)', mod: { ...p, alphaDeg: Math.min(18, p.alphaDeg + 2) } },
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

export function buildHTMLReport(p, mount, m, customData = null) {
  const ts = new Date().toLocaleString('ms-MY');
  const diagHTML = (!m.diagnostics || m.diagnostics.length === 0)
    ? `<div class="ok-box">✓ Reka Bentuk Seimbang — Aliran lancar bebas stall dan parameter berada dalam julat ujian terowong angin yang baik.</div>`
    : m.diagnostics.map((item) => `<div class="${item.level === 'error' ? 'err-box' : 'warn-box'}">${item.level === 'error' ? '⛔' : '⚠'} ${item.text}</div>`).join('');

  const rowsHTML = m.stations.map((s, idx) => `
    <tr class="${s.stalled ? 'row-stall' : ''}">
      <td>${idx + 1}</td>
      <td><strong>${Math.round(s.u * 100)}%</strong> (${s.yMm.toFixed(1)})</td>
      <td>${s.chordMm.toFixed(1)}</td>
      <td>${s.alphaGeomDeg.toFixed(1)}°</td>
      <td>${s.alphaIndDeg.toFixed(2)}°</td>
      <td><strong>${s.alphaEffDeg.toFixed(1)}°</strong></td>
      <td>${Math.round(s.Re).toLocaleString()}</td>
      <td>${s.cl.toFixed(3)}</td>
      <td>${s.dLdy.toFixed(2)}</td>
      <td>${s.stalled ? '<span class="tag-warn">Stall</span>' : '<span class="tag-ok">Lancar</span>'}</td>
    </tr>
  `).join('');

  const gaugesHTML = `
    ${buildGaugeHTML('Kecekapan Oswald (e)', m.oswaldE.toFixed(3), m.oswaldE * 100, '#ef4444 0%, #f59e0b 65%, #10b981 85%, #10b981 100%', 'Sasaran eliptikal ideal: 0.85 – 1.00')}
    ${buildGaugeHTML('Nisbah Angkat-Seretan (L/D)', m.LD.toFixed(1), (m.LD / 30) * 100, '#f59e0b 0%, #3b82f6 40%, #10b981 75%, #10b981 100%', 'Sayap makmal: 8–18 | Glider/UAV: 18–30+')}
    ${buildGaugeHTML('Nisbah Aspek (AR)', m.AR.toFixed(2), (m.AR / 10) * 100, '#f59e0b 0%, #3b82f6 35%, #10b981 70%, #10b981 100%', 'AR tinggi mengurangkan seretan aruhan CDi')}
    ${buildGaugeHTML('Nombor Reynolds (MAC)', Math.round(m.reMAC).toLocaleString(), (m.reMAC / 250000) * 100, '#ef4444 0%, #f59e0b 25%, #10b981 50%, #10b981 100%', 'Terowong angin subsonik lazim: 50k – 250k+')}
  `;

  return `<!DOCTYPE html>
<html lang="ms">
<head>
  <meta charset="UTF-8" />
  <title>Laporan Kejuruteraan Sayap &amp; Aerofoil — ${m.airfoilName}</title>
  <style>
    body { font-family: 'Segoe UI', Inter, Arial, sans-serif; color: #1e293b; max-width: 960px; margin: 20px auto; padding: 0 22px 48px; line-height: 1.55; background: #fff; font-size: 12.8px; }
    .hero { background: linear-gradient(135deg, #0f172a, #1d4ed8); color: #fff; border-radius: 12px; padding: 20px 24px; margin-bottom: 16px; }
    .hero h1 { font-size: 20px; margin: 0 0 4px; color: #fff; }
    .hero .meta { font-size: 12px; color: #dbeafe; margin: 0; }
    .print-btn { float: right; background: #fff; color: #1d4ed8; border: none; padding: 8px 14px; border-radius: 6px; font-weight: 800; cursor: pointer; font-size: 12px; }
    .kpi-grid { display: grid; grid-template-columns: repeat(6, 1fr); gap: 8px; margin-bottom: 16px; }
    .kpi-card { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px 10px; text-align: center; }
    .kpi-card .k-lbl { font-size: 10px; text-transform: uppercase; color: #64748b; font-weight: 700; }
    .kpi-card .k-val { font-size: 14px; font-weight: 800; color: #0f172a; margin-top: 2px; }
    h2 { font-size: 13.5px; margin-top: 22px; padding-bottom: 4px; border-bottom: 2px solid #2563eb; color: #1d4ed8; text-transform: uppercase; letter-spacing: 0.4px; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 11.5px; }
    th, td { border: 1px solid #cbd5e1; padding: 5px 7px; text-align: left; }
    th { background: #f1f5f9; font-weight: 700; }
    .row-stall td { background: #fef2f2 !important; }
    .gauge-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 8px; }
    .gauge-item { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 9px 12px; }
    .gauge-head { display: flex; justify-content: space-between; font-size: 11.5px; margin-bottom: 5px; }
    .gauge-bar { position: relative; height: 10px; border-radius: 99px; }
    .gauge-pin { position: absolute; top: -3px; width: 4px; height: 16px; background: #0f172a; border: 1.5px solid #fff; border-radius: 2px; transform: translateX(-50%); }
    .gauge-hint { font-size: 10px; color: #64748b; margin-top: 4px; }
    .ok-box { background: #ecfdf5; border: 1px solid #a7f3d0; color: #065f46; padding: 8px 12px; border-radius: 6px; font-weight: 600; margin-top: 6px; }
    .warn-box { background: #fffbeb; border: 1px solid #fde68a; color: #92400e; padding: 8px 12px; border-radius: 6px; font-weight: 600; margin-top: 6px; }
    .err-box { background: #fef2f2; border: 1px solid #fecaca; color: #991b1b; padding: 8px 12px; border-radius: 6px; font-weight: 600; margin-top: 6px; }
    .tag-ok { background: #dcfce7; color: #166534; padding: 1px 6px; border-radius: 99px; font-weight: 700; font-size: 10.5px; }
    .tag-warn { background: #fee2e2; color: #991b1b; padding: 1px 6px; border-radius: 99px; font-weight: 700; font-size: 10.5px; }
    .svg-wrap { margin: 10px 0; break-inside: avoid; }
    .page-break { page-break-before: always; }
    @media print { .print-btn { display: none; } body { margin: 0; padding: 0; font-size: 10.5pt; } }
  </style>
</head>
<body>
  <div class="hero">
    <button class="print-btn" onclick="window.print()">Cetak / Simpan PDF</button>
    <h1>Laporan Kejuruteraan Sayap Statik &amp; Panduan Makmal Terowong Angin</h1>
    <p class="meta">Dijana pada: ${ts} &nbsp;|&nbsp; Profil: <strong>${m.airfoilName}</strong> &nbsp;|&nbsp; V<sub>∞</sub> = ${p.airSpeed.toFixed(1)} m/s, α = ${p.alphaDeg.toFixed(1)}°</p>
  </div>

  <div class="kpi-grid">
    <div class="kpi-card"><div class="k-lbl">Daya Angkat (L)</div><div class="k-val">${m.liftN.toFixed(2)} N</div></div>
    <div class="kpi-card"><div class="k-lbl">Daya Seretan (D)</div><div class="k-val">${m.dragN.toFixed(2)} N</div></div>
    <div class="kpi-card"><div class="k-lbl">CL / CD</div><div class="k-val">${m.CL.toFixed(2)} / ${m.CD.toFixed(3)}</div></div>
    <div class="kpi-card"><div class="k-lbl">Nisbah L/D</div><div class="k-val">${m.LD.toFixed(1)}</div></div>
    <div class="kpi-card"><div class="k-lbl">Oswald (e)</div><div class="k-val">${m.oswaldE.toFixed(3)}</div></div>
    <div class="kpi-card"><div class="k-lbl">Reynolds (MAC)</div><div class="k-val">${(m.reMAC / 1000).toFixed(0)}k</div></div>
  </div>

  <h2>1. Skematik Planform &amp; Visualisasi Prestasi (Prandtl LLT)</h2>
  <div class="svg-wrap">${buildPlanformSVG(p)}</div>
  <div class="svg-wrap">${buildSpanLiftSVG(m)}</div>
  <div class="svg-wrap">${buildPolarSVG(p, m, customData)}</div>

  <h2 class="page-break">2. Jadual Penuh 20 Stesen Lifting-Line Theory</h2>
  <table>
    <tr><th>#</th><th>y/(b/2) (mm)</th><th>Kord (mm)</th><th>α<sub>geom</sub></th><th>α<sub>ind</sub></th><th>α<sub>eff</sub></th><th>Reynolds</th><th>C<sub>L</sub></th><th>dL/dy (N/m)</th><th>Status</th></tr>
    ${rowsHTML}
  </table>

  <h2 class="page-break">3. Penanda Aras Industri, Analisis What-If &amp; Diagnostik</h2>
  <div class="gauge-grid">${gaugesHTML}</div>
  <h3>Analisis Kepekaan "What-If Trade-Off"</h3>
  <table>
    <tr><th>Perubahan Eksperimen</th><th>C<sub>L</sub></th><th>C<sub>D</sub></th><th>Nisbah L/D</th><th>Daya Angkat (N)</th></tr>
    ${buildWhatIfRows(p, m, customData)}
  </table>
  <h3>Diagnostik Kejuruteraan</h3>
  ${diagHTML}

  <h2>4. Panduan Persediaan CFD (SolidWorks Flow Simulation / ANSYS) &amp; Pengesahan Makmal</h2>
  <ol>
    <li><strong>Import Solid Body (.STEP):</strong> Gunakan butang <em>STEP: Multi-Body CFD</em> untuk mengimport Sayap, Penyesuai, dan Domain Aliran dalam unit <strong>mm</strong> sebagai pepejal NURBS tulen.</li>
    <li><strong>Syarat Sempadan:</strong> Tetapkan aliran masuk <em>Velocity Inlet</em> = <strong>${p.airSpeed.toFixed(1)} m/s</strong> pada paksi +X dan <em>Pressure Outlet</em> (101,325 Pa) di belakang.</li>
    <li><strong>Matlamat (Goals):</strong> Rekod <em>Surface Goal</em> bagi <strong>Force (Y)</strong> [Daya Angkat] dan <strong>Force (X)</strong> [Daya Seretan] pada permukaan sayap.</li>
  </ol>
  <table>
    <tr><th>Metrik</th><th>Ramalan LLT (Aplikasi)</th><th>Keputusan CFD / Terowong Angin</th><th>Perbezaan (%) &amp; Punca Fizikal</th></tr>
    <tr><td>Daya Angkat (N)</td><td>${m.liftN.toFixed(2)} N</td><td></td><td></td></tr>
    <tr><td>Daya Seretan (N)</td><td>${m.dragN.toFixed(2)} N</td><td></td><td></td></tr>
    <tr><td>Nisbah L/D</td><td>${m.LD.toFixed(2)}</td><td></td><td></td></tr>
  </table>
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
