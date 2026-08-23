# Paddington Parts Control

A location-first inventory prototype for 100 identical robots distributed evenly across five customer sites.

The demo starts from five operational questions:

1. What controlled parts do we have?
2. Where are they?
3. Which site or robot are they assigned to?
4. What are we about to run out of?
5. Which components fail most often?

It deliberately tracks 13 operational part types rather than every consumable in the business.

## Run

Node.js 22.5 or later is required.

```bash
npm install
npm start
```

Open [http://127.0.0.1:3210](http://127.0.0.1:3210).

## What the prototype demonstrates

- One company-wide minimum and one location minimum for every controlled part
- Available-stock balances across HQ and five customer sites
- 100 identical robots, with 20 assigned to each site
- Quantity tracking for ordinary stock
- Serial tracking for selected important or expensive components
- Robot assignments for installed serial-tracked components
- A separate failed-parts quarantine that is excluded from available stock
- A validated HQ and site transfer workflow
- A same-site failed-component replacement transaction
- Linked failed-removal and replacement-installation audit records
- Top failed components based on recorded events
- QR deep links for locations, parts and robots

## Core rules

- Available stock includes usable spares at HQ and the five sites only.
- Installed and quarantined components are not available spares.
- Internal transfers change location balances but not the company total.
- A serial-tracked component moves one unit at a time.
- A replacement must already be available at the robot's current site.
- A failed component is moved to quarantine in the same transaction that installs its replacement.
- Failure counts are event counts, not reliability rates.

## Verify

```bash
npm test
```

The integration suite covers the clean seed, the 20-robot site allocation, company and location minimums, serialized transfers, invalid transfers, same-site replacement enforcement, quarantine, linked incidents, failure ranking and QR generation.

See [DEMO_GUIDE.md](DEMO_GUIDE.md) for the presentation walkthrough and anticipated discussion questions.

## Demo deployment

The Express application can run as a Vercel Node.js Function. Static frontend files are served from `public/`.

Vercel uses writable scratch storage for the SQLite demo database. Changes may reset on a cold start and may not be shared between function instances. This is suitable for a demonstration, not operational inventory. Production use requires persistent storage, authentication and role-based permissions.

## Before operational use

1. Agree the controlled-parts list with Engineering and Operations.
2. Replace every example supplier, lead time and minimum level with real data.
3. Physically count all controlled stock at HQ and the five sites.
4. Decide exactly which part types require serial tracking.
5. Pilot the move and replacement workflows with field engineers.
6. Print and test QR labels on bins, important parts and robots.
7. Add persistent storage, authentication, backups and an exception process for missed scans.
