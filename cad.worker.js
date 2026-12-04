// Web Worker Enjin CAD (.STEP NURBS Multi-Body) berasaskan OpenCascade / Replicad
// Mengeksport Sayap Penuh, Penyesuai Terowong Angin, dan Domain CFD sebagai Solid Bodies berasingan (mm)
import opencascade from 'replicad-opencascadejs/src/replicad_single.js';
import opencascadeWasm from 'replicad-opencascadejs/src/replicad_single.wasm?url';
import {
  setOC,
  makeCylinder,
  makeBaseBox,
  cast,
  makeLine,
  assembleWire,
  makeCompound
} from 'replicad';
import {
  enforceConstraints,
  generateAirfoil2D,
  getLocalChordMm,
  getLocalTwistDeg,
  getLocalSweepMm,
  getLocalDihedralMm
} from './wingMath.js';

let ocReady = null;

async function initCAD() {
  if (!ocReady) {
    ocReady = opencascade({
      locateFile: () => opencascadeWasm
    }).then((oc) => {
      setOC(oc);
      return oc;
    });
  }
  return ocReady;
}

function makeWingSectionWire(u, side, p, customData) {
  const halfSpan = p.spanMm / 2;
  const z = side * u * halfSpan;
  const chord = getLocalChordMm(u, p);
  const twistRad = (getLocalTwistDeg(u, p) * Math.PI) / 180;
  const sweepX = getLocalSweepMm(u, p);
  const dihedralY = getLocalDihedralMm(u, p);
  const cosT = Math.cos(twistRad);
  const sinT = Math.sin(twistRad);

  const loop2D = generateAirfoil2D(chord, p.airfoilType, p.teMinMm, customData, 24);
  const pts = loop2D.map(({ x, y }) => {
    const rx = x * cosT + y * sinT + sweepX;
    const ry = -x * sinT + y * cosT + dihedralY;
    return [rx, ry, z];
  });

  const edges = [];
  for (let i = 0; i < pts.length; i++) {
    const p1 = pts[i];
    const p2 = pts[(i + 1) % pts.length];
    if (Math.hypot(p2[0] - p1[0], p2[1] - p1[1], p2[2] - p1[2]) > 1e-4) {
      edges.push(makeLine(p1, p2));
    }
  }
  return assembleWire(edges).wrapped;
}

function buildHalfWingSolid(oc, side, p, customData) {
  const thru = new oc.BRepOffsetAPI_ThruSections(true, false, 1e-3);
  const stations = [0.0, 0.25, 0.5, 0.75, 1.0];
  for (const u of stations) {
    thru.AddWire(makeWingSectionWire(u, side, p, customData));
  }
  thru.Build(new oc.Message_ProgressRange_1());
  const solid = cast(thru.Shape());
  thru.delete();
  return solid;
}

function buildMountSolid(p, mount) {
  if (mount.mountType === 'sting') {
    const r = mount.stingDiamMm / 2;
    const cyl = makeCylinder(r, mount.stingLenMm, [0, 0, 0], [0, -1, 0]);
    const flange = makeCylinder(r * 2.2, 4, [0, -mount.stingLenMm, 0], [0, -1, 0]);
    return cyl.fuse(flange);
  } else {
    const w = p.rootChordMm * 1.15;
    const d = Math.min(p.spanMm * 0.45, 70);
    const h = mount.baseThickMm;
    return makeBaseBox(w, d, h).rotate(-90, [0, 0, 0], [1, 0, 0]).translate(p.rootChordMm * 0.25, -p.rootChordMm * 0.08 - h, 0);
  }
}

self.onmessage = async (e) => {
  const { mode, params: rawP, mountParams: rawM, customData } = e.data;
  const { p, m: mount } = enforceConstraints(rawP, rawM);

  try {
    self.postMessage({ type: 'progress', message: 'Memuatkan enjin OpenCascade (WASM)...' });
    const oc = await initCAD();

    self.postMessage({ type: 'progress', message: 'Menjana permukaan NURBS Sayap Penuh...' });
    const rightWing = buildHalfWingSolid(oc, 1, p, customData);
    const leftWing = buildHalfWingSolid(oc, -1, p, customData);

    const bodies = [rightWing, leftWing];

    if (mode === 'wing_mount' || (mode === 'cfd_assembly' && mount.enableMount)) {
      self.postMessage({ type: 'progress', message: 'Membina pepejal Penyesuai Terowong Angin...' });
      bodies.push(buildMountSolid(p, mount));
    }

    if (mode === 'cfd_assembly') {
      self.postMessage({ type: 'progress', message: 'Membina Domain Aliran Luar CFD...' });
      const domX = p.rootChordMm * 4.5;
      const domY = p.rootChordMm * 3.0;
      const domZ = p.spanMm * 1.5;
      const dom = makeBaseBox(domX, domZ, domY)
        .rotate(-90, [0, 0, 0], [1, 0, 0])
        .translate(p.rootChordMm * 0.6, -domY / 2, 0);
      bodies.push(dom);
    }

    const finalShape = makeCompound(bodies);
    self.postMessage({ type: 'progress', message: 'Mengeksport fail .STEP (mm)...' });
    const blob = finalShape.blobSTEP();
    const buffer = await blob.arrayBuffer();
    self.postMessage({ type: 'done', buffer }, [buffer]);
  } catch (err) {
    self.postMessage({ type: 'error', message: err?.message || String(err) });
  }
};
