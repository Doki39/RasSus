"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateItemsGrpc = validateItemsGrpc;
exports.listMenuGrpc = listMenuGrpc;
const path_1 = __importDefault(require("path"));
const grpc = __importStar(require("@grpc/grpc-js"));
const protoLoader = __importStar(require("@grpc/proto-loader"));
const protoPath = process.env.PROTO_PATH ?? path_1.default.join(__dirname, "../../../../proto/menu.proto");
const packageDefinition = protoLoader.loadSync(protoPath, {
    keepCase: true,
    longs: String,
    enums: String,
    defaults: true,
    oneofs: true,
});
const menuProto = grpc.loadPackageDefinition(packageDefinition);
const MenuService = menuProto.menu.MenuService;
function getClient() {
    const target = process.env.MANAGEMENT_GRPC_URL ?? "management-service:50051";
    return new MenuService(target, grpc.credentials.createInsecure());
}
function validateItemsGrpc(stavke) {
    return new Promise((resolve, reject) => {
        const client = getClient();
        client.ValidateItems({
            stavke: stavke.map((s) => ({ jelo_id: s.jeloId, kolicina: s.kolicina })),
        }, (error, response) => {
            client.close();
            if (error) {
                reject(error);
                return;
            }
            if (!response?.valid) {
                resolve({
                    valid: false,
                    poruka: response?.poruka ?? "Validacija nije uspjela.",
                    stavke: [],
                    ukupno: 0,
                });
                return;
            }
            resolve({
                valid: true,
                poruka: response.poruka ?? "OK",
                ukupno: Number(response.ukupno ?? 0),
                stavke: (response.stavke ?? []).map((s) => ({
                    jeloId: Number(s.jelo_id ?? s.jeloId),
                    naziv: s.naziv,
                    kolicina: s.kolicina,
                    cijena: s.cijena,
                    ukupno: s.ukupno,
                })),
            });
        });
    });
}
function listMenuGrpc() {
    return new Promise((resolve, reject) => {
        const client = getClient();
        client.ListMenu({}, (error, response) => {
            client.close();
            if (error) {
                reject(error);
                return;
            }
            resolve(response?.dishes ?? []);
        });
    });
}
