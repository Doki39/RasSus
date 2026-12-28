import path from "path";
import * as grpc from "@grpc/grpc-js";
import * as protoLoader from "@grpc/proto-loader";
import {
  getJeloById,
  getJelovnik,
  validateStavke,
} from "../db/repository";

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
const menuPackage = menuProto.menu as unknown as {
  MenuService: { service: grpc.ServiceDefinition };
};

async function listMenu(
  _call: grpc.ServerUnaryCall<Record<string, never>, unknown>,
  callback: grpc.sendUnaryData<unknown>,
): Promise<void> {
  try {
    const dishes = await getJelovnik();
    callback(null, { dishes });
  } catch (error) {
    callback(error as Error, null);
  }
}

async function getDish(
  call: grpc.ServerUnaryCall<{ id: number }, unknown>,
  callback: grpc.sendUnaryData<unknown>,
): Promise<void> {
  try {
    const dish = await getJeloById(call.request.id);
    if (!dish) {
      callback({ code: grpc.status.NOT_FOUND, message: "Nije pronađeno" } as grpc.ServiceError, null);
      return;
    }
    callback(null, dish);
  } catch (error) {
    callback(error as Error, null);
  }
}

async function validateItems(
  call: grpc.ServerUnaryCall<
    { stavke: { jelo_id?: number; jeloId?: number; kolicina: number }[] },
    unknown
  >,
  callback: grpc.sendUnaryData<unknown>,
): Promise<void> {
  try {
    const stavke = (call.request.stavke ?? []).map((s) => ({
      jeloId: Number(s.jelo_id ?? s.jeloId),
      kolicina: Number(s.kolicina),
    }));
    const result = await validateStavke(stavke);
    callback(null, {
      valid: result.valid,
      poruka: result.poruka,
      ukupno: result.ukupno,
      stavke: result.stavke.map((s) => ({
        jelo_id: s.jeloId,
        naziv: s.naziv,
        kolicina: s.kolicina,
        cijena: s.cijena,
        ukupno: s.ukupno,
      })),
    });
  } catch (error) {
    callback(error as Error, null);
  }
}

export function startGrpcServer(port: number): grpc.Server {
  const server = new grpc.Server();
  server.addService(menuPackage.MenuService.service, {
    ListMenu: listMenu,
    GetDish: getDish,
    ValidateItems: validateItems,
  });
  server.bindAsync(
    `0.0.0.0:${port}`,
    grpc.ServerCredentials.createInsecure(),
    (error) => {
      if (error) {
        console.error("gRPC greška:", error);
        return;
      }
      console.log(`gRPC sluša na portu ${port}`);
    },
  );
  return server;
}