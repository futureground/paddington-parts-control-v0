const state = {
  view: "overview",
  config: null,
  dashboard: null,
  parts: [],
  locations: [],
  robots: [],
  serials: [],
  movements: [],
  partRows: null,
  robotRows: null,
  partFilters: { q: "", criticality: "", risk: "" },
  robotFilters: { q: "", site_id: "" },
};

const app = document.querySelector("#app");
const pageTitle = document.querySelector("#page-title");
const detailDialog = document.querySelector("#detail-dialog");
const detailContent = document.querySelector("#detail-content");
const validViews = ["overview", "locations", "parts", "robots", "movements"];

const esc = (value) => String(value ?? "")
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;")
  .replaceAll("'", "&#039;");

const date = (value) => new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
}).format(new Date(value));

const shortLocation = (locationId) => {
  if (locationId === "HQ") return "HQ";
  if (locationId === "QUARANTINE") return "Quarantine";
  return `Site ${Number(locationId?.split("-")[1])}`;
};

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: { "content-type": "application/json", ...(options.headers || {}) },
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || "Request failed");
  return body;
}

function badge(value, tone = "neutral") {
  return `<span class="badge ${tone}">${esc(value)}</span>`;
}

function statusBadge(status) {
  const tone = status === "Healthy" || status === "Available" || status === "Installed"
    ? "good"
    : status === "Low"
      ? "warn"
      : "bad";
  return badge(status, tone);
}

function criticality(value) {
  return badge(`Criticality ${value}`, value === "A" ? "bad" : value === "B" ? "warn" : "neutral");
}

function plural(count, singular, pluralValue = `${singular}s`) {
  return `${count} ${count === 1 ? singular : pluralValue}`;
}

function showToast(message) {
  const toast = document.querySelector("#toast");
  toast.textContent = message;
  toast.classList.add("show");
  window.setTimeout(() => toast.classList.remove("show"), 3000);
}

function showLoading() {
  return `<section class="loading" aria-label="Loading"><span></span><span></span><span></span></section>`;
}

function showEmpty(title, message) {
  return `<section class="empty"><h2>${esc(title)}</h2><p>${esc(message)}</p></section>`;
}

async function refresh() {
  [state.dashboard, state.parts, state.locations, state.robots, state.serials, state.movements] = await Promise.all([
    api("/api/dashboard"),
    api("/api/parts"),
    api("/api/locations"),
    api("/api/robots"),
    api("/api/serials"),
    api("/api/movements?limit=150"),
  ]);
  state.partRows = null;
  state.robotRows = null;
}

async function init() {
  try {
    state.config = await api("/api/config");
    await refresh();
    populateForms();
    render();
    const params = new URLSearchParams(location.search);
    if (params.get("location")) await openLocation(params.get("location"));
    if (params.get("part")) await openPart(params.get("part"));
    if (params.get("robot")) await openRobot(params.get("robot"));
    if (params.get("action") === "replace") openReplace(params.get("robot") || "");
  } catch (error) {
    app.innerHTML = `<section class="empty"><h2>Parts Control could not load</h2><p>${esc(error.message)}</p><button class="button button-primary" onclick="location.reload()">Retry</button></section>`;
  }
}

function stockLocations() {
  return state.locations.filter((locationItem) => state.config.stock_locations.includes(locationItem.location_id));
}

function populateForms() {
  const partOptions = state.parts.map((part) => `<option value="${part.part_id}">${part.part_id} | ${esc(part.description)} ${part.revision}</option>`).join("");
  document.querySelector("#transfer-part").innerHTML = partOptions;
  const locationOptions = stockLocations().map((locationItem) => `<option value="${locationItem.location_id}">${locationItem.location_id} | ${esc(locationItem.name)}</option>`).join("");
  document.querySelector("#transfer-from").innerHTML = locationOptions;
  document.querySelector("#transfer-to").innerHTML = locationOptions;
  document.querySelector("#replace-robot").innerHTML = `<option value="">Select robot</option>${state.robots.map((robot) => `<option value="${robot.robot_id}">${robot.robot_id} | ${shortLocation(robot.site_id)}</option>`).join("")}`;
  updateTransferFields();
  updateReplacementOptions();
}

