"""
Petaniku: integrasi Gemini untuk Tanya AI (streaming SSE) dan Cuaca.

Pasang:
  1. pip install google-genai httpx
  2. Tambahkan di backend/.env:
       GEMINI_API_KEY=isi_kunci_anda
       GEMINI_MODEL=gemini-2.5-flash     # ganti ke model Gemini yang Anda pakai
  3. Simpan file ini di backend/gemini_routes.py, lalu di server.py:
       from gemini_routes import router as gemini_router
       app.include_router(gemini_router)
Kunci API hanya boleh ada di server, jangan pernah di kode aplikasi mobile.
"""
import json
import os
import uuid
from typing import Optional

import httpx
from fastapi import APIRouter
from fastapi.responses import StreamingResponse
from google import genai
from google.genai import types
from pydantic import BaseModel

router = APIRouter(prefix="/api")

MODEL = os.environ.get("GEMINI_MODEL", "gemini-2.5-flash")
_client: Optional[genai.Client] = None


def client() -> genai.Client:
    global _client
    if _client is None:
        _client = genai.Client(api_key=os.environ["GEMINI_API_KEY"])
    return _client


SYSTEM = (
    "Kamu adalah asisten pertanian untuk petani di Indonesia. Jawab dalam bahasa "
    "Indonesia yang sederhana, praktis, dan singkat. Beri langkah bernomor bila perlu. "
    "Sebut dosis dengan hati-hati dan sarankan konsultasi ke penyuluh pertanian "
    "setempat untuk hal berisiko seperti pestisida. Jika tidak yakin, katakan terus terang."
)

# Riwayat percakapan di memori (hilang saat server restart).
# Untuk produksi, simpan ke MongoDB per session_id.
SESSIONS: dict[str, list[types.Content]] = {}
MAX_TURNS = 20


class ChatRequest(BaseModel):
    message: str
    session_id: Optional[str] = None


def sse(payload: dict) -> str:
    return f"data: {json.dumps(payload, ensure_ascii=False)}\n\n"


@router.post("/chat")
async def chat(req: ChatRequest):
    sid = req.session_id or uuid.uuid4().hex
    history = SESSIONS.setdefault(sid, [])
    history.append(types.Content(role="user", parts=[types.Part(text=req.message)]))
    del history[:-MAX_TURNS]

    async def stream():
        answer = ""
        try:
            async for chunk in await client().aio.models.generate_content_stream(
                model=MODEL,
                contents=history,
                config=types.GenerateContentConfig(system_instruction=SYSTEM, temperature=0.4),
            ):
                if chunk.text:
                    answer += chunk.text
                    yield sse({"delta": chunk.text})
            history.append(types.Content(role="model", parts=[types.Part(text=answer)]))
            yield sse({"done": True, "session_id": sid})
        except Exception:
            history.pop()  # buang pesan user yang gagal dijawab
            yield sse({"error": "Asisten sedang bermasalah. Coba lagi sebentar."})

    return StreamingResponse(
        stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


# ---------- Cuaca: data dari Open-Meteo, saran tanam dari Gemini ----------

WMO = {
    0: "Cerah", 1: "Cerah berawan", 2: "Berawan sebagian", 3: "Berawan",
    45: "Berkabut", 48: "Berkabut", 51: "Gerimis ringan", 53: "Gerimis",
    55: "Gerimis lebat", 61: "Hujan ringan", 63: "Hujan sedang", 65: "Hujan lebat",
    80: "Hujan lokal ringan", 81: "Hujan lokal sedang", 82: "Hujan lokal lebat",
    95: "Badai petir", 96: "Badai petir disertai es", 99: "Badai petir lebat",
}


@router.get("/cuaca")
async def cuaca(lokasi: str = "Bandung"):
    async with httpx.AsyncClient(timeout=15) as http:
        geo = (
            await http.get(
                "https://geocoding-api.open-meteo.com/v1/search",
                params={"name": lokasi.split(",")[0].strip(), "count": 1, "language": "id"},
            )
        ).json()
        if not geo.get("results"):
            return {"error": f"Lokasi “{lokasi}” tidak ditemukan."}
        g = geo["results"][0]
        w = (
            await http.get(
                "https://api.open-meteo.com/v1/forecast",
                params={
                    "latitude": g["latitude"],
                    "longitude": g["longitude"],
                    "current": "temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code",
                    "daily": "precipitation_probability_max",
                    "timezone": "auto",
                    "forecast_days": 3,
                },
            )
        ).json()

    cur = w["current"]
    data = {
        "lokasi": f'{g["name"]}, {g.get("admin1", "")}'.strip(", "),
        "suhu": cur["temperature_2m"],
        "kondisi": WMO.get(cur["weather_code"], "Tidak diketahui"),
        "kelembapan": cur["relative_humidity_2m"],
        "angin": cur["wind_speed_10m"],
        "hujan": w["daily"]["precipitation_probability_max"][0],
        "hujan_3_hari": w["daily"]["precipitation_probability_max"],
    }

    try:
        r = await client().aio.models.generate_content(
            model=MODEL,
            contents=(
                "Data cuaca hari ini: " + json.dumps(data, ensure_ascii=False) + ". "
                "Beri saran kerja di kebun dalam satu atau dua kalimat bahasa Indonesia, "
                "misalnya kapan menunda pemupukan atau penyemprotan."
            ),
            config=types.GenerateContentConfig(system_instruction=SYSTEM, temperature=0.3),
        )
        data["saran"] = (r.text or "").strip()
    except Exception:
        data["saran"] = ""  # cuaca tetap tampil walau Gemini gagal
    return data
