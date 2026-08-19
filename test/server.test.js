import assert from "node:assert/strict";
import { after, before, test } from "node:test";

process.env.INVENTORY_DB_PATH = ":memory:";
const { createApp } = await import("../server.js");

let server; let store; let base;
before(async () => { const created = createApp({ dbPath: ":memory:" }); store = created.store; server = created.app.listen(0, "127.0.0.1"); server.keepAliveTimeout = 1; await new Promise((resolve, reject) => { server.once("error", reject); server.once("listening", resolve); }); base = `http://127.0.0.1:${server.address().port}`; });
after(async () => { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)); store.close(); });
async function get(path) { const response = await fetch(`${base}${path}`); assert.equal(response.status, 200); return response.json(); }
async function post(path, body, status = 201) { const response = await fetch(`${base}${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); assert.equal(response.status, status); return response.json(); }

test("seeds a deliberately small controlled-part list and three field kits", async () => {
  const parts = await get("/api/parts"); const kits = await get("/api/kits"); const dashboard = await get("/api/dashboard");
  assert.equal(parts.length, 24); assert.equal(parts.filter((part) => part.bucket === "Deployment spares").length, 18); assert.equal(kits.length, 3);
  assert.equal(kits.find((kit) => kit.kit_id === "KIT-02").ready, false); assert.equal(dashboard.metrics.critical_stockouts, 1);
});

test("packing the missing A-critical part releases KIT-02", async () => {
  const result = await post("/api/kit-stock", { kit_id: "KIT-02", part_id: "P9R7-SEN-004-R2", quantity: 1, direction: "pack", person: "Test Operator", reason: "Deployment readiness" });
  assert.equal(result.kit.ready, true); assert.equal(result.kit.a_missing, 0);
  const dashboard = await get("/api/dashboard"); assert.equal(dashboard.metrics.critical_stockouts, 0);
});

test("failed replacement quarantines the old serial and installs the compatible spare", async () => {
  const result = await post("/api/replace-failed", { robot_id: "PDR-017", failed_serial: "MOT-R2-001", replacement_serial: "MOT-R2-101", person: "Test Operator", symptom: "Motor temperature warning", reason: "Customer-site repair" });
  assert.match(result.incident_ref, /^INC-/);
  const serials = await get("/api/serials");
  const failed = serials.find((row) => row.serial_no === "MOT-R2-001"); const replacement = serials.find((row) => row.serial_no === "MOT-R2-101");
  assert.equal(failed.status, "Quarantine"); assert.equal(failed.robot_id, null); assert.equal(replacement.status, "Installed"); assert.equal(replacement.robot_id, "PDR-017");
  const movements = await get("/api/movements?limit=20"); assert.ok(movements.some((move) => move.incident_ref === result.incident_ref && move.action === "Failed removal")); assert.ok(movements.some((move) => move.incident_ref === result.incident_ref && move.action === "Replacement installed"));
});

test("rejects a hardware-incompatible replacement", async () => {
  await post("/api/replace-failed", { robot_id: "PDR-021", failed_serial: "DEP-R2-001", replacement_serial: "DEP-R3-101", person: "Test Operator", symptom: "No depth feed" }, 400);
});

test("generates kit QR codes and serves the prototype", async () => {
  const qr = await fetch(`${base}/api/qr.png?entity=kit&id=KIT-02`); assert.equal(qr.status, 200); assert.equal(qr.headers.get("content-type"), "image/png"); assert.ok((await qr.arrayBuffer()).byteLength > 1000);
  const page = await fetch(`${base}/`); assert.equal(page.status, 200); assert.match(await page.text(), /Paddington Parts Control/);
});
