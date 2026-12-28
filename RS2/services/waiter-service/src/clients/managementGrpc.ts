import path from "path";
import * as grpc from "@grpc/grpc-js";
import * as protoLoader from "@grpc/proto-loader";
import type { StavkaNarudzbe } from "../types";

const protoPath =
  process.env.PROTO_PATH ?? path.join(__dirname, "../../../../proto/menu.proto");

const packageDefinition = protoLoader.loadSync(protoPath, {
  keepCase: true,
  longs: String,
  enums: String,
  defaults: true,
  oneofs: true,
});

const menuProto = grpc.loadPackageDefinition(packageDefinition) as grpc.GrpcObject;
const MenuService = (menuProto.menu as { MenuService: grpc.ServiceClientConstructor }).MenuService;

function getClient(): InstanceType<typeof MenuService> {
  const target = process.env.MANAGEMENT_GRPC_URL ?? "management-service:50051";
  return new MenuService(target, grpc.credentials.createInsecure());
}

export function validateItemsGrpc(
  stavke: { jeloId: number; kolicina: number }[],
): Promise<{
  valid: boolean;
  poruka: string;
  stavke: StavkaNarudzbe[];
  ukupno: number;
}> {
  return new Promise((resolve, reject) => {
    const client = getClient();
    client.ValidateItems(
      {
        stavke: stavke.map((s) => ({ jelo_id: s.jeloId, kolicina: s.kolicina })),
      },
      (error: grpc.ServiceError | null, response: {
        valid?: boolean;
        poruka?: string;
        ukupno?: number;
        stavke?: {
          jelo_id: number;
          naziv: string;
          kolicina: number;
          cijena: number;
          ukupno: number;
        }[];
      } | undefined) => {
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
            jeloId: Number(s.jelo_id ?? (s as { jeloId?: number }).jeloId),
            naziv: s.naziv,
            kolicina: s.kolicina,
            cijena: s.cijena,
            ukupno: s.ukupno,
          })),
        });
      },
    );
  });
}

export function listMenuGrpc(): Promise<
  { id: number; naziv: string; kategorija: string; cijena: number }[]
> {
  return new Promise((resolve, reject) => {
    const client = getClient();
    client.ListMenu({}, (error: grpc.ServiceError | null, response: { dishes?: { id: number; naziv: string; kategorija: string; cijena: number }[] } | undefined) => {
      client.close();
      if (error) {
        reject(error);
        return;
      }
      resolve(response?.dishes ?? []);
    });
  });
}