// Konduktor Utama: Studio CAD Sayap & Aerofoil
// Prandtl LLT + Peta Warna 3D + Pusaran Hujung + Perbandingan A vs B + Eksport .STEP/.STL/.CSV
import * as THREE from 'three';
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js';

import { PRESETS } from './presets.js';
import { solveLLT, enforceConstraints, parseSeligDat, computePolarSweep } from './wingMath.js';
import { createViewer } from './viewer3D.js';
import { rebuildWing3D } from './wingBuilder.js';
import { rebuildMount3D } from './mountBuilder.js';
import { getEffectiveUavAlpha, computeUAVFlight, rebuildUAV3D } from './uavBuilder.js';
import { drawCharts2D, drawDynamicsChart2D } from './charts2D.js';
import { computeFlightDynamics, rebuildDynamics3D } from './flightDynamics.js';
import { buildReportText, downloadHTMLReport } from './paramExporter.js';

const $ = (id) => document.getElementById(id);
const viewer = createViewer($('canvasWrap'));

let activeWorkspace = 'wing';
let customAirfoilData = null;
let lastState = null;
let baselineA = null;

function readState() {
  const rawP = {
    airfoilType: $('selAirfoil').value,
    spanMm: Number($('inpSpan').value),
    rootChordMm: Number($('inpChord').value),
    taperRatio: Number($('inpTaper').value),
    washoutDeg: Number($('inpWashout').value),
    sweepDeg: Number($('inpSweep').value),
    dihedralDeg: Number($('inpDihedral').value),
    teMinMm: Number($('inpTE').value),
    airSpeed: Number($('inpSpeed').value),
    alphaDeg: Number($('inpAlpha').value),
    altitudeM: Number($('inpAlt').value),
    sideslipDeg: Number($('inpBeta').value)
  };
  const rawM = {
    enableMount: $('chkEnableMount').checked,
    mountType: $('selMountType').value,
    stingDiamMm: Number($('inpStingD').value),
    stingLenMm: Number($('inpStingL').value),
    baseThickMm: Number($('inpBaseT').value),
    showCfdDomain: $('chkCfdDomain').checked
  };
  return enforceConstraints(rawP, rawM);
}


function readDynState() {
  return {
    bankDeg: Number($('inpBank').value),
    throttlePct: Number($('inpThrottle').value),
    holdAlt: $('chkHoldAlt').checked
  };
}

function readUAVState() {
  return {
    massG: Number($('inpUavMass').value),
    flapsDeg: Number($('inpFlaps').value),
    aileronDeg: Number($('inpAileron').value),
    elevatorDeg: Number($('inpElevator').value),
    rudderDeg: Number($('inpRudder').value)
  };
}

function syncLabels(p, mount, m) {
  $('wingCodeBadge').textContent = customAirfoilData ? 'CUSTOM .DAT' : `NACA ${p.airfoilType.toUpperCase()}`;
  $('valSpan').textContent = `${p.spanMm} mm`;
  $('valChord').textContent = `${p.rootChordMm} mm`;
  $('valTaper').textContent = p.taperRatio.toFixed(2);
  $('valWashout').textContent = `${p.washoutDeg.toFixed(1)}°`;
  $('valSweep').textContent = `${p.sweepDeg.toFixed(1)}°`;
  $('valDihedral').textContent = `${p.dihedralDeg.toFixed(1)}°`;
  $('valTE').textContent = `${p.teMinMm.toFixed(2)} mm`;
  $('valSpeed').textContent = `${p.airSpeed.toFixed(1)} m/s`;
  $('valAlpha').textContent = `${p.alphaDeg.toFixed(1)}°`;
  $('valAlt').textContent = `${p.altitudeM} m`;
  $('valBeta').textContent = `${p.sideslipDeg > 0 ? '+' : ''}${p.sideslipDeg.toFixed(1)}°`;

  $('valStingD').textContent = `${mount.stingDiamMm.toFixed(1)} mm`;
  $('valStingL').textContent = `${mount.stingLenMm.toFixed(0)} mm`;
  $('valBaseT').textContent = `${mount.baseThickMm.toFixed(1)} mm`;

  $('syncSpan').textContent = `${p.spanMm} mm`;
  $('syncChord').textContent = `${p.rootChordMm} mm`;
  $('syncAR').textContent = m.AR.toFixed(2);
  $('syncSpeed').textContent = `${p.airSpeed.toFixed(0)} m/s`;
}

function renderDiagnostics(diags) {
  const box = $('diagBox');
  if (!diags || diags.length === 0) {
    box.className = 'rounded-xl border border-emerald-200 bg-emerald-50 p-2.5 text-[10.5px] leading-snug text-emerald-800 font-semibold';
    box.innerHTML = '✓ Reka Bentuk Seimbang (Aliran Lancar &amp; Sedia Ujian)';
    return;
  }
  const hasErr = diags.some((item) => item.level === 'error');
  box.className = hasErr
    ? 'rounded-xl border border-rose-200 bg-rose-50 p-2.5 text-[10.5px] leading-snug text-rose-800 space-y-1'
    : 'rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-[10.5px] leading-snug text-amber-800 space-y-1';
  box.innerHTML = diags.slice(0, 3).map((item) => `<div class="font-semibold">${item.level === 'error' ? '⛔' : '⚠'} ${item.text}</div>`).join('');
}

