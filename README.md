# Shop Floor QC

A shop floor app for a manufacturer that runs on SAP Business One: receive deliveries against purchase orders, inspect every lot, print lot tags, and trace any lot back to its vendor. Every receipt and inspection result is queued as a Service Layer document, so nobody types the same data into SAP twice.

**Live demo:** https://shopfloor-qc-concept.vercel.app

Concept build with sample data for a fictional manufacturer. The SAP Business One connection is simulated. Not affiliated with ProjectLine or SAP.

## What it does

| Screen | What you can do |
| --- | --- |
| Today | Key numbers (lots received, awaiting inspection, on hold, first pass yield, waiting for SAP), the inspection queue, expected deliveries and recent activity |
| Receive | Find a purchase order by number, vendor or item (or scan its barcode), enter what arrived, accept or change the suggested lot numbers and expiry dates. Quantities are checked against what is still open |
| Lot tags | Printable 4 x 3 in tags with a Code 39 barcode of the lot number and a QC hold stamp until the lot is inspected |
| Inspect | A checklist per item: measurements checked against spec and tolerance as you type, yes/no checks, and pass, hold or reject. Lots on hold can be released or rejected later |
| Lots | Search and filter every lot, then open its full history: where it came from, each inspection answer and every SAP document sent for it |
| SAP sync | The queue of Service Layer requests with their bodies. Switch the SAP connection off to watch jobs retry with backoff and wait, then switch it back on and they go through in order |

## How it is built

- **Angular 22** with standalone components, signals and the new control flow, **Angular Material 3**, lazy-loaded routes with route inputs bound to components.
- **RxJS** where streams matter: a `BehaviorSubject` store with selectors, debounced searches, `combineLatest` for the lot list (store, search text and a status filter from the URL), and a sync queue built from `exhaustMap`, `expand`, `retry` with exponential backoff and `catchError`.
- **Ordered sync:** jobs are sent one at a time, oldest first, so a lot's status change never reaches SAP before the goods receipt that created it. A failed job holds the queue until it is retried or the connection returns. Jobs interrupted by a page close are sent again on the next load.
- **SAP Business One mapping:** receipts become a Goods Receipt PO (`POST /b1s/v2/PurchaseDeliveryNotes`) copied from the purchase order (`BaseType 22`, `BaseEntry`, `BaseLine`) with `BatchNumbers`; inspection results become batch status updates (`bdsStatus_Released`, `bdsStatus_Locked`, `bdsStatus_NotAccessible`). In a real build these calls would go through a small server-side API that holds the Service Layer session.
- **Business rules as pure functions** in `src/app/core/rules.ts` (lot numbering, open quantity, receipt validation, tolerance checks, payload mapping), so they are easy to test and reuse.
- **Reactive forms** for receiving and inspection, built from the purchase order lines and each item's checklist.
- **Works on a phone or a tablet** on the floor: bottom navigation under 760 px, large touch targets, scan-and-Enter inputs.

## Tests

- 60 unit and component tests with Vitest (`npm test`): rules, store, sync queue timing with fake timers, barcode encoding, search and filters, and the inspection screen.
- 16 Playwright tests (`npm run e2e`): receiving, over-receipt blocking, inspection, offline sync and recovery, traceability, and axe accessibility checks on every main screen on desktop and phone.
- GitHub Actions runs the type check, unit tests, build and Playwright on every push.

## Run it

```
npm install
npm start          # http://localhost:4200
npm test           # unit and component tests
npm run e2e        # build, then Playwright (run "npx playwright install chromium" once)
```
