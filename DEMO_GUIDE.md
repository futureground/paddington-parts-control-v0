# Paddington Parts Control: Demo Presenter Guide

## The very simple explanation

Imagine the robots have a collection of spare toy parts.

- Ordinary parts live in labelled cupboards at HQ or one of five sites.
- Important parts also have their own name, called a serial number.
- When an important part goes inside a robot, the system remembers which robot has it.
- Broken parts go into a special do-not-use box called Quarantine.
- A minimum level is the number that says, "We should get more before this cupboard is empty."

That is the entire idea. The interface makes those facts quick to see and quick to update.

## The 30-second opening

> "I started from the decisions Operations needs to make, not from the software. This prototype answers what spares we have, where they are, which site or robot they belong to, what is below its minimum, and which components fail most often. It assumes 100 identical robots, with 20 at each of five sites, so the first version can stay deliberately simple."

## What the seed data is designed to show

On a fresh database, the Overview starts with:

- 192 available spares across HQ and five sites
- 3 low-stock alerts
- 7 quarantined units
- 11 installed serial assignments
- 13 controlled operational part types

The three initial alerts are intentional:

1. Site 3 has no spare depth sensor against a local minimum of one.
2. Site 5 has no spare safety lidar against a local minimum of one.
3. The company has five safety lidars against a company minimum of six.

The first alert can be solved by moving existing stock. The company-wide lidar shortage cannot be solved by moving stock between sites; it requires new supply.

![Overview showing the operating questions, shortage risks, location balances and top failed components](output/playwright/location-first-overview.png)

## Walkthrough

### Start with the Overview

**What to do**

Open the Overview and point to the four headline numbers, then the shortage list, location balances and top failed components.

**What it proves**

- "What do we have?" is answered by available spares and the Parts view.
- "Where is it?" is answered by the six location balances.
- "What is assigned?" is answered by serial assignments and Robot detail.
- "What are we running out of?" is answered by separate location and company policies.
- "What fails most often?" is answered by failure-event counts.

**Logic behind it**

Available spares are the sum of `Available` inventory balances at HQ and the five sites. Installed and quarantined components are excluded. The risk list compares every usable balance with its minimum and then separately compares each part's company total with its company minimum.

**What to say**

> "The important distinction is local versus company-wide shortage. A local shortage might be solved by moving stock. A company shortage means we need more stock overall."

### Inspect Site 3

**What to do**

Open **Customer Site 3** from the location list.

Point out:

- 20 robots are assigned to the site.
- The site has 20 available spares before the demo transfer.
- Depth sensor R3 has zero available against a minimum of one.
- PDR-047 appears in the robot list with two tracked components.

![Site 3 before replenishment, with the depth sensor stockout visible](output/playwright/site-3-before-transfer.png)

**Logic behind it**

Each location detail joins the controlled-parts list to that location's available quantity and minimum. This means a zero balance remains visible; it does not disappear merely because no stock row is positive.

### Move a depth sensor from HQ to Site 3

**What to do**

1. Select **Move stock**.
2. Choose **Depth sensor R3** (`P9R7-SEN-004-R3`).
3. Set **From** to `HQ`.
4. Set **To** to `SITE-03`.
5. Choose serial `DEP-HQ-001`.
6. Keep quantity at one and confirm the movement.

**Visible result**

- HQ depth-sensor stock falls from four to three.
- Site 3 depth-sensor stock rises from zero to one.
- The Site 3 local alert clears.
- Total available company stock remains 192.
- One attributed Transfer record is added to Movements.

![Site 3 after the depth sensor transfer, with the local alert cleared](output/playwright/site-3-after-transfer.png)

**Logic behind it**

The server validates that the source and destination are usable stock locations, the quantity is positive, the serial belongs to the selected part, and that serial is available at HQ. It then changes both balances, changes the serial's physical location and creates the audit record in one database transaction.

If any validation fails, none of those records change.

**What to say**

> "The transfer fixes a location problem, but it does not create stock. That is why the company total stays the same."

### Show the assignment on PDR-047

**What to do**

Open PDR-047 from Site 3 or from the Robots view.

Before replacement, it has:

- Drive motor `MOT-047-A`
- Safety lidar `LID-047-A`

**Logic behind it**

PDR-047 belongs to Site 3. An installed serial keeps `SITE-03` as its physical location and also stores `PDR-047` as its robot assignment. This answers both "where is it?" and "which robot has it?" without inventing a fake Installed warehouse.

Ordinary quantity-tracked parts stop at the site level. The system does not pretend to know which individual cable or harness is inside a robot.

### Replace PDR-047's failed motor

**What to do**

1. Choose **Replace failed component**.
2. Select `PDR-047`.
3. Select failed serial `MOT-047-A`.
4. Select replacement serial `MOT-S3-004`.
5. Enter a symptom such as `Motor temperature warning`.
6. Confirm **Quarantine and replace**.

The replacement list shows only matching drive motors already available at Site 3. An HQ spare will not appear as eligible until it has been transferred to Site 3.

**Visible result**

- `MOT-047-A` moves to Quarantine and loses its robot assignment.
- `MOT-S3-004` becomes Installed on PDR-047 at Site 3.
- Two movement records share one incident reference.
- The drive-motor failure count increases from three to four.
- Quarantined units increase from seven to eight.
- Installed serial assignments remain at eleven because one installed motor replaced another.
- Available spares fall by one because a spare has been consumed.