function updateTransferFields() {
  const partId = document.querySelector("#transfer-part").value;
  const source = document.querySelector("#transfer-from").value;
  const part = state.parts.find((item) => item.part_id === partId);
  const field = document.querySelector("#transfer-serial-field");
  const select = document.querySelector("#transfer-serial");
  const quantity = document.querySelector("#transfer-quantity");
  field.hidden = !part?.serialized;
  select.required = Boolean(part?.serialized);
  quantity.readOnly = Boolean(part?.serialized);
  if (part?.serialized) {
    quantity.value = "1";
    const available = state.serials.filter((serial) => serial.part_id === partId && serial.location_id === source && serial.status === "Available");
    select.innerHTML = `<option value="">Select serial</option>${available.map((serial) => `<option value="${serial.serial_no}">${serial.serial_no}</option>`).join("")}`;
  } else {
    select.innerHTML = "";
  }
}

function updateReplacementOptions(preferredFailed = "") {
  const robotId = document.querySelector("#replace-robot").value;
  const failedSelect = document.querySelector("#failed-serial");
  const replacementSelect = document.querySelector("#replacement-serial");
  const help = document.querySelector("#replacement-help");
  const installed = robotId ? state.serials.filter((serial) => serial.status === "Installed" && serial.robot_id === robotId) : [];
  const currentFailed = preferredFailed || failedSelect.value;
  failedSelect.innerHTML = `<option value="">Select installed component</option>${installed.map((serial) => `<option value="${serial.serial_no}">${serial.serial_no} | ${esc(serial.description)} ${serial.revision}</option>`).join("")}`;
  if (installed.some((serial) => serial.serial_no === currentFailed)) failedSelect.value = currentFailed;
  const failed = state.serials.find((serial) => serial.serial_no === failedSelect.value);
  const robot = state.robots.find((item) => item.robot_id === robotId);
  const available = failed && robot
    ? state.serials.filter((serial) => serial.part_id === failed.part_id && serial.status === "Available" && serial.location_id === robot.site_id)
    : [];
  replacementSelect.innerHTML = `<option value="">${failed ? "Select same-site replacement" : "Choose the failed component first"}</option>${available.map((serial) => `<option value="${serial.serial_no}">${serial.serial_no} | ${shortLocation(serial.location_id)}</option>`).join("")}`;
  help.textContent = failed && robot
    ? available.length ? `Showing available ${failed.description.toLowerCase()} spares at ${shortLocation(robot.site_id)}.` : `No matching spare is available at ${shortLocation(robot.site_id)}. Move one there first.`
    : "Choose the failed component first.";
}

function render() {
  document.querySelectorAll(".nav-item").forEach((button) => button.classList.toggle("is-active", button.dataset.view === state.view));
  if (state.view === "overview") renderOverview();
  if (state.view === "locations") renderLocations();
  if (state.view === "parts") renderParts();
  if (state.view === "robots") renderRobots();
  if (state.view === "movements") renderMovements();
}

