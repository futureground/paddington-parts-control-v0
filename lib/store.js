import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

export const CRITICALITIES = ["A", "B", "C"];
export const BUCKETS = ["Engineering / prototype", "Deployment spares"];
export const MOVEMENT_ACTIONS = ["Kit checkout", "Kit return", "Transfer", "Failed removal", "Replacement installed", "Count adjustment"];

const PARTS = [
  ["P9R7-PWR-001-R2", "BATTERY", "Battery pack", "Power", "R2", "A", "Supplier North", 56, 92000, "v0.5", 4, 1, 1, "Deployment spares"],
  ["P9R7-PWR-002-R1", "CHARGER", "Robot charger", "Power", "R1", "A", "Supplier North", 28, 28000, "Universal", 5, 0, 1, "Deployment spares"],
  ["P9R7-MOB-001-R2", "DRIVE-MOTOR", "Drive motor", "Mobility", "R2", "A", "Motion Works", 42, 46000, "v0.5", 6, 1, 1, "Deployment spares"],
  ["P9R7-MOB-001-R3", "DRIVE-MOTOR", "Drive motor", "Mobility", "R3", "A", "Motion Works", 42, 48000, "v0.6", 6, 1, 1, "Deployment spares"],
  ["P9R7-SEN-004-R2", "DEPTH-SENSOR", "Depth sensor", "Sensing", "R2", "A", "Vision Supply", 28, 35000, "v0.5", 5, 1, 1, "Deployment spares"],
  ["P9R7-SEN-004-R3", "DEPTH-SENSOR", "Depth sensor", "Sensing", "R3", "A", "Vision Supply", 28, 37000, "v0.6", 5, 1, 1, "Deployment spares"],
  ["P9R7-SEN-006-R1", "SAFETY-LIDAR", "Safety lidar", "Sensing", "R1", "A", "Range Systems", 70, 110000, "Universal", 4, 1, 1, "Deployment spares"],
  ["P9R7-CMP-002-R2", "COMPUTE", "Compute module", "Compute / networking", "R2", "A", "Compute Source", 56, 85000, "v0.5", 3, 1, 1, "Deployment spares"],
  ["P9R7-CMP-002-R3", "COMPUTE", "Compute module", "Compute / networking", "R3", "A", "Compute Source", 56, 87000, "v0.6", 3, 1, 1, "Deployment spares"],
  ["P9R7-SAF-001-R1", "ESTOP-HARNESS", "Emergency-stop harness", "Safety", "R1", "A", "Cable Assembly Co", 49, 1800, "Universal", 8, 0, 1, "Deployment spares"],
  ["P9R7-MOB-003-R2", "WHEEL-MODULE", "Wheel module", "Mobility", "R2", "B", "Motion Works", 21, 14000, "v0.5", 6, 0, 1, "Deployment spares"],
  ["P9R7-MOB-003-R3", "WHEEL-MODULE", "Wheel module", "Mobility", "R3", "B", "Motion Works", 21, 15000, "v0.6", 6, 0, 1, "Deployment spares"],
  ["P9R7-SEN-002-R1", "RGB-CAMERA", "RGB camera", "Sensing", "R1", "B", "Vision Supply", 21, 19000, "Universal", 5, 1, 1, "Deployment spares"],
  ["P9R7-NET-001-R1", "NETWORK-SWITCH", "Network switch", "Compute / networking", "R1", "B", "Network Parts UK", 14, 12000, "Universal", 4, 0, 1, "Deployment spares"],
  ["P9R7-CBL-004-R2", "POWER-HARNESS", "Power harness", "Power", "R2", "B", "Cable Assembly Co", 35, 4200, "v0.5", 8, 0, 1, "Deployment spares"],
  ["P9R7-CBL-004-R3", "POWER-HARNESS", "Power harness", "Power", "R3", "B", "Cable Assembly Co", 35, 4400, "v0.6", 8, 0, 1, "Deployment spares"],
  ["P9R7-CBL-010-R1", "POWER-CABLE", "Mains power cable", "Power", "R1", "C", "UK Electrical", 3, 1200, "Universal", 10, 0, 1, "Deployment spares"],
  ["P9R7-MEC-020-R1", "FIXING-PACK", "Field fixing pack", "Mechanical", "R1", "C", "Fasteners Direct", 2, 900, "Universal", 15, 0, 1, "Deployment spares"],
  ["P9R7-DEV-001-R1", "DEV-BOARD", "Motor-control dev board", "Engineering", "R1", "B", "Dev Electronics", 14, 16000, "Prototype", 1, 1, 0, "Engineering / prototype"],
  ["P9R7-DEV-002-R1", "EVAL-CAMERA", "Evaluation camera", "Engineering", "R1", "B", "Vision Supply", 14, 22000, "Prototype", 1, 1, 0, "Engineering / prototype"],
  ["P9R7-PRT-010-R4", "SENSOR-MOUNT", "Printed sensor mount", "Engineering", "R4", "C", "Internal print", 1, 1200, "Prototype", 2, 0, 0, "Engineering / prototype"],
  ["P9R7-PRT-014-R2", "CABLE-GUIDE", "Printed cable guide", "Engineering", "R2", "C", "Internal print", 1, 600, "Prototype", 3, 0, 0, "Engineering / prototype"],
  ["P9R7-TST-003-R1", "TEST-HARNESS", "Bench test harness", "Engineering", "R1", "B", "Internal assembly", 7, 3800, "Prototype", 1, 0, 0, "Engineering / prototype"],
  ["P9R7-MEC-030-R1", "CAL-TARGET", "Calibration target", "Engineering", "R1", "C", "Internal print", 3, 2400, "Universal", 2, 0, 0, "Engineering / prototype"],
];

