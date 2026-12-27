# Panduan Deployment — Comick Source API (Hono)

Proyek ini berjalan native di **VPS** (`@hono/node-server` + single-file `dist/server.mjs`) dan **Cloudflare Workers** (`src/worker.ts` langsung tanpa adapter tambahan).

---

## 1. Deploy ke VPS

### Opsi A: Docker Compose (Paling Praktis & Ringan)

Image runtime hanya berisi `node:22-alpine` + 1 file `server.mjs` (~1.7 MB, tanpa `node_modules`):

```bash
cp .env.example .env
docker compose up -d --build
```

Atau jalankan skrip otomatis:

```bash
./deploy/vps/deploy.sh --docker
```

Verifikasi:
```bash
curl http://127.0.0.1:3000/api/ping
```

### Opsi B: Node.js + PM2 (Tanpa Docker)

Pastikan Node.js 20+ dan PM2 (`npm i -g pm2`) sudah terpasang:

```bash
npm ci
npm run build
pm2 start ecosystem.config.cjs
pm2 save
pm2 startup
```

Atau:
```bash
./deploy/vps/deploy.sh --pm2
```

Untuk VPS multi-core, aktifkan cluster mode:
```bash
PM2_INSTANCES=2 pm2 start ecosystem.config.cjs
```

### Opsi C: systemd (Ubuntu / Debian)

```bash
sudo mkdir -p /opt/comick-source-api
# Salin proyek ke /opt/comick-source-api, lalu:
cd /opt/comick-source-api
npm ci
npm run build

sudo cp deploy/vps/comick-source-api.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now comick-source-api
sudo systemctl status comick-source-api
```

### Reverse Proxy Nginx + SSL

```bash
sudo cp deploy/vps/nginx.conf /etc/nginx/sites-available/comick-source-api
# Ubah server_name sesuai domain Anda
sudo ln -s /etc/nginx/sites-available/comick-source-api /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx

# Pasang SSL gratis via Certbot
sudo certbot --nginx -d api.example.com
```

---

## 2. Deploy ke Cloudflare Workers

```bash
npm install
npx wrangler login

# Preview lokal di runtime Cloudflare Workers (workerd)
npm run cf:dev

# Deploy ke Cloudflare Workers
npm run cf:deploy
```

- **Ukuran bundle:** ~240 KB gzipped (aman jauh di bawah batas 3 MiB paket Free).
- **Catatan batas subrequest Cloudflare:** Paket Workers **Free** membatasi 50 outbound fetch per request (Workers Paid: 10.000; VPS: **tanpa batas**). Untuk endpoint single-source (`/api/sources`, `/api/chapters`, `/api/frontpage`, `/api/proxy/html`, `/api/search` 1 source) paket Free sudah cukup; untuk `/api/search` dengan `"source": "all"` atau `/api/health` penuh gunakan VPS atau Workers Paid.

---

## Environment Variables

Lihat `.env.example`:

| Variable | Default | Keterangan |
| --- | --- | --- |
| `PORT` | `3000` | Port server VPS |
| `HOSTNAME` | `0.0.0.0` | Host bind server VPS |
| `CORS_ORIGIN` | `*` | Origin yang diizinkan (pisahkan koma jika lebih dari satu) |
| `PM2_INSTANCES` | `1` | Jumlah worker PM2 (`>1` mengaktifkan cluster mode) |
