# Comick Source API (Hono Edition)

REST API **ringan & berkecepatan tinggi** berbasis **Hono + TypeScript** untuk mengambil metadata manga/komik (pencarian, daftar chapter, frontpage, dan health check) dari **61 source aktif terverifikasi**.

Dirancang agar dapat di-deploy dari **satu codebase yang sama** ke:
- **VPS** (Docker Compose, Node.js + PM2, systemd + Nginx) — build `< 0.1 detik`, output **1 file** (`dist/server.mjs`), konsumsi RAM idle **~55 MB**.
- **Cloudflare Workers** — native tanpa adapter tambahan, ukuran bundle sangat kecil (jauh di bawah batas 3 MiB paket Free).

---

## Fitur Utama

- **61 Source Scraper Aktif** yang sudah diverifikasi langsung (35 source mati/shutdown/diblokir sudah dibersihkan).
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
{"done":true,"totalSources":61,"completedSources":61,"failedSources":0}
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
# Lihat source & section frontpage yang tersedia saat ini
curl http://localhost:3000/api/frontpage
```
*(Source frontpage Comix dihapus karena mengembalikan HTTP 403; endpoint `/api/frontpage` tetap dipertahankan untuk ekstensi source baru.)*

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

## Deploy ke VPS (Ubuntu / Debian)

> Panduan super lengkap termasuk setup firewall UFW, troubleshooting, dan custom domain juga tersedia di [DEPLOY.md](DEPLOY.md).

### Langkah 0 — Persiapan Awal VPS

```bash
ssh user@IP_VPS_ANDA
sudo apt update && sudo apt install -y git curl ca-certificates
```

---

### Opsi 1: Docker Compose (Direkomendasikan)

Image produksi berbasis `node:22-alpine` dan hanya menyalin **1 file** `server.mjs` (~1.6 MB, tanpa `node_modules`).

**1. Install Docker & Docker Compose** *(lewati jika sudah terpasang)*:
```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker "$USER"
newgrp docker
```

**2. Clone repo & buat file `.env`:**
```bash
git clone https://github.com/prisma-ui/comick-source-api.git
cd comick-source-api
cp .env.example .env
# (Opsional) edit PORT atau CORS_ORIGIN:
nano .env
```

**3. Build & jalankan container:**
```bash
docker compose up -d --build
# Atau pakai skrip otomatis:
# ./deploy/vps/deploy.sh --docker
```

**4. Verifikasi & monitoring:**
```bash
docker compose ps
docker compose logs -f
curl http://127.0.0.1:3000/api/ping
```

**5. Update ke versi terbaru nanti:**
```bash
git pull origin main
docker compose up -d --build
```

---

### Opsi 2: Node.js + PM2 (Tanpa Docker — Paling Hemat RAM ~55 MB)

**1. Install Node.js 22 LTS & PM2:**
```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
sudo npm install -g pm2
```

**2. Clone, install dependency & build:**
```bash
git clone https://github.com/prisma-ui/comick-source-api.git
cd comick-source-api
npm ci
npm run build
```

**3. Jalankan dengan PM2 & aktifkan auto-start saat reboot:**
```bash
pm2 start ecosystem.config.cjs
# Untuk VPS multi-core (cluster mode):
# PM2_INSTANCES=2 pm2 start ecosystem.config.cjs

pm2 save
pm2 startup
# Jalankan perintah `sudo ...` yang muncul di output `pm2 startup`
```

**4. Cek log & update tanpa downtime:**
```bash
pm2 status
pm2 logs comick-source-api

# Update ke versi terbaru:
git pull origin main && npm ci && npm run build && pm2 reload ecosystem.config.cjs --update-env
```

---

### Opsi 3: systemd Service (Tanpa Docker & Tanpa PM2)

```bash
# 1. Install Node.js 22 (jika belum ada)
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs

# 2. Clone & build di /opt/comick-source-api
sudo git clone https://github.com/prisma-ui/comick-source-api.git /opt/comick-source-api
cd /opt/comick-source-api
sudo npm ci && sudo npm run build
sudo chown -R www-data:www-data /opt/comick-source-api

# 3. Pasang & jalankan service
sudo cp deploy/vps/comick-source-api.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now comick-source-api
sudo systemctl status comick-source-api

