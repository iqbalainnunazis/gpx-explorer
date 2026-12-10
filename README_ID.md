# GPX Explorer — West Java Offline PWA

## Apa yang sudah tersedia
- PWA installable (perlu di-host melalui HTTPS; GitHub Pages cocok).
- GPX dibaca di perangkat/browser, bukan diunggah ke server.
- Grafik elevasi, slider sinkron, koordinat, grade, statistik gain/loss, dan segmen.
- Import basemap vector `.pmtiles` dan terrain DEM `.pmtiles`.
- Map pack disimpan di IndexedDB browser agar dapat dipakai offline setelah diimpor.
- Hillshade terrain otomatis jika DEM Terrarium PMTiles tersedia.

## Penting: file peta tidak disertakan
Paket ini adalah aplikasi PWA, bukan paket peta Jawa Barat. Basemap dan DEM perlu diunduh terpisah lalu diimpor ke aplikasi. Peta topografi detail untuk seluruh Jawa Barat dapat berukuran besar; cek ruang penyimpanan HP terlebih dahulu.

## Cara menjalankan sebagai PWA
1. Ekstrak ZIP.
2. Upload isi folder ke repository GitHub.
3. Aktifkan GitHub Pages (Settings → Pages → Deploy from branch → main/root).
4. Buka URL HTTPS GitHub Pages di Chrome Android.
5. Pilih Install app / Add to Home screen.
6. Buka aplikasi sekali dalam keadaan online agar app shell dan library peta tersimpan. Setelah itu fitur GPX dan map pack lokal dapat digunakan offline.

`file://` langsung dari file manager tidak mendukung service worker/PWA install. Jalankan dari HTTPS atau localhost.

## Menyiapkan basemap vektor Jawa Barat (Protomaps)
Data Protomaps berasal dari OpenStreetMap/Natural Earth dan tersedia sebagai PMTiles. Dokumentasi:
- https://docs.protomaps.com/basemaps/downloads
- https://docs.protomaps.com/pmtiles/

Unduh PMTiles CLI untuk Windows/macOS/Linux dari:
https://github.com/protomaps/go-pmtiles/releases

Contoh bbox regional Jawa Barat (perkiraan; mencakup sebagian area sekitar provinsi):
- West = 105.0
- South = -8.8
- East = 109.0
- North = -5.8

Command (ganti tanggal dengan build harian yang tersedia):
```bash
pmtiles extract https://build.protomaps.com/YYYYMMDD.pmtiles west-java-basemap.pmtiles --bbox=105.0,-8.8,109.0,-5.8 --maxzoom=14
```
`--maxzoom=14` adalah kompromi ukuran/detail. Untuk hiking trails lebih detail, uji `--maxzoom=15` pada area yang lebih kecil dulu. Extract memerlukan internet dan ruang penyimpanan. Tidak perlu mengunduh seluruh planet PMTiles; CLI mengambil bagian wilayah yang diminta melalui range requests.

## Menyiapkan terrain / hillshade
Mapterhorn menyediakan DEM Terrarium dalam PMTiles dan dokumentasi area extract:
https://mapterhorn.com/data-access/

Contoh area extract:
```bash
pmtiles extract --bbox=105.0,-8.8,109.0,-5.8 https://download.mapterhorn.com/planet.pmtiles west-java-terrain.pmtiles
```
Ukuran/zoom dan coverage tergantung arsip sumber. DEM ini akan tampil sebagai hillshade; bukan kontur garis. Jika file DEM sangat besar, mulai dari area gunung/rute tertentu, bukan seluruh provinsi.

## Memuat map pack ke aplikasi
1. Buka aplikasi PWA saat online.
2. Tekan **Import basemap .pmtiles** lalu pilih `west-java-basemap.pmtiles`.
3. Opsional: tekan **Import terrain DEM .pmtiles** lalu pilih file terrain.
4. Tunggu sampai metadata arsip terbaca dan nama file tampil.
5. Map pack disimpan lokal di browser. Uji dengan airplane mode dan buka kembali aplikasi.
6. Simpan salinan file PMTiles di penyimpanan perangkat/komputer sebagai backup.

## Lisensi dan atribusi
- OpenStreetMap data © OpenStreetMap contributors, ODbL.
- Protomaps basemap is an ODbL Produced Work; retain attribution.
- Periksa lisensi/ketentuan sumber DEM sebelum redistribusi.
- Jangan bulk-download tile dari `tile.openstreetmap.org`; gunakan paket PMTiles atau penyedia yang secara eksplisit mengizinkan penggunaan offline.

## Batasan versi ini
- Offline basemap aktif setelah map pack PMTiles diimpor; file ZIP aplikasi sendiri tidak berisi peta.
- MapLibre/PMTiles libraries diambil dari CDN saat first online launch lalu dicache oleh service worker. Untuk deployment production yang lebih tahan lama, self-host library assets pada folder aplikasi.
- Labels/font glyphs belum disertakan dalam custom style dasar; tampilan utama fokus pada bentuk daratan, perairan, jalan, jalur, dan hillshade.
- Browser dapat menghapus IndexedDB saat storage pressure; gunakan Export sebagai backup.
- Ini bukan alat navigasi tersertifikasi dan tidak menggantikan peta resmi, kompas, atau perangkat GPS khusus saat kegiatan gunung.
