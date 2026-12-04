// Pratetap Rujukan Industri & Makmal Terowong Angin (Sayap Statik)
// Semua 4 pratetap ditentukur supaya bermula dalam status Hijau (Seimbang / Bebas Stall)

export const PRESETS = {
  wt0012: {
    title: 'Ujian Terowong Angin (NACA 0012)',
    category: 'Makmal Asas',
    note: 'Sayap simetri piawai makmal terowong angin subsonik. Sesuai untuk mengkaji hubungan linear daya angkat (CL) terhadap sudut serangan (α) tanpa kesan kamber.',
    values: {
      airfoilType: '0012',
      spanMm: 240,
      rootChordMm: 80,
      taperRatio: 1.0,
      washoutDeg: 0.0,
      sweepDeg: 0.0,
      dihedralDeg: 0.0,
      teMinMm: 0.6,
      airSpeed: 22.0,
      alphaDeg: 6.0,
      altitudeM: 0
    },
    mount: {
      enableMount: true,
      mountType: 'sting',
      stingDiamMm: 8.0,
      stingLenMm: 60.0,
      baseThickMm: 6.0,
      showCfdDomain: false
    }
  },
  cessna2412: {
    title: 'Sayap Penerbangan Am (NACA 2412)',
    category: 'Kegunaan Am',
    note: 'Profil klasik pesawat Cessna 172 dengan nisbah tirus 0.65 dan washout 2°. Menunjukkan keseimbangan tinggi antara kecekapan (L/D) dan keselamatan tip stall.',
    values: {
      airfoilType: '2412',
      spanMm: 320,
      rootChordMm: 75,
      taperRatio: 0.65,
      washoutDeg: 2.0,
      sweepDeg: 4.0,
      dihedralDeg: 2.0,
      teMinMm: 0.5,
      airSpeed: 28.0,
      alphaDeg: 5.0,
      altitudeM: 0
    },
    mount: {
      enableMount: true,
      mountType: 'sting',
      stingDiamMm: 8.0,
      stingLenMm: 60.0,
      baseThickMm: 6.0,
      showCfdDomain: false
    }
  },
  stol4412: {
    title: 'Sayap Daya Angkat Tinggi (NACA 4412)',
    category: 'High-Lift / STOL',
    note: 'Kamber 4% menjana daya angkat tinggi pada kelajuan rendah. Ideal untuk perbandingan keluk polar CL vs α dan kajian kesan kamber terhadap sudut angkat sifar (α₀).',
    values: {
      airfoilType: '4412',
      spanMm: 280,
      rootChordMm: 80,
      taperRatio: 0.75,
      washoutDeg: 2.5,
      sweepDeg: 0.0,
      dihedralDeg: 1.5,
      teMinMm: 0.55,
      airSpeed: 20.0,
      alphaDeg: 5.5,
      altitudeM: 0
    },
    mount: {
      enableMount: true,
      mountType: 'base',
      stingDiamMm: 8.0,
      stingLenMm: 50.0,
      baseThickMm: 6.0,
      showCfdDomain: false
    }
  },
  uavGlider: {
    title: 'Sayap Glider / UAV (Clark Y)',
    category: 'Nisbah Aspek Tinggi',
    note: 'Nisbah aspek tinggi (AR > 6) dengan tirus eliptikal dan washout 3° untuk meminimumkan seretan aruhan (CDi) serta memaksimumkan nisbah luncuran (L/D).',
    values: {
      airfoilType: 'clarkY',
      spanMm: 360,
      rootChordMm: 65,
      taperRatio: 0.55,
      washoutDeg: 3.0,
      sweepDeg: 5.0,
      dihedralDeg: 3.0,
      teMinMm: 0.5,
      airSpeed: 24.0,
      alphaDeg: 4.5,
      altitudeM: 100
    },
    mount: {
      enableMount: false,
      mountType: 'sting',
      stingDiamMm: 6.0,
      stingLenMm: 55.0,
      baseThickMm: 5.0,
      showCfdDomain: false
    }
  }
};
