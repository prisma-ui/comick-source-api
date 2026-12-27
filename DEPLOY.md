# Panduan Deployment Lengkap — Comick Source API (Hono)

Panduan langkah demi langkah dari nol hingga live untuk deploy ke **VPS (Ubuntu/Debian)** maupun **Cloudflare Workers**.

---

## Daftar Isi

1. [Deploy ke VPS (Ubuntu / Debian)](#1-deploy-ke-vps-ubuntu--debian)
   - [Persiapan Awal VPS](#10-persiapan-awal-vps)
   - [Opsi A: Docker Compose (Direkomendasikan)](#11-opsi-a-docker-compose-direkomendasikan)
   - [Opsi B: Node.js + PM2 (Tanpa Docker)](#12-opsi-b-nodejs--pm2-tanpa-docker)
   - [Opsi C: systemd Service](#13-opsi-c-systemd-service-tanpa-docker--pm2)
   - [Pasang Domain, Nginx & SSL HTTPS Gratis](#14-pasang-domain-nginx--ssl-https-gratis)
2. [Deploy ke Cloudflare Workers](#2-deploy-ke-cloudflare-workers)
   - [Opsi A: Wrangler CLI](#21-opsi-a-wrangler-cli)
   - [Opsi B: Auto-Deploy via Cloudflare Dashboard (GitHub)](#22-opsi-b-auto-deploy-via-cloudflare-dashboard-github)
   - [Pasang Custom Domain di Cloudflare](#23-pasang-custom-domain-di-cloudflare)
   - [Perbedaan Paket Free vs Paid](#24-perbedaan-paket-cloudflare-free-vs-paid)
3. [Konfigurasi Environment Variables](#3-konfigurasi-environment-variables)
4. [Verifikasi API Setelah Deploy](#4-verifikasi-api-setelah-deploy)
5. [Troubleshooting](#5-troubleshooting)

---

## 1. Deploy ke VPS (Ubuntu / Debian)

### 1.0 Persiapan Awal VPS

Masuk ke VPS lewat SSH:

```bash
ssh root@IP_VPS_ANDA
# atau user non-root:
ssh ubuntu@IP_VPS_ANDA
```

Update paket sistem dan pasang utilitas dasar (`git`, `curl`):

```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y git curl ca-certificates
```

*(Opsional)* Atur firewall UFW agar port SSH, HTTP, dan HTTPS terbuka:

```bash
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
# Jika ingin akses langsung port 3000 tanpa Nginx:
# sudo ufw allow 3000/tcp
sudo ufw enable
sudo ufw status
```

---

### 1.1 Opsi A: Docker Compose (Direkomendasikan)

Cocok untuk sebagian besar VPS. Image runtime berbasis `node:22-alpine` dan hanya berisi 1 file `server.mjs` (~1.6 MB, tanpa `node_modules`).

#### Langkah 1 — Install Docker & Docker Compose
Jika Docker belum terpasang:

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker "$USER"
newgrp docker

# Pastikan Docker & Compose aktif
docker --version
docker compose version
```

#### Langkah 2 — Clone Repositori & Siapkan `.env`

```bash
git clone https://github.com/prisma-ui/comick-source-api.git
cd comick-source-api
cp .env.example .env
```

Edit `.env` bila ingin mengganti port atau membatasi origin CORS (opsional):

```bash
nano .env
```

Contoh isi `.env`:
```env
PORT=3000
HOSTNAME=0.0.0.0
CORS_ORIGIN=*
```

#### Langkah 3 — Build & Jalankan

```bash
docker compose up -d --build
```

Atau gunakan skrip otomatis:
```bash
./deploy/vps/deploy.sh --docker
```

#### Langkah 4 — Cek Status & Log

```bash
docker compose ps
docker compose logs -f
curl http://127.0.0.1:3000/api/ping
```

#### Cara Update / Restart / Stop (Docker)

```bash
# Update ke versi terbaru dari GitHub
git pull origin main
docker compose up -d --build

# Restart container
docker compose restart

# Stop & hapus container
docker compose down
```

---

### 1.2 Opsi B: Node.js + PM2 (Tanpa Docker)

Paling hemat RAM (~55 MB RSS) dan cocok untuk VPS murah (512 MB – 1 GB RAM).

#### Langkah 1 — Install Node.js 22 LTS & PM2

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
node -v   # Pastikan v20+ atau v22+
npm -v

sudo npm install -g pm2
```

#### Langkah 2 — Clone, Install & Build

```bash
git clone https://github.com/prisma-ui/comick-source-api.git
cd comick-source-api
npm ci
npm run build
```

Hasil build akan muncul di `dist/server.mjs` dalam ~0.1 detik.

#### Langkah 3 — Jalankan dengan PM2 & Aktifkan Auto-Start

```bash
# Jalankan 1 instance (default)
pm2 start ecosystem.config.cjs

# Atau aktifkan cluster mode (misal 2 core CPU):
# PM2_INSTANCES=2 pm2 start ecosystem.config.cjs

# Simpan daftar proses agar otomatis jalan lagi jika VPS reboot
pm2 save
pm2 startup
# Jalankan perintah `sudo env PATH=...` yang ditampilkan oleh output `pm2 startup`
```

*(Atau gunakan skrip cepat `./deploy/vps/deploy.sh --pm2`.)*

#### Langkah 4 — Monitoring & Update (PM2)

```bash
pm2 status
pm2 logs comick-source-api --lines 50

# Update ke versi terbaru (zero-downtime reload)
git pull origin main
npm ci
npm run build
pm2 reload ecosystem.config.cjs --update-env
```

---

### 1.3 Opsi C: systemd Service (Tanpa Docker & PM2)

Cocok jika ingin memakai service manager bawaan Linux.

```bash
# 1. Install Node.js 22 jika belum ada
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs

# 2. Clone ke /opt/comick-source-api
sudo git clone https://github.com/prisma-ui/comick-source-api.git /opt/comick-source-api
cd /opt/comick-source-api
sudo npm ci
sudo npm run build
sudo chown -R www-data:www-data /opt/comick-source-api

# 3. Pasang & aktifkan service
sudo cp deploy/vps/comick-source-api.service /etc/systemd/system/
# (Opsional) edit PORT / CORS_ORIGIN di file unit:
# sudo nano /etc/systemd/system/comick-source-api.service

sudo systemctl daemon-reload
sudo systemctl enable --now comick-source-api
sudo systemctl status comick-source-api
```

Melihat log & update:
```bash
# Lihat log real-time
sudo journalctl -u comick-source-api -f

# Update ke versi terbaru
cd /opt/comick-source-api
sudo -u www-data git pull origin main
sudo -u www-data npm ci
sudo -u www-data npm run build
sudo systemctl restart comick-source-api
```

---

### 1.4 Pasang Domain, Nginx & SSL HTTPS Gratis

Agar API bisa diakses lewat domain dengan HTTPS (misalnya `https://api.domainanda.com`):

#### Langkah 1 — Arahkan DNS Domain
Di panel DNS domain Anda (Cloudflare DNS / Namecheap / Niagahoster / dll.), buat **A Record**:
- **Type:** `A`
- **Name:** `api` *(atau `@` untuk root domain)*
- **IPv4 address:** `IP_PUBLIK_VPS_ANDA`
- **Proxy status (jika pakai Cloudflare DNS):** bisa `DNS only` dulu saat menerbitkan SSL Certbot, lalu boleh diubah ke `Proxied` setelah SSL aktif.

#### Langkah 2 — Install & Konfigurasi Nginx

```bash
sudo apt install -y nginx

sudo cp /opt/comick-source-api/deploy/vps/nginx.conf /etc/nginx/sites-available/comick-source-api
# (Sesuaikan path jika repo Anda berada di ~/comick-source-api)

# Ganti api.example.com dengan domain Anda
sudo nano /etc/nginx/sites-available/comick-source-api
```

Aktifkan konfigurasi Nginx:

```bash
sudo ln -sf /etc/nginx/sites-available/comick-source-api /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl reload nginx
```

> File `deploy/vps/nginx.conf` sudah menonaktifkan `proxy_buffering off` dan mengatur `proxy_read_timeout 120s` agar streaming NDJSON pada `/api/search` (`source: "all"`) dan `/api/health` berjalan mulus.

#### Langkah 3 — Pasang SSL Gratis dengan Certbot

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d api.domainanda.com

# Verifikasi auto-renewal SSL berjalan normal
sudo certbot renew --dry-run
```

---

## 2. Deploy ke Cloudflare Workers

Proyek ini berjalan **native di Cloudflare Workers** (`src/worker.ts` + `wrangler.jsonc`) tanpa OpenNext atau adapter tambahan. Ukuran bundle hanya **~224 KB gzipped**.

### 2.1 Opsi A: Wrangler CLI

Prasyarat: **Node.js >= 20** dan akun Cloudflare (gratis).

#### Langkah 1 — Clone & Install Dependencies

```bash
git clone https://github.com/prisma-ui/comick-source-api.git
cd comick-source-api
npm install
```

#### Langkah 2 — Login ke Cloudflare

Di komputer/laptop dengan browser:
```bash
npx wrangler login
```

Jika menjalankan dari server/terminal **tanpa browser** (headless):
1. Buka **Cloudflare Dashboard → My Profile → API Tokens → Create Token**.
2. Pilih template **Edit Cloudflare Workers** lalu salin tokennya.
3. Export token di terminal:
   ```bash
   export CLOUDFLARE_API_TOKEN="token-anda-di-sini"
   npx wrangler whoami
   ```

#### Langkah 3 — *(Opsional)* Sesuaikan `wrangler.jsonc`

Edit `wrangler.jsonc` jika ingin mengubah nama Worker atau `CORS_ORIGIN`:

```jsonc
{
  "name": "comick-source-api",
  "main": "src/worker.ts",
  "compatibility_date": "2026-12-01",
  "compatibility_flags": ["nodejs_compat"],
  "vars": {
    "CORS_ORIGIN": "*"
  }
}
```

#### Langkah 4 — Tes Lokal & Deploy Live

```bash
# 1. Preview lokal di runtime Cloudflare Workers (workerd)
npm run cf:dev
# Buka http://127.0.0.1:8787/docs atau cek curl http://127.0.0.1:8787/api/ping

# 2. (Opsional) Dry-run untuk mengecek ukuran bundle sebelum deploy
npm run cf:dry-run

# 3. Deploy live ke Cloudflare Workers
npm run cf:deploy
```

Setelah sukses, Wrangler akan menampilkan URL live, misalnya:
`https://comick-source-api.<subdomain-anda>.workers.dev`

Melihat live logs & update:
```bash
# Pantau log request real-time
npx wrangler tail

# Update ke versi terbaru
git pull origin main
npm run cf:deploy
```

---

### 2.2 Opsi B: Auto-Deploy via Cloudflare Dashboard (GitHub)

Tanpa perlu menjalankan CLI secara manual — setiap kali ada `git push` ke `main`, Cloudflare otomatis deploy ulang:

1. Login ke [Cloudflare Dashboard](https://dash.cloudflare.com/).
2. Masuk ke **Workers & Pages → Create → Workers → Connect to Git**.
3. Hubungkan akun GitHub dan pilih repositori **`prisma-ui/comick-source-api`**.
4. Isi konfigurasi build:
   - **Project name:** `comick-source-api`
   - **Production branch:** `main`
   - **Build command:** `npm run typecheck` *(atau kosongkan)*
   - **Deploy command:** `npx wrangler deploy`
5. *(Opsional)* Tambahkan variable `CORS_ORIGIN` di bagian **Variables and Secrets**.
6. Klik **Save and Deploy**.

---

### 2.3 Pasang Custom Domain di Cloudflare

1. Buka **Cloudflare Dashboard → Workers & Pages → `comick-source-api`**.
2. Masuk ke tab **Settings → Domains & Routes → Add → Custom Domain**.
3. Masukkan domain Anda (misal `api.domainanda.com` — domain harus sudah terdaftar di Cloudflare).
4. Cloudflare otomatis menerbitkan SSL dan menghubungkan domain ke Worker dalam hitungan detik.

---

### 2.4 Perbedaan Paket Cloudflare Free vs Paid

| Aspek | Cloudflare Free | Cloudflare Paid ($5/bln) | VPS (Docker / PM2) |
| --- | --- | --- | --- |
| **Bundle size** | Max 3 MiB *(pakai ~0.22 MiB)* | Max 10 MiB *(pakai ~0.22 MiB)* | Tidak terbatas |
| **Request / hari** | 100.000 / hari | 10 juta / bulan | Tidak terbatas |
| **Outbound fetch / request** | **Max 50 subrequest** | **10.000 subrequest** | **Tidak terbatas** |
| **Single-source API** (`/sources`, `/chapters`, `/search` 1 source) | Lancar | Lancar | Lancar |
| **Multi-source API** (`/search` `"source": "all"` & `/health` 61 source) | Bisa kena batas 50 subrequest | Lancar | **Terbaik** |

---

## 3. Konfigurasi Environment Variables

| Variable | Default | Berlaku di | Keterangan |
| --- | --- | --- | --- |
| `PORT` | `3000` | VPS (Docker/PM2/systemd) | Port HTTP server |
| `HOSTNAME` | `0.0.0.0` | VPS (Docker/PM2/systemd) | Interface bind (`127.0.0.1` jika di belakang Nginx lokal) |
| `CORS_ORIGIN` | `*` | VPS & Cloudflare Workers | Origin yang diizinkan, pisahkan koma jika lebih dari satu (contoh: `https://app.com,https://admin.com`) |
| `PM2_INSTANCES` | `1` | VPS (PM2) | Jumlah worker PM2 (`>1` otomatis mengaktifkan cluster mode) |

---

## 4. Verifikasi API Setelah Deploy

Ganti `BASE_URL` dengan URL VPS (`http://127.0.0.1:3000` / `https://api.domainanda.com`) atau URL Workers Anda:

```bash
BASE_URL="http://127.0.0.1:3000"

# 1. Cek server hidup (harus HTTP 200)
curl -i "$BASE_URL/api/ping"

# 2. Cek jumlah source aktif (harus 61)
curl -s "$BASE_URL/api/sources" | head -c 300 && echo ""

# 3. Tes pencarian 1 source
curl -s -X POST "$BASE_URL/api/search" \
  -H "Content-Type: application/json" \
  -d '{"query":"solo leveling","source":"mangadex"}' | head -c 300 && echo ""

# 4. Tes Swagger UI di browser
# Buka: $BASE_URL/docs
```

---

## 5. Troubleshooting

- **Error `EADDRINUSE: address already in use :::3000` di VPS**
  Port `3000` sedang dipakai proses lain. Ubah `PORT=3001` di `.env` (dan ubah `proxy_pass http://127.0.0.1:3001;` di Nginx), atau cek proses yang memakai port dengan `sudo ss -tulpn | grep 3000`.
- **Streaming `/api/search` (`source: "all"`) tidak muncul bertahap di belakang Nginx**
  Pastikan `proxy_buffering off;` dan `proxy_read_timeout 120s;` aktif di `/etc/nginx/sites-available/comick-source-api`, lalu jalankan `sudo nginx -t && sudo systemctl reload nginx`.
- **Error CORS saat dipanggil dari frontend browser**
  Pastikan `CORS_ORIGIN` diset ke `*` atau menyertakan origin frontend lengkap dengan protokolnya (contoh: `https://webanda.com`, tanpa garis miring `/` di akhir).
- **Error `Too many subrequests` di Cloudflare Workers Free**
  Terjadi jika memanggil `/api/search` dengan `"source": "all"` atau `/api/health` (61 source melebihi batas 50 subrequest paket Free). Solusi: kirim `"source"` spesifik per request di Cloudflare Free, atau deploy ke **VPS** / upgrade ke **Workers Paid**.
