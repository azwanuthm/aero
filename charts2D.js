// Visualisasi 2D: 1. Profil Aerofoil, 2. Keluk Polar CL vs α, 3. Taburan Angkatan vs Eliptikal Ideal
// Menyokong Mod Perbandingan A vs. B (Garis Rujukan Ungu Putus-Putus)
import { generateAirfoil2D, computePolarSweep } from './wingMath.js';

export function drawCharts2D(p, m, customData, canvasAirfoil, canvasPolar, canvasSpan, badgeEl, baseline = null) {
  if (badgeEl) {
    if (m.stalledCount >= 3) {
      badgeEl.textContent = `⚠ STALL (${m.stalledCount}/20)`;
      badgeEl.className = 'rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700';
    } else {
      badgeEl.textContent = `Re=${(m.reMAC / 1000).toFixed(0)}k | AR=${m.AR.toFixed(1)} | e=${m.oswaldE.toFixed(2)}`;
      badgeEl.className = 'rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700';
    }
  }

  // 1. Kanvas Profil Aerofoil 2D
  if (canvasAirfoil) {
    const ctx = canvasAirfoil.getContext('2d');
    const W = canvasAirfoil.width, H = canvasAirfoil.height;
    ctx.clearRect(0, 0, W, H);

    const pts = generateAirfoil2D(p.rootChordMm, p.airfoilType, p.teMinMm, customData, 32);
    const scale = (W * 0.72) / Math.max(20, p.rootChordMm);
    const cx = W * 0.34;
    const cy = H * 0.55;

    ctx.strokeStyle = '#cbd5e1';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(cx - p.rootChordMm * 0.25 * scale, cy);
    ctx.lineTo(cx + p.rootChordMm * 0.75 * scale, cy);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#bfdbfe';
    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 2;
    ctx.beginPath();
    pts.forEach((pt, i) => {
      const px = cx + pt.x * scale;
      const py = cy - pt.y * scale;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#334155';
    ctx.font = 'bold 10px Inter, sans-serif';
    ctx.fillText(`${m.airfoilName} | α=${p.alphaDeg.toFixed(1)}°`, 8, H - 7);
  }

  // 2. Kanvas Keluk Polar (CL vs α) + Titik Operasi Semasa + Rujukan A
  if (canvasPolar) {
    const ctx = canvasPolar.getContext('2d');
    const W = canvasPolar.width, H = canvasPolar.height;
    ctx.clearRect(0, 0, W, H);

    const padL = 28, padR = 14, padT = 16, padB = 18;
    const plotW = W - padL - padR, plotH = H - padT - padB;
    const polar = computePolarSweep(p, customData);

    const minA = -4, maxA = 16;
    const minCL = -0.4, maxCL = 1.6;
    const xOf = (a) => padL + ((a - minA) / (maxA - minA)) * plotW;
    const yOf = (cl) => H - padB - ((Math.max(minCL, Math.min(maxCL, cl)) - minCL) / (maxCL - minCL)) * plotH;

    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, padT);
    ctx.lineTo(padL, H - padB);
    ctx.lineTo(W - padR, H - padB);
    ctx.stroke();

    ctx.strokeStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(padL, yOf(0));
    ctx.lineTo(W - padR, yOf(0));
    ctx.stroke();

    // Lengkung Rujukan A (jika dikunci)
    if (baseline && baseline.polar) {
      ctx.strokeStyle = '#9333ea';
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      baseline.polar.forEach((pt, i) => {
        const px = xOf(pt.alpha), py = yOf(pt.CL);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Lengkung Semasa B
    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 2;
    ctx.beginPath();
    polar.forEach((pt, i) => {
      const px = xOf(pt.alpha), py = yOf(pt.CL);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();

    ctx.fillStyle = m.stalledCount >= 3 ? '#e11d48' : '#10b981';
    ctx.beginPath();
    ctx.arc(xOf(p.alphaDeg), yOf(m.CL), 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = 'bold 9px Inter, sans-serif';
    ctx.fillStyle = '#2563eb';
    ctx.fillText('— CL (Semasa)', padL + 2, 11);
    if (baseline) {
      ctx.fillStyle = '#9333ea';
      ctx.fillText('-- Rujukan A', padL + 74, 11);
    }
    ctx.fillStyle = '#0f172a';
    ctx.fillText(`CL=${m.CL.toFixed(2)}`, W - 48, 11);
    ctx.fillStyle = '#64748b';
    ctx.fillText('-4°', padL, H - 4);
    ctx.fillText('16°', W - padR - 14, H - 4);
  }

  // 3. Kanvas Taburan Angkatan Sepanjang Rentang (c·CL vs Eliptikal Ideal + Rujukan A)
  if (canvasSpan) {
    const ctx = canvasSpan.getContext('2d');
    const W = canvasSpan.width, H = canvasSpan.height;
    ctx.clearRect(0, 0, W, H);

    const padL = 26, padR = 14, padT = 16, padB = 18;
    const plotW = W - padL - padR, plotH = H - padT - padB;
    const st = m.stations;
    const baseMax = baseline && baseline.stations ? Math.max(...baseline.stations.map((s) => Math.abs(s.cCl))) : 0;
    const maxCcl = Math.max(0.01, baseMax, ...st.map((s) => Math.abs(s.cCl)));

    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, padT);
    ctx.lineTo(padL, H - padB);
    ctx.lineTo(W - padR, H - padB);
    ctx.stroke();

    // Eliptikal Ideal
    ctx.strokeStyle = '#94a3b8';
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    const rootVal = Math.max(0.001, st[0].cCl);
    for (let i = 0; i <= 20; i++) {
      const u = i / 20;
      const ellip = rootVal * Math.sqrt(Math.max(0, 1 - u * u));
      const px = padL + u * plotW;
      const py = H - padB - (Math.max(0, ellip) / maxCcl) * plotH;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Rujukan A (jika dikunci)
    if (baseline && baseline.stations) {
      ctx.strokeStyle = '#9333ea';
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      baseline.stations.forEach((s, i) => {
        const px = padL + s.u * plotW;
        const py = H - padB - (Math.max(0, s.cCl) / maxCcl) * plotH;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Taburan Semasa B
    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 2;
    ctx.beginPath();
    st.forEach((s, i) => {
      const px = padL + s.u * plotW;
      const py = H - padB - (Math.max(0, s.cCl) / maxCcl) * plotH;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();

    ctx.font = 'bold 9px Inter, sans-serif';
    ctx.fillStyle = '#2563eb';
    ctx.fillText('— c·CL', padL + 2, 11);
    if (baseline) {
      ctx.fillStyle = '#9333ea';
      ctx.fillText('-- Rujukan A', padL + 44, 11);
    }
    ctx.fillStyle = '#64748b';
    ctx.fillText('-- Eliptikal', W - 56, 11);
    ctx.fillText('Pangkal (0%)', padL, H - 4);
    ctx.fillText('Hujung (100%)', W - 66, H - 4);
  }
}


// Graf 2D Khusus Modul 4: Beban Sayap (Load Factor n) & Kelajuan Stall (V_stall) vs Sudut Bank (φ)
export function drawDynamicsChart2D(p, d, canvasSpan) {
  if (!canvasSpan) return;
  const ctx = canvasSpan.getContext('2d');
  const W = canvasSpan.width, H = canvasSpan.height;
  ctx.clearRect(0, 0, W, H);

  const padL = 28, padR = 26, padT = 16, padB = 18;
  const plotW = W - padL - padR, plotH = H - padT - padB;

  const maxPhi = 70;
  const maxN = 3.0;
  const xOf = (phi) => padL + (phi / maxPhi) * plotW;
  const yOfN = (n) => H - padB - (Math.min(maxN, n) / maxN) * plotH;

  // Paksi
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padL, padT);
  ctx.lineTo(padL, H - padB);
  ctx.lineTo(W - padR, H - padB);
  ctx.stroke();

  // Garis rujukan 2G (60 deg)
  ctx.strokeStyle = '#fecaca';
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(padL, yOfN(2.0));
  ctx.lineTo(W - padR, yOfN(2.0));
  ctx.stroke();
  ctx.setLineDash([]);

  // Lengkung Load Factor n = 1 / cos(phi)
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let phi = 0; phi <= maxPhi; phi += 2) {
    const n = 1 / Math.cos((phi * Math.PI) / 180);
    const px = xOf(phi), py = yOfN(n);
    if (phi === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();

  // Lengkung V_stall_bank / V_stall_1G = sqrt(n)
  ctx.strokeStyle = '#e11d48';
  ctx.setLineDash([4, 2]);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let phi = 0; phi <= maxPhi; phi += 2) {
    const ratio = Math.sqrt(1 / Math.cos((phi * Math.PI) / 180));
    const px = xOf(phi), py = yOfN(ratio);
    if (phi === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
  ctx.setLineDash([]);

  // Titik operasi semasa
  const curPhi = Math.min(maxPhi, Math.abs(d.bankDeg));
  ctx.fillStyle = d.isAccelStall ? '#e11d48' : '#10b981';
  ctx.beginPath();
  ctx.arc(xOf(curPhi), yOfN(d.loadFactorN), 4.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = 'bold 8.5px Inter, sans-serif';
  ctx.fillStyle = '#d97706';
  ctx.fillText('— G-Force (n)', padL + 2, 11);
  ctx.fillStyle = '#e11d48';
  ctx.fillText('-- V_stall/V_s0', padL + 72, 11);
  ctx.fillStyle = '#0f172a';
  ctx.fillText(`${d.loadFactorN.toFixed(1)}G`, W - 30, 11);
  ctx.fillStyle = '#64748b';
  ctx.fillText('0°', padL, H - 4);
  ctx.fillText('60° (2G)', xOf(60) - 20, H - 4);
}