function renderBaselineDelta(curM) {
  const box = $('baselineDeltaBox');
  if (!baselineA) {
    box.classList.add('hidden');
    $('btnClearBaseline').classList.add('hidden');
    return;
  }
  $('btnClearBaseline').classList.remove('hidden');
  box.classList.remove('hidden');

  const fmt = (diff, dec = 2, invertGood = false) => {
    const sign = diff >= 0 ? '+' : '';
    const isGood = invertGood ? diff <= 0 : diff >= 0;
    const cls = Math.abs(diff) < 1e-4 ? 'text-slate-600' : (isGood ? 'text-emerald-700 font-bold' : 'text-rose-700 font-bold');
    return `<span class="${cls}">${sign}${diff.toFixed(dec)}</span>`;
  };

  const dCL = curM.CL - baselineA.m.CL;
  const dCD = curM.CD - baselineA.m.CD;
  const dLD = curM.LD - baselineA.m.LD;
  const dL = curM.liftN - baselineA.m.liftN;

  box.innerHTML = `
    <div class="font-sans text-[9.5px] font-bold text-purple-800 truncate">Rujukan A: ${baselineA.label}</div>
    <div class="flex justify-between"><span>ΔCL: ${fmt(dCL, 3)}</span><span>ΔCD: ${fmt(dCD, 4, true)}</span></div>
    <div class="flex justify-between"><span>ΔL/D: ${fmt(dLD, 1)}</span><span>ΔLift: ${fmt(dL, 2)} N</span></div>
  `;
}