# Lihat log real-time:
sudo journalctl -u comick-source-api -f
```

---

### Pasang Domain + Nginx Reverse Proxy + SSL HTTPS Gratis (Certbot)

1. Arahkan **A Record** DNS domain Anda (contoh: `api.domainanda.com`) ke **IP publik VPS**.
2. Install Nginx & salin template konfigurasi *(sudah dilengkapi `proxy_buffering off` dan timeout `120s` untuk streaming NDJSON)*:
```bash
sudo apt install -y nginx
sudo cp deploy/vps/nginx.conf /etc/nginx/sites-available/comick-source-api

# Ganti `api.example.com` dengan domain Anda
sudo nano /etc/nginx/sites-available/comick-source-api

sudo ln -sf /etc/nginx/sites-available/comick-source-api /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
```
3. Pasang SSL HTTPS gratis dengan Certbot:
```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d api.domainanda.com
sudo certbot renew --dry-run
```
4. Verifikasi: `curl https://api.domainanda.com/api/ping` dan buka `https://api.domainanda.com/docs`.

---

## Deploy ke Cloudflare Workers

Berjalan native di Cloudflare Workers (`src/worker.ts` + `wrangler.jsonc`) tanpa OpenNext, dengan ukuran bundle **~224 KB gzipped**.

### Opsi 1: Via Wrangler CLI

**1. Clone & install dependencies (Node.js >= 20):**
```bash
git clone https://github.com/prisma-ui/comick-source-api.git
cd comick-source-api
npm install
```

**2. Login ke akun Cloudflare:**
```bash
npx wrangler login
```
*(Untuk terminal VPS/headless tanpa browser: buat API Token di Cloudflare Dashboard → **My Profile → API Tokens** dengan template **Edit Cloudflare Workers**, lalu jalankan `export CLOUDFLARE_API_TOKEN="token-anda"`.)*

**3. Preview lokal & deploy live:**
```bash
# Preview lokal di runtime workerd (http://127.0.0.1:8787)
npm run cf:dev

# Deploy live ke Cloudflare Workers
npm run cf:deploy

# Pantau log live
npx wrangler tail
```

### Opsi 2: Auto-Deploy via Cloudflare Dashboard (GitHub)

1. Buka **Cloudflare Dashboard → Workers & Pages → Create → Workers → Connect to Git**.
2. Pilih repositori **`prisma-ui/comick-source-api`**.
3. Isi pengaturan berikut:
   - **Production branch:** `main`
   - **Build command:** `npm run typecheck` *(atau kosongkan)*
   - **Deploy command:** `npx wrangler deploy`
4. *(Opsional)* Tambahkan `CORS_ORIGIN` di **Variables and Secrets**, lalu klik **Save and Deploy**.
5. Untuk memakai domain sendiri, buka tab **Settings → Domains & Routes → Add → Custom Domain**.

### Perbandingan Cloudflare Free vs Paid vs VPS

| Aspek | Cloudflare Free | Cloudflare Paid ($5/bln) | VPS (Docker / PM2) |
| --- | --- | --- | --- |
| **Bundle size** | Max 3 MiB *(pakai ~0.22 MiB)* | Max 10 MiB *(pakai ~0.22 MiB)* | Tanpa batas |
| **Outbound fetch / request** | **Max 50 subrequest** | **10.000 subrequest** | **Tanpa batas** |
| **Single-source API** (`/sources`, `/chapters`, `/search` 1 source) | Lancar | Lancar | Lancar |
| **Multi-source API** (`/search` `"source": "all"` & `/health`) | Bisa kena batas 50 subrequest | Lancar | **Terbaik** |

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
│   │   ├── scrapers/             # 61 scraper source manga aktif terverifikasi
│   │   ├── frontpages/           # Base frontpage adapter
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

## Daftar Source Aktif (61 Source Terverifikasi)

<details>
<summary>Klik untuk melihat daftar lengkap 61 source aktif</summary>

