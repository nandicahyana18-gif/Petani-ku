import os

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

load_dotenv()

from gemini_routes import router as gemini_router  # noqa: E402

app = FastAPI(title="Petaniku API")

# ALLOWED_ORIGINS: daftar asal yang boleh memanggil API, dipisah koma. "*" = semua.
origins = [o.strip() for o in os.environ.get("ALLOWED_ORIGINS", "*").split(",") if o.strip()]
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["*"], allow_headers=["*"])


@app.get("/api/health")
def health():
    return {"status": "ok"}


app.include_router(gemini_router)
