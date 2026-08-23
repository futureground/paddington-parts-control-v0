import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import QRCode from "qrcode";
import { CRITICALITIES, InventoryStore, MOVEMENT_ACTIONS, STOCK_LOCATION_IDS, ValidationError } from "./lib/store.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(here, "public");

function route(handler) {
  return async (request, response, next) => {
    try { await handler(request, response); } catch (error) { next(error); }
  };
}

export function createApp({ dbPath = path.join(here, "data", "inventory.db") } = {}) {
  const store = new InventoryStore(dbPath);
  const app = express();
  app.set("trust proxy", true);
  app.disable("x-powered-by");
  app.use(express.json({ limit: "1mb" }));

  app.get("/api/config", (request, response) => response.json({
    criticalities: CRITICALITIES,
    movement_actions: MOVEMENT_ACTIONS,
    stock_locations: STOCK_LOCATION_IDS,
    persistence: process.env.VERCEL ? "ephemeral-demo" : "local-sqlite",
  }));
  app.get("/api/dashboard", (request, response) => response.json(store.getDashboard()));
  app.get("/api/parts", (request, response) => response.json(store.getParts(request.query)));
  app.get("/api/parts/:partId", (request, response) => response.json(store.getPart(request.params.partId)));
  app.get("/api/locations", (request, response) => response.json(store.getLocations()));
  app.get("/api/locations/:locationId", (request, response) => response.json(store.getLocation(request.params.locationId.toUpperCase())));
  app.get("/api/robots", (request, response) => response.json(store.getRobots(request.query)));
  app.get("/api/robots/:robotId", (request, response) => response.json(store.getRobot(request.params.robotId.toUpperCase())));
  app.get("/api/serials", (request, response) => response.json(store.getSerials()));
  app.get("/api/movements", (request, response) => response.json(store.getMovements(request.query.limit)));
  app.post("/api/transfers", (request, response) => response.status(201).json(store.transferStock(request.body)));
  app.post("/api/replace-failed", (request, response) => response.status(201).json(store.replaceFailed(request.body)));
  app.get("/api/qr.png", route(async (request, response) => {
    const entity = String(request.query.entity || "").toLowerCase();
    const id = String(request.query.id || "").toUpperCase();
    if (!entity || !id) throw new ValidationError("entity and id are required");
    const queryByEntity = {
      location: `?location=${encodeURIComponent(id)}`,
      part: `?part=${encodeURIComponent(id)}`,
      robot: `?robot=${encodeURIComponent(id)}`,
    };
    if (!queryByEntity[entity]) throw new ValidationError("entity must be location, part or robot");
    if (entity === "location") store.getLocation(id);
    if (entity === "part") store.getPart(id);
    if (entity === "robot") store.getRobot(id);
    const query = queryByEntity[entity];
    const target = `${request.protocol}://${request.get("host")}/${query}`;
    const buffer = await QRCode.toBuffer(target, { type: "png", width: 360, margin: 2, errorCorrectionLevel: "M" });
    response.set({ "content-type": "image/png", "cache-control": "no-store" }).send(buffer);
  }));
  app.get("/favicon.ico", (request, response) => response.status(204).end());
  app.use("/api", (request, response) => response.status(404).json({ error: "API route not found" }));

  // Vercel serves public/ from its CDN. This middleware keeps the same app runnable locally.
  app.use(express.static(publicDir, { maxAge: "5m", etag: true }));
  app.get("/", (request, response) => response.sendFile(path.join(publicDir, "index.html")));
  app.use((request, response) => response.status(404).json({ error: "Not found" }));
  app.use((error, request, response, next) => {
    const malformedJson = error?.type === "entity.parse.failed";
    const status = malformedJson ? 400 : error instanceof ValidationError ? error.status : 500;
    if (status === 500) console.error(error);
    response.status(status).json({ error: status === 500 ? "Unexpected server error" : malformedJson ? "Request body must be valid JSON" : error.message });
  });
  return { app, store };
}

const defaultDbPath = process.env.INVENTORY_DB_PATH
  || (process.env.VERCEL ? "/tmp/paddington-parts-inventory.db" : path.join(here, "data", "inventory.db"));
const { app, store } = createApp({ dbPath: defaultDbPath });

export default app;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const host = process.env.HOST || "127.0.0.1"; const port = Number(process.env.PORT || 3210);
  const server = app.listen(port, host, () => console.log(`Paddington Parts Control running at http://${host}:${port}`));
  server.on("close", () => store.close());
}
