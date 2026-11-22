# EISSS_SAP_DEMO

**Live demo:** https://laxus-cmd.github.io/EISSS_SAP_DEMO/

SAP ERP Integration Hub and unified workspace. It brings QuickBooks accounting and Czeth HR/timekeeping into the EISSS workspace interface, with SAP Business One or S/4HANA as the target.

All connections are simulated. All people, companies, ID numbers and figures are fictional. Data is kept in the browser (`localStorage`), so every workflow runs without a backend.

## Run

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # service and validation tests
npm run build      # strict typecheck, then production bundle
```

## Structure

```
src/
  types/
    erp.ts                  domain interfaces
    schemas.ts              Zod schemas, typed against the interfaces
  services/
    store.ts                simulated hub database
    seed.ts                 sample data
    sapService.ts           Service Layer / OData client
    sapPayload.ts           B1 and S/4HANA request bodies
    quickbooksService.ts    webhook listener, mapping, posting
    czethService.ts         punch workflow and PT sync
    integrationService.ts   idempotency, DLQ, retries, heartbeats
    validation.ts           pre-posting checks
  features/
    sap-core/               dashboard, registers, Kanban, Gantt
    quickbooks-sync/        sync dashboard, mapping, staging
    czeth-hr/               profile, punch console, records
    integration-hub/        pipeline overview, queue and DLQ inspector
  shared/                   layout shell, UI components, hooks, helpers
```

## Try it

1. **Punch:** open Czeth HR & Time and press Punch In. The time appears immediately and posts to SAP PT.
2. **Fix a failed bill:** in Staging & Validation, open BILL-2206, create the vendor in SAP, then use Retry Sync in the Queue & DLQ Inspector.
3. **Fix a mapping:** map Equipment Rental to a GL account and cost center. BILL-2208 becomes ready to post.
4. **Idempotency:** on the Sync Dashboard, press Redeliver last webhook. The repeat is ignored.
5. **Outage:** on Pipeline Overview, simulate a SAP outage, post something, restore SAP, then retry.
6. **Payroll lock:** release the window on Pipeline Overview, then retry the held records.

## Before connecting real systems

The browser must not hold SAP, QuickBooks or Czeth credentials. Replace the files in `src/services` with calls to a server that owns the OAuth tokens, verifies webhook signatures, enforces roles and stores idempotency keys under a unique constraint. Government IDs should be fetched only when someone reveals them; masking here is display-only.
