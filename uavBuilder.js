// Modul 3: Integrasi Pesawat Fixed-Wing UAV (Skala RC 150g–500g)
// Auto-Sync dengan Sayap Tab 1 + Fiuslaj, Ekor, Permukaan Kawalan (Aileron, Flaps, Elevator, Rudder)
// & Enjin Imbangan 4 Daya (Lift, Weight, Thrust, Drag) + V_stall
import * as THREE from 'three';
import { getLocalChordMm, getLocalSweepMm, getLocalDihedralMm } from './wingMath.js';

const G_ACCEL = 9.80665;

function disposeGroup(group) {
  while (group.children.length > 0) {
    const obj = group.children.pop();
    if (obj.children && obj.children.length > 0) disposeGroup(obj);
    if (obj.geometry) obj.geometry.dispose();
    if (obj.material) {
      if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
      else obj.material.dispose();
    }
  }
}

// Kira prestasi penerbangan UAV berdasarkan keputusan LLT Tab 1 + Flaps + Berat UAV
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

  // Anggaran CL_max efektif sayap 3D (~0.88 * clMax2D + deltaCLmax)
  const clMaxBase = m.stations && m.stations.length > 0 ? m.stations[0].clMaxLocal : 1.35;
  const clMaxEff = Math.max(0.8, 0.88 * clMaxBase + deltaCLmax);

  // Kelajuan Stall: V_stall = sqrt(2 * W / (rho * S * CL_max))
  const vStall = Math.sqrt((2 * weightN) / Math.max(1e-5, m.rho * m.areaM2 * clMaxEff));
  const stallMarginPct = ((p.airSpeed - vStall) / Math.max(0.1, vStall)) * 100;

  // Status Penerbangan & Keselamatan Kawalan
  const isStalled = m.stalledCount >= 4 || p.airSpeed < vStall * 0.98;
  let flightState = 'CRUISE';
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
  } else {
    flightState = 'MENDATAR (CRUISE)';
    stateColor = 'emerald';
  }

  // Semakan kuasa kawalan Aileron (pautan langsung ke Tip Stall)
  const aileronDegraded = m.tipStallRisk || m.stalledCount >= 5;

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
    aileronDegraded
  };
}

