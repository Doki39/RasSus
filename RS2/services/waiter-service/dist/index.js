"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const cors_1 = __importDefault(require("cors"));
const express_1 = __importDefault(require("express"));
const communicationMode_1 = require("./clients/communicationMode");
const kitchenHttp_1 = require("./clients/kitchenHttp");
const managementGrpc_1 = require("./clients/managementGrpc");
const repository_1 = require("./db/repository");
const setup_1 = require("./db/setup");
const rabbit_1 = require("./messaging/rabbit");
const app = (0, express_1.default)();
const port = Number(process.env.PORT) || 3002;
app.use((0, cors_1.default)());
app.use(express_1.default.json());
app.get("/", async (_req, res) => {
    res.json({
        servis: "waiter-service",
        uloga: "konobari",
        komunikacija: await (0, communicationMode_1.resolveCommunicationMode)(),
        rute: ["/health", "/jelovnik", "/narudzbe"],
    });
});
app.get("/health", async (_req, res) => {
    try {
        await (0, repository_1.pingDatabase)();
        res.json({
            status: "ok",
            servis: "waiter",
            db: "connected",
            komunikacija: await (0, communicationMode_1.resolveCommunicationMode)(),
            vrijeme: new Date().toISOString(),
        });
    }
    catch {
        res.status(503).json({
            status: "error",
            servis: "waiter",
            db: "disconnected",
            vrijeme: new Date().toISOString(),
        });
    }
});
app.put("/internal/jelovnik", async (req, res) => {
    const tijelo = req.body;
    if (!Array.isArray(tijelo.jelovnik)) {
        res.status(400).json({ greska: "Neispravan jelovnik." });
        return;
    }
    try {
        await (0, repository_1.replaceJelovnikCache)(tijelo.jelovnik);
        res.json({ azurirano: tijelo.jelovnik.length });
    }
    catch {
        res.status(500).json({ greska: "Greška pri spremanju cachea." });
    }
});
app.post("/jelovnik/sync", async (_req, res) => {
    try {
        const jelovnik = await (0, managementGrpc_1.listMenuGrpc)();
        await (0, repository_1.replaceJelovnikCache)(jelovnik);
        res.json({ azurirano: jelovnik.length });
    }
    catch {
        res.status(503).json({
            greska: "Management (gRPC) nedostupan — koristi se postojeći cache.",
        });
    }
});
app.get("/jelovnik", async (_req, res) => {
    try {
        let jelovnik = await (0, repository_1.getJelovnikCache)();
        if (jelovnik.length === 0) {
            try {
                const remote = await (0, managementGrpc_1.listMenuGrpc)();
                await (0, repository_1.upsertJelovnikCache)(remote);
                jelovnik = remote;
            }
            catch {
                res.status(503).json({
                    greska: "Jelovnik prazan i management nedostupan.",
                });
                return;
            }
        }
        res.json(jelovnik);
    }
    catch {
        res.status(500).json({ greska: "Greška pri dohvaćanju jelovnika." });
    }
});
app.post("/internal/status-kuhinje", async (req, res) => {
    const { narudzbaId, statusKuhinje } = req.body;
    const valjano = ["POSLANO", "PREDANO", "U_PRIPREMI", "GOTOVO"].includes(statusKuhinje);
    if (!narudzbaId || !valjano) {
        res.status(400).json({ greska: "Neispravan status." });
        return;
    }
    try {
        await (0, repository_1.postaviStatusKuhinje)(narudzbaId, statusKuhinje);
        res.status(200).json({ ok: true });
    }
    catch {
        res.status(500).json({ greska: "Greška pri ažuriranju statusa." });
    }
});
app.get("/narudzbe", async (_req, res) => {
    try {
        res.json(await (0, repository_1.getNarudzbe)());
    }
    catch {
        res.status(500).json({ greska: "Greška pri dohvaćanju narudžbi." });
    }
});
app.post("/narudzbe", async (req, res) => {
    const tijelo = req.body;
    const imeStola = tijelo.ime_stola?.trim();
    if (!imeStola || !Array.isArray(tijelo.stavke)) {
        res.status(400).json({ greska: "Neispravna narudžba." });
        return;
    }
    const komunikacija = await (0, communicationMode_1.resolveCommunicationMode)();
    const ulaz = tijelo.stavke.map((s) => {
        const red = s;
        return {
            jeloId: Number(red.jeloId ?? red.jelo_id),
            kolicina: Number(red.kolicina),
        };
    });
    if (ulaz.some((s) => !Number.isFinite(s.jeloId) || s.jeloId <= 0)) {
        res.status(400).json({ greska: "Svaka stavka mora imati valjani jeloId." });
        return;
    }
    let validacija;
    let izvor = "grpc";
    try {
        validacija = await (0, managementGrpc_1.validateItemsGrpc)(ulaz);
    }
    catch {
        validacija = await (0, repository_1.validateFromCache)(ulaz);
        izvor = "cache";
    }
    if (!validacija.valid) {
        res.status(400).json({ greska: validacija.poruka });
        return;
    }
    try {
        const narudzba = await (0, repository_1.createNarudzba)(tijelo, validacija.stavke, validacija.ukupno);
        let kuhinja;
        if (komunikacija === "async") {
            await (0, rabbit_1.publishEvent)("order.created", {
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
            await (0, repository_1.oznaciPredanoKuhinji)(narudzba.id);
        }
        else {
            kuhinja = await (0, kitchenHttp_1.predajKuhinjiSync)({
                narudzbaId: narudzba.id,
                imeStola: narudzba.ime_stola,
                stavke: narudzba.stavke.map((s) => ({
                    jeloId: s.jeloId,
                    naziv: s.naziv,
                    kolicina: s.kolicina,
                })),
            });
            if (kuhinja.ok) {
                await (0, repository_1.oznaciPredanoKuhinji)(narudzba.id);
            }
            await (0, kitchenHttp_1.zabiljeziManagementSync)({
                narudzbaId: narudzba.id,
                imeStola: narudzba.ime_stola,
                ukupno: narudzba.ukupno,
            });
        }
        res.status(201).json({
            ...narudzba,
            predano_kuhinji: kuhinja.ok || komunikacija === "async",
            validacija_izvor: izvor,
            kuhinja,
            komunikacija,
        });
    }
    catch {
        res.status(500).json({ greska: "Greška pri spremanju narudžbe." });
    }
});
async function start() {
    await (0, setup_1.setupDatabase)();
    try {
        const jelovnik = await (0, managementGrpc_1.listMenuGrpc)();
        await (0, repository_1.replaceJelovnikCache)(jelovnik);
    }
    catch {
        console.warn("Početni sync jelovnika nije uspio — koristit će se cache ili retry.");
    }
    await (0, rabbit_1.consumeEvents)("menu.updated", "waiter.menu.updated", async (payload) => {
        const data = payload;
        await (0, repository_1.replaceJelovnikCache)(data.jelovnik ?? []);
    });
    await (0, rabbit_1.consumeEvents)("settings.komunikacija", "waiter.settings.komunikacija", async () => {
        (0, communicationMode_1.clearCommunicationModeCache)();
    });
    app.listen(port, () => {
        console.log(`Waiter HTTP na ${port}`);
    });
}
start().catch((error) => {
    console.error(error);
    process.exit(1);
});