function updateAll() {
  const { p, m: mount } = readState();
  const isUAV = activeWorkspace === 'uav';
  const isDyn = activeWorkspace === 'dyn';
  const isAircraft = isUAV || isDyn;
  const uav = readUAVState();
  const dyn = readDynState();

  // Dalam Tab 3, Elevator secara fizikal mengubah sudut Pitch & α efektif sayap!
  const pEval = isUAV ? { ...p, alphaDeg: getEffectiveUavAlpha(p, uav) } : p;
  const res = solveLLT(pEval, customAirfoilData);
  lastState = { p: pEval, mount, m: res };

  syncLabels(p, mount, res);
  renderDiagnostics(res.diagnostics);

  // Papar kesan fizikal Dihedral & Sweep (Sideslip β & Pecahan Vektor Vn/Vt)
  const latBox = $('lateralInfoBox');
  const showBeta = Math.abs(p.sideslipDeg) >= 0.5;
  const showSweep = Math.abs(p.sweepDeg) > 5;
  if (showBeta || showSweep) {
    latBox.classList.remove('hidden');
    let latHtml = '';
    if (showBeta && res.lateral) {
      const l = res.lateral;
      const stCls = l.lateralStatus.includes('STABIL (') ? 'text-emerald-700 font-bold' : (l.lateralStatus === 'TIDAK STABIL' ? 'text-rose-700 font-bold' : 'text-slate-600 font-bold');
      latHtml += `<div class="font-sans font-bold text-amber-900">Kesan Dihedral/Sweep (β=${p.sideslipDeg > 0 ? '+' : ''}${p.sideslipDeg}°):</div>`;
      latHtml += `<div class="flex justify-between"><span>Lift Kiri: <strong>${l.liftLeftN.toFixed(2)} N</strong></span><span>Kanan: <strong>${l.liftRightN.toFixed(2)} N</strong></span></div>`;
      latHtml += `<div class="font-sans">Kestabilan Sisi: <span class="${stCls}">${l.lateralStatus}</span></div>`;
    }
    if (showSweep && res.lateral) {
      latHtml += `<div class="font-sans text-slate-700 ${showBeta ? 'pt-1 border-t border-amber-200/80' : ''}">Vektor Sweep: <strong class="text-teal-700">Vn=${res.lateral.vNormal.toFixed(1)}</strong> | <strong class="text-amber-700">Vt=${Math.abs(res.lateral.vSpanwise).toFixed(1)} m/s</strong></div>`;
    }
    latBox.innerHTML = latHtml;
  } else {
    latBox.classList.add('hidden');
  }
  renderBaselineDelta(res);

  $('heatmapLegend').classList.toggle('hidden', !$('chkHeatmap').checked);

  const badge = $('badgeFlowState');
  if (res.stalledCount >= 3) {
    badge.textContent = 'STALL';
    badge.className = 'rounded-full bg-rose-500/20 px-2 py-0.5 text-[9.5px] font-bold text-rose-300';
  } else {
    badge.textContent = 'LANCAR';
    badge.className = 'rounded-full bg-emerald-500/20 px-2 py-0.5 text-[9.5px] font-bold text-emerald-300';
  }

  $('outLift').textContent = `${res.liftN.toFixed(2)} N (${res.liftGf.toFixed(0)} gf)`;
  $('outDrag').textContent = `${res.dragN.toFixed(2)} N`;
  $('outCLCD').textContent = `${res.CL.toFixed(3)} / ${res.CD.toFixed(4)}`;
  $('outCDsplit').textContent = `${res.CD0.toFixed(4)} / ${res.CDi.toFixed(4)}`;
  $('outLD').textContent = res.LD.toFixed(1);
  $('outEAR').textContent = `${res.oswaldE.toFixed(3)} / ${res.AR.toFixed(2)}`;
  $('outRe').textContent = Math.round(res.reMAC).toLocaleString();

  const flight = computeUAVFlight(pEval, res, uav);

  // Sync label & metrik Tab 3 (Pesawat UAV)
  $('valUavMass').textContent = `${uav.massG} g (${flight.weightN.toFixed(2)} N)`;
  $('valFlaps').textContent = `${uav.flapsDeg}°`;
  $('valAileron').textContent = `${uav.aileronDeg > 0 ? '+' : ''}${uav.aileronDeg}°`;
  $('valElevator').textContent = `${uav.elevatorDeg > 0 ? '+' : ''}${uav.elevatorDeg}°`;
  $('valRudder').textContent = `${uav.rudderDeg > 0 ? '+' : ''}${uav.rudderDeg}°`;
  $('uavSyncV').textContent = `${pEval.airSpeed.toFixed(1)} m/s`;
  $('uavSyncA').textContent = `${flight.alphaEffUav.toFixed(1)}°`;
  $('uavOutVstall').textContent = `${flight.vStall.toFixed(1)} m/s`;
  const mSign = flight.stallMarginPct >= 0 ? '+' : '';
  $('uavOutMargin').textContent = `${mSign}${flight.stallMarginPct.toFixed(0)}%`;
  $('uavOutMargin').className = flight.stallMarginPct >= 20 ? 'text-emerald-600' : (flight.stallMarginPct >= 0 ? 'text-amber-600' : 'text-rose-600');

  $('uavOutLW').textContent = `${flight.liftTotalN.toFixed(2)} / ${flight.weightN.toFixed(2)} N`;
  $('uavOutThrust').textContent = `${flight.dragTotalN.toFixed(2)} N`;
  $('uavOutPower').textContent = `${flight.powerReqW.toFixed(1)} W`;
  $('uavOutLD').textContent = flight.ldTotal.toFixed(1);
  $('uavOutCGCP').textContent = `${Math.round(flight.xCgNorm * 100)}% / ${Math.round(flight.xCpNorm * 100)}% c`;

  const uBadge = $('uavStateBadge');
  uBadge.textContent = flight.flightState;
  const badgeMap = {
    emerald: 'rounded-full bg-emerald-500/20 px-2 py-0.5 text-[9.5px] font-bold text-emerald-300',
    sky: 'rounded-full bg-sky-500/20 px-2 py-0.5 text-[9.5px] font-bold text-sky-300',
    amber: 'rounded-full bg-amber-500/20 px-2 py-0.5 text-[9.5px] font-bold text-amber-300',
    rose: 'rounded-full bg-rose-500/20 px-2 py-0.5 text-[9.5px] font-bold text-rose-300'
  };
  uBadge.className = badgeMap[flight.stateColor] || badgeMap.emerald;

  const uDiag = $('uavDiagBox');
  if (flight.isStalled) {
    uDiag.className = 'rounded-xl border border-rose-200 bg-rose-50 p-2.5 text-[10.5px] leading-snug text-rose-800 font-semibold';
    uDiag.textContent = '⛔ STALL: Kelajuan di bawah V_stall atau α terlalu tinggi! Turunkan α, tambah kelajuan, atau turunkan Flaps.';
  } else if (flight.aileronDegraded) {
    uDiag.className = 'rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-[10.5px] leading-snug text-amber-800 font-semibold';
    uDiag.textContent = '⚠ AMARAN TIP STALL: Aliran di hujung sayap terganggu—kuasa kawalan Aileron (Roll) merosot! Tambah Washout di Tab 1.';
  } else {
    uDiag.className = 'rounded-xl border border-emerald-200 bg-emerald-50 p-2.5 text-[10.5px] leading-snug text-emerald-800 font-semibold';
    uDiag.textContent = '✓ Kawalan Aileron, Elevator & Rudder responsif dalam julat aliran lancar.';
  }

  const showLabels3D = $('chkLabels3D') ? $('chkLabels3D').checked : true;
  const showLiftCurtain = $('chkLiftCurtain') ? $('chkLiftCurtain').checked : false;

  const dynRes = computeFlightDynamics(pEval, res, uav, dyn);

  // Sync UI Modul 4 (Dinamik Penerbangan)
  $('valBank').textContent = `${dyn.bankDeg > 0 ? '+' : ''}${dyn.bankDeg}°`;
  $('valThrottle').textContent = `${dyn.throttlePct}%`;
  $('dynOutG').textContent = `${dynRes.loadFactorN.toFixed(2)} G`;
  $('dynOutVert').textContent = `${dynRes.liftVertN.toFixed(2)} / ${dynRes.weightN.toFixed(2)} N`;
  $('dynOutHoriz').textContent = `${Math.abs(dynRes.liftHorizN).toFixed(2)} N`;
  $('dynOutVstall').textContent = `${dynRes.vStall1G.toFixed(1)} ➔ ${dynRes.vStallBank.toFixed(1)} m/s`;
  $('dynOutRadius').textContent = Number.isFinite(dynRes.turnRadiusM) ? `${dynRes.turnRadiusM.toFixed(0)} m (${dynRes.turnRateDegS.toFixed(1)}°/s)` : '∞ (Lurus)';
  $('dynOutClimb').textContent = `${dynRes.climbRateMs >= 0 ? '+' : ''}${dynRes.climbRateMs.toFixed(1)} m/s (${dynRes.gammaDeg >= 0 ? '+' : ''}${dynRes.gammaDeg.toFixed(1)}°)`;
  if ($('dynOutTail')) {
    const eStr = `${dynRes.elevatorCmdDeg >= 0 ? '+' : ''}${dynRes.elevatorCmdDeg.toFixed(1)}°`;
    const rStr = `${dynRes.rudderCmdDeg >= 0 ? '+' : ''}${dynRes.rudderCmdDeg.toFixed(1)}°`;
    $('dynOutTail').textContent = `${eStr} / ${rStr}`;
  }

  const dBadge = $('dynStateBadge');
  dBadge.textContent = dynRes.statusText;
  const dBadgeMap = {
    emerald: 'rounded-full bg-emerald-500/20 px-2 py-0.5 text-[9.5px] font-bold text-emerald-300',
    sky: 'rounded-full bg-sky-500/20 px-2 py-0.5 text-[9.5px] font-bold text-sky-300',
    cyan: 'rounded-full bg-cyan-500/20 px-2 py-0.5 text-[9.5px] font-bold text-cyan-300',
    amber: 'rounded-full bg-amber-500/20 px-2 py-0.5 text-[9.5px] font-bold text-amber-300',
    rose: 'rounded-full bg-rose-500/20 px-2 py-0.5 text-[9.5px] font-bold text-rose-300'
  };
  dBadge.className = dBadgeMap[dynRes.statusColor] || dBadgeMap.sky;

  const dDiag = $('dynDiagBox');
  if (dynRes.isAccelStall) {
    dDiag.className = 'rounded-xl border border-rose-200 bg-rose-50 p-2 text-[10px] leading-snug text-rose-800 font-semibold';
    dDiag.textContent = `⛔ ACCELERATED STALL: Pada Bank ${Math.abs(dyn.bankDeg)}° (${dynRes.loadFactorN.toFixed(2)}G), V_stall naik ke ${dynRes.vStallBank.toFixed(1)} m/s melebihi kelajuan semasa (${pEval.airSpeed.toFixed(1)} m/s)! Kurangkan sudut Bank atau tambah kelajuan.`;
  } else if (!dyn.holdAlt && dynRes.isTurning && dynRes.climbRateMs < -0.15) {
    dDiag.className = 'rounded-xl border border-amber-200 bg-amber-50 p-2 text-[10px] leading-snug text-amber-800 font-semibold';
    dDiag.textContent = `↘ BANK DIVE: Elevator neutral (0°) menyebabkan L·cosφ (${dynRes.liftVertN.toFixed(2)} N) < W (${dynRes.weightN.toFixed(2)} N). Pesawat menjunam (${dynRes.climbRateMs.toFixed(1)} m/s) dan memecut!`;
  } else if (!dyn.holdAlt && dynRes.isTurning && dynRes.climbRateMs >= -0.15) {
    dDiag.className = 'rounded-xl border border-sky-200 bg-sky-50 p-2 text-[10px] leading-snug text-sky-800 font-semibold';
    dDiag.textContent = `ℹ Tujahan tinggi (${dyn.throttlePct}%) sedang mengimbangi kekurangan L·cosφ (${dynRes.liftVertN.toFixed(2)} N < W). Turunkan Throttle untuk melihat Bank Dive yang jelas.`;
  } else if (dyn.holdAlt) {
    const accNote = dynRes.accelMs2 > 0.35
      ? `Lebihan tujahan (${dynRes.thrustN.toFixed(2)} N > D) sedang memecutkan halaju mendatar.`
      : (dynRes.accelMs2 < -0.35 ? `Seretan melebihi tujahan (D > ${dynRes.thrustN.toFixed(2)} N) — halaju cenderung menyusut.` : 'Tujahan & seretan seimbang pada kelajuan mantap.');
    dDiag.className = 'rounded-xl border border-emerald-200 bg-emerald-50 p-2 text-[10px] leading-snug text-emerald-800 font-semibold';
    dDiag.textContent = `✓ Ketinggian dikunci (0.0°): Elevator (${dynRes.elevatorCmdDeg >= 0 ? '+' : ''}${dynRes.elevatorCmdDeg.toFixed(1)}°) & Rudder (${dynRes.rudderCmdDeg >= 0 ? '+' : ''}${dynRes.rudderCmdDeg.toFixed(1)}°) aktif. ${accNote}`;
  } else {
    dDiag.className = 'rounded-xl border border-emerald-200 bg-emerald-50 p-2 text-[10px] leading-snug text-emerald-800 font-semibold';
    dDiag.textContent = '✓ Belokan terselaras (Coordinated Turn: Rudder mengimbangi Adverse Yaw secara automatik supaya β = 0°).';
  }

  // Di Tab 4 (Dinamik), kira semula taburan CL sayap pada sudut serangan efektif (alphaReqDeg) bagi beban n-G sebenar
  // supaya peta warna 3D (CL contour) berubah secara realistik daripada Biru -> Oren -> Merah (Accelerated Stall)
  const pWingVis = isDyn ? { ...pEval, alphaDeg: dynRes.alphaReqDeg } : pEval;
  const resWingVis = isDyn ? solveLLT(pWingVis, customAirfoilData) : res;
  const showVectors = $('chkVectors') ? $('chkVectors').checked : true;

  rebuildWing3D(pWingVis, resWingVis, customAirfoilData, viewer, {
    showHeatmap: $('chkHeatmap').checked,
    showFlow: $('chkFlow').checked,
    showRibs: $('chkRibs').checked,
    showVectors: !isAircraft && showVectors,
    uavCutout: isAircraft,
    showLabels3D: !isAircraft && activeWorkspace === 'wing' && showLabels3D,
    showLiftCurtain: activeWorkspace === 'wing' && showLiftCurtain
  });

  // Segerakkan putaran YZX (Yaw, Pitch, Roll) sayap, ribs & aliran udara dengan pesawat (Tab 3 & Tab 4)
  viewer.wingGroup.rotation.order = 'YZX';
  viewer.ribsGroup.rotation.order = 'YZX';
  viewer.flowGroup.rotation.order = 'YZX';
  if (isUAV) {
    const rollRad = (-uav.aileronDeg * 0.65 * Math.PI) / 180;
    const yawRad = (-uav.rudderDeg * 0.50 * Math.PI) / 180;
    viewer.wingGroup.rotation.x = rollRad;
    viewer.wingGroup.rotation.y = yawRad;
    viewer.ribsGroup.rotation.x = rollRad;
    viewer.ribsGroup.rotation.y = yawRad;
    viewer.flowGroup.rotation.x = rollRad;
    viewer.flowGroup.rotation.y = yawRad;
  } else if (isDyn) {
    const bankRollRad = (-dyn.bankDeg * Math.PI) / 180;
    const pitchDynRad = -((pEval.alphaDeg + dynRes.gammaDeg) * Math.PI) / 180;
    viewer.wingGroup.rotation.set(bankRollRad, 0, pitchDynRad);
    viewer.ribsGroup.rotation.set(bankRollRad, 0, pitchDynRad);
    viewer.flowGroup.rotation.set(bankRollRad, 0, 0);
  } else {
    viewer.wingGroup.rotation.x = 0;
    viewer.wingGroup.rotation.y = 0;
    viewer.ribsGroup.rotation.x = 0;
    viewer.ribsGroup.rotation.y = 0;
    viewer.flowGroup.rotation.x = 0;
    viewer.flowGroup.rotation.y = 0;
  }

  // Tab 1 bersih tanpa Sting Mount — pemegang hanya muncul di Tab 2 (Terowong & CFD)
  rebuildMount3D(pEval, mount, viewer, {
    visible: activeWorkspace === 'mount' && mount.enableMount
  });

  // Di Tab 4, paparkan model pesawat UAV condong mengikut sudut Bank & Gamma sebenar,
  // dengan tindak balas realistik Aileron (tahan bank ringan), Elevator (tarik naik bila holdAlt) & Rudder (lawan adverse yaw)
  const uavForRender = isDyn ? {
    ...uav,
    aileronDeg: Math.max(-10, Math.min(10, dyn.bankDeg * 0.14)),
    elevatorDeg: dynRes.elevatorCmdDeg,
    rudderDeg: dynRes.rudderCmdDeg,
    flapsDeg: 0
  } : uav;
  const flightForRender = isDyn ? {
    ...flight,
    alphaEffUav: pEval.alphaDeg + dynRes.gammaDeg
  } : flight;

  rebuildUAV3D(pEval, res, uavForRender, flightForRender, viewer, isAircraft, {
    transparentFuse: $('chkTransparent') ? $('chkTransparent').checked : true,
    showLabels3D: isUAV && showLabels3D,
    showForces: isUAV && showVectors,
    overrideRollRad: isDyn ? (-dyn.bankDeg * Math.PI) / 180 : undefined,
    overrideYawRad: isDyn ? 0 : undefined
  });

  rebuildDynamics3D(pEval, dynRes, viewer, isDyn, { showLabels3D, showVectors });

  drawCharts2D(pWingVis, resWingVis, customAirfoilData, $('canvasAirfoil'), $('canvasPolar'), $('canvasSpan'), $('stationBadge'), baselineA);
  if (isDyn) {
    drawDynamicsChart2D(pEval, dynRes, $('canvasSpan'));
  }
}