function renderOverview() {
  pageTitle.textContent = "Inventory overview";
  const { metrics, shortage_risks: risks, location_summary: locations, top_failures: failures } = state.dashboard;
  app.innerHTML = `
    <section class="notice">
      <strong>Prototype seed data</strong>
      <span>Thirteen operational part types, 100 identical robots, HQ and five customer sites.</span>
    </section>
    ${state.config.persistence === "ephemeral-demo" ? `<section class="notice notice-neutral"><strong>Public demo mode</strong><span>Changes can reset when the server restarts. Production needs persistent storage.</span></section>` : ""}
    <section class="decision-intro">
      <div><p class="kicker">The operating questions</p><h2>Stock, location, assignment, shortages and failures</h2></div>
      <span>${metrics.controlled_parts} controlled part types</span>
    </section>
    <section class="metrics metrics-four">
      <article class="metric"><span>Available spares</span><strong>${metrics.available_spares}</strong><small>HQ and five sites</small></article>
      <article class="metric warning"><span>Low-stock alerts</span><strong>${metrics.low_stock_alerts}</strong><small>Local and company policies</small></article>
      <article class="metric danger"><span>Quarantined units</span><strong>${metrics.quarantined_units}</strong><small>Unavailable for reuse</small></article>
      <article class="metric"><span>Serial assignments</span><strong>${metrics.serialized_assignments}</strong><small>Installed on named robots</small></article>
    </section>
    <section class="overview-grid">
      <article class="panel risk-panel">
        <div class="panel-head"><div><h2>What are we about to run out of?</h2><p>Location shortages and company-wide exposure are shown separately.</p></div><strong>${risks.length}</strong></div>
        <div class="risk-list">
          ${risks.map((risk) => `<button data-part="${risk.part_id}">
            <span class="risk-state">${statusBadge(risk.status)}</span>
            <span class="risk-copy"><strong>${esc(risk.description)} ${risk.revision}</strong><small>${risk.scope === "Company" ? "Company total" : esc(risk.location_name)} | ${risk.lead_time_days}-day lead time</small></span>
            <span class="risk-number"><b>${risk.available}</b><small>minimum ${risk.minimum_qty}</small></span>
          </button>`).join("") || showEmpty("No stock risks", "Every controlled part is at or above its minimum.")}
        </div>
      </article>
      <article class="panel location-panel">
        <div class="panel-head"><div><h2>Where are the spares?</h2><p>Open any location to see its stock and assigned robots.</p></div></div>
        <div class="location-list">${locations.map((locationItem) => `<button data-location="${locationItem.location_id}">
          <span><strong>${esc(locationItem.name)}</strong><small>${locationItem.location_id}${locationItem.robot_count ? ` | ${locationItem.robot_count} robots` : ""}</small></span>
          <span><b>${locationItem.available_units}</b><small>${locationItem.low_stock_lines ? `${locationItem.low_stock_lines} alert` : "No alerts"}</small></span>
        </button>`).join("")}</div>
      </article>
      <article class="panel failure-panel">
        <div class="panel-head"><div><h2>Top failed components</h2><p>Counts are recorded failure events, not failure rates.</p></div></div>
        <div class="failure-list">${failures.map((part, index) => `<button data-part="${part.part_id}">
          <span class="rank">${index + 1}</span>
          <span><strong>${esc(part.description)} ${part.revision}</strong><small>${plural(part.affected_robots, "robot")} across ${plural(part.affected_sites, "site")}</small></span>
          <b>${part.failures}</b>
        </button>`).join("")}</div>
      </article>
    </section>`;
}

function renderLocations() {
  pageTitle.textContent = "Stock by location";
  const stock = stockLocations();
  const quarantine = state.locations.find((locationItem) => locationItem.location_id === "QUARANTINE");
  app.innerHTML = `
    <section class="section-intro">
      <div><h2>Six places that hold usable stock</h2><p>HQ and each site have their own minimum levels. Robot assignments sit inside the five sites.</p></div>
      <button class="button button-primary" data-open-transfer>Move stock</button>
    </section>
    <section class="locations-grid">${stock.map((locationItem) => `<article class="location-card ${locationItem.low_stock_lines ? "has-risk" : ""}">
      <div class="location-card-head"><span>${locationItem.location_id}</span>${locationItem.low_stock_lines ? badge(`${locationItem.low_stock_lines} alert`, "bad") : badge("Healthy", "good")}</div>
      <h2>${esc(locationItem.name)}</h2>
      <dl>
        <div><dt>Available spares</dt><dd>${locationItem.available_units}</dd></div>
        <div><dt>Robots</dt><dd>${locationItem.robot_count}</dd></div>
        <div><dt>Installed serials</dt><dd>${locationItem.installed_serials}</dd></div>
      </dl>
      <button class="button button-secondary" data-location="${locationItem.location_id}">Inspect location</button>
    </article>`).join("")}</section>
    <section class="quarantine-strip">
      <div><span>Do-not-use stock</span><strong>${quarantine.quarantine_units} units in quarantine</strong><p>Failed parts remain physically separate from usable stock.</p></div>
      <button class="button button-secondary" data-location="QUARANTINE">Inspect quarantine</button>
    </section>`;
}

