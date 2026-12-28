"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const cors_1 = __importDefault(require("cors"));
const express_1 = __importDefault(require("express"));
const repository_1 = require("./db/repository");
const setup_1 = require("./db/setup");
const waiterHttp_1 = require("./clients/waiterHttp");
const server_1 = require("./grpc/server");
const rabbit_1 = require("./messaging/rabbit");
const app = (0, express_1.default)();
const httpPort = Number(process.env.PORT) || 3001;
const grpcPort = Number(process.env.GRPC_PORT) || 50051;
app.use((0, cors_1.default)());
app.use(express_1.default.json());
app.get("/", async (_req, res) => {
    res.json({
        servis: "management-service",
        uloga: "menadžment",
        komunikacija: await (0, repository_1.getKomunikacijaMode)(),
        rute: ["/health", "/jelovnik", "/izvjestaji", "/postavke/komunikacija"],
        grpc: ["ListMenu", "GetDish", "ValidateItems"],
    });
});
app.get("/health", async (_req, res) => {
    try {
        await (0, repository_1.pingDatabase)();
        res.json({
            status: "ok",
            servis: "management",
            db: "connected",
            komunikacija: await (0, repository_1.getKomunikacijaMode)(),
            vrijeme: new Date().toISOString(),
        });
    }
    catch {
        res.status(503).json({
            status: "error",
            servis: "management",
            db: "disconnected",
            vrijeme: new Date().toISOString(),
        });
    }
});
app.get("/postavke/komunikacija", async (_req, res) => {
    try {
        res.json({ mode: await (0, repository_1.getKomunikacijaMode)() });
    }
    catch {
        res.status(500).json({ greska: "Greška pri čitanju postavke." });
    }
});
app.put("/postavke/komunikacija", async (req, res) => {
    const mode = req.body?.mode;
    if (mode !== "sync" && mode !== "async") {
        res.status(400).json({ greska: "mode mora biti 'sync' ili 'async'." });
        return;
    }
    try {
        const spremljeno = await (0, repository_1.setKomunikacijaMode)(mode);
        await (0, rabbit_1.publishEvent)("settings.komunikacija", { mode: spremljeno });
        res.json({ mode: spremljeno });
    }
    catch {
        res.status(500).json({ greska: "Greška pri spremanju postavke." });
    }
});
app.get("/jelovnik", async (_req, res) => {
    try {
        res.json(await (0, repository_1.getJelovnik)());
    }
    catch {
        res.status(500).json({ greska: "Greška pri dohvaćanju jelovnika." });
    }
});
app.get("/jelovnik/:id", async (req, res) => {
    try {
        const jelo = await (0, repository_1.getJeloById)(Number(req.params.id));
        if (!jelo) {
            res.status(404).json({ greska: "Stavka nije pronađena." });
            return;
        }
        res.json(jelo);
    }
    catch {
        res.status(500).json({ greska: "Greška pri dohvaćanju stavke." });
    }
});
async function propagirajJelovnik(jelovnik) {
    const pushano = await (0, waiterHttp_1.pushJelovnikNaKonobare)(jelovnik);
    if (!pushano) {
        console.warn("HTTP push jelovnika na konobare nije uspio — pokušaj RabbitMQ event.");
    }
    await (0, rabbit_1.publishEvent)("menu.updated", { jelovnik });
}
app.post("/jelovnik", async (req, res) => {
    const tijelo = req.body;
    if (!tijelo.naziv?.trim() || !tijelo.kategorija?.trim() || Number(tijelo.cijena) <= 0) {
        res.status(400).json({ greska: "Neispravno jelo." });
        return;
    }
    try {
        const jelo = await (0, repository_1.createJelo)({
            naziv: tijelo.naziv,
            kategorija: tijelo.kategorija,
            cijena: Number(tijelo.cijena),
        });
        const jelovnik = await (0, repository_1.getJelovnik)();
        await propagirajJelovnik(jelovnik);
        res.status(201).json(jelo);
    }
    catch {
        res.status(500).json({ greska: "Greška pri dodavanju jela." });
    }
});
app.get("/izvjestaji", async (_req, res) => {
    try {
        res.json(await (0, repository_1.getIzvjestaj)());
    }
    catch {
        res.status(500).json({ greska: "Greška pri izvještaju." });
    }
});
app.post("/internal/narudzba-zapis", async (req, res) => {
    const { narudzbaId, imeStola, ukupno } = req.body;
    if (!narudzbaId || !imeStola?.trim()) {
        res.status(400).json({ greska: "Neispravan zapis." });
        return;
    }
    try {
        await (0, repository_1.zabiljeziNarudzbu)(narudzbaId, imeStola.trim(), Number(ukupno));
        res.status(201).json({ ok: true });
    }
    catch {
        res.status(500).json({ greska: "Greška pri zapisu." });
    }
});
async function start() {
    await (0, setup_1.setupDatabase)();
    (0, server_1.startGrpcServer)(grpcPort);
    await (0, rabbit_1.consumeEvents)("order.created", "management.order.created", async (payload) => {
        const data = payload;
        await (0, repository_1.zabiljeziNarudzbu)(data.narudzbaId, data.imeStola, data.ukupno);
    });
    app.listen(httpPort, () => {
        console.log(`Management HTTP na ${httpPort}`);
    });
}
start().catch((error) => {
    console.error(error);
    process.exit(1);
});
