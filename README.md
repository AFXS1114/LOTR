# LOTR (Lords of the Rent)

A local-first rental management app for landlords: tenants, rooms, dues, payments, and monthly utility billing.
Runs in **Expo Go** with no custom native code.

**Built against Expo SDK 58** (React Native 0.88, React 19.3, `expo-sqlite` 58). Use the latest Expo Go from the Play Store.

## Run it

```bash
npm install
npx expo start
```

Scan the QR code with Expo Go on your Android phone (phone and computer on the same Wi-Fi). If it can't connect, use `npx expo start --tunnel`.

Other scripts: `npm run typecheck` (TypeScript check), `npm run android`.

The database is created, migrated, and seeded automatically on first launch. Settings start with defaults (PHP currency, rent due day 5, utility rates 0), and there are no rooms or tenants.

## What it does

| Area | Features |
| --- | --- |
| Home | Still-to-collect, overdue, and collected-this-month totals. A room strip showing every room as vacant / up to date / overdue. Top overdue tenants. |
| Rooms | Add, edit, delete. Filter All / Available / Occupied. Room detail with current tenant, history, and meter readings. |
| Tenants | Add, edit, delete, search. Call or email from the detail screen. Assign a room (move-in) and move out. |
| Dues | Per-tenant balance, overdue amount, days late. Ledger of charges (status: paid / partly paid / due / overdue) and payments. Record payments, add one-off charges (repairs, late fees). |
| Utilities | Monthly water and power readings. Consumption x configured rate = bill, added to the tenant's dues. |
| Settings | Currency, water rate, power rate, default due day, default room rate, and the rate of every room. |

### How billing works

- **Rent** is generated automatically for every month from the move-in month up to the current month (at launch and when the app returns to the foreground). The first month is due on the move-in date; later months are due on the lease's due day.
- **Payments** are applied to the oldest unpaid charge first, computed when the ledger is read. Adding or deleting a payment can never leave inconsistent data.
- **Utilities**: the first reading of a meter is the starting point (nothing billed). Each later reading bills `(current - previous) x rate` to the room's current tenant, due 7 days later. Only the newest reading of a meter can be deleted (this also removes its bill).
- **Rates are snapshots**: changing a room rate affects future move-ins only. Utility bills keep the rate used when they were created.
- **Money** is stored as integer minor units (centavos). Input is parsed strictly, with no floating-point math on amounts.
- The security deposit is recorded on the lease but is not part of the balance.

## Project structure

```
App.tsx                       Boot gate (open DB, migrate, generate rent) + providers
src/
  types.ts                    Shared domain types
  theme/theme.ts              Design tokens
  domain/                     Pure logic, no database: money, dates, billing ledger, utilities
  data/
    db.ts                     Single connection, transaction helper
    migrations.ts             Versioned schema migrations (PRAGMA user_version)
    ids.ts, errors.ts
    index.ts                  The only thing the UI imports: `repo`
    repositories/             settings, rooms, tenants, leases, ledger, readings, overview
  context/                    Settings (currency formatting) and Toast (feedback)
  hooks/useFocusQuery.ts      Loads data on screen focus with loading / error states
  components/                 Button, fields, layout, confirm dialog
  navigation/                 Bottom tabs + root stack
  screens/                    One file per screen
```

## Data and sync readiness

- Every table has `id` (UUID text), `created_at`, `updated_at` (UTC ISO text), and `deleted` (0/1 soft delete). Deleted rows stay as tombstones so a later sync can propagate deletions.
- `updated_at` is indexed on every table for "changed since" queries.
- Business dates (`YYYY-MM-DD`) are local calendar dates; timestamps are UTC.
- Rent charge ids are deterministic (`rent_<leaseId>_<period>`), so two devices generating the same month converge on one row.
- Screens never touch SQL. All access goes through `src/data/repositories`, so sync can be added by extending or wrapping those modules.
- Schema changes go in a new entry in `src/data/migrations.ts`. Never edit a released migration.
- No networking or sync code exists yet.

## Assumptions

- One active lease per room (enforced by a database index). A tenant may rent more than one room.
- Only 2-decimal currencies are offered, to keep minor-unit math uniform.
- Move-in and move-out dates can't be in the future; rent for future months isn't generated early.
"# LOTR" 