function renderParts() {
  pageTitle.textContent = "Controlled parts";
  const rows = state.partRows || state.parts;
  app.innerHTML = `
    <section class="panel table-panel">
      <div class="toolbar toolbar-parts">
        <label>Search<input id="part-search" type="search" placeholder="Part ID, description or family" value="${esc(state.partFilters.q)}" /></label>
        <label>Criticality<select id="criticality-filter"><option value="">All criticalities</option>${state.config.criticalities.map((value) => `<option value="${value}" ${state.partFilters.criticality === value ? "selected" : ""}>Criticality ${value}</option>`).join("")}</select></label>
        <label>Stock state<select id="risk-filter"><option value="">All parts</option><option value="true" ${state.partFilters.risk === "true" ? "selected" : ""}>Needs attention</option></select></label>
      </div>
      <div class="table-scroll"><table class="parts-table"><thead><tr><th>Part</th><th>Tracking</th>${stockLocations().map((locationItem) => `<th class="number">${shortLocation(locationItem.location_id)}</th>`).join("")}<th class="number">Total</th><th class="number">Company min</th><th>Status</th><th class="number">Failures</th></tr></thead><tbody>
        ${rows.map((part) => `<tr tabindex="0" data-part="${part.part_id}">
          <td><strong>${esc(part.description)} ${part.revision}</strong><small>${part.part_id} | ${part.lead_time_days}-day lead</small></td>
          <td>${criticality(part.criticality)}<small>${part.serialized ? "Serial tracked" : "Quantity tracked"}</small></td>
          ${stockLocations().map((locationItem) => {
            const balance = part.location_balances[locationItem.location_id];
            return `<td class="number ${balance.status !== "Healthy" ? "low" : ""}">${balance.available_qty}<small>min ${balance.minimum_qty}</small></td>`;
          }).join("")}
          <td class="number"><strong>${part.available_qty}</strong></td>
          <td class="number">${part.company_minimum}</td>
          <td>${statusBadge(part.company_status)}</td>
          <td class="number">${part.failures}</td>
        </tr>`).join("")}
      </tbody></table></div>
      <div class="table-foot">${rows.length} operational part types</div>
    </section>`;
}

function renderRobots() {
  pageTitle.textContent = "Robot assignments";
  const rows = state.robotRows || state.robots;
  app.innerHTML = `
    <section class="section-intro">
      <div><h2>100 identical robots across five sites</h2><p>Only selected serial-tracked components are assigned to individual robots.</p></div>
      <button class="button button-secondary" data-robot="PDR-047">Open PDR-047</button>
    </section>
    <section class="panel table-panel">
      <div class="toolbar toolbar-robots">
        <label>Search<input id="robot-search" type="search" placeholder="Robot ID" value="${esc(state.robotFilters.q)}" /></label>
        <label>Site<select id="robot-site-filter"><option value="">All sites</option>${stockLocations().filter((locationItem) => locationItem.location_type === "Customer site").map((locationItem) => `<option value="${locationItem.location_id}" ${state.robotFilters.site_id === locationItem.location_id ? "selected" : ""}>${esc(locationItem.name)}</option>`).join("")}</select></label>
      </div>
      <div class="table-scroll"><table><thead><tr><th>Robot</th><th>Current site</th><th class="number">Installed tracked components</th><th>Assignment</th></tr></thead><tbody>
        ${rows.map((robot) => `<tr tabindex="0" data-robot="${robot.robot_id}"><td><strong>${robot.robot_id}</strong><small>Identical fleet configuration</small></td><td>${esc(robot.site_name)}<small>${robot.site_id}</small></td><td class="number"><strong>${robot.installed_serials}</strong></td><td>${robot.installed_serials ? badge("Tracked assignments", "good") : badge("Site only", "neutral")}</td></tr>`).join("")}
      </tbody></table></div>
      <div class="table-foot">${rows.length} robots shown</div>
    </section>`;
}

function movementTarget(move) {
  if (move.action === "Replacement installed" && move.robot_id) return `${shortLocation(move.from_location)} → ${move.robot_id}`;
  return `${move.from_location ? shortLocation(move.from_location) : "Not recorded"} → ${move.to_location ? shortLocation(move.to_location) : "Not recorded"}`;
}

function movementRows(movements) {
  return movements.map((move) => `<tr>
    <td>${date(move.timestamp)}<small>${move.movement_id}</small></td>
    <td>${badge(move.action, move.action === "Failed removal" ? "bad" : move.action === "Replacement installed" ? "good" : "neutral")}${move.incident_ref ? `<small>${move.incident_ref}</small>` : ""}</td>
    <td><strong>${esc(move.description || move.part_id)} ${move.revision || ""}</strong><small>${move.part_id}${move.serial_no ? ` | ${move.serial_no}` : ` | quantity ${move.quantity}`}</small></td>
    <td>${movementTarget(move)}${move.site_id ? `<small>${move.site_id}</small>` : ""}</td>
    <td>${move.robot_id || "Not assigned"}</td>
    <td>${esc(move.person)}<small>${esc(move.reason)}${move.symptom ? ` | ${esc(move.symptom)}` : ""}</small></td>
  </tr>`).join("");
}

