const state = { view: "overview", config: null, dashboard: null, parts: [], kits: [], locations: [], robots: [], serials: [], movements: [] };
const app = document.querySelector("#app");
const pageTitle = document.querySelector("#page-title");
const money = (pence) => new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP", maximumFractionDigits: 0 }).format((pence || 0) / 100);
const date = (value) => new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
const esc = (value) => String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#039;");

async function api(path, options) {
  const response = await fetch(path, { headers: { "content-type": "application/json", ...(options?.headers || {}) }, ...options });
  const body = await response.json(); if (!response.ok) throw new Error(body.error || "Request failed"); return body;
}

function badge(value, tone) { return `<span class="badge ${tone || ""}">${esc(value)}</span>`; }
function criticality(value) { return badge(`Criticality ${value}`, value === "A" ? "bad" : value === "B" ? "warn" : "neutral"); }
function showToast(message) { const toast = document.querySelector("#toast"); toast.textContent = message; toast.classList.add("show"); setTimeout(() => toast.classList.remove("show"), 2600); }

async function refresh() {
  [state.dashboard, state.parts, state.kits, state.movements, state.serials] = await Promise.all([
    api("/api/dashboard"), api("/api/parts"), api("/api/kits"), api("/api/movements?limit=100"), api("/api/serials"),
  ]);
}

async function init() {
  try {
    [state.config, state.locations, state.robots] = await Promise.all([api("/api/config"), api("/api/locations"), api("/api/robots")]);
    await refresh(); populateForms(); render();
    const params = new URLSearchParams(location.search);
    if (params.get("kit")) openKit(params.get("kit"));
    if (params.get("part")) openPart(params.get("part"));
    if (params.get("action") === "replace") openReplace(params.get("robot"));
  } catch (error) { app.innerHTML = `<section class="empty"><h2>Parts Control could not load</h2><p>${esc(error.message)}</p><button class="button button-primary" onclick="location.reload()">Retry</button></section>`; }
}

function populateForms() {
  document.querySelector("#pack-kit").innerHTML = state.kits.map((kit) => `<option value="${kit.kit_id}">${kit.kit_id} · ${esc(kit.name)}</option>`).join("");
  document.querySelector("#pack-part").innerHTML = state.parts.filter((part) => part.bucket === "Deployment spares").map((part) => `<option value="${part.part_id}">${part.part_id} · ${esc(part.description)} ${part.revision}</option>`).join("");
  document.querySelector("#replace-robot").innerHTML = `<option value="">Select robot</option>${state.robots.map((robot) => `<option value="${robot.robot_id}">${robot.robot_id} · ${robot.robot_version} · ${robot.site_id}</option>`).join("")}`;
  updateSerialOptions();
}

function updateSerialOptions(robotId = "", failedSerial = "") {
  const installed = state.serials.filter((serial) => serial.status === "Installed" && (!robotId || serial.robot_id === robotId));
  const failedSelect = document.querySelector("#failed-serial");
  failedSelect.innerHTML = `<option value="">Select installed component</option>${installed.map((serial) => `<option value="${serial.serial_no}">${serial.serial_no} · ${esc(serial.description)} ${serial.revision}</option>`).join("")}`;
  if (failedSerial && installed.some((serial) => serial.serial_no === failedSerial)) failedSelect.value = failedSerial;
  const failed = state.serials.find((serial) => serial.serial_no === failedSerial);
  const robot = state.robots.find((item) => item.robot_id === robotId);
  const available = state.serials.filter((serial) => serial.status === "Available"
    && (!failed || serial.family_code === failed.family_code)
    && (!robot || ["Universal", robot.robot_version].includes(serial.compatible_robot)));
  document.querySelector("#replacement-serial").innerHTML = `<option value="">Select available replacement</option>${available.map((serial) => `<option value="${serial.serial_no}">${serial.serial_no} · ${esc(serial.description)} ${serial.revision} · ${serial.location_id}</option>`).join("")}`;
}

