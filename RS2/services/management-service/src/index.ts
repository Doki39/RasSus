import cors from "cors";
import express from "express";
import {
  createJelo,
  getIzvjestaj,
  getJeloById,
  getJelovnik,
  pingDatabase,
  zabiljeziNarudzbu,
} from "./db/repository";
import { setupDatabase } from "./db/setup";
import { startGrpcServer } from "./grpc/server";
import { consumeEvents, isAsyncMode, publishEvent } from "./messaging/rabbit";
import type { NovoJelo } from "./types";

const app = express();
const httpPort = Number(process.env.PORT) || 3001;
const grpcPort = Number(process.env.GRPC_PORT) || 50051;
const mode = (process.env.COMMUNICATION_MODE ?? "sync").toLowerCase();

app.use(cors());
app.use(express.json());

app.get("/", (_req, res) => {
  res.json({
    servis: "management-service",
    uloga: "menadžment",
    komunikacija: mode,
    rute: ["/health", "/jelovnik", "/izvjestaji"],
    grpc: ["ListMenu", "GetDish", "ValidateItems"],
  });
});

app.get("/health", async (_req, res) => {
  try {
    await pingDatabase();
    res.json({
      status: "ok",
      servis: "management",
      db: "connected",
      komunikacija: mode,
      vrijeme: new Date().toISOString(),
    });
  } catch {
    res.status(503).json({
      status: "error",
      servis: "management",
      db: "disconnected",
      vrijeme: new Date().toISOString(),
    });
  }
});

app.get("/jelovnik", async (_req, res) => {
  try {
    res.json(await getJelovnik());
  } catch {
    res.status(500).json({ greska: "Greška pri dohvaćanju jelovnika." });
  }
});

app.get("/jelovnik/:id", async (req, res) => {
  try {
    const jelo = await getJeloById(Number(req.params.id));
    if (!jelo) {
      res.status(404).json({ greska: "Stavka nije pronađena." });
      return;
    }
    res.json(jelo);
  } catch {
    res.status(500).json({ greska: "Greška pri dohvaćanju stavke." });
  }
});

app.post("/jelovnik", async (req, res) => {
  const tijelo = req.body as NovoJelo;
  if (!tijelo.naziv?.trim() || !tijelo.kategorija?.trim() || Number(tijelo.cijena) <= 0) {
    res.status(400).json({ greska: "Neispravno jelo." });
    return;
  }
  try {
    const jelo = await createJelo({
      naziv: tijelo.naziv,
      kategorija: tijelo.kategorija,
      cijena: Number(tijelo.cijena),
    });
    const jelovnik = await getJelovnik();
    await publishEvent("menu.updated", { jelovnik });
    res.status(201).json(jelo);
  } catch {
    res.status(500).json({ greska: "Greška pri dodavanju jela." });
  }
});

app.get("/izvjestaji", async (_req, res) => {
  try {
    res.json(await getIzvjestaj());
  } catch {
    res.status(500).json({ greska: "Greška pri izvještaju." });
  }
});

app.post("/internal/narudzba-zapis", async (req, res) => {
  const { narudzbaId, imeStola, ukupno } = req.body as {
    narudzbaId: number;
    imeStola: string;
    ukupno: number;
  };
  if (!narudzbaId || !imeStola?.trim()) {
    res.status(400).json({ greska: "Neispravan zapis." });
    return;
  }
  try {
    await zabiljeziNarudzbu(narudzbaId, imeStola.trim(), Number(ukupno));
    res.status(201).json({ ok: true });
  } catch {
    res.status(500).json({ greska: "Greška pri zapisu." });
  }
});

async function start() {
  await setupDatabase();
  startGrpcServer(grpcPort);

  if (isAsyncMode()) {
    await consumeEvents("order.created", "management.order.created", async (payload) => {
      const data = payload as { narudzbaId: number; imeStola: string; ukupno: number };
      await zabiljeziNarudzbu(data.narudzbaId, data.imeStola, data.ukupno);
    });
  }

  app.listen(httpPort, () => {
    console.log(`Management HTTP na ${httpPort}, način=${mode}`);
  });
}

start().catch((error) => {
  console.error(error);
  process.exit(1);
});