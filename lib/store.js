import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

export const CRITICALITIES = ["A", "B", "C"];
export const MOVEMENT_ACTIONS = ["Transfer", "Failed removal", "Replacement installed"];
export const STOCK_LOCATION_IDS = ["HQ", "SITE-01", "SITE-02", "SITE-03", "SITE-04", "SITE-05"];

const SCHEMA_VERSION = 2;

const PARTS = [
  ["P9R7-PWR-001-R2", "BATTERY", "Battery pack", "Power", "R2", "A", "Supplier North", 56, 8, 1],
  ["P9R7-PWR-002-R1", "CHARGER", "Robot charger", "Power", "R1", "A", "Supplier North", 28, 8, 0],
  ["P9R7-MOB-001-R3", "DRIVE-MOTOR", "Drive motor", "Mobility", "R3", "A", "Motion Works", 42, 8, 1],
  ["P9R7-SEN-004-R3", "DEPTH-SENSOR", "Depth sensor", "Sensing", "R3", "A", "Vision Supply", 28, 8, 1],
  ["P9R7-SEN-006-R1", "SAFETY-LIDAR", "Safety lidar", "Sensing", "R1", "A", "Range Systems", 70, 6, 1],
  ["P9R7-CMP-002-R3", "COMPUTE", "Compute module", "Compute and networking", "R3", "A", "Compute Source", 56, 6, 1],
  ["P9R7-SAF-001-R1", "ESTOP-HARNESS", "Emergency-stop harness", "Safety", "R1", "A", "Cable Assembly Co", 49, 18, 0],
  ["P9R7-MOB-003-R3", "WHEEL-MODULE", "Wheel module", "Mobility", "R3", "B", "Motion Works", 21, 14, 0],
  ["P9R7-SEN-002-R1", "RGB-CAMERA", "RGB camera", "Sensing", "R1", "B", "Vision Supply", 21, 5, 1],
  ["P9R7-NET-001-R1", "NETWORK-SWITCH", "Network switch", "Compute and networking", "R1", "B", "Network Parts UK", 14, 8, 0],
  ["P9R7-CBL-004-R3", "POWER-HARNESS", "Power harness", "Power", "R3", "B", "Cable Assembly Co", 35, 18, 0],
  ["P9R7-CBL-010-R1", "POWER-CABLE", "Mains power cable", "Power", "R1", "C", "UK Electrical", 3, 25, 0],
  ["P9R7-MEC-020-R1", "FIXING-PACK", "Field fixing pack", "Mechanical", "R1", "C", "Fasteners Direct", 2, 35, 0],
];

const LOCATIONS = [
  ["HQ", "HQ stores", "HQ", 1],
  ["SITE-01", "Customer Site 1", "Customer site", 2],
  ["SITE-02", "Customer Site 2", "Customer site", 3],
  ["SITE-03", "Customer Site 3", "Customer site", 4],
  ["SITE-04", "Customer Site 4", "Customer site", 5],
  ["SITE-05", "Customer Site 5", "Customer site", 6],
  ["QUARANTINE", "Failed parts quarantine", "Quarantine", 7],
];

const LOCATION_MINIMUMS = {
  "P9R7-PWR-001-R2": [2, 1, 1, 1, 1, 1],
  "P9R7-PWR-002-R1": [3, 1, 1, 1, 1, 1],
  "P9R7-MOB-001-R3": [2, 1, 1, 1, 1, 1],
  "P9R7-SEN-004-R3": [2, 1, 1, 1, 1, 1],
  "P9R7-SEN-006-R1": [1, 1, 1, 1, 1, 1],
  "P9R7-CMP-002-R3": [1, 1, 1, 1, 1, 1],
  "P9R7-SAF-001-R1": [6, 2, 2, 2, 2, 2],
  "P9R7-MOB-003-R3": [4, 1, 1, 1, 1, 1],
  "P9R7-SEN-002-R1": [1, 0, 0, 0, 0, 0],
  "P9R7-NET-001-R1": [3, 1, 1, 1, 1, 1],
  "P9R7-CBL-004-R3": [6, 2, 2, 2, 2, 2],
  "P9R7-CBL-010-R1": [10, 2, 2, 2, 2, 2],
  "P9R7-MEC-020-R1": [15, 3, 3, 3, 3, 3],
};

const QUANTITY_STOCK = {
  "P9R7-PWR-002-R1": [6, 1, 1, 1, 1, 1],
  "P9R7-SAF-001-R1": [12, 2, 2, 2, 2, 2],
  "P9R7-MOB-003-R3": [8, 2, 2, 2, 2, 2],
  "P9R7-NET-001-R1": [5, 1, 1, 1, 1, 1],
  "P9R7-CBL-004-R3": [10, 2, 2, 2, 2, 2],
  "P9R7-CBL-010-R1": [15, 3, 3, 3, 3, 3],
  "P9R7-MEC-020-R1": [20, 4, 4, 4, 4, 4],
};