function render() {
  document.querySelectorAll(".nav-item").forEach((button) => button.classList.toggle("is-active", button.dataset.view === state.view));
  if (state.view === "overview") renderOverview();
  if (state.view === "kits") renderKits();
  if (state.view === "parts") renderParts();
  if (state.view === "movements") renderMovements();
}

function renderOverview() {
  pageTitle.textContent = "Critical inventory"; const { metrics } = state.dashboard;
  app.innerHTML = `
    <section class="notice"><strong>Prototype seed data</strong><span>Validate the controlled part list, physical counts and kit contents with Engineering before cutover.</span></section>
    ${state.config.persistence === "ephemeral-demo" ? `<section class="notice"><strong>Public demo mode</strong><span>Changes can reset when the Vercel function restarts. Connect a persistent database before operational use.</span></section>` : ""}
    <section class="metrics">
      <article class="metric danger"><span>A-critical kit stockouts</span><strong>${metrics.critical_stockouts}</strong></article>
      <article class="metric"><span>Inventory accuracy</span><strong>${(metrics.inventory_accuracy * 100).toFixed(1)}%</strong></article>
      <article class="metric warning"><span>Critical parts below reorder</span><strong>${metrics.below_reorder}</strong></article>
      <article class="metric"><span>Missing-part interventions</span><strong>${metrics.missing_interventions}</strong></article>
      <article class="metric"><span>Inventory value</span><strong>${money(metrics.inventory_value_pence)}</strong></article>
      <article class="metric"><span>Controlled parts</span><strong>${state.parts.length}</strong></article>
    </section>
    <section class="dashboard-grid">
      <article class="panel kit-hero">
        <div class="panel-head"><div><h2>Field kits</h2><p>The van does not leave with a red A-critical line.</p></div><button class="text-button" data-view="kits">Open all kits</button></div>
        <div class="kit-strip">${state.kits.map((kit) => `<button data-kit="${kit.kit_id}" class="kit-summary ${kit.ready ? "ready" : "blocked"}"><span>${kit.kit_id}</span><strong>${kit.ready ? "Ready" : "Blocked"}</strong><small>${kit.a_missing ? `${kit.a_missing} A-critical missing` : `${kit.required_lines} required lines present`}</small></button>`).join("")}</div>
      </article>
      <article class="panel">
        <div class="panel-head"><div><h2>Below reorder point</h2><p>Lead-time risk, not a forecast.</p></div><strong>${state.dashboard.reorder_risks.length}</strong></div>
        <div class="risk-list">${state.dashboard.reorder_risks.slice(0, 7).map((part) => `<button data-part="${part.part_id}"><span>${criticality(part.criticality)}<strong>${esc(part.description)} ${part.revision}</strong><small>${part.part_id} · ${part.lead_time_days} day lead</small></span><span><b>${part.available}</b> / ${part.reorder_point}</span></button>`).join("")}</div>
      </article>
      <article class="panel">
        <div class="panel-head"><div><h2>Top failed components</h2><p>Field incidents feeding Engineering.</p></div></div>
        <div class="failure-list">${state.dashboard.top_failures.map((part, index) => `<button data-part="${part.part_id}"><span class="rank">${index + 1}</span><span><strong>${esc(part.description)} ${part.revision}</strong><small>${part.part_id}</small></span><b>${part.failures}</b></button>`).join("")}</div>
      </article>
    </section>`;
}