![PDR-047 after replacement, showing the new assignment and linked incident records](output/playwright/pdr-047-after-replacement.png)

**Logic behind it**

Before writing anything, the server confirms:

- The robot exists and belongs to Site 3.
- The failed serial is currently installed on that robot.
- The replacement is Available.
- The replacement is the same part type.
- The replacement is physically at Site 3.

It then quarantines the failed serial, installs the replacement, changes the stock balances and writes the paired movements inside one transaction. A partial repair record cannot be left behind.

**What to say**

> "The most important control is that the failed component becomes impossible to select as usable stock. The incident also gives Engineering a clean failure history."

### Show Movements and Quarantine

Open **Movements** and point to the two records sharing the same incident reference:

- Failed removal
- Replacement installed

Then open **Locations**, followed by **Failed parts quarantine**. The failed motor is included in quarantine quantity but excluded from available spares.

This is the audit answer to: who changed the record, what moved, when it happened, why it happened, which robot was affected, and which incident links the repair.

### Explain the QR links

Open any Location, Part or Robot detail and point to its QR code.

- A location QR opens that location's stock and robot view.
- A part QR opens its balances, assignments and history.
- A robot QR opens its installed tracked components and replacement action.

The prototype generates working deep links. It does not include a camera-scanner interface. In a field rollout, these links would be printed onto bins, selected parts and robot labels and scanned with the device's normal camera.

## Function and logic map

| Area | What it does | Important rule |
| --- | --- | --- |
| Dashboard | Calculates operational totals, risks and failure ranking | Installed and quarantined stock is unavailable |
| Parts | Shows every controlled part across all six usable locations | One row represents one operational part type |
| Locations | Shows local balances, local minimums and site robots | A zero balance remains visible |
| Robots | Shows site assignment and installed serials | Only selected serial-tracked parts reach robot level |
| Transfer | Moves quantity or one serial between usable locations | Company total does not change |
| Replacement | Quarantines the failed serial and installs a same-site spare | Both actions succeed or both fail |
| Movements | Stores the append-only operational audit trail | Failures and replacements share an incident reference |
| Top failures | Counts Failed removal events by part type | This is a count, not a normalized rate |

## Questions and pushback to expect

### Why assume all 100 robots are identical?

It removes compatibility and version-management complexity from the first operational problem. If the real fleet develops meaningful hardware variants, add a robot configuration and compatible-part relationship only when that distinction affects replacement decisions.

### Why not track every screw and cable tie?

The process succeeds only if engineers use it. The controlled list should contain parts that can stop a robot, have a meaningful lead time, are expensive, or create safety risk. Low-value consumables can remain outside this workflow.

### Why are only some parts serial tracked?

Serial tracking has a handling cost. It is justified when knowing the individual unit improves warranty, failure analysis, repair history or asset control. Ordinary parts are faster to manage as quantities.

### How were the minimum levels chosen?

They are example values for the demo. Operational levels should be agreed using failure frequency, supplier lead time, fleet size, site criticality and the cost of downtime. The first pilot should test whether the values generate useful action rather than noise.

### Why have both local and company minimums?

A site can be exposed even when the company owns enough stock elsewhere. Conversely, every site might hold something while the total is still too low for the fleet. Showing the scopes separately tells Operations whether to transfer or procure.

### What prevents a failed part being reused?

The replacement transaction changes its status to Quarantine and physical location to the quarantine store. Transfer and replacement selectors accept only Available serials at usable stock locations.

### What if someone forgets to scan?

The system cannot fix an unrecorded physical movement. The first rollout needs a short workflow, clear ownership, visible bin labels and periodic reconciliation. Cycle counting and stale-record alerts are sensible later additions.

### Is this production ready?

No. It is a workflow prototype using SQLite. A hosted demo can use temporary storage, so changes may reset. Production requires persistent storage, authentication, role-based permissions, backups, monitoring and a clear correction process.

### Why are top failures not true failure rates?

The demo counts failure events. A rate needs a denominator such as robot operating hours, missions, distance or component exposure time. Calling these counts "rates" would overstate what the data proves.

### Why can a replacement create a new stock alert?

A repair consumes an available spare. That is operationally important: the robot is fixed, but the site may now need replenishment and the company may need procurement. The alert is a consequence, not an error.

### Where are purchasing, repairs and RMAs?

They are outside this first version. Quarantine prevents reuse and preserves failure evidence. Purchase orders, supplier returns, repair disposition and refurbished-stock workflows should be added only after the core movement process is trusted.

### What would you add next?

After a real pilot:

1. Persistent production storage and permissions
2. Mobile scan ergonomics and missed-scan exceptions
3. Cycle counts and reconciliation
4. Reorder notifications or purchase-request integration
5. Repair and RMA disposition
6. Robot configuration compatibility, if the fleet stops being identical
7. Usage exposure so failure counts can become meaningful rates

## Presentation close

> "The prototype is intentionally small. It creates a trusted answer to the five daily questions, keeps broken stock safely separate, and gives us enough audit history to learn what should be automated next."