// Kunci / Padam Rujukan A (Perbandingan A vs B)
$('btnLockBaseline').addEventListener('click', () => {
  if (!lastState) return;
  const { p, m } = lastState;
  baselineA = {
    label: `${m.airfoilName.split(' ')[0]} (α=${p.alphaDeg.toFixed(1)}°, AR=${m.AR.toFixed(1)})`,
    polar: computePolarSweep(p, customAirfoilData),
    stations: m.stations.map((s) => ({ ...s })),
    m: { ...m }
  };
  updateAll();
});

$('btnClearBaseline').addEventListener('click', () => {
  baselineA = null;
  updateAll();
});

// Penukar Workspace (4 Tab: Sayap | CFD | UAV | Dinamik)
function switchWorkspace(ws) {
  activeWorkspace = ws;
  const isWing = ws === 'wing';
  const isMount = ws === 'mount';
  const isUAV = ws === 'uav';
  const isDyn = ws === 'dyn';

  $('wsWing').classList.toggle('hidden', !isWing);
  $('wsMount').classList.toggle('hidden', !isMount);
  $('wsMount').classList.toggle('flex', isMount);
  $('wsUAV').classList.toggle('hidden', !isUAV);
  $('wsUAV').classList.toggle('flex', isUAV);
  $('wsDyn').classList.toggle('hidden', !isDyn);
  $('wsDyn').classList.toggle('flex', isDyn);

  const actCls = 'rounded-lg bg-white py-1.5 text-[10.5px] font-extrabold text-blue-700 shadow-sm';
  const inactCls = 'rounded-lg py-1.5 text-[10.5px] font-bold text-slate-600 hover:text-slate-900';
  $('tabWing').className = isWing ? actCls : inactCls;
  $('tabMount').className = isMount ? actCls : inactCls;
  $('tabUAV').className = isUAV ? actCls : inactCls;
  $('tabDyn').className = isDyn ? actCls : inactCls;

  updateAll();
  if (isUAV || isDyn) viewer.setCameraView('iso', Number($('inpSpan').value) * 1.25);
}
$('tabWing').addEventListener('click', () => switchWorkspace('wing'));
$('tabMount').addEventListener('click', () => switchWorkspace('mount'));
$('tabUAV').addEventListener('click', () => switchWorkspace('uav'));
$('tabDyn').addEventListener('click', () => switchWorkspace('dyn'));

