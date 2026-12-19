# Petaniku

Aplikasi untuk petani: buku tani, catatan harga pasar, cuaca, dan Tanya AI dengan Gemini. Semua gratis dan tanpa kartu.

- `web/` : aplikasi web yang bisa dipasang di layar utama HP (PWA), dipublikasikan lewat GitHub Pages.
- `worker/worker.js` : server kecil di Cloudflare Workers yang memegang kunci Gemini dan mengambil cuaca.

## 1. Cloudflare Worker (backend)

1. Daftar di dash.cloudflare.com.
2. Buka **Workers & Pages**, pilih **Create**, lalu **Create Worker**. Beri nama `petaniku-api` dan klik **Deploy**.
3. Klik **Edit code**, hapus semua isinya, tempel seluruh isi `worker/worker.js`, lalu **Deploy**.
4. Buka **Settings**, **Variables and Secrets**, klik **Add**. Pilih tipe **Secret**, nama `GEMINI_API_KEY`, isi dengan kunci dari aistudio.google.com, lalu **Deploy**.
5. Buka `https://petaniku-api.SUBDOMAIN-ANDA.workers.dev/api/health`. Harus muncul `{"status":"ok"}`.

## 2. Hubungkan web

Isi `web/config.js` dengan alamat Worker tadi (tanpa garis miring di akhir dan tanpa `/api`).

## 3. GitHub

```bash
git init
git add .
git commit -m "Petaniku"
git branch -M main
git remote add origin https://github.com/USERNAME/petaniku.git
git push -u origin main
```

Di repo, buka **Settings**, **Pages**, dan pilih sumber **GitHub Actions**. Aplikasi tersedia di `https://USERNAME.github.io/petaniku/`.

## 4. Pasang di HP

Buka alamat itu di Chrome Android, lalu pilih **Instal aplikasi**.

Jangan pernah menaruh kunci Gemini di file repo. Kunci hanya di Cloudflare.