function renderMovements() {
  pageTitle.textContent = "Movement history";
  app.innerHTML = `
    <section class="section-intro">
      <div><h2>One attributable operational record</h2><p>Transfers, failed removals and installations remain linked to a person and reason.</p></div>
      <div class="section-actions"><button class="button button-secondary" data-open-replace>Replace failed</button><button class="button button-primary" data-open-transfer>Move stock</button></div>
    </section>
    <section class="panel table-panel"><div class="table-scroll"><table class="movement-table"><thead><tr><th>Time</th><th>Action</th><th>Part</th><th>Movement</th><th>Robot</th><th>Recorded by</th></tr></thead><tbody>${movementRows(state.movements)}</tbody></table></div><div class="table-foot">${state.movements.length} recent records</div></section>`;
}

function openDetail(markup) {
  detailContent.innerHTML = markup;
  if (!detailDialog.open) detailDialog.showModal();
}

async function openLocation(locationId) {
  openDetail(showLoading());
  try {
    const locationItem = await api(`/api/locations/${encodeURIComponent(locationId)}`);
    const quarantine = locationItem.location_id === "QUARANTINE";
    const risks = locationItem.balances.filter((row) => row.status !== "Healthy" && row.status !== "Quarantine").length;
    openDetail(`
      <div class="dialog-head"><div><p class="kicker">${esc(locationItem.location_type)}</p><h2>${esc(locationItem.name)}</h2><p>${locationItem.location_id}</p></div><button type="button" class="close" data-close="detail-dialog" aria-label="Close location detail">×</button></div>
      <div class="detail-layout">
        <section>
          <div class="detail-metrics">
            <div><span>${quarantine ? "Quarantined" : "Available spares"}</span><strong>${quarantine ? locationItem.quarantine_units : locationItem.available_units}</strong></div>
            <div><span>Low-stock lines</span><strong>${quarantine ? 0 : risks}</strong></div>
            <div><span>Robots</span><strong>${locationItem.robot_count}</strong></div>
            <div><span>Installed serials</span><strong>${locationItem.installed_serials}</strong></div>
          </div>
          ${quarantine ? `<div class="safety-callout"><strong>Do not reuse these parts</strong><span>Quarantined units are excluded from every available-stock calculation.</span></div>` : ""}
          <div class="subsection-head"><h3>${quarantine ? "Quarantined components" : "Stock against local minimum"}</h3>${!quarantine ? `<button class="text-button" data-open-transfer data-from="${locationItem.location_id}">Move from here</button>` : ""}</div>
          <div class="table-scroll detail-table"><table><thead><tr><th>Part</th><th>Criticality</th><th class="number">${quarantine ? "Units" : "Available"}</th>${quarantine ? "" : `<th class="number">Minimum</th><th>Status</th>`}</tr></thead><tbody>
            ${locationItem.balances.map((row) => `<tr tabindex="0" data-part="${row.part_id}"><td><strong>${esc(row.description)} ${row.revision}</strong><small>${row.part_id}</small></td><td>${criticality(row.criticality)}</td><td class="number ${row.status === "Stockout" ? "low" : ""}">${row.available_qty}</td>${quarantine ? "" : `<td class="number">${row.minimum_qty}</td><td>${statusBadge(row.status)}</td>`}</tr>`).join("")}
          </tbody></table></div>
          ${locationItem.robots.length ? `<div class="subsection-head"><h3>Robots at this site</h3><span>${locationItem.robots.length} assigned</span></div><div class="robot-grid">${locationItem.robots.map((robot) => `<button data-robot="${robot.robot_id}"><strong>${robot.robot_id}</strong><span>${robot.installed_serials} tracked components</span></button>`).join("")}</div>` : ""}
        </section>
        <aside class="detail-aside">
          <div class="qr"><img src="/api/qr.png?entity=location&id=${encodeURIComponent(locationItem.location_id)}" alt="QR code for ${esc(locationItem.name)}" /><strong>Location QR</strong><p>Scanning opens this stock view.</p></div>
          ${!quarantine ? `<button class="button button-primary button-block" data-open-transfer data-from="${locationItem.location_id}">Move stock</button>` : ""}
        </aside>
      </div>`);
  } catch (error) {
    openDetail(`<div class="dialog-head"><h2>Location could not load</h2><button type="button" class="close" data-close="detail-dialog">×</button></div>${showEmpty("Location unavailable", error.message)}`);
  }
}