// Butang 4 Senario Manuver Berpandu (Modul 4)
const MANEUVER_CFG = {
  levelTurn: {
    bank: 45, throttle: 75, holdAlt: true, speed: 22,
    note: '↺ Belok Mendatar (45°): Elevator ditarik untuk mengekalkan L·cosφ = W. Perhatikan beban sayap melonjak ke 1.41G dan jejari belokan mengecil.'
  },
  bankDive: {
    bank: 45, throttle: 55, holdAlt: false, speed: 22,
    note: '↘ Bank Dive (45°): Menyendeng tanpa menarik Elevator menyebabkan L·cosφ < W — pesawat menjunam sambil graviti memecutkan halaju.'
  },
  glide: {
    bank: 0, throttle: 0, holdAlt: false, speed: 20,
    note: '〰 Luncuran Tanpa Enjin (0% Throttle): Tiada tujahan — sudut luncuran ditentukan terus oleh kecekapan L/D sayap daripada Tab 1.'
  },
  accelStall: {
    bank: 60, throttle: 65, holdAlt: true, speed: 14,
    note: '⚠ Accelerated Stall (60°, 2.0G): Pada kelajuan sederhana (14 m/s), membelok tajam melonjakkan V_stall sebanyak +41% melepasi kelajuan semasa!'
  }
};
document.querySelectorAll('.maneuver-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const cfg = MANEUVER_CFG[btn.dataset.maneuver];
    if (!cfg) return;
    $('inpBank').value = cfg.bank;
    $('inpThrottle').value = cfg.throttle;
    $('chkHoldAlt').checked = cfg.holdAlt;
    $('inpSpeed').value = cfg.speed;
    $('dynNote').textContent = cfg.note;
    updateAll();
  });
});