const AVAILABLE_SERIALS = [
  ...serialRange("BAT-HQ", "P9R7-PWR-001-R2", "HQ", 3),
  ...STOCK_LOCATION_IDS.slice(1).flatMap((location, index) => serialRange(`BAT-S${index + 1}`, "P9R7-PWR-001-R2", location, 1)),
  ...serialRange("MOT-HQ", "P9R7-MOB-001-R3", "HQ", 3),
  ["MOT-S1-001", "P9R7-MOB-001-R3", "SITE-01"],
  ["MOT-S2-001", "P9R7-MOB-001-R3", "SITE-02"],
  ["MOT-S3-004", "P9R7-MOB-001-R3", "SITE-03"],
  ["MOT-S4-001", "P9R7-MOB-001-R3", "SITE-04"],
  ["MOT-S5-001", "P9R7-MOB-001-R3", "SITE-05"],
  ...serialRange("DEP-HQ", "P9R7-SEN-004-R3", "HQ", 4),
  ["DEP-S1-001", "P9R7-SEN-004-R3", "SITE-01"],
  ["DEP-S2-001", "P9R7-SEN-004-R3", "SITE-02"],
  ["DEP-S4-001", "P9R7-SEN-004-R3", "SITE-04"],
  ["DEP-S5-001", "P9R7-SEN-004-R3", "SITE-05"],
  ["LID-HQ-001", "P9R7-SEN-006-R1", "HQ"],
  ["LID-S1-001", "P9R7-SEN-006-R1", "SITE-01"],
  ["LID-S2-001", "P9R7-SEN-006-R1", "SITE-02"],
  ["LID-S3-001", "P9R7-SEN-006-R1", "SITE-03"],
  ["LID-S4-001", "P9R7-SEN-006-R1", "SITE-04"],
  ...serialRange("CMP-HQ", "P9R7-CMP-002-R3", "HQ", 2),
  ...STOCK_LOCATION_IDS.slice(1).flatMap((location, index) => serialRange(`CMP-S${index + 1}`, "P9R7-CMP-002-R3", location, 1)),
  ...serialRange("CAM-HQ", "P9R7-SEN-002-R1", "HQ", 2),
  ["CAM-S1-001", "P9R7-SEN-002-R1", "SITE-01"],
  ["CAM-S3-001", "P9R7-SEN-002-R1", "SITE-03"],
  ["CAM-S5-001", "P9R7-SEN-002-R1", "SITE-05"],
];

const INSTALLED_SERIALS = [
  ["BAT-005-A", "P9R7-PWR-001-R2", "SITE-01", "PDR-005", "2026-05-03T09:00:00.000Z"],
  ["DEP-025-A", "P9R7-SEN-004-R3", "SITE-02", "PDR-025", "2026-06-10T07:00:00.000Z"],
  ["MOT-047-A", "P9R7-MOB-001-R3", "SITE-03", "PDR-047", "2026-04-18T08:30:00.000Z"],
  ["LID-047-A", "P9R7-SEN-006-R1", "SITE-03", "PDR-047", "2026-04-18T08:35:00.000Z"],
  ["CAM-083-A", "P9R7-SEN-002-R1", "SITE-05", "PDR-083", "2026-07-02T13:00:00.000Z"],
  ["MOT-011-B", "P9R7-MOB-001-R3", "SITE-01", "PDR-011", "2026-08-01T04:20:00.000Z"],
  ["MOT-018-B", "P9R7-MOB-001-R3", "SITE-01", "PDR-018", "2026-08-05T05:10:00.000Z"],
  ["MOT-022-B", "P9R7-MOB-001-R3", "SITE-02", "PDR-022", "2026-08-09T04:45:00.000Z"],
  ["DEP-007-B", "P9R7-SEN-004-R3", "SITE-01", "PDR-007", "2026-08-03T06:00:00.000Z"],
  ["DEP-034-B", "P9R7-SEN-004-R3", "SITE-02", "PDR-034", "2026-08-12T04:05:00.000Z"],
  ["CMP-068-B", "P9R7-CMP-002-R3", "SITE-04", "PDR-068", "2026-08-15T09:40:00.000Z"],
];

const QUARANTINED_SERIALS = [
  ["MOT-011-A", "P9R7-MOB-001-R3"],
  ["MOT-018-A", "P9R7-MOB-001-R3"],
  ["MOT-022-A", "P9R7-MOB-001-R3"],
  ["DEP-007-A", "P9R7-SEN-004-R3"],
  ["DEP-034-A", "P9R7-SEN-004-R3"],
  ["CMP-068-OLD", "P9R7-CMP-002-R3"],
];

