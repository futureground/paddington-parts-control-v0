import assert from "node:assert/strict";
import { after, before, test } from "node:test";

process.env.INVENTORY_DB_PATH = ":memory:";
const { createApp } = await import("../server.js");

let server;
let store;
let base;

before(async () => {
  const created = createApp({ dbPath: ":memory:" });
  store = created.store;
  server = created.app.listen(0, "127.0.0.1");
  server.keepAliveTimeout = 1;
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.once("listening", resolve);
  });
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  store.close();
});

async function get(path, expectedStatus = 200) {
  const response = await fetch(`${base}${path}`);
  assert.equal(response.status, expectedStatus);
  return response.headers.get("content-type")?.includes("application/json") ? response.json() : response;
}

async function post(path, body, expectedStatus = 201) {
  const response = await fetch(`${base}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  assert.equal(response.status, expectedStatus);
  return response.json();
}

test("seeds 100 identical robots, six stock locations and a small operational catalog", async () => {
  const [parts, robots, locations] = await Promise.all([
    get("/api/parts"),
    get("/api/robots"),
    get("/api/locations"),
  ]);
  assert.equal(parts.length, 13);
  assert.equal(robots.length, 100);
  assert.equal(new Set(robots.map((robot) => robot.robot_id)).size, 100);
  assert.equal(locations.filter((location) => location.location_id === "HQ" || location.location_type === "Customer site").length, 6);
  for (let index = 1; index <= 5; index += 1) {
    const site = `SITE-${String(index).padStart(2, "0")}`;
    assert.equal(robots.filter((robot) => robot.site_id === site).length, 20);
  }
  assert.equal(robots.find((robot) => robot.robot_id === "PDR-047").site_id, "SITE-03");
  assert.ok(parts.every((part) => !("compatible_robot" in part) && !("bucket" in part)));
  assert.ok(robots.every((robot) => !("robot_version" in robot)));
  await get("/api/kits", 404);
});

test("calculates company and location minimum risks while excluding installed and quarantine stock", async () => {
  const [dashboard, depth, motor] = await Promise.all([
    get("/api/dashboard"),
    get("/api/parts/P9R7-SEN-004-R3"),
    get("/api/parts/P9R7-MOB-001-R3"),
  ]);
  assert.equal(dashboard.metrics.low_stock_alerts, 3);
  assert.ok(dashboard.shortage_risks.some((risk) => risk.scope === "Location" && risk.location_id === "SITE-03" && risk.part_id === depth.part_id && risk.status === "Stockout"));
  assert.ok(dashboard.shortage_risks.some((risk) => risk.scope === "Company" && risk.part_id === "P9R7-SEN-006-R1"));
  assert.equal(depth.available_qty, depth.serials.filter((serial) => serial.status === "Available").length);
  assert.equal(motor.available_qty, motor.serials.filter((serial) => serial.status === "Available").length);
  assert.ok(motor.quarantine_qty > 0);
  assert.ok(motor.assigned_qty > 0);
});

test("moves a serialized depth sensor from HQ to Site 3 and clears only the local risk", async () => {
  const beforeDashboard = await get("/api/dashboard");
  const beforePart = await get("/api/parts/P9R7-SEN-004-R3");
  const result = await post("/api/transfers", {
    part_id: "P9R7-SEN-004-R3",
    serial_no: "DEP-HQ-001",
    quantity: 1,
    from_location: "HQ",
    to_location: "SITE-03",
    person: "Test Operator",
    reason: "Replenish Site 3 depth sensor stock",
  });
  assert.match(result.movement_id, /^MOV-/);
  const [afterDashboard, afterPart, movements, serials] = await Promise.all([
    get("/api/dashboard"),
    get("/api/parts/P9R7-SEN-004-R3"),
    get("/api/movements?limit=10"),
    get("/api/serials"),
  ]);
  assert.equal(afterPart.available_qty, beforePart.available_qty);
  assert.equal(afterDashboard.metrics.available_spares, beforeDashboard.metrics.available_spares);
  assert.equal(afterDashboard.metrics.low_stock_alerts, beforeDashboard.metrics.low_stock_alerts - 1);
  assert.equal(afterPart.balances.find((row) => row.location_id === "SITE-03").available_qty, 1);
  assert.equal(afterPart.balances.find((row) => row.location_id === "HQ").available_qty, 3);
  assert.equal(serials.find((serial) => serial.serial_no === "DEP-HQ-001").location_id, "SITE-03");
  assert.ok(movements.some((movement) => movement.movement_id === result.movement_id && movement.action === "Transfer"));
});

test("rejects unsafe or invalid stock transfers", async () => {
  const common = { part_id: "P9R7-PWR-002-R1", from_location: "HQ", to_location: "SITE-01", person: "Test Operator", reason: "Validation test" };
  assert.match((await post("/api/transfers", { ...common, quantity: -1 }, 400)).error, /positive whole number/);
  assert.match((await post("/api/transfers", { ...common, quantity: 1, to_location: "HQ" }, 400)).error, /different/);
  assert.match((await post("/api/transfers", { ...common, quantity: 99 }, 400)).error, /Only 6 available/);
  assert.match((await post("/api/transfers", { ...common, to_location: "QUARANTINE", quantity: 1 }, 400)).error, /only allowed/);
  assert.match((await post("/api/transfers", {
    part_id: "P9R7-SEN-004-R3", serial_no: "NOT-A-SERIAL", quantity: 1,
    from_location: "HQ", to_location: "SITE-01", person: "Test Operator", reason: "Validation test",
  }, 400)).error, /not a valid serial/);
});

test("rejects replacement parts that are unavailable, wrong, remote or assigned to another robot", async () => {
  const common = { robot_id: "PDR-047", failed_serial: "MOT-047-A", person: "Test Operator", symptom: "Motor temperature warning", reason: "Validation test" };
  assert.match((await post("/api/replace-failed", { ...common, replacement_serial: "MOT-HQ-001" }, 400)).error, /transferred to SITE-03/);
  assert.match((await post("/api/replace-failed", { ...common, replacement_serial: "LID-S3-001" }, 400)).error, /same part type/);
  assert.match((await post("/api/replace-failed", { ...common, replacement_serial: "MOT-011-A" }, 400)).error, /not available/);
  assert.match((await post("/api/replace-failed", { ...common, robot_id: "PDR-046", replacement_serial: "MOT-S3-004" }, 400)).error, /not installed/);
});

test("replaces PDR-047's failed motor using a Site 3 spare in one transaction", async () => {
  const before = await get("/api/dashboard");
  const result = await post("/api/replace-failed", {
    robot_id: "PDR-047",
    failed_serial: "MOT-047-A",
    replacement_serial: "MOT-S3-004",
    person: "Test Operator",
    symptom: "Motor temperature warning",
    reason: "Customer-site repair",
  });
  assert.match(result.incident_ref, /^INC-/);
  const [robot, serials, movements, after] = await Promise.all([
    get("/api/robots/PDR-047"),
    get("/api/serials"),
    get("/api/movements?limit=20"),
    get("/api/dashboard"),
  ]);
  const failed = serials.find((serial) => serial.serial_no === "MOT-047-A");
  const replacement = serials.find((serial) => serial.serial_no === "MOT-S3-004");
  assert.equal(failed.status, "Quarantine");
  assert.equal(failed.location_id, "QUARANTINE");
  assert.equal(failed.robot_id, null);
  assert.equal(replacement.status, "Installed");
  assert.equal(replacement.location_id, "SITE-03");
  assert.equal(replacement.robot_id, "PDR-047");
  assert.ok(robot.installed.some((serial) => serial.serial_no === "MOT-S3-004"));
  assert.equal(movements.filter((movement) => movement.incident_ref === result.incident_ref).length, 2);
  assert.equal(after.top_failures.find((part) => part.part_id === "P9R7-MOB-001-R3").failures, before.top_failures.find((part) => part.part_id === "P9R7-MOB-001-R3").failures + 1);
});

test("generates deep-link QR codes for locations, parts and robots", async () => {
  for (const [entity, id] of [["location", "SITE-03"], ["part", "P9R7-SEN-004-R3"], ["robot", "PDR-047"]]) {
    const response = await fetch(`${base}/api/qr.png?entity=${entity}&id=${encodeURIComponent(id)}`);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), "image/png");
    assert.ok((await response.arrayBuffer()).byteLength > 1000);
  }
  assert.equal((await fetch(`${base}/api/qr.png?entity=kit&id=KIT-01`)).status, 400);
  const page = await fetch(`${base}/`);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /Paddington Parts Control/);
});