const LOCATIONS = [
  ["HQ-A3", "HQ shelf A3", "HQ shelf"],
  ["WORKSHOP", "Workshop", "Workshop"],
  ["FIELD-KIT-01", "Field Kit 01", "Field kit"],
  ["FIELD-KIT-02", "Field Kit 02", "Field kit"],
  ["FIELD-KIT-03", "Field Kit 03", "Field kit"],
  ["SITE-01", "Customer Site 01", "Customer site"],
  ["SITE-02", "Customer Site 02", "Customer site"],
  ["SITE-03", "Customer Site 03", "Customer site"],
  ["SITE-04", "Customer Site 04", "Customer site"],
  ["SITE-05", "Customer Site 05", "Customer site"],
  ["QUARANTINE", "Failed / Quarantine / RMA", "Quarantine"],
  ["INSTALLED", "Installed on robot", "Installed"],
];

const KIT_REQUIREMENTS = {
  "KIT-01": [
    ["P9R7-PWR-002-R1", 1], ["P9R7-MOB-001-R2", 1], ["P9R7-SEN-004-R2", 1], ["P9R7-SEN-006-R1", 1],
    ["P9R7-CMP-002-R2", 1], ["P9R7-SAF-001-R1", 2], ["P9R7-MOB-003-R2", 1], ["P9R7-CBL-004-R2", 2],
  ],
  "KIT-02": [
    ["P9R7-PWR-002-R1", 1], ["P9R7-MOB-001-R2", 1], ["P9R7-SEN-004-R2", 1], ["P9R7-SEN-006-R1", 1],
    ["P9R7-CMP-002-R2", 1], ["P9R7-SAF-001-R1", 2], ["P9R7-MOB-003-R2", 1], ["P9R7-CBL-004-R2", 2],
  ],
  "KIT-03": [
    ["P9R7-PWR-002-R1", 1], ["P9R7-MOB-001-R3", 1], ["P9R7-SEN-004-R3", 1], ["P9R7-SEN-006-R1", 1],
    ["P9R7-CMP-002-R3", 1], ["P9R7-SAF-001-R1", 2], ["P9R7-MOB-003-R3", 1], ["P9R7-CBL-004-R3", 2],
  ],
};

export class ValidationError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.name = "ValidationError";
    this.status = status;
  }
}

export class InventoryStore {
  constructor(dbPath) {
    if (dbPath !== ":memory:") fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    this.db = new DatabaseSync(dbPath);
    this.db.exec("PRAGMA foreign_keys = ON;");
    if (dbPath !== ":memory:") this.db.exec("PRAGMA journal_mode = WAL;");
    this.#schema();
    this.#seed();
  }

  close() { this.db.close(); }

