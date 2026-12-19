window.PETANIKU_API = "https://petaniku-api.nandicahyana18.workers.dev";
if (!r.ok || !r.body) throw new Error("gemini " + r.status);
if (!r.ok || !r.body) throw new Error("gemini " + r.status + " " + (await r.text()).slice(0, 300));
    } catch {
      await w.write(sse({ error: "Asisten sedang bermasalah. Coba lagi sebentar." }));
          } catch (e) {
      await w.write(sse({ error: "Asisten bermasalah: " + String(e.message || e).slice(0, 350) }));
