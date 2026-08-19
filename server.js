import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { fileURLToPath } from "node:url";
import QRCode from "qrcode";
import { BUCKETS, CRITICALITIES, InventoryStore, MOVEMENT_ACTIONS, ValidationError } from "./lib/store.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(here, "public");
const types = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8" };

function sendJson(response, status, value) {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  response.end(JSON.stringify(value));
}

async function readJson(request) {
  const chunks = []; let size = 0;
  for await (const chunk of request) { size += chunk.length; if (size > 1_000_000) throw new ValidationError("Request too large", 413); chunks.push(chunk); }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"); } catch { throw new ValidationError("Request body must be valid JSON"); }
}

function serveStatic(response, pathname) {
  const relative = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
  const file = path.resolve(publicDir, relative);
  if (!file.startsWith(`${publicDir}${path.sep}`) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return sendJson(response, 404, { error: "Not found" });
  response.writeHead(200, { "content-type": types[path.extname(file)] || "application/octet-stream", "cache-control": path.extname(file) === ".html" ? "no-store" : "public, max-age=300" });
  fs.createReadStream(file).pipe(response);
}

export function createApp({ dbPath = path.join(here, "data", "inventory.db") } = {}) {
  const store = new InventoryStore(dbPath);
  const server = http.createServer(async (request, response) => {
    const url = new URL(request.url, "http://localhost");
    try {
      if (request.method === "GET" && url.pathname === "/api/config") return sendJson(response, 200, { criticalities: CRITICALITIES, buckets: BUCKETS, movement_actions: MOVEMENT_ACTIONS });
      if (request.method === "GET" && url.pathname === "/api/dashboard") return sendJson(response, 200, store.getDashboard());
      if (request.method === "GET" && url.pathname === "/api/parts") return sendJson(response, 200, store.getParts(Object.fromEntries(url.searchParams)));
      const partMatch = url.pathname.match(/^\/api\/parts\/(.+)$/);
      if (request.method === "GET" && partMatch) return sendJson(response, 200, store.getPart(decodeURIComponent(partMatch[1])));
      if (request.method === "GET" && url.pathname === "/api/locations") return sendJson(response, 200, store.getLocations());
      if (request.method === "GET" && url.pathname === "/api/robots") return sendJson(response, 200, store.getRobots());
      if (request.method === "GET" && url.pathname === "/api/serials") return sendJson(response, 200, store.getSerials());
      if (request.method === "GET" && url.pathname === "/api/kits") return sendJson(response, 200, store.getKits());
      const kitMatch = url.pathname.match(/^\/api\/kits\/(KIT-\d{2})$/i);
      if (request.method === "GET" && kitMatch) return sendJson(response, 200, store.getKit(kitMatch[1].toUpperCase()));
      if (request.method === "GET" && url.pathname === "/api/movements") return sendJson(response, 200, store.getMovements(url.searchParams.get("limit")));
      if (request.method === "POST" && url.pathname === "/api/kit-stock") return sendJson(response, 201, store.moveKitStock(await readJson(request)));
      if (request.method === "POST" && url.pathname === "/api/replace-failed") return sendJson(response, 201, store.replaceFailed(await readJson(request)));
      if (request.method === "GET" && url.pathname === "/api/qr.png") {
        const entity = url.searchParams.get("entity"); const id = url.searchParams.get("id");
        if (!entity || !id) throw new ValidationError("entity and id are required");
        const query = entity === "kit" ? `?kit=${encodeURIComponent(id)}` : entity === "part" ? `?part=${encodeURIComponent(id)}` : `?action=replace&robot=${encodeURIComponent(id)}`;
        const target = `http://${request.headers.host}/${query}`;
        const buffer = await QRCode.toBuffer(target, { type: "png", width: 360, margin: 2, errorCorrectionLevel: "M" });
        response.writeHead(200, { "content-type": "image/png", "cache-control": "no-store" }); return response.end(buffer);
      }
      if (request.method === "GET" && url.pathname === "/favicon.ico") { response.writeHead(204); return response.end(); }
      if (url.pathname.startsWith("/api/")) return sendJson(response, 404, { error: "API route not found" });
      if (request.method === "GET") return serveStatic(response, url.pathname);
      return sendJson(response, 405, { error: "Method not allowed" });
    } catch (error) {
      const status = error instanceof ValidationError ? error.status : 500;
      if (status === 500) console.error(error);
      return sendJson(response, status, { error: status === 500 ? "Unexpected server error" : error.message });
    }
  });
  server.on("close", () => store.close());
  return { server, store };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const host = process.env.HOST || "127.0.0.1"; const port = Number(process.env.PORT || 3210);
  const dbPath = process.env.INVENTORY_DB_PATH || path.join(here, "data", "inventory.db");
  const { server } = createApp({ dbPath });
  server.listen(port, host, () => console.log(`Paddington Parts Control running at http://${host}:${port}`));
}