async function openPart(partId) {
  openDetail(showLoading());
  try {
    const part = await api(`/api/parts/${encodeURIComponent(partId)}`);
    openDetail(`
      <div class="dialog-head"><div><p class="kicker">${esc(part.category)}</p><h2>${esc(part.description)} ${part.revision}</h2><p>${part.part_id}</p></div><button type="button" class="close" data-close="detail-dialog" aria-label="Close part detail">×</button></div>
      <div class="detail-layout">
        <section>
          <div class="detail-metrics">
            <div><span>Available</span><strong>${part.available_qty}</strong></div>
            <div><span>Company minimum</span><strong>${part.company_minimum}</strong></div>
            <div><span>Assigned</span><strong>${part.assigned_qty}</strong></div>
            <div><span>Quarantined</span><strong>${part.quarantine_qty}</strong></div>
          </div>
          <div class="part-meta">${criticality(part.criticality)} ${badge(part.serialized ? "Serial tracked" : "Quantity tracked", "neutral")} ${statusBadge(part.company_status)}<span>${part.lead_time_days}-day lead time | ${esc(part.supplier)}</span></div>
          <div class="subsection-head"><h3>Available stock by location</h3><button class="text-button" data-open-transfer data-part-id="${part.part_id}">Move this part</button></div>
          <div class="balance-grid">${part.balances.map((balance) => `<button data-location="${balance.location_id}" class="balance-card ${balance.status !== "Healthy" ? "has-risk" : ""}"><span>${esc(balance.location_name)}</span><strong>${balance.available_qty}</strong><small>minimum ${balance.minimum_qty} | ${balance.status}</small></button>`).join("")}</div>
          <div class="subsection-head"><h3>Serial assignments</h3><span>${part.serialized ? `${part.serials.length} records` : "Not individually tracked"}</span></div>
          ${part.serialized ? `<div class="table-scroll detail-table"><table><thead><tr><th>Serial</th><th>Status</th><th>Physical location</th><th>Robot</th></tr></thead><tbody>${part.serials.map((serial) => `<tr><td><strong>${serial.serial_no}</strong><small>${serial.failure_count} recorded failures</small></td><td>${statusBadge(serial.status)}</td><td>${esc(serial.location_name)}</td><td>${serial.robot_id ? `<button class="row-link" data-robot="${serial.robot_id}">${serial.robot_id}</button>` : "Not assigned"}</td></tr>`).join("")}</tbody></table></div>` : `<p class="muted">This part is controlled by quantity at each location. Individual units do not receive serial assignments.</p>`}
        </section>
        <aside class="detail-aside">
          <div class="qr"><img src="/api/qr.png?entity=part&id=${encodeURIComponent(part.part_id)}" alt="QR code for ${esc(part.description)}" /><strong>Part QR</strong><p>Scanning opens this part record.</p></div>
          <button class="button button-primary button-block" data-open-transfer data-part-id="${part.part_id}">Move stock</button>
        </aside>
      </div>`);
  } catch (error) {
    openDetail(`<div class="dialog-head"><h2>Part could not load</h2><button type="button" class="close" data-close="detail-dialog">×</button></div>${showEmpty("Part unavailable", error.message)}`);
  }
}

