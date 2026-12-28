import cors from "cors";
import express from "express";
import { zabiljeziManagementSync, predajKuhinjiSync } from "./clients/kitchenHttp";
import { listMenuGrpc, validateItemsGrpc } from "./clients/managementGrpc";
import {
  createNarudzba,
  getJelovnikCache,
  getNarudzbe,
  oznaciPredanoKuhinji,
  pingDatabase,
  upsertJelovnikCache,
  validateFromCache,
} from "./db/repository";
import { setupDatabase } from "./db/setup";
import { consumeEvents, isAsyncMode, publishEvent } from "./messaging/rabbit";
import type { NovaNarudzba } from "./types";

const app = express();
const port = Number(process.env.PORT) || 3002;
const mode = (process.env.COMMUNICATION_MODE ?? "sync").toLowerCase();

app.use(cors());
app.use(express.json());

app.get("/", (_req, res) => {
  res.json({
    servis: "waiter-service",
    uloga: "konobari",
    komunikacija: mode,
    rute: ["/health", "/jelovnik", "/narudzbe"],
  });
});

app.get("/health", async (_req, res) => {
  try {
    await pingDatabase();
    res.json({
      status: "ok",
      servis: "waiter",
      db: "connected",
      komunikacija: mode,
      vrijeme: new Date().toISOString(),
    });
  } catch {
    res.status(503).json({
      status: "error",
      servis: "waiter",
      db: "disconnected",
      vrijeme: new Date().toISOString(),
    });
  }
});

app.post("/jelovnik/sync", async (_req, res) => {
  try {
    const jelovnik = await listMenuGrpc();
    await upsertJelovnikCache(jelovnik);
    res.json({ azurirano: jelovnik.length });
  } catch {
    res.status(503).json({
      greska: "Management (gRPC) nedostupan — koristi se postojeći cache.",
    });
  }
});

app.get("/jelovnik", async (_req, res) => {
  try {
    let jelovnik = await getJelovnikCache();
    if (jelovnik.length === 0) {
      try {
        const remote = await listMenuGrpc();
        await upsertJelovnikCache(remote);
        jelovnik = remote;
      } catch {
        res.status(503).json({
          greska: "Jelovnik prazan i management nedostupan.",
        });
        return;
      }
    }
    res.json(jelovnik);
  } catch {
    res.status(500).json({ greska: "Greška pri dohvaćanju jelovnika." });
  }
});

app.get("/narudzbe", async (_req, res) => {
  try {
    res.json(await getNarudzbe());
  } catch {
    res.status(500).json({ greska: "Greška pri dohvaćanju narudžbi." });
  }
});

app.post("/narudzbe", async (req, res) => {
  const tijelo = req.body as NovaNarudzba;
  const imeStola = tijelo.ime_stola?.trim();

  if (!imeStola || !Array.isArray(tijelo.stavke)) {
    res.status(400).json({ greska: "Neispravna narudžba." });
    return;
  }

  const ulaz = tijelo.stavke.map((s) => ({
    jeloId: Number(s.jeloId),
    kolicina: Number(s.kolicina),
  }));

  let validacija: Awaited<ReturnType<typeof validateItemsGrpc>>;
  let izvor = "grpc";

  try {
    validacija = await validateItemsGrpc(ulaz);
  } catch {
    validacija = await validateFromCache(ulaz);
    izvor = "cache";
  }

  if (!validacija.valid) {
    res.status(400).json({ greska: validacija.poruka });
    return;
  }

  try {
    const narudzba = await createNarudzba(tijelo, validacija.stavke, validacija.ukupno);

    let kuhinja: { ok: boolean; poruka: string };
    if (isAsyncMode()) {
      await publishEvent("order.created", {
        narudzbaId: narudzba.id,
        imeStola: narudzba.ime_stola,
        ukupno: narudzba.ukupno,
        stavke: narudzba.stavke.map((s) => ({
          jeloId: s.jeloId,
          naziv: s.naziv,
          kolicina: s.kolicina,
        })),
      });
      kuhinja = { ok: true, poruka: "Event order.created objavljen (async)." };
      await oznaciPredanoKuhinji(narudzba.id);
    } else {
      kuhinja = await predajKuhinjiSync({
        narudzbaId: narudzba.id,
        imeStola: narudzba.ime_stola,
        stavke: narudzba.stavke.map((s) => ({
          jeloId: s.jeloId,
          naziv: s.naziv,
          kolicina: s.kolicina,
        })),
      });
      if (kuhinja.ok) {
        await oznaciPredanoKuhinji(narudzba.id);
      }
      await zabiljeziManagementSync({
        narudzbaId: narudzba.id,
        imeStola: narudzba.ime_stola,
        ukupno: narudzba.ukupno,
      });
    }

    res.status(201).json({
      ...narudzba,
      predano_kuhinji: kuhinja.ok || isAsyncMode(),
      validacija_izvor: izvor,
      kuhinja,
      komunikacija: mode,
    });
  } catch {
    res.status(500).json({ greska: "Greška pri spremanju narudžbe." });
  }
});

async function start() {
  await setupDatabase();

  try {
    const jelovnik = await listMenuGrpc();
    await upsertJelovnikCache(jelovnik);
  } catch {
    console.warn("Početni sync jelovnika nije uspio — koristit će se cache ili retry.");
  }

  if (isAsyncMode()) {
    await consumeEvents("menu.updated", "waiter.menu.updated", async (payload) => {
      const data = payload as {
        jelovnik: { id: number; naziv: string; kategorija: string; cijena: number }[];
      };
      await upsertJelovnikCache(data.jelovnik);
    });
  }

  app.listen(port, () => {
    console.log(`Waiter HTTP na ${port}, način=${mode}`);
  });
}

start().catch((error) => {
  console.error(error);
  process.exit(1);
});