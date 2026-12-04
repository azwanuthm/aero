// Pembina Geometri 3D Workspace 2: Penyesuai Terowong Angin (Sting / Base Plate) + Domain CFD
import * as THREE from 'three';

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

export function rebuildMount3D(p, mount, viewer, opts) {
  const { mountGroup, cfdDomainGroup } = viewer;
  disposeGroup(mountGroup);
  disposeGroup(cfdDomainGroup);

  const alphaRad = (p.alphaDeg * Math.PI) / 180;
  mountGroup.rotation.z = -alphaRad;

  if (opts.visible) {
    const mat = new THREE.MeshStandardMaterial({
      color: '#64748b',
      roughness: 0.42,
      metalness: 0.25
    });

    if (mount.mountType === 'sting') {
      // Batang silinder (Sting Mount) keluar dari pangkal tengah ke bawah (-Y) untuk neraca terowong angin
      const r = mount.stingDiamMm / 2;
      const len = mount.stingLenMm;
      const cyl = new THREE.CylinderGeometry(r, r, len, 32);
      cyl.translate(0, -len / 2, 0);
      mountGroup.add(new THREE.Mesh(cyl, mat));

      // Bebibir kecil di hujung bawah
      const flange = new THREE.CylinderGeometry(r * 2.2, r * 2.2, 4, 32);
      flange.translate(0, -len, 0);
      mountGroup.add(new THREE.Mesh(flange, mat));
    } else {
      // Tapak Mendatar (Base Plate) di bawah sayap tengah
      const plateW = p.rootChordMm * 1.15;
      const plateD = Math.min(p.spanMm * 0.45, 70);
      const plateH = mount.baseThickMm;
      const box = new THREE.BoxGeometry(plateW, plateH, plateD);
      box.translate(p.rootChordMm * 0.25, -p.rootChordMm * 0.08 - plateH / 2, 0);
      mountGroup.add(new THREE.Mesh(box, mat));
    }
  }

  // Domain Aliran Luar CFD (Kotak Lutsinar Biru untuk rujukan SWFS/ANSYS)
  if (mount.showCfdDomain) {
    const domX = p.rootChordMm * 4.5;
    const domY = p.rootChordMm * 3.0;
    const domZ = p.spanMm * 1.5;
    const boxGeo = new THREE.BoxGeometry(domX, domY, domZ);
    boxGeo.translate(p.rootChordMm * 0.6, 0, 0);

    const domMat = new THREE.MeshPhysicalMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.14,
      roughness: 0.15,
      depthWrite: false
    });
    cfdDomainGroup.add(new THREE.Mesh(boxGeo, domMat));
    cfdDomainGroup.add(
      new THREE.LineSegments(
        new THREE.EdgesGeometry(boxGeo),
        new THREE.LineBasicMaterial({ color: '#0284c7', transparent: true, opacity: 0.5 })
      )
    );
  }
}