async function openRobot(robotId, result = null) {
  openDetail(showLoading());
  try {
    const robot = await api(`/api/robots/${encodeURIComponent(robotId)}`);
    openDetail(`
      <div class="dialog-head"><div><p class="kicker">${esc(robot.site_name)}</p><h2>${robot.robot_id}</h2><p>Identical fleet configuration | ${robot.site_id}</p></div><button type="button" class="close" data-close="detail-dialog" aria-label="Close robot detail">×</button></div>
      ${result ? `<div class="success-callout"><strong>Replacement recorded</strong><span>${esc(result.failed_serial)} is quarantined. ${esc(result.replacement_serial)} is now assigned to ${robot.robot_id}. Incident ${result.incident_ref} links both records.</span></div>` : ""}
      <div class="detail-layout">
        <section>
          <div class="detail-metrics robot-metrics">
            <div><span>Current site</span><strong>${shortLocation(robot.site_id)}</strong></div>
            <div><span>Tracked components</span><strong>${robot.installed.length}</strong></div>
          </div>
          <div class="subsection-head"><h3>Installed serial-tracked components</h3><button class="text-button" data-open-replace data-robot-id="${robot.robot_id}">Replace failed component</button></div>
          ${robot.installed.length ? `<div class="installed-list">${robot.installed.map((serial) => `<article><span>${criticality(serial.criticality)}<strong>${esc(serial.description)} ${serial.revision}</strong><small>${serial.serial_no} | installed ${date(serial.installed_at)}</small></span><button class="button button-secondary" data-open-replace data-robot-id="${robot.robot_id}" data-failed-serial="${serial.serial_no}">Replace</button></article>`).join("")}</div>` : showEmpty("No tracked assignments", "This robot has no individually tracked components in the seed data.")}
          <div class="subsection-head"><h3>Robot movement history</h3><span>${robot.movements.length} records</span></div>
          ${robot.movements.length ? `<div class="table-scroll detail-table"><table><thead><tr><th>Time</th><th>Action</th><th>Part</th><th>Incident</th></tr></thead><tbody>${robot.movements.map((move) => `<tr><td>${date(move.timestamp)}</td><td>${badge(move.action, move.action === "Failed removal" ? "bad" : "good")}</td><td><strong>${esc(move.description)} ${move.revision}</strong><small>${move.serial_no || `quantity ${move.quantity}`}</small></td><td>${move.incident_ref || "Not linked"}</td></tr>`).join("")}</tbody></table></div>` : ""}
        </section>
        <aside class="detail-aside">
          <div class="qr"><img src="/api/qr.png?entity=robot&id=${encodeURIComponent(robot.robot_id)}" alt="QR code for ${robot.robot_id}" /><strong>Robot QR</strong><p>Scanning opens assignments and repair actions.</p></div>
          <button class="button button-danger button-block" data-open-replace data-robot-id="${robot.robot_id}">Replace failed</button>
        </aside>
      </div>`);
  } catch (error) {
    openDetail(`<div class="dialog-head"><h2>Robot could not load</h2><button type="button" class="close" data-close="detail-dialog">×</button></div>${showEmpty("Robot unavailable", error.message)}`);
  }
}

function openTransfer({ partId = "", from = "HQ", to = "SITE-03" } = {}) {
  const form = document.querySelector("#transfer-form");
  form.reset();
  document.querySelector("#transfer-error").textContent = "";
  if (partId && state.parts.some((part) => part.part_id === partId)) form.elements.part_id.value = partId;
  form.elements.from_location.value = state.config.stock_locations.includes(from) ? from : "HQ";
  form.elements.to_location.value = state.config.stock_locations.includes(to) ? to : from === "HQ" ? "SITE-03" : "HQ";
  if (form.elements.from_location.value === form.elements.to_location.value) form.elements.to_location.value = from === "HQ" ? "SITE-03" : "HQ";
  updateTransferFields();
  document.querySelector("#transfer-dialog").showModal();
}

function openReplace(robotId = "", failedSerial = "") {
  const form = document.querySelector("#replace-form");
  form.reset();
  document.querySelector("#replace-error").textContent = "";
  if (robotId && state.robots.some((robot) => robot.robot_id === robotId)) form.elements.robot_id.value = robotId;
  updateReplacementOptions(failedSerial);
  document.querySelector("#replace-dialog").showModal();
}

async function filterParts() {
  const params = new URLSearchParams(state.partFilters);
  state.partRows = await api(`/api/parts?${params}`);
  renderParts();
}

async function filterRobots() {
  const params = new URLSearchParams(state.robotFilters);
  state.robotRows = await api(`/api/robots?${params}`);
  renderRobots();
}

