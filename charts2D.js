// Visualisasi 2D: 1. Profil Aerofoil, 2. Keluk Polar CL vs α, 3. Taburan Angkatan vs Eliptikal Ideal
import { generateAirfoil2D, computePolarSweep } from './wingMath.js';

export function drawCharts2D(p, m, customData, canvasAirfoil, canvasPolar, canvasSpan, badgeEl) {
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

  // 2. Kanvas Keluk Polar (CL vs α) + Titik Operasi Semasa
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

    // Paksi & garisan CL=0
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

    // Lengkung CL
    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 2;
    ctx.beginPath();
    polar.forEach((pt, i) => {
      const px = xOf(pt.alpha), py = yOf(pt.CL);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();

    // Titik operasi semasa
    ctx.fillStyle = m.stalledCount >= 3 ? '#e11d48' : '#10b981';
    ctx.beginPath();
    ctx.arc(xOf(p.alphaDeg), yOf(m.CL), 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = 'bold 9px Inter, sans-serif';
    ctx.fillStyle = '#2563eb';
    ctx.fillText('— Keluk CL vs α', padL + 2, 11);
    ctx.fillStyle = '#0f172a';
    ctx.fillText(`CL=${m.CL.toFixed(2)}`, W - 52, 11);
    ctx.fillStyle = '#64748b';
    ctx.fillText('-4°', padL, H - 4);
    ctx.fillText('16°', W - padR - 14, H - 4);
  }

  // 3. Kanvas Taburan Angkatan Sepanjang Rentang (c·CL vs Eliptikal Ideal)
  if (canvasSpan) {
    const ctx = canvasSpan.getContext('2d');
    const W = canvasSpan.width, H = canvasSpan.height;
    ctx.clearRect(0, 0, W, H);

    const padL = 26, padR = 14, padT = 16, padB = 18;
    const plotW = W - padL - padR, plotH = H - padT - padB;
    const st = m.stations;
    const maxCcl = Math.max(0.01, ...st.map((s) => Math.abs(s.cCl)));

    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, padT);
    ctx.lineTo(padL, H - padB);
    ctx.lineTo(W - padR, H - padB);
    ctx.stroke();

    // Garis Eliptikal Ideal (putus-putus kelabu)
    ctx.strokeStyle = '#94a3b8';
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1.5;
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

    // Taburan Sebenar (Biru)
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
    ctx.fillText('— Taburan c·CL', padL + 2, 11);
    ctx.fillStyle = '#64748b';
    ctx.fillText('-- Eliptikal', W - 58, 11);
    ctx.fillText('Pangkal (0%)', padL, H - 4);
    ctx.fillText('Hujung (100%)', W - 66, H - 4);
  }
}