// Butang Fasa Penerbangan (Berlepas / Luncuran / Mendarat)
const PHASE_CFG = {
  takeoff: {
    speed: 17, alpha: 9.0, flaps: 14, elev: 8, ail: 0, rud: 0,
    note: '🛫 Berlepas (Takeoff): Flaps separa (14°) + α tinggi (9°) menjana daya angkat melebihi berat (L > W) untuk mendaki.'
  },
  cruise: {
    speed: 24, alpha: 4.5, flaps: 0, elev: 0, ail: 0, rud: 0,
    note: '✈ Luncuran (Cruise): Beroperasi dekat puncak L/D tanpa flaps—seretan minimum dan paling jimat kuasa bateri.'
  },
  landing: {
    speed: 13, alpha: 7.5, flaps: 28, elev: 6, ail: 0, rud: 0,
    note: '🛬 Mendarat (Landing): Flaps penuh (28°) menurunkan V_stall supaya UAV boleh mendarat perlahan sambil seretan membantu membrek.'
  }
};
document.querySelectorAll('.phase-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const cfg = PHASE_CFG[btn.dataset.phase];
    if (!cfg) return;
    $('inpSpeed').value = cfg.speed;
    $('inpAlpha').value = cfg.alpha;
    $('inpFlaps').value = cfg.flaps;
    $('inpElevator').value = cfg.elev;
    $('inpAileron').value = cfg.ail;
    $('inpRudder').value = cfg.rud;
    $('phaseNote').textContent = cfg.note;
    updateAll();
  });
});