function renderKits() {
  pageTitle.textContent = "Field kits";
  app.innerHTML = `<section class="section-intro"><div><h2>Make the field kit the hero</h2><p>Open a kit, resolve every red A-critical line, then release it for deployment.</p></div><button class="button button-primary" id="pack-kit-button">Move kit stock</button></section><section class="kits-grid">${state.kits.map((kit) => `<article class="kit-card ${kit.ready ? "ready" : "blocked"}"><div class="kit-card-top"><span>${kit.kit_id}</span>${badge(kit.ready ? "Ready" : "Blocked", kit.ready ? "good" : "bad")}</div><h2>${esc(kit.name)}</h2><p>${kit.robot_version} · Assigned ${kit.assigned_site}</p><dl><div><dt>Required lines</dt><dd>${kit.required_lines}</dd></div><div><dt>Missing</dt><dd>${kit.missing_lines}</dd></div><div><dt>A-critical missing</dt><dd>${kit.a_missing}</dd></div></dl><button class="button button-secondary" data-kit="${kit.kit_id}">Inspect kit</button></article>`).join("")}</section>`;
}

function renderParts(filters = {}) {
  pageTitle.textContent = "Controlled parts"; const rows = filters.rows || state.parts;
  app.innerHTML = `<section class="panel table-panel"><div class="toolbar"><label>Search<input id="part-search" type="search" placeholder="Part ID, description or family" value="${esc(filters.q || "")}" /></label><label>Criticality<select id="criticality-filter"><option value="">All</option>${state.config.criticalities.map((value) => `<option ${filters.criticality === value ? "selected" : ""}>${value}</option>`).join("")}</select></label><label>Inventory bucket<select id="bucket-filter"><option value="">All</option>${state.config.buckets.map((value) => `<option ${filters.bucket === value ? "selected" : ""}>${value}</option>`).join("")}</select></label></div><div class="table-scroll"><table><thead><tr><th>Part</th><th>Bucket</th><th>Criticality</th><th>Compatible robot</th><th>Available</th><th>Reorder</th><th>Lead time</th><th>Failures</th></tr></thead><tbody>${rows.map((part) => `<tr tabindex="0" data-part="${part.part_id}"><td><strong>${esc(part.description)} ${part.revision}</strong><small>${part.part_id}</small></td><td>${esc(part.bucket)}</td><td>${criticality(part.criticality)}</td><td>${part.compatible_robot}</td><td class="number ${part.available_qty < part.reorder_point ? "low" : ""}">${part.available_qty}</td><td class="number">${part.reorder_point}</td><td>${part.lead_time_days} days</td><td class="number">${part.failures}</td></tr>`).join("")}</tbody></table></div><div class="table-foot">${rows.length} controlled part revisions</div></section>`;
}

function renderMovements() {
  pageTitle.textContent = "Movements and incidents";
  app.innerHTML = `<section class="section-intro"><div><h2>One append-only operational record</h2><p>Every meaningful movement, failure and quarantine action remains attributable.</p></div><div><button class="button button-secondary" id="movement-replace">Replace failed part</button> <button class="button button-primary" id="movement-pack">Move kit stock</button></div></section><section class="panel table-panel"><div class="table-scroll"><table><thead><tr><th>Time</th><th>Action</th><th>Part</th><th>From → To</th><th>Robot / site</th><th>Person</th><th>Reason</th></tr></thead><tbody>${state.movements.map((move) => `<tr><td>${date(move.timestamp)}</td><td>${badge(move.action, move.action === "Failed removal" ? "bad" : "neutral")}</td><td><strong>${esc(move.description)} ${move.revision}</strong><small>${move.part_id}${move.serial_no ? ` · ${move.serial_no}` : ""}</small></td><td>${move.from_location || "—"} → ${move.to_location || "—"}</td><td>${move.robot_id || move.site_id || "—"}</td><td>${esc(move.person)}</td><td>${esc(move.reason)}${move.symptom ? `<small>${esc(move.symptom)}</small>` : ""}</td></tr>`).join("")}</tbody></table></div></section>`;
}

