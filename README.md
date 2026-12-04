# Studio CAD Sayap & Aerofoil (Lifting-Line Theory + Eksport .STEP/.STL)

Aplikasi web interaktif untuk Pengajaran & Pembelajaran (P&P) Mekanik Bendalir dan Aerodinamik.

## Ciri Utama
- **Enjin Fizik Prandtl Lifting-Line Theory (LLT):** Penyelesaian siri Fourier 20-stesen bagi taburan daya angkat sepanjang rentang, seretan aruhan ($C_{Di}$), seretan profil ($C_{D0}$), kecekapan Oswald ($e$), dan pengesanan *tip stall*.
- **Profil NACA 4-Digit & Muat Naik `.dat` (Format Selig):** Menyokong pratetap NACA (`0012`, `2412`, `4412`, `6412`, Clark Y) serta fail koordinat luaran daripada *Airfoil Tools*.
- **Workspace 2 (Terowong Angin & CFD):** Penyesuai *Sting Mount* / *Base Plate* dan Domain Aliran CFD secara *Auto-Sync*.
- **Eksport CAD Industri (`.STEP` NURBS Multi-Body & `.STL`):** Dikuasakan oleh `replicad` + `OpenCascade` di dalam *Web Worker* untuk import terus sebagai *Solid Body* ke SolidWorks / ANSYS.
- **Laporan Kejuruteraan Luar Talian (`.html`):** Lengkap dengan graf SVG vektor, jadual 20 stesen, penanda aras industri, analisis *What-If*, dan panduan CFD.

## Cara Jalankan Secara Tempatan
```bash
npm install
npm run dev
```

## Pengerahan ke Vercel
Muat naik semua fail ini ke repositori GitHub dan import terus di Vercel (Framework Preset: **Vite**).
