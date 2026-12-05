// Pemandangan 3D Studio CAD Cerah Minimalis (#F8FAFC) dengan Keratan Rentas (Clipping Plane)
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

export function createViewer(container) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#f8fafc');

  const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.5, 4000);
  camera.position.set(220, 170, 260);

  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.localClippingEnabled = true;
  container.appendChild(renderer.domElement);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;

  // Pencahayaan Studio Lembut
  const hemi = new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 0.95);
  scene.add(hemi);

  const dir1 = new THREE.DirectionalLight(0xffffff, 0.85);
  dir1.position.set(200, 300, 200);
  scene.add(dir1);

  const dir2 = new THREE.DirectionalLight(0xe0f2fe, 0.45);
  dir2.position.set(-220, -120, -180);
  scene.add(dir2);

  // Grid Perspektif Halus
  const grid = new THREE.GridHelper(600, 30, 0x94a3b8, 0xe2e8f0);
  grid.position.y = -45;
  scene.add(grid);

  // Kumpulan Objek 3D
  const wingGroup = new THREE.Group();
  const ribsGroup = new THREE.Group();
  const vectorsGroup = new THREE.Group();
  const mountGroup = new THREE.Group();
  const cfdDomainGroup = new THREE.Group();
  const flowGroup = new THREE.Group();
  const uavGroup = new THREE.Group();
  const dynGroup = new THREE.Group();

  scene.add(wingGroup, ribsGroup, vectorsGroup, mountGroup, cfdDomainGroup, flowGroup, uavGroup, dynGroup);

  // Satah Keratan Rentas (memotong pada paksi Z = 0, iaitu tengah rentang)
  const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);

  function setSectionCut(enabled) {
    renderer.clippingPlanes = enabled ? [clipPlane] : [];
  }

  function setCameraView(view, spanMm = 240) {
    const dist = Math.max(180, spanMm * 1.15);
    controls.target.set(0, 0, 0);
    if (view === 'iso') camera.position.set(dist * 0.72, dist * 0.55, dist * 0.85);
    else if (view === 'front') camera.position.set(-dist * 1.1, 15, 0);
    else if (view === 'side') camera.position.set(0, 10, dist * 1.15);
    else if (view === 'top') camera.position.set(0, dist * 1.25, 0.01);
    else if (view === 'rear') camera.position.set(dist * 0.95, dist * 0.45, dist * 0.55);
    controls.update();
  }

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  return {
    scene, camera, renderer, controls,
    wingGroup, ribsGroup, vectorsGroup, mountGroup, cfdDomainGroup, flowGroup, uavGroup, dynGroup,
    setSectionCut, setCameraView
  };
}
