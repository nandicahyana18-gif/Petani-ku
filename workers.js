// Rahasia yang diisi di Cloudflare: GEMINI_API_KEY. Opsional: GEMINI_MODEL, ALLOWED_ORIGIN.
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                return json({ error: "Tidak ditemukan                                                                                                                                                                                                                                                                                                                                                                                                          // Petaniku API untuk Cloudflare Workers: chat AI (streaming) dan cuaca dengan Gemini.
// Rahasia yang diisi di Cloudflare: GEMINI_API_KEY. Opsional: GEMINI_MODEL, ALLOWED_ORIGIN.
const BASE = "https://generativelanguage.googleapis.com/v1beta/models";
const SYSTEM =
  "Kamu adalah asisten pertanian untuk petani di Indonesia. Jawab dalam bahasa Indonesia yang sederhana, praktis, dan singkat. " +
  "Beri langkah bernomor bila perlu. Sebut dosis dengan hati-hati dan sarankan konsultasi ke penyuluh pertanian setempat " +
  "untuk hal berisiko seperti pestisida. Jika tidak yakin, katakan terus terang.";
const WMO = {
  0: "Cerah",
  1: "Cerah berawan",
  2: "Berawan sebagian",
  3: "Berawan",
  45: "Berkabut",
  48: "Berkabut",
  51: "Gerimis ringan",
  53: "Gerimis",
  55: "Gerimis lebat",
  61: "Hujan ringan",
  63: "Hujan sedang",
  65: "Hujan lebat",
  80: "Hujan lokal ringan",
  81: "Hujan lokal sedang",
  82: "Hujan lokal lebat",
  95: "Badai petir",
  96: "Badai petir disertai es",
  99: "Badai petir lebat",
};
const enc = new TextEncoder(),
  dec = new TextDecoder();
const sse = (o) => enc.encode("data: " + JSON.stringify(o) + "\n\n");
const model = (env) => env.GEMINI_MODEL || "gemini-2.5-flash";
const cors = (env) => ({
  "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN || "*",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
});
const json = (o, status, env) =>
  new Response(JSON.stringify(o), {
    status: status || 200,
    headers: { ...cors(env), "Content-Type": "application/json" },
  });

function toContents(history, message) {
  const h = (Array.isArray(history) ? history : [])
    .slice(-10)
    .filter(
      (m) =>
        m &&
        (m.r === "user" || m.r === "assistant") &&
        typeof m.c === "string" &&
        m.c
    )
    .map((m) => ({
      role: m.r === "user" ? "user" : "model",
      parts: [{ text: m.c.slice(0, 2000) }],
    }));
  while (h.length && h[0].role !== "user") h.shift();
  h.push({ role: "user", parts: [{ text: message }] });
  return h;
}

async function chat(request, env) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Permintaan tidak valid." }, 400, env);
  }
  const message = String(body.message || "")
    .trim()
    .slice(0, 500);
  if (!message) return json({ error: "Pesan kosong." }, 400, env);
  const sid = body.session_id || crypto.randomUUID();
  const { readable, writable } = new TransformStream();
  const w = writable.getWriter();
  (async () => {
    try {
      const r = await fetch(
        `${BASE}/${model(env)}:streamGenerateContent?alt=sse`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": env.GEMINI_API_KEY,
          },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: SYSTEM }] },
            contents: toContents(body.history, message),
            generationConfig: { temperature: 0.4 },
          }),
        }
      );
      if (!r.ok || !r.body) throw new Error("gemini " + r.status);
      const rd = r.body.getReader();
      let buf = "";
      for (;;) {
        const { done, value } = await rd.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop();
        for (const ln of lines) {
          if (!ln.startsWith("data:")) continue;
          try {
            const j = JSON.parse(ln.slice(5));
            const t = (j.candidates?.[0]?.content?.parts || [])
              .map((p) => p.text || "")
              .join("");
            if (t) await w.write(sse({ delta: t }));
          } catch {}
        }
      }
      await w.write(sse({ done: true, session_id: sid }));
    } catch {
      await w.write(
        sse({ error: "Asisten sedang bermasalah. Coba lagi sebentar." })
      );
    } finally {
      await w.close();
    }
  })();
  return new Response(readable, {
    headers: {
      ...cors(env),
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
    },
  });
}

async function cuaca(url, env) {
  const lok = (url.searchParams.get("lokasi") || "Bandung")
    .split(",")[0]
    .trim();
  const geo = await (
    await fetch(
      "https://geocoding-api.open-meteo.com/v1/search?count=1&language=id&name=" +
        encodeURIComponent(lok)
    )
  ).json();
  const g = geo.results && geo.results[0];
  if (!g)
    return json({ error: "Lokasi “" + lok + "” tidak ditemukan." }, 404, env);
  const w = await (
    await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${g.latitude}&longitude=${g.longitude}` +
        "&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code&daily=precipitation_probability_max&timezone=auto&forecast_days=3"
    )
  ).json();
  const c = w.current;
  const data = {
    lokasi: g.name + (g.admin1 ? ", " + g.admin1 : ""),
    suhu: c.temperature_2m,
    kondisi: WMO[c.weather_code] || "Tidak diketahui",
    kelembapan: c.relative_humidity_2m,
    angin: c.wind_speed_10m,
    hujan: w.daily.precipitation_probability_max[0],
    hujan_3_hari: w.daily.precipitation_probability_max,
    saran: "",
  };
  try {
    const r = await fetch(`${BASE}/${model(env)}:generateContent`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": env.GEMINI_API_KEY,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM }] },
        contents: [
          {
            role: "user",
            parts: [
              {
                text:
                  "Data cuaca hari ini: " +
                  JSON.stringify(data) +
                  ". Beri saran kerja di kebun dalam satu atau dua kalimat bahasa Indonesia, misalnya kapan menunda pemupukan atau penyemprotan.",
              },
            ],
          },
        ],
        generationConfig: { temperature: 0.3 },
      }),
    });
    const j = await r.json();
    data.saran = (j.candidates?.[0]?.content?.parts || [])
      .map((p) => p.text || "")
      .join("")
      .trim();
  } catch {}
  return json(data, 200, env);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS")
      return new Response(null, { status: 204, headers: cors(env) });
    try {
      if (url.pathname === "/api/health")
        return json({ status: "ok" }, 200, env);
      if (url.pathname === "/api/chat" && request.method === "POST")
        return await chat(request, env);
      if (url.pathname === "/api/cuaca") return await cuaca(url, env);
      return json({ error: "Tidak ditemukan." }, 404, env);
    } catch {
      return json({ error: "Terjadi kesalahan di server." }, 500, env);
    }
  },
};                                                                                                      return json({ e