$('btnResetCtrl').addEventListener('click', () => {
  $('inpFlaps').value = 0;
  $('inpAileron').value = 0;
  $('inpElevator').value = 0;
  $('inpRudder').value = 0;
  updateAll();
});

// Pratetap
function applyPreset(key) {
  const pr = PRESETS[key];
  if (!pr) return;
  customAirfoilData = null;
  $('inpFile').value = '';
  $('customFileBadge').classList.add('hidden');

  $('presetTitle').textContent = pr.title;
  $('presetCat').textContent = pr.category;
  $('presetNote').textContent = pr.note;

  document.querySelectorAll('.preset-btn').forEach((btn) => {
    const active = btn.dataset.preset === key;
    btn.className = active
      ? 'preset-btn rounded-lg border border-blue-500 bg-blue-600 px-2 py-1.5 text-[11px] font-bold text-white shadow-sm'
      : 'preset-btn rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-bold text-slate-700 hover:border-blue-400 hover:bg-blue-50';
  });

  const v = pr.values;
  $('selAirfoil').value = v.airfoilType;
  $('inpSpan').value = v.spanMm;
  $('inpChord').value = v.rootChordMm;
  $('inpTaper').value = v.taperRatio;
  $('inpWashout').value = v.washoutDeg;
  $('inpSweep').value = v.sweepDeg;
  $('inpDihedral').value = v.dihedralDeg;
  $('inpTE').value = v.teMinMm;
  $('inpSpeed').value = v.airSpeed;
  $('inpAlpha').value = v.alphaDeg;
  $('inpAlt').value = v.altitudeM;
  $('inpBeta').value = 0;

  const mt = pr.mount;
  $('chkEnableMount').checked = mt.enableMount;
  $('selMountType').value = mt.mountType;
  $('inpStingD').value = mt.stingDiamMm;
  $('inpStingL').value = mt.stingLenMm;
  $('inpBaseT').value = mt.baseThickMm;
  $('chkCfdDomain').checked = mt.showCfdDomain;

  updateAll();
  viewer.setCameraView('iso', v.spanMm);
}

document.querySelectorAll('.preset-btn').forEach((btn) => btn.addEventListener('click', () => applyPreset(btn.dataset.preset)));
document.querySelectorAll('.view-btn').forEach((btn) => btn.addEventListener('click', () => viewer.setCameraView(btn.dataset.view, Number($('inpSpan').value))));
$('chkSectionCut').addEventListener('change', (e) => viewer.setSectionCut(e.target.checked));

// Muat Naik Fail .dat (Selig)
$('inpFile').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    const parsed = parseSeligDat(ev.target.result, file.name);
    if (!parsed) {
      alert('Fail .dat tidak sah. Sila pastikan ia berformat Selig (koordinat X Y berterusan).');
      return;
    }
    customAirfoilData = parsed;
    $('customFileBadge').textContent = `✓ Aktif: ${parsed.name} (${parsed.points.length} titik)`;
    $('customFileBadge').classList.remove('hidden');
    updateAll();
  };
  reader.readAsText(file);
});

$('selAirfoil').addEventListener('change', () => {
  customAirfoilData = null;
  $('inpFile').value = '';
  $('customFileBadge').classList.add('hidden');
  updateAll();
});

// Eksport Fail & Web Worker STEP
function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

let cadWorker = null;
function setStepBusy(busy, msg = '') {
  ['btnStepWing', 'btnStepMount', 'btnStepCFD'].forEach((id) => ($(id).disabled = busy));
  $('cadStatus').textContent = msg;
  $('cadStatus').classList.toggle('hidden', !msg);
}

function requestSTEP(mode, prefix) {
  if (!cadWorker) {
    cadWorker = new Worker(new URL('./cad.worker.js', import.meta.url), { type: 'module' });
  }
  const { p, m: mount } = readState();
  setStepBusy(true, 'Memulakan enjin OpenCascade...');
  cadWorker.onmessage = (e) => {
    const { type, message, buffer } = e.data;
    if (type === 'progress') setStepBusy(true, message);
    else if (type === 'done') {
      downloadBlob(new Blob([buffer], { type: 'application/step' }), `${prefix}_${p.airfoilType}.step`);
      setStepBusy(false);
    } else if (type === 'error') {
      alert('Ralat menjana STEP: ' + message);
      setStepBusy(false);
    }
  };
  cadWorker.postMessage({ mode, params: p, mountParams: mount, customData: customAirfoilData });
}

$('btnStepWing').addEventListener('click', () => requestSTEP('wing', 'Sayap'));
$('btnStepMount').addEventListener('click', () => requestSTEP('wing_mount', 'Sayap_Mount'));
$('btnStepCFD').addEventListener('click', () => requestSTEP('cfd_assembly', 'CFD_MultiBody_Sayap'));