async function openKit(kitId) {
  const dialog = document.querySelector("#kit-dialog"); const target = document.querySelector("#kit-detail");
  dialog.showModal(); target.innerHTML = `<div class="loading"><span></span><span></span><span></span></div>`;
  try { const kit = await api(`/api/kits/${kitId}`); target.innerHTML = `<div class="dialog-head"><div><p class="eyebrow">${kit.robot_version} · ${kit.assigned_site}</p><h2>${kit.kit_id} · ${esc(kit.name)}</h2></div><button type="button" class="close" data-close="kit-dialog">×</button></div><div class="kit-gate ${kit.ready ? "pass" : "fail"}"><strong>${kit.ready ? "Ready for deployment" : "Do not release this kit"}</strong><span>${kit.ready ? "All required A-critical lines are present." : `${kit.a_missing} A-critical line is missing. Resolve it consciously before the van leaves.`}</span></div><div class="kit-detail-grid"><section><table><thead><tr><th>Required part</th><th>Criticality</th><th>Required</th><th>In kit</th><th>Status</th></tr></thead><tbody>${kit.contents.map((row) => `<tr><td><strong>${esc(row.description)} ${row.revision}</strong><small>${row.part_id}</small></td><td>${criticality(row.criticality)}</td><td class="number">${row.required_qty}</td><td class="number">${row.in_kit_qty}</td><td>${badge(row.missing_qty ? `Missing ${row.missing_qty}` : "Present", row.missing_qty ? "bad" : "good")}</td></tr>`).join("")}</tbody></table></section><aside class="qr"><img src="/api/qr.png?entity=kit&id=${kit.kit_id}" alt="QR code for ${kit.kit_id}" /><strong>Scan the kit first</strong><p>Then scan or choose the part being added or returned.</p><button class="button button-primary" id="kit-pack" data-kit-id="${kit.kit_id}">Move stock</button></aside></div>`; }
  catch (error) { target.innerHTML = `<section class="empty"><h2>Kit could not load</h2><p>${esc(error.message)}</p></section>`; }
}

async function openPart(partId) {
  const dialog = document.querySelector("#part-dialog"); const target = document.querySelector("#part-detail"); dialog.showModal(); target.innerHTML = `<div class="loading"><span></span><span></span><span></span></div>`;
  try { const part = await api(`/api/parts/${encodeURIComponent(partId)}`); target.innerHTML = `<div class="dialog-head"><div><p class="eyebrow">${esc(part.bucket)} · ${esc(part.category)}</p><h2>${esc(part.description)} ${part.revision}</h2><p>${part.part_id}</p></div><button type="button" class="close" data-close="part-dialog">×</button></div><div class="part-summary"><div>${criticality(part.criticality)} ${badge(part.serialized ? "Serial tracked" : "Quantity tracked", "neutral")}</div><dl><div><dt>Available</dt><dd>${part.available_qty}</dd></div><div><dt>Reorder point</dt><dd>${part.reorder_point}</dd></div><div><dt>Lead time</dt><dd>${part.lead_time_days} days</dd></div><div><dt>Unit cost</dt><dd>${money(part.unit_cost_pence)}</dd></div><div><dt>Compatible</dt><dd>${part.compatible_robot}</dd></div><div><dt>Failures</dt><dd>${part.failures}</dd></div></dl></div><div class="part-columns"><section><h3>Physical balances</h3><div class="balance-list">${part.balances.map((row) => `<div><span><strong>${esc(row.location_name)}</strong><small>${row.status} · Counted ${row.counted_qty ?? "not counted"}</small></span><b>${row.system_qty}</b></div>`).join("")}</div></section><section><h3>Serialized components</h3>${part.serials.length ? `<div class="balance-list">${part.serials.map((serial) => `<div><span><strong>${serial.serial_no}</strong><small>${serial.status}${serial.robot_id ? ` · ${serial.robot_id}` : ` · ${serial.location_id}`}</small></span><b>${serial.failure_count} failures</b></div>`).join("")}</div>` : `<p class="muted">Tracked by quantity only.</p>`}</section></div>`; }
  catch (error) { target.innerHTML = `<section class="empty"><h2>Part could not load</h2><p>${esc(error.message)}</p></section>`; }
}

