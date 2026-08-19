# Paddington Parts Control v0

A field-kit-first prototype for controlling the small set of parts that can materially affect robot deployments.

It intentionally starts with 24 example part revisions, not every screw in the building. The seed data must be replaced with a physical count and an Engineering-approved controlled-parts list before operational cutover.

## Run

Requires Node.js 22.5 or later.

```bash
npm install
npm start
```

Open [http://127.0.0.1:3210](http://127.0.0.1:3210).

## Vercel demo deployment

The server exports an Express application that Vercel runs as a single Node.js Function. Vercel serves the files in `public/` from its CDN and uses a SQLite database in writable `/tmp` for the interactive demo.

Because `/tmp` is scratch storage, changes made to a Vercel deployment can reset on a cold start and are not guaranteed to be shared across function instances. This is suitable for demonstrating the workflows, not for operational inventory. Connect a persistent Postgres database before production use.

## What the prototype demonstrates

- Part master with criticality, revision, supplier lead time, cost, compatibility and reorder point
- Separate Engineering/prototype and Deployment spares buckets
- Explicit Failed/Quarantine/RMA location
- Quantity balances by physical location
- Selective serialized-component tracking
- Robot-version BOM records
- Field-kit readiness gates based on required A-critical parts
- Two-scan-style kit checkout and return workflow
- Failed-part replacement that quarantines the old serial, installs the compatible spare and records an incident
- Founder dashboard limited to the operational metrics in the brief
- QR links for kits, parts and robots

## Verify

```bash
npm test
```

The tests cover the blocked KIT-02 readiness gate, packing its missing A-critical depth sensor, failed motor replacement on PDR-017, quarantine, preserved incident history, hardware-revision incompatibility and QR generation.

## Before cutover

1. Walk the shelves, workshop, robot builds, engineer backpacks and field kits.
2. Replace all example parts, costs, suppliers and kit requirements with physical reality.
3. Decide which 20-30 parts require control and which genuinely need serial tracking.
4. Pilot with one or two engineers and remove unnecessary fields.
5. Print and test QR labels on bins, field kits, major serialized parts and robots.
6. Reconcile every controlled quantity with a physical count.
7. Set a cutover date and make the inherited spreadsheet read-only.

Set `INVENTORY_DB_PATH` to use a separate database file for testing or backup rotation. Run with `HOST=0.0.0.0` only on a trusted private network. Authentication is intentionally out of scope for this starting prototype.
