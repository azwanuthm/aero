// Pembina Geometri 3D Sayap Statik (Lofted Mesh Parametrik + Ribs + Vektor Aliran/Daya)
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
    if (obj.geometry) obj.geometry.dispose();
    if (obj.material) {
      if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
      else obj.material.dispose();
    }
  }
}

// Bina satu separuh sayap (side = +1 untuk +Z, -1 untuk -Z) sebagai BufferGeometry tertutup (watertight)
function buildHalfWingGeometry(p, customData, side = 1) {
  const halfSpan = p.spanMm / 2;
  const nSpan = 28;
  const baseProfile = generateAirfoil2D(1.0, p.airfoilType, p.teMinMm / p.rootChordMm, customData, 32);
  const nProf = baseProfile.length;

  const positions = [];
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

    for (let k = 0; k < nProf; k++) {
      const lx = baseProfile[k].x * chord;
      const ly = baseProfile[k].y * chord;
      // Putar mengikut washout (twist positif menundukkan muncung)
      const rx = lx * cosT + ly * sinT + sweepX;
      const ry = -lx * sinT + ly * cosT + dihedralY;
      positions.push(rx, ry, z);
    }
  }

  // Sambungkan segmen permukaan sisi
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
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function rebuildWing3D(p, m, customData, viewer, opts) {
  const { wingGroup, ribsGroup, vectorsGroup } = viewer;
  disposeGroup(wingGroup);
  disposeGroup(ribsGroup);
  disposeGroup(vectorsGroup);

  const wingMat = new THREE.MeshStandardMaterial({
    color: '#2563eb',
    roughness: 0.36,
    metalness: 0.12,
    side: THREE.DoubleSide
  });

  // Bina Sayap Penuh (Kanan +Z dan Kiri -Z)
  const rightGeo = buildHalfWingGeometry(p, customData, 1);
  const leftGeo = buildHalfWingGeometry(p, customData, -1);
  wingGroup.add(new THREE.Mesh(rightGeo, wingMat));
  wingGroup.add(new THREE.Mesh(leftGeo, wingMat));

  // Putar keseluruhan sayap mengikut sudut serangan (alpha) untuk visualisasi terowong angin
  const alphaRad = (p.alphaDeg * Math.PI) / 180;
  wingGroup.rotation.z = -alphaRad;
  ribsGroup.rotation.z = -alphaRad;

  // Keratan Bilah (Ribs) untuk membantu intuisi bentuk aerofoil
  if (opts.showRibs) {
    const ribMat = new THREE.LineBasicMaterial({ color: '#0f172a', transparent: true, opacity: 0.55 });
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

  // Vektor Aliran Udara (+X), Daya Angkat (+Y), & Daya Seretan (+X)
  if (opts.showVectors) {
    const refLen = Math.max(40, p.rootChordMm * 0.9);
    // Anak panah arah angin (V_inf) datang dari -X ke +X
    const windOrigin = new THREE.Vector3(-p.rootChordMm * 1.15, 0, 0);
    vectorsGroup.add(new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), windOrigin, refLen * 0.75, 0x0284c7, 12, 7));

    // Vektor Daya Angkat (Hijau, ke atas +Y)
    const liftLen = Math.max(25, Math.min(120, Math.abs(m.CL) * 55));
    const liftDir = new THREE.Vector3(0, m.CL >= 0 ? 1 : -1, 0);
    vectorsGroup.add(new THREE.ArrowHelper(liftDir, new THREE.Vector3(0, 0, 0), liftLen, 0x10b981, 14, 8));

    // Vektor Daya Seretan (Merah, ke belakang +X)
    const dragLen = Math.max(18, Math.min(90, m.CD * 280));
    vectorsGroup.add(new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 0), dragLen, 0xef4444, 10, 6));
  }
}