const HISTORICAL_INCIDENTS = [
  ["2026-08-01T04:20:00.000Z", "P9R7-MOB-001-R3", "MOT-011-A", "MOT-011-B", "PDR-011", "SITE-01", "Motor temperature warning", "Robot stopped during aisle run", "INC-0181"],
  ["2026-08-05T05:10:00.000Z", "P9R7-MOB-001-R3", "MOT-018-A", "MOT-018-B", "PDR-018", "SITE-01", "Encoder dropout", "Intermittent drive loss", "INC-0184"],
  ["2026-08-09T04:45:00.000Z", "P9R7-MOB-001-R3", "MOT-022-A", "MOT-022-B", "PDR-022", "SITE-02", "No motor response", "Drive would not initialise", "INC-0190"],
  ["2026-08-03T06:00:00.000Z", "P9R7-SEN-004-R3", "DEP-007-A", "DEP-007-B", "PDR-007", "SITE-01", "Dropped frames", "Depth feed unstable", "INC-0182"],
  ["2026-08-12T04:05:00.000Z", "P9R7-SEN-004-R3", "DEP-034-A", "DEP-034-B", "PDR-034", "SITE-02", "Sensor not detected", "Depth feed unavailable", "INC-0195"],
  ["2026-08-15T09:40:00.000Z", "P9R7-CMP-002-R3", "CMP-068-OLD", "CMP-068-B", "PDR-068", "SITE-04", "Repeated compute restarts", "Robot would not remain online", "INC-0201"],
];

function serialRange(prefix, partId, locationId, count) {
  return Array.from({ length: count }, (_, index) => [`${prefix}-${String(index + 1).padStart(3, "0")}`, partId, locationId]);
}

function riskStatus(available, minimum) {
  if (available === 0 && minimum > 0) return "Stockout";
  if (available < minimum) return "Low";
  return "Healthy";
}