document.addEventListener("click", async (event) => {
  const nav = event.target.closest("[data-view]");
  if (nav) {
    state.view = nav.dataset.view;
    history.replaceState({}, "", `#${state.view}`);
    render();
    return;
  }
  const close = event.target.closest("[data-close]");
  if (close) {
    document.querySelector(`#${close.dataset.close}`).close();
    return;
  }
  const transfer = event.target.closest("[data-open-transfer]");
  if (transfer) {
    if (detailDialog.open) detailDialog.close();
    openTransfer({ partId: transfer.dataset.partId || "", from: transfer.dataset.from || "HQ", to: transfer.dataset.to || (transfer.dataset.from === "HQ" ? "SITE-03" : "HQ") });
    return;
  }
  const replacement = event.target.closest("[data-open-replace]");
  if (replacement) {
    if (detailDialog.open) detailDialog.close();
    openReplace(replacement.dataset.robotId || "", replacement.dataset.failedSerial || "");
    return;
  }
  const locationItem = event.target.closest("[data-location]");
  if (locationItem) return openLocation(locationItem.dataset.location);
  const part = event.target.closest("[data-part]");
  if (part) return openPart(part.dataset.part);
  const robot = event.target.closest("[data-robot]");
  if (robot) return openRobot(robot.dataset.robot);
  if (event.target.id === "move-stock") return openTransfer();
  if (event.target.id === "replace-part") return openReplace();
});

let partSearchTimer;
let robotSearchTimer;
document.addEventListener("input", (event) => {
  if (event.target.id === "part-search") {
    state.partFilters.q = event.target.value.trim();
    window.clearTimeout(partSearchTimer);
    partSearchTimer = window.setTimeout(filterParts, 180);
  }
  if (event.target.id === "robot-search") {
    state.robotFilters.q = event.target.value.trim();
    window.clearTimeout(robotSearchTimer);
    robotSearchTimer = window.setTimeout(filterRobots, 180);
  }
});

document.addEventListener("change", (event) => {
  if (event.target.id === "criticality-filter") { state.partFilters.criticality = event.target.value; filterParts(); }
  if (event.target.id === "risk-filter") { state.partFilters.risk = event.target.value; filterParts(); }
  if (event.target.id === "robot-site-filter") { state.robotFilters.site_id = event.target.value; filterRobots(); }
  if (["transfer-part", "transfer-from"].includes(event.target.id)) updateTransferFields();
  if (event.target.id === "replace-robot") updateReplacementOptions();
  if (event.target.id === "failed-serial") updateReplacementOptions(event.target.value);
});

document.querySelector("#transfer-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const error = document.querySelector("#transfer-error");
  const submit = form.querySelector("button[type=submit]");
  error.textContent = "";
  submit.disabled = true;
  try {
    const body = Object.fromEntries(new FormData(form));
    if (!body.serial_no) delete body.serial_no;
    const result = await api("/api/transfers", { method: "POST", body: JSON.stringify(body) });
    document.querySelector("#transfer-dialog").close();
    await refresh();
    populateForms();
    render();
    showToast(`Movement recorded: ${result.part_id} to ${result.to_location}`);
    await openLocation(result.to_location);
  } catch (failure) {
    error.textContent = failure.message;
  } finally {
    submit.disabled = false;
  }
});

document.querySelector("#replace-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const error = document.querySelector("#replace-error");
  const submit = form.querySelector("button[type=submit]");
  error.textContent = "";
  submit.disabled = true;
  try {
    const body = Object.fromEntries(new FormData(form));
    const result = await api("/api/replace-failed", { method: "POST", body: JSON.stringify(body) });
    document.querySelector("#replace-dialog").close();
    await refresh();
    populateForms();
    render();
    showToast(`Replacement recorded: ${result.incident_ref}`);
    await openRobot(result.robot_id, result);
  } catch (failure) {
    error.textContent = failure.message;
  } finally {
    submit.disabled = false;
  }
});

document.addEventListener("keydown", (event) => {
  if (!["Enter", " "].includes(event.key)) return;
  const row = event.target.closest("tr[data-part], tr[data-robot]");
  if (!row) return;
  event.preventDefault();
  if (row.dataset.part) openPart(row.dataset.part);
  if (row.dataset.robot) openRobot(row.dataset.robot);
});

window.addEventListener("hashchange", () => {
  const view = location.hash.slice(1);
  if (validViews.includes(view)) {
    state.view = view;
    render();
  }
});

const initialView = location.hash.slice(1);
if (validViews.includes(initialView)) state.view = initialView;
init();