function openPack(kitId = "", partId = "") { const form = document.querySelector("#pack-form"); form.reset(); if (kitId) form.elements.kit_id.value = kitId; if (partId) form.elements.part_id.value = partId; document.querySelector("#pack-error").textContent = ""; document.querySelector("#pack-dialog").showModal(); }
function openReplace(robotId = "") { const form = document.querySelector("#replace-form"); form.reset(); if (robotId) form.elements.robot_id.value = robotId; updateSerialOptions(robotId); document.querySelector("#replace-error").textContent = ""; document.querySelector("#replace-dialog").showModal(); }

async function filterParts() {
  const q = document.querySelector("#part-search")?.value.trim() || ""; const criticality = document.querySelector("#criticality-filter")?.value || ""; const bucket = document.querySelector("#bucket-filter")?.value || "";
  const rows = await api(`/api/parts?${new URLSearchParams({ q, criticality, bucket })}`); renderParts({ q, criticality, bucket, rows });
}

document.addEventListener("click", async (event) => {
  const nav = event.target.closest("[data-view]"); if (nav) { state.view = nav.dataset.view; history.replaceState({}, "", `#${state.view}`); render(); return; }
  const close = event.target.closest("[data-close]"); if (close) { document.querySelector(`#${close.dataset.close}`).close(); return; }
  const kit = event.target.closest("[data-kit]"); if (kit) return openKit(kit.dataset.kit);
  const part = event.target.closest("[data-part]"); if (part) return openPart(part.dataset.part);
  if (["scan-kit", "pack-kit-button", "movement-pack"].includes(event.target.id)) return openPack();
  if (["replace-part", "movement-replace"].includes(event.target.id)) return openReplace();
  if (event.target.id === "kit-pack") { document.querySelector("#kit-dialog").close(); return openPack(event.target.dataset.kitId); }
});

let searchTimer;
document.addEventListener("input", (event) => { if (event.target.id === "part-search") { clearTimeout(searchTimer); searchTimer = setTimeout(filterParts, 180); } });
document.addEventListener("change", (event) => {
  if (["criticality-filter", "bucket-filter"].includes(event.target.id)) filterParts();
  if (event.target.id === "replace-robot") updateSerialOptions(event.target.value);
  if (event.target.id === "failed-serial") updateSerialOptions(document.querySelector("#replace-robot").value, event.target.value);
});

document.querySelector("#pack-form").addEventListener("submit", async (event) => {
  event.preventDefault(); const form = event.currentTarget; const error = document.querySelector("#pack-error"); const submit = form.querySelector("button[type=submit]"); error.textContent = ""; submit.disabled = true;
  try { const body = Object.fromEntries(new FormData(form)); await api("/api/kit-stock", { method: "POST", body: JSON.stringify(body) }); document.querySelector("#pack-dialog").close(); await refresh(); populateForms(); render(); showToast(`${body.part_id} moved successfully`); }
  catch (failure) { error.textContent = failure.message; } finally { submit.disabled = false; }
});

document.querySelector("#replace-form").addEventListener("submit", async (event) => {
  event.preventDefault(); const form = event.currentTarget; const error = document.querySelector("#replace-error"); const submit = form.querySelector("button[type=submit]"); error.textContent = ""; submit.disabled = true;
  try { const body = Object.fromEntries(new FormData(form)); const result = await api("/api/replace-failed", { method: "POST", body: JSON.stringify(body) }); document.querySelector("#replace-dialog").close(); await refresh(); populateForms(); render(); showToast(`${result.failed_serial} quarantined · ${result.incident_ref}`); }
  catch (failure) { error.textContent = failure.message; } finally { submit.disabled = false; }
});

window.addEventListener("hashchange", () => { const view = location.hash.slice(1); if (["overview", "kits", "parts", "movements"].includes(view)) { state.view = view; render(); } });
const initial = location.hash.slice(1); if (["overview", "kits", "parts", "movements"].includes(initial)) state.view = initial;
init();