// Bina Model 3D Pesawat UAV (Fiuslaj + Ekor + Permukaan Kawalan Boleh Gerak + 4 Daya)
export function rebuildUAV3D(p, m, uav, flight, viewer, visible) {
  const { uavGroup } = viewer;
  disposeGroup(uavGroup);

  if (!visible) return;

  // Kumpulan badan pesawat (berputar mengikut Pitch/Roll/Yaw)
  const airframe = new THREE.Group();
  const alphaRad = (p.alphaDeg * Math.PI) / 180;
  // Putaran visual lembut untuk Pitch (alpha + elevator), Roll (aileron), Yaw (rudder)
  const rollRad = ((uav.aileronDeg || 0) * 0.55 * Math.PI) / 180;
  const yawRad = (-(uav.rudderDeg || 0) * 0.45 * Math.PI) / 180;
  airframe.rotation.set(rollRad, yawRad, -alphaRad);
  uavGroup.add(airframe);

  // Skala automatik fiuslaj & ekor mengikut saiz sayap Tab 1
  const fuseLen = Math.max(180, p.spanMm * 0.78);
  const fuseR = Math.max(9, p.rootChordMm * 0.14);
  const noseX = -p.rootChordMm * 0.95;
  const tailX = noseX + fuseLen;

  const fuseMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.4, metalness: 0.15 });
  const tailMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.45, metalness: 0.1 });
  const ctrlAilMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.35 }); // Oren: Aileron
  const ctrlFlapMat = new THREE.MeshStandardMaterial({ color: '#10b981', roughness: 0.35 }); // Hijau: Flaps
  const ctrlElevMat = new THREE.MeshStandardMaterial({ color: '#ec4899', roughness: 0.35 }); // Merah jambu: Elevator
  const ctrlRudMat = new THREE.MeshStandardMaterial({ color: '#8b5cf6', roughness: 0.35 });  // Ungu: Rudder

  // 1. Fiuslaj (Hidung tirus + Badan utama + Ekor tirus)
  const noseGeo = new THREE.ConeGeometry(fuseR, fuseR * 2.4, 24);
  noseGeo.rotateZ(Math.PI / 2);
  noseGeo.translate(noseX - fuseR * 1.2, -fuseR * 0.25, 0);
  airframe.add(new THREE.Mesh(noseGeo, fuseMat));

  const bodyLen = fuseLen * 0.45;
  const bodyGeo = new THREE.CylinderGeometry(fuseR, fuseR * 0.95, bodyLen, 24);
  bodyGeo.rotateZ(-Math.PI / 2);
  bodyGeo.translate(noseX + bodyLen / 2, -fuseR * 0.25, 0);
  airframe.add(new THREE.Mesh(bodyGeo, fuseMat));

  const boomLen = fuseLen * 0.55;
  const boomGeo = new THREE.CylinderGeometry(fuseR * 0.95, fuseR * 0.32, boomLen, 20);
  boomGeo.rotateZ(-Math.PI / 2);
  boomGeo.translate(noseX + bodyLen + boomLen / 2, -fuseR * 0.22, 0);
  airframe.add(new THREE.Mesh(boomGeo, fuseMat));

  // Kanopi kokpit UAV (visual arah hadapan)
  const canopyGeo = new THREE.SphereGeometry(fuseR * 0.72, 16, 12);
  canopyGeo.scale(1.9, 0.75, 0.85);
  canopyGeo.translate(noseX + fuseR * 1.4, fuseR * 0.32, 0);
  airframe.add(new THREE.Mesh(canopyGeo, new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.2, metalness: 0.4 })));

  // 2. Penstabil Mendatar (Horizontal Stabilizer) + Elevator Boleh Gerak
  const hTailSpan = p.spanMm * 0.36;
  const hTailChord = p.rootChordMm * 0.42;
  const hTailGeo = new THREE.BoxGeometry(hTailChord * 0.68, 2.6, hTailSpan);
  hTailGeo.translate(tailX - hTailChord * 0.34, 0, 0);
  airframe.add(new THREE.Mesh(hTailGeo, tailMat));

  const elevPivot = new THREE.Group();
  elevPivot.position.set(tailX, 0, 0);
  // Elevator positif (tarik kayu kawalan) -> ekor naik ke atas -> hidung dongak (Pitch Up)
  elevPivot.rotation.z = ((uav.elevatorDeg || 0) * Math.PI) / 180;
  const elevGeo = new THREE.BoxGeometry(hTailChord * 0.36, 2.2, hTailSpan * 0.94);
  elevGeo.translate(hTailChord * 0.18, 0, 0);
  elevPivot.add(new THREE.Mesh(elevGeo, ctrlElevMat));
  airframe.add(elevPivot);

  // 3. Penstabil Menegak (Vertical Stabilizer) + Rudder Boleh Gerak
  const vTailH = p.spanMm * 0.16;
  const vTailChord = p.rootChordMm * 0.44;
  const vTailGeo = new THREE.BoxGeometry(vTailChord * 0.65, vTailH, 2.6);
  vTailGeo.translate(tailX - vTailChord * 0.32, vTailH / 2, 0);
  airframe.add(new THREE.Mesh(vTailGeo, tailMat));

  const rudPivot = new THREE.Group();
  rudPivot.position.set(tailX, vTailH / 2, 0);
  rudPivot.rotation.y = ((uav.rudderDeg || 0) * Math.PI) / 180;
  const rudGeo = new THREE.BoxGeometry(vTailChord * 0.38, vTailH * 0.92, 2.2);
  rudGeo.translate(vTailChord * 0.19, 0, 0);
  rudPivot.add(new THREE.Mesh(rudGeo, ctrlRudMat));
  airframe.add(rudPivot);

  // 4. Aileron (Hujung Sayap: u = 0.62..0.94) & Flaps (Pangkal Sayap: u = 0.14..0.52)
  const halfSpan = p.spanMm / 2;
  [-1, 1].forEach((side) => {
    // Aileron (gerak berlawanan kiri & kanan untuk Roll)
    const uAil = 0.78;
    const cAil = getLocalChordMm(uAil, p);
    const swAil = getLocalSweepMm(uAil, p);
    const dihAil = getLocalDihedralMm(uAil, p);
    const ailLen = halfSpan * 0.30;

    const ailPivot = new THREE.Group();
    ailPivot.position.set(swAil + cAil * 0.72, dihAil, side * uAil * halfSpan);
    // Kiri (+Z) dan Kanan (-Z) berlawanan arah
    ailPivot.rotation.z = (side * (uav.aileronDeg || 0) * Math.PI) / 180;
    const ailGeo = new THREE.BoxGeometry(cAil * 0.24, 2.4, ailLen);
    ailGeo.translate(cAil * 0.12, 0, 0);
    ailPivot.add(new THREE.Mesh(ailGeo, ctrlAilMat));
    airframe.add(ailPivot);

    // Flaps (turun serentak ke bawah pada kedua-dua belah sayap)
    const uFlap = 0.34;
    const cFlap = getLocalChordMm(uFlap, p);
    const swFlap = getLocalSweepMm(uFlap, p);
    const dihFlap = getLocalDihedralMm(uFlap, p);
    const flapLen = halfSpan * 0.34;

    const flapPivot = new THREE.Group();
    flapPivot.position.set(swFlap + cFlap * 0.72, dihFlap, side * uFlap * halfSpan);
    // Flaps sentiasa menunduk ke bawah (-Y)
    flapPivot.rotation.z = (-(uav.flapsDeg || 0) * Math.PI) / 180;
    const flapGeo = new THREE.BoxGeometry(cFlap * 0.26, 2.6, flapLen);
    flapGeo.translate(cFlap * 0.13, 0, 0);
    flapPivot.add(new THREE.Mesh(flapGeo, ctrlFlapMat));
    airframe.add(flapPivot);
  });

  // 5. Vektor 4 Daya Penerbangan (Lift, Weight, Thrust, Drag) dalam koordinat dunia
  const scaleForce = 22; // mm per Newton
  const liftLen = Math.max(18, Math.min(130, Math.abs(flight.liftTotalN) * scaleForce));
  const weightLen = Math.max(18, Math.min(130, flight.weightN * scaleForce));
  const dragLen = Math.max(16, Math.min(110, flight.dragTotalN * scaleForce * 2.5));

  // Lift (+Y, Hijau)
  uavGroup.add(new THREE.ArrowHelper(new THREE.Vector3(0, flight.liftTotalN >= 0 ? 1 : -1, 0), new THREE.Vector3(0, 6, 0), liftLen, 0x10b981, 12, 7));
  // Weight (-Y, Kelabu Gelap)
  uavGroup.add(new THREE.ArrowHelper(new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, -6, 0), weightLen, 0x334155, 12, 7));
  // Drag (+X, Merah)
  uavGroup.add(new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(p.rootChordMm * 0.5, 0, 0), dragLen, 0xef4444, 10, 6));
  // Thrust Required (-X, Biru Cerah — ke hadapan)
  uavGroup.add(new THREE.ArrowHelper(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(noseX - fuseR * 2.4, -fuseR * 0.25, 0), dragLen, 0x0284c7, 10, 6));
}