  #schema() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS parts (
        part_id TEXT PRIMARY KEY, family_code TEXT NOT NULL, description TEXT NOT NULL, category TEXT NOT NULL,
        revision TEXT NOT NULL, criticality TEXT NOT NULL, supplier TEXT NOT NULL, lead_time_days INTEGER NOT NULL,
        unit_cost_pence INTEGER NOT NULL, compatible_robot TEXT NOT NULL, reorder_point INTEGER NOT NULL,
        serialized INTEGER NOT NULL, field_replaceable INTEGER NOT NULL, bucket TEXT NOT NULL, documentation_url TEXT
      );
      CREATE TABLE IF NOT EXISTS locations (location_id TEXT PRIMARY KEY, name TEXT NOT NULL, location_type TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS inventory (
        id INTEGER PRIMARY KEY AUTOINCREMENT, part_id TEXT NOT NULL REFERENCES parts(part_id),
        location_id TEXT NOT NULL REFERENCES locations(location_id), status TEXT NOT NULL,
        system_qty INTEGER NOT NULL DEFAULT 0, counted_qty INTEGER, last_counted_at TEXT,
        UNIQUE(part_id, location_id, status)
      );
      CREATE TABLE IF NOT EXISTS robots (
        robot_id TEXT PRIMARY KEY, robot_version TEXT NOT NULL, site_id TEXT NOT NULL REFERENCES locations(location_id)
      );
      CREATE TABLE IF NOT EXISTS serialized_components (
        serial_no TEXT PRIMARY KEY, part_id TEXT NOT NULL REFERENCES parts(part_id),
        location_id TEXT NOT NULL REFERENCES locations(location_id), robot_id TEXT REFERENCES robots(robot_id),
        installed_at TEXT, status TEXT NOT NULL, failure_count INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS robot_bom (
        robot_version TEXT NOT NULL, part_id TEXT NOT NULL REFERENCES parts(part_id), quantity INTEGER NOT NULL,
        field_replaceable INTEGER NOT NULL, PRIMARY KEY(robot_version, part_id)
      );
      CREATE TABLE IF NOT EXISTS field_kits (
        kit_id TEXT PRIMARY KEY, name TEXT NOT NULL, robot_version TEXT NOT NULL,
        assigned_site TEXT NOT NULL REFERENCES locations(location_id), location_id TEXT NOT NULL REFERENCES locations(location_id)
      );
      CREATE TABLE IF NOT EXISTS field_kit_requirements (
        kit_id TEXT NOT NULL REFERENCES field_kits(kit_id), part_id TEXT NOT NULL REFERENCES parts(part_id),
        required_qty INTEGER NOT NULL, PRIMARY KEY(kit_id, part_id)
      );
      CREATE TABLE IF NOT EXISTS movements (
        id INTEGER PRIMARY KEY AUTOINCREMENT, timestamp TEXT NOT NULL, action TEXT NOT NULL,
        part_id TEXT NOT NULL REFERENCES parts(part_id), serial_no TEXT, quantity INTEGER NOT NULL,
        from_location TEXT REFERENCES locations(location_id), to_location TEXT REFERENCES locations(location_id),
        person TEXT NOT NULL, robot_id TEXT, site_id TEXT, reason TEXT NOT NULL,
        incident_ref TEXT, symptom TEXT, shortage_caused_intervention INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX IF NOT EXISTS idx_inventory_part_location ON inventory(part_id, location_id);
      CREATE INDEX IF NOT EXISTS idx_movements_part_time ON movements(part_id, timestamp DESC);
      CREATE INDEX IF NOT EXISTS idx_serial_robot ON serialized_components(robot_id);
    `);
  }

  #seed() {
    if (this.db.prepare("SELECT COUNT(*) AS n FROM parts").get().n) return;
    const addPart = this.db.prepare(`INSERT INTO parts VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`);
    const addLocation = this.db.prepare("INSERT INTO locations VALUES (?, ?, ?)");
    const addInventory = this.db.prepare(`INSERT INTO inventory (part_id, location_id, status, system_qty, counted_qty, last_counted_at) VALUES (?, ?, ?, ?, ?, ?)`);
    const addRobot = this.db.prepare("INSERT INTO robots VALUES (?, ?, ?)");
    const addSerial = this.db.prepare("INSERT INTO serialized_components VALUES (?, ?, ?, ?, ?, ?, ?)");
    const addBom = this.db.prepare("INSERT INTO robot_bom VALUES (?, ?, ?, ?)");
    const addKit = this.db.prepare("INSERT INTO field_kits VALUES (?, ?, ?, ?, ?)");
    const addReq = this.db.prepare("INSERT INTO field_kit_requirements VALUES (?, ?, ?)");
    const addMove = this.db.prepare(`INSERT INTO movements (timestamp, action, part_id, serial_no, quantity, from_location, to_location, person, robot_id, site_id, reason, incident_ref, symptom, shortage_caused_intervention) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    const now = "2026-08-19T08:00:00.000Z";
    this.db.exec("BEGIN IMMEDIATE");
    try {
      PARTS.forEach((part) => addPart.run(...part));
      LOCATIONS.forEach((location) => addLocation.run(...location));
      for (let i = 1; i <= 100; i += 1) {
        addRobot.run(`PDR-${String(i).padStart(3, "0")}`, i <= 60 ? "v0.5" : "v0.6", `SITE-${String(Math.ceil(i / 20)).padStart(2, "0")}`);
      }
      addKit.run("KIT-01", "Deployment Kit 01", "v0.5", "SITE-01", "FIELD-KIT-01");
      addKit.run("KIT-02", "Deployment Kit 02", "v0.5", "SITE-02", "FIELD-KIT-02");
      addKit.run("KIT-03", "Deployment Kit 03", "v0.6", "SITE-03", "FIELD-KIT-03");
      Object.entries(KIT_REQUIREMENTS).forEach(([kit, rows]) => rows.forEach(([part, qty]) => addReq.run(kit, part, qty)));

      const hqQuantities = [3, 7, 4, 5, 4, 5, 3, 2, 3, 9, 7, 8, 6, 5, 9, 10, 18, 24, 2, 2, 5, 8, 2, 3];
      PARTS.forEach((part, index) => addInventory.run(part[0], part[13] === "Engineering / prototype" ? "WORKSHOP" : "HQ-A3", "Available", hqQuantities[index], index === 2 ? hqQuantities[index] - 1 : hqQuantities[index], now));
      Object.entries(KIT_REQUIREMENTS).forEach(([kit, rows]) => {
        const location = kit.replace("KIT", "FIELD-KIT");
        rows.forEach(([part, qty]) => addInventory.run(part, location, "Available", kit === "KIT-02" && part === "P9R7-SEN-004-R2" ? 0 : qty, kit === "KIT-02" && part === "P9R7-SEN-004-R2" ? 0 : qty, now));
      });
      addInventory.run("P9R7-MOB-001-R2", "QUARANTINE", "Quarantine", 1, 1, now);
      addInventory.run("P9R7-SEN-004-R2", "QUARANTINE", "Quarantine", 1, 1, now);
      addInventory.run("P9R7-SEN-006-R1", "SITE-01", "Available", 1, 1, now);
      addInventory.run("P9R7-PWR-002-R1", "SITE-02", "Available", 1, 1, now);

      ["v0.5", "v0.6"].forEach((version) => {
        PARTS.filter((part) => part[9] === version || part[9] === "Universal").slice(0, 12).forEach((part) => addBom.run(version, part[0], part[0].includes("HARNESS") ? 2 : 1, part[12]));
      });

      const serials = [
        ["MOT-R2-001", "P9R7-MOB-001-R2", "INSTALLED", "PDR-017", "2026-05-03T09:00:00.000Z", "Installed", 0],
        ["MOT-R2-101", "P9R7-MOB-001-R2", "HQ-A3", null, null, "Available", 0],
        ["MOT-R2-102", "P9R7-MOB-001-R2", "FIELD-KIT-01", null, null, "Available", 0],
        ["MOT-R2-103", "P9R7-MOB-001-R2", "FIELD-KIT-02", null, null, "Available", 0],
        ["MOT-R3-101", "P9R7-MOB-001-R3", "HQ-A3", null, null, "Available", 0],
        ["MOT-R3-102", "P9R7-MOB-001-R3", "FIELD-KIT-03", null, null, "Available", 0],
        ["DEP-R2-001", "P9R7-SEN-004-R2", "INSTALLED", "PDR-021", "2026-06-10T07:00:00.000Z", "Installed", 0],
        ["DEP-R2-101", "P9R7-SEN-004-R2", "HQ-A3", null, null, "Available", 0],
        ["DEP-R3-101", "P9R7-SEN-004-R3", "HQ-A3", null, null, "Available", 0],
        ["LID-001", "P9R7-SEN-006-R1", "FIELD-KIT-01", null, null, "Available", 0],
        ["LID-002", "P9R7-SEN-006-R1", "FIELD-KIT-02", null, null, "Available", 0],
        ["CMP-R2-001", "P9R7-CMP-002-R2", "INSTALLED", "PDR-005", "2026-05-01T07:00:00.000Z", "Installed", 0],
        ["CMP-R2-101", "P9R7-CMP-002-R2", "HQ-A3", null, null, "Available", 0],
        ["CMP-R3-101", "P9R7-CMP-002-R3", "HQ-A3", null, null, "Available", 0],
      ];
      serials.forEach((serial) => addSerial.run(...serial));

      const incidents = [
        ["2026-08-01T04:20:00.000Z", "Failed removal", "P9R7-MOB-001-R2", "MOT-R2-099", 1, "INSTALLED", "QUARANTINE", "Field Ops", "PDR-011", "SITE-01", "Robot stopped during aisle run", "INC-0181", "Motor temperature warning", 0],
        ["2026-08-05T05:10:00.000Z", "Failed removal", "P9R7-MOB-001-R2", "MOT-R2-098", 1, "INSTALLED", "QUARANTINE", "Field Ops", "PDR-018", "SITE-01", "Intermittent drive loss", "INC-0184", "Encoder dropout", 0],
        ["2026-08-09T04:45:00.000Z", "Failed removal", "P9R7-MOB-001-R2", "MOT-R2-097", 1, "INSTALLED", "QUARANTINE", "Field Ops", "PDR-022", "SITE-02", "Drive would not initialise", "INC-0190", "No motor response", 1],
        ["2026-08-03T06:00:00.000Z", "Failed removal", "P9R7-SEN-004-R2", "DEP-R2-090", 1, "INSTALLED", "QUARANTINE", "Field Ops", "PDR-007", "SITE-01", "Depth feed unstable", "INC-0182", "Dropped frames", 0],
        ["2026-08-12T04:05:00.000Z", "Failed removal", "P9R7-SEN-004-R2", "DEP-R2-089", 1, "INSTALLED", "QUARANTINE", "Field Ops", "PDR-034", "SITE-02", "No replacement in field kit", "INC-0195", "Sensor not detected", 1],
        ["2026-08-13T08:20:00.000Z", "Failed removal", "P9R7-PWR-002-R1", null, 1, "SITE-03", "QUARANTINE", "Field Ops", "PDR-052", "SITE-03", "Charger failed self-test", "INC-0197", "Status LED error", 0],
      ];
      incidents.forEach((row) => addMove.run(...row));
      this.db.exec("COMMIT");
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  #balance(partId, locationId, status = "Available") {
    let row = this.db.prepare("SELECT * FROM inventory WHERE part_id = ? AND location_id = ? AND status = ?").get(partId, locationId, status);
    if (!row) {
      this.db.prepare("INSERT INTO inventory (part_id, location_id, status, system_qty, counted_qty) VALUES (?, ?, ?, 0, 0)").run(partId, locationId, status);
      row = this.db.prepare("SELECT * FROM inventory WHERE part_id = ? AND location_id = ? AND status = ?").get(partId, locationId, status);
    }
    return row;
  }

  getDashboard() {
    const kitRows = this.getKits();
    const criticalStockouts = kitRows.reduce((sum, kit) => sum + (kit.a_missing > 0 ? 1 : 0), 0);
    const accuracy = this.db.prepare(`SELECT 1.0 - (SUM(ABS(system_qty - counted_qty)) * 1.0 / NULLIF(SUM(system_qty), 0)) AS value FROM inventory WHERE counted_qty IS NOT NULL`).get().value || 0;
    const belowReorder = this.db.prepare(`
      SELECT COUNT(*) AS n FROM (
        SELECT p.part_id, p.reorder_point, COALESCE(SUM(CASE WHEN i.status = 'Available' THEN i.system_qty ELSE 0 END), 0) AS available
        FROM parts p LEFT JOIN inventory i ON i.part_id = p.part_id
        WHERE p.bucket = 'Deployment spares'
        GROUP BY p.part_id HAVING available < p.reorder_point
      )
    `).get().n;
    const missingInterventions = this.db.prepare("SELECT COUNT(*) AS n FROM movements WHERE shortage_caused_intervention = 1").get().n;
    const inventoryValue = this.db.prepare(`SELECT SUM(i.system_qty * p.unit_cost_pence) AS pence FROM inventory i JOIN parts p ON p.part_id = i.part_id WHERE i.status IN ('Available','Quarantine')`).get().pence || 0;
    const topFailures = this.db.prepare(`
      SELECT p.part_id, p.description, p.revision, COUNT(*) AS failures
      FROM movements m JOIN parts p ON p.part_id = m.part_id
      WHERE m.action = 'Failed removal'
      GROUP BY p.part_id ORDER BY failures DESC, p.part_id LIMIT 5
    `).all();
    const reorderRisks = this.db.prepare(`
      SELECT p.part_id, p.description, p.revision, p.criticality, p.reorder_point, p.lead_time_days,
             COALESCE(SUM(CASE WHEN i.status = 'Available' THEN i.system_qty ELSE 0 END), 0) AS available
      FROM parts p LEFT JOIN inventory i ON i.part_id = p.part_id
      WHERE p.bucket = 'Deployment spares'
      GROUP BY p.part_id HAVING available < p.reorder_point
      ORDER BY CASE p.criticality WHEN 'A' THEN 1 WHEN 'B' THEN 2 ELSE 3 END, (p.reorder_point - available) DESC
    `).all();
    const bucketSummary = this.db.prepare(`
      SELECT p.bucket, SUM(i.system_qty) AS units, SUM(i.system_qty * p.unit_cost_pence) AS value_pence
      FROM inventory i JOIN parts p ON p.part_id = i.part_id
      GROUP BY p.bucket ORDER BY p.bucket
    `).all();
    return {
      metrics: { critical_stockouts: criticalStockouts, inventory_accuracy: accuracy, below_reorder: belowReorder, missing_interventions: missingInterventions, inventory_value_pence: inventoryValue },
      kits: kitRows, top_failures: topFailures, reorder_risks: reorderRisks, bucket_summary: bucketSummary,
    };
  }

  getParts(filters = {}) {
    const clauses = [], values = [];
    if (filters.q) { clauses.push("(p.part_id LIKE ? OR p.description LIKE ? OR p.family_code LIKE ?)"); values.push(`%${filters.q}%`, `%${filters.q}%`, `%${filters.q}%`); }
    if (filters.criticality) { clauses.push("p.criticality = ?"); values.push(filters.criticality); }
    if (filters.bucket) { clauses.push("p.bucket = ?"); values.push(filters.bucket); }
    const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
    return this.db.prepare(`
      SELECT p.*, COALESCE(SUM(CASE WHEN i.status = 'Available' THEN i.system_qty ELSE 0 END), 0) AS available_qty,
             COALESCE(SUM(CASE WHEN i.status = 'Quarantine' THEN i.system_qty ELSE 0 END), 0) AS quarantine_qty,
             (SELECT COUNT(*) FROM movements m WHERE m.part_id = p.part_id AND m.action = 'Failed removal') AS failures
      FROM parts p LEFT JOIN inventory i ON i.part_id = p.part_id ${where}
      GROUP BY p.part_id ORDER BY CASE p.criticality WHEN 'A' THEN 1 WHEN 'B' THEN 2 ELSE 3 END, p.part_id
    `).all(...values);
  }

  getPart(partId) {
    const part = this.getParts().find((item) => item.part_id === partId);
    if (!part) throw new ValidationError(`Part ${partId} not found`, 404);
    const balances = this.db.prepare(`SELECT i.*, l.name AS location_name, l.location_type FROM inventory i JOIN locations l ON l.location_id = i.location_id WHERE i.part_id = ? ORDER BY l.location_type, l.location_id`).all(partId);
    const serials = this.db.prepare("SELECT * FROM serialized_components WHERE part_id = ? ORDER BY status, serial_no").all(partId);
    const movements = this.db.prepare("SELECT * FROM movements WHERE part_id = ? ORDER BY datetime(timestamp) DESC, id DESC LIMIT 30").all(partId);
    const bom = this.db.prepare("SELECT robot_version, quantity, field_replaceable FROM robot_bom WHERE part_id = ? ORDER BY robot_version").all(partId);
    return { ...part, balances, serials, movements, bom };
  }

  getLocations() { return this.db.prepare("SELECT * FROM locations ORDER BY location_type, location_id").all(); }
  getRobots() { return this.db.prepare("SELECT * FROM robots ORDER BY robot_id").all(); }
  getSerials() { return this.db.prepare(`SELECT s.*, p.description, p.revision, p.family_code, p.compatible_robot FROM serialized_components s JOIN parts p ON p.part_id = s.part_id ORDER BY s.status, s.serial_no`).all(); }

  getKits() {
    const kits = this.db.prepare("SELECT f.*, l.name AS location_name FROM field_kits f JOIN locations l ON l.location_id = f.location_id ORDER BY f.kit_id").all();
    return kits.map((kit) => {
      const contents = this.#kitContents(kit.kit_id);
      const missing = contents.filter((row) => row.missing_qty > 0);
      return { ...kit, required_lines: contents.length, missing_lines: missing.length, a_missing: missing.filter((row) => row.criticality === "A").length, ready: missing.filter((row) => row.criticality === "A").length === 0 };
    });
  }

  #kitContents(kitId) {
    const kit = this.db.prepare("SELECT * FROM field_kits WHERE kit_id = ?").get(kitId);
    if (!kit) throw new ValidationError(`Field kit ${kitId} not found`, 404);
    return this.db.prepare(`
      SELECT r.part_id, r.required_qty, p.description, p.revision, p.criticality, p.compatible_robot,
             COALESCE(i.system_qty, 0) AS in_kit_qty,
             MAX(r.required_qty - COALESCE(i.system_qty, 0), 0) AS missing_qty
      FROM field_kit_requirements r JOIN parts p ON p.part_id = r.part_id
      LEFT JOIN inventory i ON i.part_id = r.part_id AND i.location_id = ? AND i.status = 'Available'
      WHERE r.kit_id = ? ORDER BY CASE p.criticality WHEN 'A' THEN 1 WHEN 'B' THEN 2 ELSE 3 END, p.category, p.part_id
    `).all(kit.location_id, kitId);
  }

  getKit(kitId) {
    const kit = this.getKits().find((item) => item.kit_id === kitId);
    if (!kit) throw new ValidationError(`Field kit ${kitId} not found`, 404);
    return { ...kit, contents: this.#kitContents(kitId) };
  }

  getMovements(limit = 100) {
    return this.db.prepare(`SELECT m.*, printf('MOV-%04d', m.id) AS movement_id, p.description, p.revision FROM movements m JOIN parts p ON p.part_id = m.part_id ORDER BY datetime(m.timestamp) DESC, m.id DESC LIMIT ?`).all(Math.min(Number(limit) || 100, 500));
  }

  moveKitStock({ kit_id, part_id, quantity = 1, direction = "pack", person, reason = "Field kit preparation" }) {
    const qty = Number(quantity);
    if (!Number.isInteger(qty) || qty < 1) throw new ValidationError("Quantity must be a positive whole number");
    if (!person?.trim()) throw new ValidationError("Person is required");
    const kit = this.db.prepare("SELECT * FROM field_kits WHERE kit_id = ?").get(kit_id);
    const part = this.db.prepare("SELECT * FROM parts WHERE part_id = ?").get(part_id);
    if (!kit) throw new ValidationError(`Field kit ${kit_id} not found`, 404);
    if (!part) throw new ValidationError(`Part ${part_id} not found`, 404);
    if (!["Universal", kit.robot_version].includes(part.compatible_robot)) throw new ValidationError(`${part_id} is not compatible with ${kit.robot_version}`);
    const from = direction === "pack" ? "HQ-A3" : kit.location_id;
    const to = direction === "pack" ? kit.location_id : "HQ-A3";
    const source = this.#balance(part_id, from);
    if (source.system_qty < qty) throw new ValidationError(`Only ${source.system_qty} available at ${from}`);
    const target = this.#balance(part_id, to);
    const timestamp = new Date().toISOString();
    this.db.exec("BEGIN IMMEDIATE");
    try {
      this.db.prepare("UPDATE inventory SET system_qty = system_qty - ? WHERE id = ?").run(qty, source.id);
      this.db.prepare("UPDATE inventory SET system_qty = system_qty + ? WHERE id = ?").run(qty, target.id);
      const result = this.db.prepare(`INSERT INTO movements (timestamp, action, part_id, quantity, from_location, to_location, person, site_id, reason) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(timestamp, direction === "pack" ? "Kit checkout" : "Kit return", part_id, qty, from, to, person.trim(), kit.assigned_site, reason);
      this.db.exec("COMMIT");
      return { movement_id: `MOV-${String(result.lastInsertRowid).padStart(4, "0")}`, kit: this.getKit(kit_id) };
    } catch (error) { this.db.exec("ROLLBACK"); throw error; }
  }

  replaceFailed({ robot_id, failed_serial, replacement_serial, person, symptom, reason = "Field replacement" }) {
    if (!person?.trim()) throw new ValidationError("Person is required");
    if (!symptom?.trim()) throw new ValidationError("Failure symptom is required");
    const robot = this.db.prepare("SELECT * FROM robots WHERE robot_id = ?").get(robot_id);
    const failed = this.db.prepare(`SELECT s.*, p.family_code, p.description FROM serialized_components s JOIN parts p ON p.part_id = s.part_id WHERE s.serial_no = ?`).get(failed_serial);
    const replacement = this.db.prepare(`SELECT s.*, p.family_code, p.compatible_robot, p.description FROM serialized_components s JOIN parts p ON p.part_id = s.part_id WHERE s.serial_no = ?`).get(replacement_serial);
    if (!robot) throw new ValidationError(`Robot ${robot_id} not found`, 404);
    if (!failed || failed.status !== "Installed" || failed.robot_id !== robot_id) throw new ValidationError(`${failed_serial} is not installed on ${robot_id}`);
    if (!replacement || replacement.status !== "Available") throw new ValidationError(`${replacement_serial} is not available`);
    if (failed.family_code !== replacement.family_code) throw new ValidationError("Replacement must be from the same part family");
    if (!["Universal", robot.robot_version].includes(replacement.compatible_robot)) throw new ValidationError(`${replacement_serial} is not compatible with ${robot.robot_version}`);
    const source = this.#balance(replacement.part_id, replacement.location_id);
    if (source.system_qty < 1) throw new ValidationError(`No available balance for ${replacement_serial} at ${replacement.location_id}`);
    const quarantine = this.#balance(failed.part_id, "QUARANTINE", "Quarantine");
    const timestamp = new Date().toISOString();
    const incident = `INC-${timestamp.replace(/\D/g, "").slice(2, 14)}`;
    this.db.exec("BEGIN IMMEDIATE");
    try {
      this.db.prepare("UPDATE serialized_components SET location_id = 'QUARANTINE', robot_id = NULL, installed_at = NULL, status = 'Quarantine', failure_count = failure_count + 1 WHERE serial_no = ?").run(failed_serial);
      this.db.prepare("UPDATE serialized_components SET location_id = 'INSTALLED', robot_id = ?, installed_at = ?, status = 'Installed' WHERE serial_no = ?").run(robot_id, timestamp, replacement_serial);
      this.db.prepare("UPDATE inventory SET system_qty = system_qty - 1 WHERE id = ?").run(source.id);
      this.db.prepare("UPDATE inventory SET system_qty = system_qty + 1 WHERE id = ?").run(quarantine.id);
      const insert = this.db.prepare(`INSERT INTO movements (timestamp, action, part_id, serial_no, quantity, from_location, to_location, person, robot_id, site_id, reason, incident_ref, symptom) VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?)`);
      insert.run(timestamp, "Failed removal", failed.part_id, failed_serial, "INSTALLED", "QUARANTINE", person.trim(), robot_id, robot.site_id, reason, incident, symptom.trim());
      insert.run(timestamp, "Replacement installed", replacement.part_id, replacement_serial, replacement.location_id, "INSTALLED", person.trim(), robot_id, robot.site_id, reason, incident, symptom.trim());
      this.db.exec("COMMIT");
      return { incident_ref: incident, robot_id, failed_serial, replacement_serial };
    } catch (error) { this.db.exec("ROLLBACK"); throw error; }
  }
}
