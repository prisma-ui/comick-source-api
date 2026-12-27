# Comick Source API (Hono Edition)

REST API **ringan & berkecepatan tinggi** berbasis **Hono + TypeScript** untuk mengambil metadata manga/komik (pencarian, daftar chapter, frontpage, dan health check) dari **96 source**.

Dirancang agar dapat di-deploy dari **satu codebase yang sama** ke:
- **VPS** (Docker Compose, Node.js + PM2, systemd + Nginx) — build `< 0.1 detik`, output **1 file** (`dist/server.mjs`), konsumsi RAM idle **~55 MB**.
- **Cloudflare Workers** — native tanpa adapter tambahan, ukuran bundle hanya **~240 KB gzipped** (jauh di bawah batas 3 MiB paket Free).

---

## Fitur Utama

- **96 Source Scraper** terintegrasi (aggregator & scanlation).
- **Super Ringan & Cepat:** ditenagai [Hono](https://hono.dev/) + `esbuild` single-file bundle (tanpa overhead Next.js/React/OpenNext dan tanpa `node_modules` di runtime Docker).
- **Streaming NDJSON:** pencarian lintas semua source (`source: "all"`) mengirim hasil secara real-time dengan concurrency pool (`8` worker paralel).
- **Interactive API Docs:** Swagger UI bawaan di `/docs` dan skema OpenAPI 3.1 di `/openapi.json`.
- **Siap Produksi:** dukungan CORS penuh (`CORS_ORIGIN`), liveness probe instan (`/api/ping`), graceful shutdown (`SIGINT`/`SIGTERM`), dan konfigurasi Nginx anti-buffering.

---

## Daftar Endpoint

| Method | Path | Deskripsi |
| --- | --- | --- |
| `GET` | `/` | Halaman ringkasan API |
| `GET` | `/docs` | Interactive Swagger UI |
| `GET` | `/openapi.json` | Spesifikasi OpenAPI 3.1 (JSON) |
| `GET` | `/api/ping` | Liveness probe instan untuk Docker / VPS / uptime monitor |
| `GET` | `/api/sources` | Daftar semua source manga yang didukung |
| `POST` | `/api/search` | Cari manga di 1 source (JSON) atau semua source (`"all"`, NDJSON stream) |
| `POST` | `/api/chapters` | Ambil daftar chapter dari URL manga (auto-detect source) |
| `GET` | `/api/health` | Cek status kesehatan seluruh source aktif (di-cache 5 menit) |
| `POST` | `/api/health` | Paksa refresh cache status kesehatan source |
| `GET` | `/api/frontpage` | Daftar source yang mendukung frontpage & section yang tersedia |
| `POST` | `/api/frontpage` | Ambil daftar komik berdasarkan section frontpage (`trending`, `latest_hot`, dll.) |
| `GET` | `/api/proxy/html` | HTML proxy untuk AsuraScans & WeebCentral (`?url=...`) |

---

## Contoh Penggunaan API

Ganti `http://localhost:3000` dengan domain VPS atau URL Cloudflare Workers Anda.

### 1. Liveness Check (`GET /api/ping`)
```bash
curl http://localhost:3000/api/ping
```
```json
{
  "status": "ok",
  "timestamp": "2026-12-27T15:00:00.000Z"
}
```

### 2. Daftar Semua Source (`GET /api/sources`)
```bash
curl http://localhost:3000/api/sources
```
```json
{
  "sources": [
    {
      "id": "mangadex",
      "name": "MangaDex",
      "baseUrl": "https://mangadex.org",
      "description": "MangaDex - https://mangadex.org",
      "clientOnly": false,
      "type": "aggregator"
    }
  ]
}
```

### 3. Pencarian 1 Source (`POST /api/search`)
```bash
curl -X POST http://localhost:3000/api/search \
  -H "Content-Type: application/json" \
  -d '{"query": "solo leveling", "source": "mangadex"}'
```
```json
{
  "results": [
    {
      "id": "32d76d19-8a05-4db0-9fc2-e0b0648fe9d0",
      "title": "Solo Leveling",
      "url": "https://mangadex.org/title/32d76d19-8a05-4db0-9fc2-e0b0648fe9d0",
      "coverImage": "https://...",
      "latestChapter": 200
    }
  ],
  "source": "MangaDex"
}
```

### 4. Pencarian Semua Source — Streaming NDJSON (`POST /api/search`)
Gunakan `"source": "all"` (atau kosongkan `source`). Respons dikirim baris per baris (`application/x-ndjson`):
```bash
curl -N -X POST http://localhost:3000/api/search \
  -H "Content-Type: application/json" \
  -d '{"query": "one piece", "source": "all"}'
```
```json
{"source":"MangaDex","results":[...],"done":false}
{"source":"AsuraScan","results":[...],"done":false}
{"done":true,"totalSources":96,"completedSources":96,"failedSources":12}
```

### 5. Ambil Daftar Chapter (`POST /api/chapters`)
```bash
curl -X POST http://localhost:3000/api/chapters \
  -H "Content-Type: application/json" \
  -d '{"url": "https://mangadex.org/title/32d76d19-8a05-4db0-9fc2-e0b0648fe9d0"}'
```
*(Parameter `"source"` bersifat opsional karena URL otomatis dideteksi.)*

### 6. Frontpage (`GET / POST /api/frontpage`)
```bash
# Lihat source & section yang tersedia
curl http://localhost:3000/api/frontpage

# Ambil data section
curl -X POST http://localhost:3000/api/frontpage \
  -H "Content-Type: application/json" \
  -d '{"source": "comix", "section": "trending", "page": 1, "limit": 30, "days": 7}'
```
Section tersedia untuk `comix`: `trending`, `most_followed`, `latest_hot`, `latest_new`, `recently_added`, `completed`.

### 7. HTML Proxy (`GET /api/proxy/html`)
```bash
curl "http://localhost:3000/api/proxy/html?url=https%3A%2F%2Fasurascans.com%2F"
```

---

## Menjalankan Secara Lokal

Prasyarat: **Node.js >= 20**

```bash
git clone https://github.com/prisma-ui/comick-source-api.git
cd comick-source-api
npm install

# Development (hot-reload)
npm run dev

# Build & jalankan produksi (single file dist/server.mjs)
npm run build
npm start
```

Server berjalan di `http://localhost:3000`, dokumentasi interaktif tersedia di `http://localhost:3000/docs`.

---

## Deploy ke VPS

### Opsi 1: Docker Compose (Direkomendasikan)
Image produksi berbasis `node:22-alpine` dan hanya menyalin 1 file `server.mjs` (~1.7 MB, tanpa `node_modules`).

```bash
git clone https://github.com/prisma-ui/comick-source-api.git
cd comick-source-api
cp .env.example .env
docker compose up -d --build
```
Atau cukup jalankan skrip otomatis:
```bash
./deploy/vps/deploy.sh --docker
```

### Opsi 2: Node.js + PM2 (Tanpa Docker)
Pastikan Node.js 20+ dan PM2 (`npm i -g pm2`) sudah terpasang:
```bash
./deploy/vps/deploy.sh --pm2
```
Atau manual:
```bash
npm ci
npm run build
pm2 start ecosystem.config.cjs
pm2 save
pm2 startup
```
*(Untuk VPS multi-core, aktifkan cluster mode dengan `PM2_INSTANCES=2 pm2 start ecosystem.config.cjs`.)*

### Opsi 3: systemd Service (Ubuntu / Debian)
```bash
sudo mkdir -p /opt/comick-source-api
sudo cp -r . /opt/comick-source-api
cd /opt/comick-source-api
npm ci && npm run build

sudo cp deploy/vps/comick-source-api.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now comick-source-api
sudo systemctl status comick-source-api
```

### Reverse Proxy Nginx + HTTPS (Certbot)
Konfigurasi di `deploy/vps/nginx.conf` sudah menonaktifkan buffering (`proxy_buffering off`) dan mengatur timeout `120s` agar streaming NDJSON berjalan lancar:
```bash
sudo cp deploy/vps/nginx.conf /etc/nginx/sites-available/comick-source-api
# Edit server_name sesuai domain Anda
sudo ln -s /etc/nginx/sites-available/comick-source-api /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx

# Pasang SSL gratis
sudo certbot --nginx -d api.example.com
```

---

## Deploy ke Cloudflare Workers

### Via Wrangler CLI
```bash
npm install
npx wrangler login

# Preview lokal di runtime workerd
npm run cf:dev

# Deploy ke Cloudflare Workers
npm run cf:deploy
```

### Via Cloudflare Dashboard (Git Integration)
1. Buka **Cloudflare Dashboard → Workers & Pages → Create → Workers → Connect to Git**.
2. Pilih repositori ini dengan pengaturan:
   - **Build command:** *(kosongkan atau `npm run typecheck`)*
   - **Deploy command:** `npx wrangler deploy`
3. *(Opsional)* Tambahkan environment variable `CORS_ORIGIN`.

> **Catatan Limit Cloudflare Workers:**
> - **Bundle size:** ~240 KB gzipped (aman di paket Free 3 MiB maupun Paid 10 MiB).
> - **Subrequest limit:** Paket **Free** membatasi maksimal **50 outbound fetch per request** (paket **Paid**: 10.000; **VPS**: tanpa batas). Endpoint single-source (`/api/sources`, `/api/ping`, `/api/chapters`, `/api/frontpage`, `/api/proxy/html`, dan `/api/search` untuk 1 source) berjalan lancar di paket Free. Untuk `/api/search` dengan `"source": "all"` atau `/api/health` penuh, gunakan **VPS** atau **Workers Paid**.

---

## Environment Variables

Salin `.env.example` menjadi `.env` jika ingin mengubah pengaturan default:

| Variable | Default | Keterangan |
| --- | --- | --- |
| `PORT` | `3000` | Port server untuk VPS / Docker / PM2 |
| `HOSTNAME` | `0.0.0.0` | Alamat bind server VPS |
| `CORS_ORIGIN` | `*` | Header `Access-Control-Allow-Origin` untuk `/api/*` (bisa dipisah koma) |
| `PM2_INSTANCES` | `1` | Jumlah worker PM2 (`>1` mengaktifkan cluster mode) |

---

## Script & Testing

```bash
npm run dev           # Jalankan server development (tsx watch)
npm run build         # Bundle produksi ke dist/server.mjs (~100ms)
npm start             # Jalankan hasil build produksi
npm run typecheck     # Cek tipe TypeScript (tsc --noEmit)
npm test              # Jalankan semua unit & integration test (Vitest)
npm run test:sources  # Test langsung terhadap situs source
npm run cf:dev        # Jalankan lokal di runtime Cloudflare Workers
npm run cf:dry-run    # Cek ukuran bundle Cloudflare Workers tanpa deploy
npm run cf:deploy     # Deploy ke Cloudflare Workers
```

---

## Struktur Proyek

```text
.
├── src/
│   ├── app.ts                    # Aplikasi utama Hono (routes, CORS, streaming)
│   ├── docs.ts                   # Skema OpenAPI 3.1, Swagger UI (/docs), landing (/)
│   ├── server.ts                 # Entrypoint VPS Node.js (@hono/node-server)
│   ├── worker.ts                 # Entrypoint native Cloudflare Workers
│   ├── types/                    # Definisi tipe TypeScript
│   ├── lib/
│   │   ├── scrapers/             # 96 scraper source manga
│   │   ├── frontpages/           # Scraper frontpage (Comix)
│   │   ├── utils/source-health.ts
│   │   └── shutdown-sources.ts
│   └── tests/                    # Unit & API tests (Vitest)
├── deploy/vps/
│   ├── deploy.sh                 # Skrip deploy VPS (--docker / --pm2)
│   ├── nginx.conf                # Template Nginx reverse proxy (anti-buffering)
│   └── comick-source-api.service # systemd unit file
├── Dockerfile                    # Multi-stage Alpine image (single-file bundle)
├── docker-compose.yml            # Konfigurasi Docker Compose VPS
├── ecosystem.config.cjs          # Konfigurasi PM2 VPS
├── wrangler.jsonc                # Konfigurasi Cloudflare Workers
├── DEPLOY.md                     # Panduan deployment ringkas
└── .env.example                  # Contoh environment variables
```

---

## Daftar Source Didukung (96 Source)

<details>
<summary>Klik untuk melihat daftar lengkap 96 source</summary>

| Source | ID | Base URL |
| --- | --- | --- |
| Arven Comics | `arven-comics` | https://arvencomics.com |
| Arya Scans | `arya-scans` | https://brainrotcomics.com |
| Asmodeus Scans | `asmodeus-scans` | https://asmotoon.com |
| AsuraScan | `asurascan` | https://asurascans.com |
| Athrea Scans | `athrea-scans` | https://athreascans.com |
| AtsuMoe | `atsumoe` | https://atsumoe.com |
| BaeToon | `baetoon` | https://baetoon.com |
| Bato | `bato` | https://bato.to |
| Chikari | `chikari` | https://chikari.moe |
| Comix | `comix` | https://comix.to |
| Danke fürs Lesen | `danke-furs-lesen` | https://danke.moe |
| DemonicScans | `demonicscans` | https://demonicscans.org |
| Diva Scans | `diva-scans` | https://divascans.org |
| Drake Scans | `drake-scans` | https://drakecomic.net |
| Dynasty Reader | `dynasty-reader` | https://dynasty-scans.com |
| Elf Toon | `elf-toon` | https://elftoon.net |
| Eva Scans | `eva-scans` | https://evascans.net |
| Falcon Scans | `falcon-scans` | https://falconscans.com |
| Firescans | `firescans` | https://firescans.xyz |
| FlameComics | `flamecomics` | https://flamecomics.xyz |
| Galaxy Degen Scans | `galaxy-degen-scans` | https://gdscans.com |
| Genz Toons | `genz-toons` | https://genztoons.org |
| Greed Scans | `greed-scans` | https://greedscans.org |
| Hachirumi | `hachirumi` | https://hachirumi.com |
| Hades Scans | `hades-scans` | https://hadesscans.com |
| Hive Toon | `hive-toon` | https://hivetoons.org |
| KaliScan | `kaliscan` | https://kaliscan.com |
| KappaBeast | `kappabeast` | https://kappabeast.com |
| Kayn Scans | `kayn-scans` | https://kaynscans.com |
| KDT Scans | `kdt-scans` | https://silentquill.net |
| Kenscans | `kenscans` | https://kencomics.com |
| Kero Scans | `kero-scans` | https://keroscans.net |
| KS Group | `ks-group` | https://ksgroupscans.com |
| KuraManga | `kuramanga` | https://kuramanga.com |
| LagoonScans | `lagoonscans` | https://lagoonscans.com |
| LHTranslation | `lhtranslation` | https://lhtranslation.net |
| LikeManga | `likemanga` | https://likemanga.in |
| Lua Comic | `lua-comic` | https://luacomic.org |
| Luminare Translations | `luminare-translations` | https://luminaretranslations.com |
| Madarascans | `madarascans` | https://madarascans.net |
| Magus Manga | `magus-manga` | https://magustoon.org |
| Mangaball | `mangaball` | https://mangaball.com |
| MangaCloud | `mangacloud` | https://mangacloud.org |
| MangaDex | `mangadex` | https://mangadex.org |
| Mangago | `mangago` | https://www.mangago.zone |
| MangaK | `mangak` | https://mangak.io |
| MangaKatana | `mangakatana` | https://mangakatana.com |
| Mangaloom | `mangaloom` | https://mangaloom.com |
| MangaPark | `mangapark` | https://mangapark.io |
| MangaRead | `mangaread` | https://mangaread.org |
| Mangasushi | `mangasushi` | https://mangasushi.org |
| Mangataro | `mangataro` | https://mangataro.org |
| MangaYY | `mangayy` | https://mangayy.org |
| Manhuaplus | `manhuaplus` | https://manhuaplus.top |
| ManhuaUS | `manhuaus` | https://manhuaus.club |
| Mgeko | `mgeko` | https://mgeko.cc |
| Mist Scans | `mist-scans` | https://mistscans.com |
| MKissa | `mkissa` | https://mkissa.to |
| NovelCool | `novelcool` | https://www.novelcool.com |
| Nyx Scans | `nyx-scans` | https://nyxscans.com |
| Orion Scans | `orion-scans` | https://orion-scans.com |
| Philia Scans | `philia-scans` | https://philiascans.org |
| Project Suki | `project-suki` | https://projectsuki.com |
| Qi Scans | `qi-scans` | https://qimanga.com |
| Rage Scans | `rage-scans` | https://ragescans.com |
| Raven Scans | `raven-scans` | https://ravenscans.org |
| RD Scans | `rd-scans` | https://rdscans.com |
| ReiManga | `reimanga` | https://reimanga.net |
| Rinko Comics | `rinko-comics` | https://rinkocomics.com |
| Ritharscans | `ritharscans` | https://ritharscans.com |
| Rizz Fables | `rizz-fables` | https://rizzfables.com |
| Rokari Comics | `rokari-comics` | https://rokaricomics.com |
| RoliaScan | `roliascan` | https://roliascan.com |
| Sana Scans | `sana-scans` | https://sanascans.com |
| Scythe Scans | `scythe-scans` | https://scythescans.com |
| Siren Scans | `siren-scans` | https://sirenscans.com |
| Spider Scans | `spider-scans` | https://spiderscans.xyz |
| Stonescape | `stonescape` | https://stonescape.xyz |
| Swarm | `swarm` | https://swarm.ws |
| TCB Scans | `tcb-scans` | https://tcbonepiecechapters.com |
| Temple Scan | `temple-scan` | https://templetoons.com |
| Thunderscans | `thunderscans` | https://en-thunderscans.com |
| TopManhua | `topmanhua` | https://manhuatop.org |
| UTOON | `utoon` | https://utoon.net |
| Valir Scans | `valir-scans` | https://valirscans.org |
| Violetscans | `violetscans` | https://violetscans.org |
| Vortex Scans | `vortex-scans` | https://vortexscans.org |
| WEBTOON | `webtoon` | https://www.webtoons.com |
| WebtoonClub | `webtoonclub` | https://webtoonclub.com |
| WeebCentral | `weebcentral` | https://weebcentral.com |
| Weebdex | `weebdex` | https://weebdex.org |
| WitchScans | `witchscans` | https://witchscans.com |
| Writers' Scans | `writers'-scans` | https://writerscans.com |
| XComic | `xcomic` | https://xcomic.me |
| Yaksha Comics | `yaksha-comics` | https://yakshacomics.com |
| Yaksha Scans | `yaksha-scans` | https://yakshascans.com |

*(Gunakan `GET /api/sources` atau `GET /api/health` untuk status terbaru secara real-time.)*

</details>

---

## Lisensi

Lihat [LICENSE](LICENSE). Untuk keperluan edukasi; hormati Terms of Service masing-masing situs sumber.