$('btnStlWing').addEventListener('click', () => {
  viewer.wingGroup.updateMatrixWorld(true);
  const bin = new STLExporter().parse(viewer.wingGroup, { binary: true });
  downloadBlob(new Blob([bin], { type: 'model/stl' }), `Sayap_${$('selAirfoil').value}.stl`);
});
$('btnStlAll').addEventListener('click', () => {
  const grp = new THREE.Group();
  grp.add(viewer.wingGroup.clone(), viewer.mountGroup.clone());
  grp.updateMatrixWorld(true);
  const bin = new STLExporter().parse(grp, { binary: true });
  downloadBlob(new Blob([bin], { type: 'model/stl' }), `Sayap_Mount_${$('selAirfoil').value}.stl`);
});

// Eksport Data Polar (.CSV) untuk Excel / MATLAB
$('btnExportCSV').addEventListener('click', () => {
  if (!lastState) return;
  const { p, m } = lastState;
  const polar = computePolarSweep(p, customAirfoilData);
  const header = 'Alpha_deg,CL,CD,CD0,CDi,L_over_D,Lift_N,Drag_N,Status\n';
  const rows = polar.map((pt) =>
    `${pt.alpha},${pt.CL.toFixed(4)},${pt.CD.toFixed(5)},${pt.CD0.toFixed(5)},${pt.CDi.toFixed(5)},${pt.LD.toFixed(2)},${pt.liftN.toFixed(3)},${pt.dragN.toFixed(3)},${pt.stalled ? 'STALL' : 'LANCAR'}`
  ).join('\n');
  downloadBlob(new Blob([header + rows], { type: 'text/csv;charset=utf-8' }), `Polar_LLT_${p.airfoilType}_AR${m.AR.toFixed(1)}.csv`);
});

$('btnReportHTML').addEventListener('click', () => {
  if (lastState) downloadHTMLReport(lastState.p, lastState.mount, lastState.m, customAirfoilData);
});

$('btnParamModal').addEventListener('click', () => {
  if (!lastState) return;
  $('paramContent').textContent = buildReportText(lastState.p, lastState.mount, lastState.m);
  $('paramModal').classList.remove('hidden');
  $('paramModal').classList.add('flex');
});
$('btnCloseModal').addEventListener('click', () => {
  $('paramModal').classList.add('hidden');
  $('paramModal').classList.remove('flex');
});
$('btnCopyParam').addEventListener('click', () => {
  navigator.clipboard.writeText($('paramContent').textContent);
  $('btnCopyParam').textContent = 'Disalin!';
  setTimeout(() => ($('btnCopyParam').textContent = 'Salin Teks'), 1500);
});
$('btnDownloadParam').addEventListener('click', () => {
  downloadBlob(new Blob([$('paramContent').textContent], { type: 'text/plain;charset=utf-8' }), `Rekod_Sayap_${$('selAirfoil').value}.txt`);
});

let debounceTimer;
function scheduleUpdate() {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(updateAll, 25);
}
document.querySelectorAll('input, select').forEach((el) => {
  if (el.id !== 'chkSectionCut' && el.id !== 'inpFile' && el.id !== 'selAirfoil') {
    el.addEventListener('input', scheduleUpdate);
    el.addEventListener('change', scheduleUpdate);
  }
});

// Gelung Animasi (termasuk putaran fizik Pusaran Hujung mengikut kelajuan aliran & kekuatan pusaran)
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const vortices = viewer.flowGroup.userData.vortices;
  if (lastState) {
    const vAir = lastState.p.airSpeed;
    if (vortices && vortices.length > 0) {
      const speedFactor = (vAir / 22.0) * 3.2;
      vortices.forEach((v) => {
        v.rotation.x += v.userData.spinDir * (1.2 + v.userData.vortexStrength) * speedFactor * dt;
      });
    }
    // Animasi partikel aliran bergerak di sepanjang garisan arus (Tab 1 & Tab 3)
    const beads = viewer.flowGroup.userData.flowBeads;
    if (beads && beads.length > 0) {
      const baseRate = (vAir / 22.0) * 0.42;
      beads.forEach((b) => {
        b.t = (b.t + baseRate * (b.stalled ? 0.65 : 1.0) * dt) % 1.0;
        b.mesh.position.copy(b.curve.getPointAt(b.t));
      });
    }
    // Animasi putaran propeller hidung & garisan angin dinamik (Tab 3 UAV)
    if (viewer.uavGroup.userData.propPivot) {
      viewer.uavGroup.userData.propPivot.rotation.x += (12 + vAir * 0.8) * dt;
    }
    const streaks = viewer.uavGroup.userData.windStreaks;
    if (streaks && streaks.length > 0) {
      const moveX = vAir * 11 * dt;
      streaks.forEach((line) => {
        line.position.x += moveX;
        if (line.position.x > 260) line.position.x = -220;
      });
    }
  }
  viewer.controls.update();
  viewer.renderer.render(viewer.scene, viewer.camera);
}

applyPreset('wt0012');
animate();