function criticalityOrder(value) {
  return { A: 1, B: 2, C: 3 }[value] || 4;
}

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
    const version = this.db.prepare("PRAGMA user_version").get().user_version;
    if (version !== SCHEMA_VERSION) {
      this.db.exec(`
        DROP TABLE IF EXISTS field_kit_requirements;
        DROP TABLE IF EXISTS field_kits;
        DROP TABLE IF EXISTS robot_bom;
        DROP TABLE IF EXISTS movements;
        DROP TABLE IF EXISTS serialized_components;
        DROP TABLE IF EXISTS inventory;
        DROP TABLE IF EXISTS location_minimums;
        DROP TABLE IF EXISTS robots;
        DROP TABLE IF EXISTS parts;
        DROP TABLE IF EXISTS locations;
      `);
    }
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS parts (
        part_id TEXT PRIMARY KEY, family_code TEXT NOT NULL, description TEXT NOT NULL, category TEXT NOT NULL,
        revision TEXT NOT NULL, criticality TEXT NOT NULL, supplier TEXT NOT NULL, lead_time_days INTEGER NOT NULL,
        company_minimum INTEGER NOT NULL, serialized INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS locations (
        location_id TEXT PRIMARY KEY, name TEXT NOT NULL, location_type TEXT NOT NULL, display_order INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS inventory (
        id INTEGER PRIMARY KEY AUTOINCREMENT, part_id TEXT NOT NULL REFERENCES parts(part_id),
        location_id TEXT NOT NULL REFERENCES locations(location_id), status TEXT NOT NULL,
        system_qty INTEGER NOT NULL DEFAULT 0, UNIQUE(part_id, location_id, status)
      );
      CREATE TABLE IF NOT EXISTS location_minimums (
        part_id TEXT NOT NULL REFERENCES parts(part_id), location_id TEXT NOT NULL REFERENCES locations(location_id),
        minimum_qty INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(part_id, location_id)
      );
      CREATE TABLE IF NOT EXISTS robots (
        robot_id TEXT PRIMARY KEY, site_id TEXT NOT NULL REFERENCES locations(location_id)
      );
      CREATE TABLE IF NOT EXISTS serialized_components (
        serial_no TEXT PRIMARY KEY, part_id TEXT NOT NULL REFERENCES parts(part_id),
        location_id TEXT NOT NULL REFERENCES locations(location_id), robot_id TEXT REFERENCES robots(robot_id),
        installed_at TEXT, status TEXT NOT NULL, failure_count INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS movements (
        id INTEGER PRIMARY KEY AUTOINCREMENT, timestamp TEXT NOT NULL, action TEXT NOT NULL,
        part_id TEXT NOT NULL REFERENCES parts(part_id), serial_no TEXT, quantity INTEGER NOT NULL,
        from_location TEXT REFERENCES locations(location_id), to_location TEXT REFERENCES locations(location_id),
        person TEXT NOT NULL, robot_id TEXT REFERENCES robots(robot_id), site_id TEXT REFERENCES locations(location_id),
        reason TEXT NOT NULL, incident_ref TEXT, symptom TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_inventory_part_location ON inventory(part_id, location_id);
      CREATE INDEX IF NOT EXISTS idx_movements_part_time ON movements(part_id, timestamp DESC);
      CREATE INDEX IF NOT EXISTS idx_movements_robot_time ON movements(robot_id, timestamp DESC);
      CREATE INDEX IF NOT EXISTS idx_serial_robot ON serialized_components(robot_id);
      PRAGMA user_version = ${SCHEMA_VERSION};
    `);
  }

  #seed() {
    if (this.db.prepare("SELECT COUNT(*) AS n FROM parts").get().n) return;
    const addPart = this.db.prepare("INSERT INTO parts VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
    const addLocation = this.db.prepare("INSERT INTO locations VALUES (?, ?, ?, ?)");
    const addMinimum = this.db.prepare("INSERT INTO location_minimums VALUES (?, ?, ?)");
    const addRobot = this.db.prepare("INSERT INTO robots VALUES (?, ?)");
    const addInventory = this.db.prepare("INSERT INTO inventory (part_id, location_id, status, system_qty) VALUES (?, ?, ?, ?)");
    const addSerial = this.db.prepare("INSERT INTO serialized_components VALUES (?, ?, ?, ?, ?, ?, ?)");
    const addMove = this.db.prepare(`INSERT INTO movements
      (timestamp, action, part_id, serial_no, quantity, from_location, to_location, person, robot_id, site_id, reason, incident_ref, symptom)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);

    this.db.exec("BEGIN IMMEDIATE");
    try {
      PARTS.forEach((part) => addPart.run(...part));
      LOCATIONS.forEach((location) => addLocation.run(...location));
      for (let i = 1; i <= 100; i += 1) {
        addRobot.run(`PDR-${String(i).padStart(3, "0")}`, `SITE-${String(Math.ceil(i / 20)).padStart(2, "0")}`);
      }
      Object.entries(LOCATION_MINIMUMS).forEach(([partId, values]) => {
        STOCK_LOCATION_IDS.forEach((locationId, index) => addMinimum.run(partId, locationId, values[index]));
      });

      AVAILABLE_SERIALS.forEach(([serial, part, location]) => addSerial.run(serial, part, location, null, null, "Available", 0));
      INSTALLED_SERIALS.forEach(([serial, part, location, robot, installedAt]) => addSerial.run(serial, part, location, robot, installedAt, "Installed", 0));
      QUARANTINED_SERIALS.forEach(([serial, part]) => addSerial.run(serial, part, "QUARANTINE", null, null, "Quarantine", 1));

      PARTS.forEach((part) => {
        const [partId, , , , , , , , , serialized] = part;
        STOCK_LOCATION_IDS.forEach((locationId, index) => {
          const quantity = serialized
            ? this.db.prepare("SELECT COUNT(*) AS n FROM serialized_components WHERE part_id = ? AND location_id = ? AND status = 'Available'").get(partId, locationId).n
            : QUANTITY_STOCK[partId][index];
          addInventory.run(partId, locationId, "Available", quantity);
        });
        const quarantined = serialized
          ? this.db.prepare("SELECT COUNT(*) AS n FROM serialized_components WHERE part_id = ? AND status = 'Quarantine'").get(partId).n
          : partId === "P9R7-PWR-002-R1" ? 1 : 0;
        addInventory.run(partId, "QUARANTINE", "Quarantine", quarantined);
      });

      HISTORICAL_INCIDENTS.forEach(([timestamp, part, failedSerial, replacementSerial, robot, site, symptom, reason, incident]) => {
        addMove.run(timestamp, "Failed removal", part, failedSerial, 1, site, "QUARANTINE", "Field Operations", robot, site, reason, incident, symptom);
        addMove.run(timestamp, "Replacement installed", part, replacementSerial, 1, site, site, "Field Operations", robot, site, reason, incident, symptom);
      });
      addMove.run("2026-08-13T08:20:00.000Z", "Failed removal", "P9R7-PWR-002-R1", null, 1, "SITE-03", "QUARANTINE", "Field Operations", "PDR-052", "SITE-03", "Charger failed self-test", "INC-0197", "Status light error");
      addMove.run("2026-08-16T10:00:00.000Z", "Transfer", "P9R7-CBL-004-R3", null, 2, "HQ", "SITE-04", "Morgan Lee", null, "SITE-04", "Replenish site stock", null, null);
      addMove.run("2026-08-18T14:30:00.000Z", "Transfer", "P9R7-PWR-001-R2", "BAT-S5-001", 1, "HQ", "SITE-05", "Riya Patel", null, "SITE-05", "Planned site replenishment", null, null);
      this.db.exec("COMMIT");
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  #balance(partId, locationId, status = "Available") {
    let row = this.db.prepare("SELECT * FROM inventory WHERE part_id = ? AND location_id = ? AND status = ?").get(partId, locationId, status);
    if (!row) {
      this.db.prepare("INSERT INTO inventory (part_id, location_id, status, system_qty) VALUES (?, ?, ?, 0)").run(partId, locationId, status);
      row = this.db.prepare("SELECT * FROM inventory WHERE part_id = ? AND location_id = ? AND status = ?").get(partId, locationId, status);
    }
    return row;
  }

  #partBase(partId) {
    const part = this.db.prepare("SELECT * FROM parts WHERE part_id = ?").get(partId);
    if (!part) throw new ValidationError(`Part ${partId} not found`, 404);
    return part;
  }

  #locationBase(locationId) {
    const location = this.db.prepare("SELECT * FROM locations WHERE location_id = ?").get(locationId);
    if (!location) throw new ValidationError(`Location ${locationId} not found`, 404);
    return location;
  }

  #robotBase(robotId) {
    const robot = this.db.prepare("SELECT * FROM robots WHERE robot_id = ?").get(robotId);
    if (!robot) throw new ValidationError(`Robot ${robotId} not found`, 404);
    return robot;
  }

  #risks() {
    const risks = [];
    this.getParts().forEach((part) => {
      if (part.available_qty < part.company_minimum) {
        risks.push({
          scope: "Company", location_id: null, location_name: "All locations", part_id: part.part_id,
          description: part.description, revision: part.revision, criticality: part.criticality,
          lead_time_days: part.lead_time_days, available: part.available_qty, minimum_qty: part.company_minimum,
          gap: part.company_minimum - part.available_qty, status: riskStatus(part.available_qty, part.company_minimum),
        });
      }
    });
    const rows = this.db.prepare(`
      SELECT p.part_id, p.description, p.revision, p.criticality, p.lead_time_days,
             l.location_id, l.name AS location_name, lm.minimum_qty,
             COALESCE(i.system_qty, 0) AS available
      FROM location_minimums lm
      JOIN parts p ON p.part_id = lm.part_id
      JOIN locations l ON l.location_id = lm.location_id
      LEFT JOIN inventory i ON i.part_id = lm.part_id AND i.location_id = lm.location_id AND i.status = 'Available'
      WHERE lm.minimum_qty > 0 AND COALESCE(i.system_qty, 0) < lm.minimum_qty
    `).all();
    rows.forEach((row) => risks.push({
      scope: "Location", ...row, gap: row.minimum_qty - row.available,
      status: riskStatus(row.available, row.minimum_qty),
    }));
    return risks.sort((a, b) => {
      if (a.status !== b.status) return a.status === "Stockout" ? -1 : 1;
      if (a.criticality !== b.criticality) return criticalityOrder(a.criticality) - criticalityOrder(b.criticality);
      if (a.gap !== b.gap) return b.gap - a.gap;
      return a.part_id.localeCompare(b.part_id);
    });
  }

  getDashboard() {
    const risks = this.#risks();
    const topFailures = this.db.prepare(`
      SELECT p.part_id, p.description, p.revision, p.criticality, COUNT(*) AS failures,
             COUNT(DISTINCT m.robot_id) AS affected_robots, COUNT(DISTINCT m.site_id) AS affected_sites
      FROM movements m JOIN parts p ON p.part_id = m.part_id
      WHERE m.action = 'Failed removal'
      GROUP BY p.part_id ORDER BY failures DESC, p.part_id LIMIT 5
    `).all();
    return {
      metrics: {
        available_spares: this.db.prepare("SELECT COALESCE(SUM(system_qty), 0) AS n FROM inventory WHERE status = 'Available'").get().n,
        low_stock_alerts: risks.length,
        quarantined_units: this.db.prepare("SELECT COALESCE(SUM(system_qty), 0) AS n FROM inventory WHERE status = 'Quarantine'").get().n,
        serialized_assignments: this.db.prepare("SELECT COUNT(*) AS n FROM serialized_components WHERE status = 'Installed'").get().n,
        controlled_parts: this.db.prepare("SELECT COUNT(*) AS n FROM parts").get().n,
      },
      location_summary: this.getLocations().filter((location) => STOCK_LOCATION_IDS.includes(location.location_id)),
      shortage_risks: risks,
      top_failures: topFailures,
    };
  }

  getParts(filters = {}) {
    let parts = this.db.prepare(`
      SELECT p.*,
        (SELECT COALESCE(SUM(i.system_qty), 0) FROM inventory i WHERE i.part_id = p.part_id AND i.status = 'Available') AS available_qty,
        (SELECT COALESCE(SUM(i.system_qty), 0) FROM inventory i WHERE i.part_id = p.part_id AND i.status = 'Quarantine') AS quarantine_qty,
        (SELECT COUNT(*) FROM serialized_components s WHERE s.part_id = p.part_id AND s.status = 'Installed') AS assigned_qty,
        (SELECT COUNT(*) FROM movements m WHERE m.part_id = p.part_id AND m.action = 'Failed removal') AS failures
      FROM parts p ORDER BY CASE p.criticality WHEN 'A' THEN 1 WHEN 'B' THEN 2 ELSE 3 END, p.part_id
    `).all().map((part) => ({
      ...part,
      company_status: riskStatus(part.available_qty, part.company_minimum),
      location_balances: Object.fromEntries(STOCK_LOCATION_IDS.map((locationId) => [locationId, this.#locationBalance(part.part_id, locationId)])),
    }));
    if (filters.q) {
      const query = String(filters.q).toLowerCase();
      parts = parts.filter((part) => [part.part_id, part.description, part.family_code].some((value) => value.toLowerCase().includes(query)));
    }
    if (filters.criticality) parts = parts.filter((part) => part.criticality === filters.criticality);
    if (filters.risk === "true") parts = parts.filter((part) => part.company_status !== "Healthy" || this.#partHasLocationRisk(part.part_id));
    if (filters.location_id && STOCK_LOCATION_IDS.includes(filters.location_id)) {
      parts = parts.map((part) => ({ ...part, selected_location: this.#locationBalance(part.part_id, filters.location_id) }));
    }
    return parts;
  }

  #partHasLocationRisk(partId) {
    return Boolean(this.db.prepare(`
      SELECT 1 FROM location_minimums lm
      LEFT JOIN inventory i ON i.part_id = lm.part_id AND i.location_id = lm.location_id AND i.status = 'Available'
      WHERE lm.part_id = ? AND lm.minimum_qty > 0 AND COALESCE(i.system_qty, 0) < lm.minimum_qty LIMIT 1
    `).get(partId));
  }

  #locationBalance(partId, locationId) {
    const row = this.db.prepare(`
      SELECT l.location_id, l.name AS location_name, COALESCE(i.system_qty, 0) AS available_qty,
             COALESCE(lm.minimum_qty, 0) AS minimum_qty
      FROM locations l
      LEFT JOIN inventory i ON i.part_id = ? AND i.location_id = l.location_id AND i.status = 'Available'
      LEFT JOIN location_minimums lm ON lm.part_id = ? AND lm.location_id = l.location_id
      WHERE l.location_id = ?
    `).get(partId, partId, locationId);
    return { ...row, status: riskStatus(row.available_qty, row.minimum_qty) };
  }

  getPart(partId) {
    const part = this.getParts().find((item) => item.part_id === partId);
    if (!part) throw new ValidationError(`Part ${partId} not found`, 404);
    const balances = STOCK_LOCATION_IDS.map((locationId) => this.#locationBalance(partId, locationId));
    const serials = this.db.prepare(`
      SELECT s.*, l.name AS location_name, r.site_id AS robot_site
      FROM serialized_components s JOIN locations l ON l.location_id = s.location_id
      LEFT JOIN robots r ON r.robot_id = s.robot_id
      WHERE s.part_id = ? ORDER BY CASE s.status WHEN 'Installed' THEN 1 WHEN 'Available' THEN 2 ELSE 3 END, s.serial_no
    `).all(partId);
    const movements = this.db.prepare(`
      SELECT m.*, printf('MOV-%04d', m.id) AS movement_id
      FROM movements m WHERE m.part_id = ? ORDER BY datetime(m.timestamp) DESC, m.id DESC LIMIT 30
    `).all(partId);
    return { ...part, balances, serials, movements };
  }

  getLocations() {
    return this.db.prepare("SELECT * FROM locations ORDER BY display_order").all().map((location) => {
      const quarantine = location.location_id === "QUARANTINE";
      const units = this.db.prepare("SELECT COALESCE(SUM(system_qty), 0) AS n FROM inventory WHERE location_id = ? AND status = ?").get(location.location_id, quarantine ? "Quarantine" : "Available").n;
      const lowStock = quarantine ? 0 : this.db.prepare(`
        SELECT COUNT(*) AS n FROM location_minimums lm
        LEFT JOIN inventory i ON i.part_id = lm.part_id AND i.location_id = lm.location_id AND i.status = 'Available'
        WHERE lm.location_id = ? AND lm.minimum_qty > 0 AND COALESCE(i.system_qty, 0) < lm.minimum_qty
      `).get(location.location_id).n;
      const robotCount = this.db.prepare("SELECT COUNT(*) AS n FROM robots WHERE site_id = ?").get(location.location_id).n;
      const installedCount = this.db.prepare("SELECT COUNT(*) AS n FROM serialized_components WHERE location_id = ? AND status = 'Installed'").get(location.location_id).n;
      return { ...location, available_units: quarantine ? 0 : units, quarantine_units: quarantine ? units : 0, low_stock_lines: lowStock, robot_count: robotCount, installed_serials: installedCount };
    });
  }

  getLocation(locationId) {
    const location = this.getLocations().find((item) => item.location_id === locationId);
    if (!location) throw new ValidationError(`Location ${locationId} not found`, 404);
    const quarantine = locationId === "QUARANTINE";
    const balances = quarantine
      ? this.db.prepare(`
          SELECT p.part_id, p.description, p.revision, p.criticality, p.serialized,
                 COALESCE(i.system_qty, 0) AS available_qty, 0 AS minimum_qty, 'Quarantine' AS status
          FROM parts p LEFT JOIN inventory i ON i.part_id = p.part_id AND i.location_id = 'QUARANTINE' AND i.status = 'Quarantine'
          WHERE COALESCE(i.system_qty, 0) > 0 ORDER BY i.system_qty DESC, p.part_id
        `).all()
      : this.db.prepare(`
          SELECT p.part_id, p.description, p.revision, p.criticality, p.serialized,
                 COALESCE(i.system_qty, 0) AS available_qty, lm.minimum_qty
          FROM parts p JOIN location_minimums lm ON lm.part_id = p.part_id AND lm.location_id = ?
          LEFT JOIN inventory i ON i.part_id = p.part_id AND i.location_id = ? AND i.status = 'Available'
          ORDER BY CASE p.criticality WHEN 'A' THEN 1 WHEN 'B' THEN 2 ELSE 3 END, p.part_id
        `).all(locationId, locationId).map((row) => ({ ...row, status: riskStatus(row.available_qty, row.minimum_qty) }));
    const robots = this.getRobots({ site_id: locationId });
    const movements = this.db.prepare(`
      SELECT m.*, printf('MOV-%04d', m.id) AS movement_id, p.description, p.revision
      FROM movements m JOIN parts p ON p.part_id = m.part_id
      WHERE m.from_location = ? OR m.to_location = ? OR m.site_id = ?
      ORDER BY datetime(m.timestamp) DESC, m.id DESC LIMIT 40
    `).all(locationId, locationId, locationId);
    return { ...location, balances, robots, movements };
  }

  getRobots(filters = {}) {
    let robots = this.db.prepare(`
      SELECT r.*, l.name AS site_name,
             (SELECT COUNT(*) FROM serialized_components s WHERE s.robot_id = r.robot_id AND s.status = 'Installed') AS installed_serials
      FROM robots r JOIN locations l ON l.location_id = r.site_id ORDER BY r.robot_id
    `).all();
    if (filters.site_id) robots = robots.filter((robot) => robot.site_id === filters.site_id);
    if (filters.q) {
      const query = String(filters.q).toLowerCase();
      robots = robots.filter((robot) => robot.robot_id.toLowerCase().includes(query));
    }
    return robots;
  }

  getRobot(robotId) {
    const robot = this.getRobots().find((item) => item.robot_id === robotId);
    if (!robot) throw new ValidationError(`Robot ${robotId} not found`, 404);
    const installed = this.db.prepare(`
      SELECT s.*, p.description, p.revision, p.category, p.criticality
      FROM serialized_components s JOIN parts p ON p.part_id = s.part_id
      WHERE s.robot_id = ? AND s.status = 'Installed' ORDER BY p.category, p.part_id
    `).all(robotId);
    const movements = this.db.prepare(`
      SELECT m.*, printf('MOV-%04d', m.id) AS movement_id, p.description, p.revision
      FROM movements m JOIN parts p ON p.part_id = m.part_id
      WHERE m.robot_id = ? ORDER BY datetime(m.timestamp) DESC, m.id DESC LIMIT 40
    `).all(robotId);
    return { ...robot, installed, movements };
  }

  getSerials() {
    return this.db.prepare(`
      SELECT s.*, p.description, p.revision, p.family_code, p.criticality, l.name AS location_name
      FROM serialized_components s JOIN parts p ON p.part_id = s.part_id
      JOIN locations l ON l.location_id = s.location_id
      ORDER BY CASE s.status WHEN 'Installed' THEN 1 WHEN 'Available' THEN 2 ELSE 3 END, s.serial_no
    `).all();
  }

  getMovements(limit = 100) {
    return this.db.prepare(`
      SELECT m.*, printf('MOV-%04d', m.id) AS movement_id, p.description, p.revision, p.criticality
      FROM movements m JOIN parts p ON p.part_id = m.part_id
      ORDER BY datetime(m.timestamp) DESC, m.id DESC LIMIT ?
    `).all(Math.min(Number(limit) || 100, 500));
  }

  transferStock({ part_id, serial_no, quantity = 1, from_location, to_location, person, reason = "Stock transfer" }) {
    const part = this.#partBase(part_id);
    const from = this.#locationBase(from_location);
    const to = this.#locationBase(to_location);
    if (!STOCK_LOCATION_IDS.includes(from.location_id) || !STOCK_LOCATION_IDS.includes(to.location_id)) throw new ValidationError("Transfers are only allowed between HQ and customer sites");
    if (from.location_id === to.location_id) throw new ValidationError("Source and destination must be different");
    if (!person?.trim()) throw new ValidationError("Person is required");
    if (!reason?.trim()) throw new ValidationError("Reason is required");
    const qty = Number(quantity);
    if (!Number.isInteger(qty) || qty < 1) throw new ValidationError("Quantity must be a positive whole number");
    if (part.serialized && qty !== 1) throw new ValidationError("Serial-tracked components move one at a time");
    if (part.serialized && !serial_no) throw new ValidationError("Serial number is required for this part");
    if (!part.serialized && serial_no) throw new ValidationError("Serial number is not used for quantity-tracked parts");
    if (part.serialized) {
      const serial = this.db.prepare("SELECT * FROM serialized_components WHERE serial_no = ?").get(serial_no);
      if (!serial || serial.part_id !== part_id) throw new ValidationError(`${serial_no} is not a valid serial for ${part_id}`);
      if (serial.status !== "Available" || serial.location_id !== from_location) throw new ValidationError(`${serial_no} is not available at ${from_location}`);
    }
    const source = this.#balance(part_id, from_location);
    if (source.system_qty < qty) throw new ValidationError(`Only ${source.system_qty} available at ${from_location}`);
    const target = this.#balance(part_id, to_location);
    const timestamp = new Date().toISOString();
    this.db.exec("BEGIN IMMEDIATE");
    try {
      this.db.prepare("UPDATE inventory SET system_qty = system_qty - ? WHERE id = ?").run(qty, source.id);
      this.db.prepare("UPDATE inventory SET system_qty = system_qty + ? WHERE id = ?").run(qty, target.id);
      if (part.serialized) this.db.prepare("UPDATE serialized_components SET location_id = ? WHERE serial_no = ?").run(to_location, serial_no);
      const result = this.db.prepare(`INSERT INTO movements
        (timestamp, action, part_id, serial_no, quantity, from_location, to_location, person, site_id, reason)
        VALUES (?, 'Transfer', ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(timestamp, part_id, serial_no || null, qty, from_location, to_location, person.trim(), to.location_type === "Customer site" ? to_location : from.location_type === "Customer site" ? from_location : null, reason.trim());
      this.db.exec("COMMIT");
      return { movement_id: `MOV-${String(result.lastInsertRowid).padStart(4, "0")}`, part_id, serial_no: serial_no || null, quantity: qty, from_location, to_location };
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  replaceFailed({ robot_id, failed_serial, replacement_serial, person, symptom, reason = "Field replacement" }) {
    if (!person?.trim()) throw new ValidationError("Person is required");
    if (!symptom?.trim()) throw new ValidationError("Failure symptom is required");
    if (!reason?.trim()) throw new ValidationError("Reason is required");
    const robot = this.#robotBase(robot_id);
    const failed = this.db.prepare("SELECT * FROM serialized_components WHERE serial_no = ?").get(failed_serial);
    const replacement = this.db.prepare("SELECT * FROM serialized_components WHERE serial_no = ?").get(replacement_serial);
    if (!failed || failed.status !== "Installed" || failed.robot_id !== robot_id) throw new ValidationError(`${failed_serial} is not installed on ${robot_id}`);
    if (!replacement || replacement.status !== "Available") throw new ValidationError(`${replacement_serial} is not available`);
    if (failed.part_id !== replacement.part_id) throw new ValidationError("Replacement must be the same part type");
    if (replacement.location_id !== robot.site_id) throw new ValidationError(`${replacement_serial} must be transferred to ${robot.site_id} before installation`);
    const source = this.#balance(replacement.part_id, robot.site_id);
    if (source.system_qty < 1) throw new ValidationError(`No available balance for ${replacement_serial} at ${robot.site_id}`);
    const quarantine = this.#balance(failed.part_id, "QUARANTINE", "Quarantine");
    const timestamp = new Date().toISOString();
    const incident = `INC-${timestamp.replace(/\D/g, "").slice(2, 14)}`;
    this.db.exec("BEGIN IMMEDIATE");
    try {
      this.db.prepare("UPDATE serialized_components SET location_id = 'QUARANTINE', robot_id = NULL, installed_at = NULL, status = 'Quarantine', failure_count = failure_count + 1 WHERE serial_no = ?").run(failed_serial);
      this.db.prepare("UPDATE serialized_components SET location_id = ?, robot_id = ?, installed_at = ?, status = 'Installed' WHERE serial_no = ?").run(robot.site_id, robot_id, timestamp, replacement_serial);
      this.db.prepare("UPDATE inventory SET system_qty = system_qty - 1 WHERE id = ?").run(source.id);
      this.db.prepare("UPDATE inventory SET system_qty = system_qty + 1 WHERE id = ?").run(quarantine.id);
      const insert = this.db.prepare(`INSERT INTO movements
        (timestamp, action, part_id, serial_no, quantity, from_location, to_location, person, robot_id, site_id, reason, incident_ref, symptom)
        VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?)`);
      insert.run(timestamp, "Failed removal", failed.part_id, failed_serial, robot.site_id, "QUARANTINE", person.trim(), robot_id, robot.site_id, reason.trim(), incident, symptom.trim());
      insert.run(timestamp, "Replacement installed", replacement.part_id, replacement_serial, robot.site_id, robot.site_id, person.trim(), robot_id, robot.site_id, reason.trim(), incident, symptom.trim());
      this.db.exec("COMMIT");
      return { incident_ref: incident, robot_id, site_id: robot.site_id, failed_serial, replacement_serial };
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }
}
