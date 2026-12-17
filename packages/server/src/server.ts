import { createServer } from "node:http";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { RoomService } from "./rooms.ts";
import { createRoomPersistence, loadRooms } from "./persistence.ts";
import { attachTransport } from "./transport.ts";

const MODULE_DIR = dirname(fileURLToPath(import.meta.url));
const STORE_PATH = process.env.MULTIPLAYER_STORE
  ? resolve(process.env.MULTIPLAYER_STORE)
  : resolve(MODULE_DIR, "../.runtime/rooms.json");
const PORT = Number.parseInt(process.env.MULTIPLAYER_PORT ?? "8787", 10);
const HOST = process.env.MULTIPLAYER_HOST ?? "0.0.0.0";
const allowedOrigins = (process.env.MULTIPLAYER_ALLOWED_ORIGINS ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter((origin) => origin.length > 0);
const service = new RoomService({ rooms: await loadRooms(STORE_PATH) });
const persistence = createRoomPersistence(service, STORE_PATH);
const httpServer = createServer((request, response) => {
  if (request.method === "GET" && request.url === "/health") {
    response.writeHead(200, { "content-type": "application/json; charset=utf-8" });
    response.end(JSON.stringify({ status: "ok", rooms: service.roomsForPersistence().length }));
    return;
  }
  response.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
  response.end("Not found");
});
const webSockets = attachTransport(httpServer, service, persistence, allowedOrigins);
let shuttingDown = false;

httpServer.listen(PORT, HOST, () => {
  process.stdout.write(`Сетевой сервер запущен: ${HOST}:${PORT}\n`);
});

async function shutdown(): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const socket of webSockets.clients) socket.close(1001, "Server restarting");
  await new Promise<void>((resolveClose) => {
    httpServer.close(() => resolveClose());
  });
  await persistence.wait();
}

process.on("SIGINT", () => {
  void shutdown();
});
process.on("SIGTERM", () => {
  void shutdown();
});
