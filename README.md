# Petaniku API

Backend FastAPI untuk aplikasi Petaniku: chat pertanian (streaming) dan cuaca, ditenagai Gemini.

| Endpoint | Fungsi |
| --- | --- |
| `GET /api/health` | Cek server hidup |
| `POST /api/chat` | Body `{message, session_id?}`, balasan SSE (`delta`, `done`, `error`) |
| `GET /api/cuaca?lokasi=Bandung` | Cuaca (Open-Meteo) dan saran tanam (Gemini) |

## Jalankan di komputer

```bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env        # lalu isi GEMINI_API_KEY
uvicorn main:app --reload
```

## Unggah ke GitHub

1. Buat repo kosong di github.com (tanpa README), misalnya `petaniku-backend`.
2. Di folder ini:

```bash
git init
git add .
git commit -m "Petaniku API dengan Gemini"
git branch -M main
git remote add origin https://github.com/USERNAME/petaniku-backend.git
git push -u origin main
```

Jangan pernah meng-commit file `.env`. File itu sudah ada di `.gitignore`.

## Deploy di Render

1. Masuk ke render.com, pilih **New**, lalu **Blueprint**, dan hubungkan repo GitHub tadi.
2. Render membaca `render.yaml`. Isi `GEMINI_API_KEY` saat diminta.
3. Setelah selesai, buka `https://NAMA-ANDA.onrender.com/api/health`. Harus muncul `{"status":"ok"}`.
4. Tes chat:

```bash
curl -N -X POST https://NAMA-ANDA.onrender.com/api/chat \
  -H "Content-Type: application/json" \
  -d '{"message":"Cara atasi wereng di padi?"}'
```

Setiap kali Anda `git push` ke `main`, Render otomatis deploy ulang. GitHub Actions menjalankan pemeriksaan dasar di `.github/workflows/ci.yml`.

Paket gratis Render tertidur saat tidak dipakai, jadi permintaan pertama bisa lambat sekitar satu menit.

## Hubungkan ke aplikasi

Arahkan URL backend di aplikasi mobile ke `https://NAMA-ANDA.onrender.com`. Setelah domain final, ubah `ALLOWED_ORIGINS` di Render dari `*` ke asal yang diizinkan.