| Source | ID | Base URL |
| --- | --- | --- |
| Asmodeus Scans | `asmodeus-scans` | https://asmotoon.com |
| AsuraScan | `asurascan` | https://asurascans.com |
| Athrea Scans | `athrea-scans` | https://athreascans.com |
| BaeToon | `baetoon` | https://baetoon.com |
| Danke fürs Lesen | `danke-furs-lesen` | https://danke.moe |
| DemonicScans | `demonicscans` | https://demonicscans.org |
| Diva Scans | `diva-scans` | https://divascans.org |
| Drake Scans | `drake-scans` | https://drakecomic.net |
| Dynasty Reader | `dynasty-reader` | https://dynasty-scans.com |
| Elf Toon | `elf-toon` | https://elftoon.net |
| Eva Scans | `eva-scans` | https://evascans.net |
| FlameComics | `flamecomics` | https://flamecomics.xyz |
| Galaxy Degen Scans | `galaxy-degen-scans` | https://gdscans.com |
| Hachirumi | `hachirumi` | https://hachirumi.com |
| Hive Toon | `hive-toon` | https://hivetoons.org |
| KappaBeast | `kappabeast` | https://kappabeast.com |
| Kayn Scans | `kayn-scans` | https://kaynscans.com |
| KS Group | `ks-group` | https://ksgroupscans.com |
| KuraManga | `kuramanga` | https://kuramanga.com |
| LagoonScans | `lagoonscans` | https://lagoonscans.com |
| LHTranslation | `lhtranslation` | https://lhtranslation.net |
| Luminare Translations | `luminare-translations` | https://luminaretranslations.com |
| Madarascans | `madarascans` | https://madarascans.net |
| MangaDex | `mangadex` | https://mangadex.org |
| Mangago | `mangago` | https://www.mangago.zone |
| MangaK | `mangak` | https://mangak.io |
| MangaKatana | `mangakatana` | https://mangakatana.com |
| MangaRead | `mangaread` | https://www.mangaread.org |
| Mangasushi | `mangasushi` | https://mangasushi.org |
| Mangataro | `mangataro` | https://mangataro.org |
| Manhuaplus | `manhuaplus` | https://manhuaplus.top |
| Manhuaus | `manhuaus` | https://manhuaus.club |
| Mgeko | `mgeko` | https://www.mgeko.cc |
| MKissa | `mkissa` | https://mkissa.to |
| Nyx Scans | `nyx-scans` | https://nyxscans.com |
| Orion Scans | `orion-scans` | https://orion-scans.com |
| Philia Scans | `philia-scans` | https://philiascans.org |
| Project Suki | `project-suki` | https://projectsuki.com |
| Qi Scans | `qi-scans` | https://qimanga.com |
| RD Scans | `rd-scans` | https://rdscans.com |
| ReiManga | `reimanga` | https://reimanga.net |
| Rinko Comics | `rinko-comics` | https://rinkocomics.com |
| Ritharscans | `ritharscans` | https://ritharscans.com |
| Rokari Comics | `rokari-comics` | https://rokaricomics.com |
| RoliaScan | `roliascan` | https://roliascan.com |
| Sana Scans | `sana-scans` | https://sanascans.com |
| Scythe Scans | `scythe-scans` | https://scythescans.com |
| Siren Scans | `siren-scans` | https://sirenscans.com |
| Spider Scans | `spider-scans` | https://spiderscans.xyz |
| Stonescape | `stonescape` | https://stonescape.xyz |
| Swarm | `swarm` | https://swarm.ws |
| TCB Scans | `tcb-scans` | https://tcbonepiecechapters.com |
| Thunderscans | `thunderscans` | https://en-thunderscans.com |
| TopManhua | `topmanhua` | https://manhuatop.org |
| Valir Scans | `valir-scans` | https://valirscans.org |
| Violetscans | `violetscans` | https://violetscans.org |
| WEBTOON | `webtoon` | https://www.webtoons.com |
| WeebCentral | `weebcentral` | https://weebcentral.com |
| Writers' Scans | `writers'-scans` | https://writerscans.com |
| XComic | `xcomic` | https://xcomic.me |
| Yaksha Comics | `yaksha-comics` | https://yakshacomics.com |

*(Gunakan `GET /api/sources` atau `GET /api/health` untuk status terbaru secara real-time.)*

</details>

---

## Lisensi

Lihat [LICENSE](LICENSE). Untuk keperluan edukasi; hormati Terms of Service masing-masing situs sumber.
