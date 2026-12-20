# Courier v4 · UB-D1
Local feature/courier-v4 from fetched main 795968eacbaa254a38dd3b8372b3eca2280678c7. Source origin/feature/courier 75cd5100976330d451f1af26b36381e855e590aa, base 26eb0fc (11/9). Retain Expo shell, secure storage, city list and line icons. Supersede early offers, parallel staff auth and two-step pickup. Keep customer mobile/ and POS desktop separate.
- A in progress. Root owns migrations and assignment rules. POS uses existing branch roles. Separate v4 tariff opt-in protects legacy/counter pricing.
- B checkout → cashier → courier → receipt, C account, D offers, E custody, F ledger/customer and QA pending.
- Both supporting documents read. Desktop Bridge verified Courier · v4 page 2:27967 and handoff. Official connector quota exhausted. POS design access denied and feature/restaurant-delivery-v4 absent at fetch.
- Resume with git status then run contract tests and verify both Prisma roots. Browser only. Never deploy, build APK or move funds.

## 1d59694 and first vertical slice
- A contract and additive migration installed. Root checkout creates Dispatch only for tariff branches, using normalized item prices and a frozen quote. Existing assignments remain on legacy paths. Disable COURIER_V4 to block entry. The local launcher sets it when --courier or --check is passed. No production route provider configured.
- B authenticated test tests/courier.integration.test.mjs uses customer CSRF/session, POS bearer and courier session. Direct cash passed including restart via fresh session, wrong codes and ledger. Real POS desktop integration pending Sardor.
- Baseline root 38 unit (including contract), POS 27 unit, legacy full stack WebSocket 1 passed. POS typecheck passed. Root TypeScript narrowed reveal response after first run.
- C–F API work underway. Next run all six paths and Expo browser QA. Development fixture auth only on loopback, synthetic data only.

## Browser checkpoint · backend a6f6826
Six authenticated HTTP and WebSocket journeys passed. Browser cash #1048 reached DELIVERED v7 (100k balance, zero held, 15k earnings). Recovered pickup after API and Expo restart, then recovered collected cash after wrong code and browser reload. Real customer orders reflected arrival, private code, closure and review. tests/courier-counter.html stood in for Sardor’s pending desktop. Direct #1049 delivered to branch inbox, declined, then explicitly returned to PUBLIC. Fixed stale estimated customer arrival and development GPS restoration after reload.

| Frames | Browser / API | Evidence so far |
| --- | --- | --- |
| A00–10 | Access, auth, state and membership | Sign-in and return verified. Registration review pending QA |
| F01–08 R01–06 | Work, state and order commands | F01 F03 R01 R03 R04 compared. Independent accept and private decline passed |
| D00–04 C01–04 | Trip, order commands and receipt | Compared D01 D03 D04 C01 C02 C03. Cash verified. Prepaid via API |
| W01–07 P01–04 H01–04 | Account and ledger | W01 profile and sign-out checked. More cases pending |
| X01–04 N01–03 | Issue, release and recovery | Wrong code, restart verified. Races pending |

Checked 390×844, 360×800, 430×932 and 360×510 CSS viewports. Approved brand, nine illustrations, dev map and Osh logo via Desktop Bridge, Montserrat from POS, Manrope and old branch line icons. Compact simulator strip changes map height. No live directions. Next run migration, race and regression suites.

C–F client milestone. npm run dev:courier now starts all five app/API processes plus a loopback cashier harness. Development review requires database operator access via node --import tsx scripts/courier-review.ts list, inspect EMAIL, APPROVED EMAIL, REJECTED EMAIL "reason" or SUSPENDED EMAIL "reason". Private test mailbox and operator exports are in .local. Migration from main with seeded catalog passed all 24 customer integration tests. Run full check next.
