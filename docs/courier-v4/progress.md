# UzBite Courier v4 · UB-D1 · browser review

Local branch `feature/courier-v4` from last fetched main `795968eacbaa254a38dd3b8372b3eca2280678c7`. Compared old courier `75cd510` (11/9 divergence). Reused Expo shell, storage, icons and cities. The root API and migrations own dispatch. The restaurant API enforces existing roles. Desktop stays with Sardor.

| Checkpoint | Delivered |
|---|---|
| 1d59694 · A | Shared Zod contract, JSON fixtures and privacy assertions |
| a6f6826 · B–F | PostgreSQL, checkout quotes, restaurant adapter, assignment, custody, ledger, customer and live updates |
| b4d8d65 · C–F | Expo web flows, customer tracking, local cashier QA |
| 8045f6f · resumed | Preserved combined startup and test login from submitted courier 5af5ede. Removed seed resets. Added instant demo setup, branch roster events, customer quick replies, contrast, case and concurrency fixes, repeatable samples and extended tests |

## Run locally

Ubuntu with Node 24, npm 11 and Redis on loopback. From the repository root, the first two commands are for a fresh checkout only.

```sh
npm ci
(cd uzbite-restaurant && ELECTRON_SKIP_BINARY_DOWNLOAD=1 npm ci)
npm run dev:all
```

`npm run dev:courier` launches the same stack. The script sets up missing local env files, generates Prisma clients, applies root migrations and seeds synthetic users without resetting jobs. Customer localhost:8090/orders, POS desktop localhost:8092, courier localhost:8082 and QA cashier localhost:8083. APIs bind to 127.0.0.1 ports 8091 and 8191. PostgreSQL database uzbite_courier_v4 on 55434 persists in .local/postgres-fullstack. Stop with Ctrl+C. If a port is busy, stop the other local stack before restarting.

All fixture passwords are `CourierDemo!42`. Use `ub4-test@example.test` or `ub4-free@example.test` independently, `ub4-aziz@example.test` and `ub4-malika@example.test` for Osh & Olov. At 8083 sign in as `ub4-owner@example.test`, select #1048 (cash buyer `ub4-cash@example.test`) or #1049 (prepaid buyer `ub4-card@example.test`). Stop public search for private/team offers. Start shift explicitly. Use **Move to stop** then arrive, reveal the cashier code, confirm pickup and move to the customer. Confirm cash once where applicable. Reveal the separate customer code in the buyer’s Orders. For another pair restart with `npm run dev:all -- --sample=2002` using a fresh even number 2000–9998. Buyer aliases add the corresponding number after cash or card.

New demo accounts can use **Use test identity**, Tashkent, transport and **Finish setup**. Pending users choose **Continue in demo**. No live documents needed. Zero balance allows prepaid work. To try cash, open Wallet → Bank account → Verify test destination, top up 100,000 UZS and select Confirmed on the simulator receipt. Real transfers are disabled. The server restricts quick start to the two development databases. Suspensions still apply. `--manual-review` restores the queue for new applicants. Local operator commands use `node --import tsx scripts/courier-review.ts` followed by `list`, `inspect EMAIL`, `APPROVED EMAIL`, `REJECTED EMAIL "reason"` or `SUSPENDED EMAIL "reason"`. Private development verification tokens are in .local/courier-mail. Never share .local or .env.

## Verification

105 tests passed, none skipped. Root 38 and restaurant 27 unit, upgraded main 24 customer and 2 restaurant integration, 1 existing WebSocket, 13 courier integration. Both workspaces passed typecheck, lint and build including Expo web export. `npm run test:dispatch` repeats the unit contract. `npm run test:courier` or `npm run dev:all -- --check` runs the combined API suite on database uzbite_fullstack_check port 55435.

- Real customer and restaurant APIs, Express, Prisma and Socket.IO covered checkout through delivery for direct/team/public × cash/prepaid. Additional cases cover lockouts, replay, private contact, cross-branch isolation, expired invitations, suspension, stop/claim, pickup/release, withdrawal/hold, simultaneous jobs, reviewed return and recipient-confirmed handoff. Cash food 100k and fee 15k leave 100k available. Prepaid 12k pending becomes 212k available exactly once.
- Actual Expo, customer and test cashier browser journey #1048 completed with restart, wrong code and recovery after collection. #2001 completed after fresh signup, simulated funding and translated quick reply, with 12k earned and pending. Direct #1049 declined and reopened. Browser captures inspected in-session at 390×844, 360×800, 430×932 and short 360×510. No screenshot archive.
- Courier Figma page 2:27967 via Desktop Bridge. Compared access, F01/F03, R01/R03/R04, pickup and D04, cash, receipt, profile and wallet families. Reused mark, illustrations, demo map and Osh logo. Default #F8781D with white measures 2.73:1. Use `?contrast` for Figma #B85300 at 4.91:1. The dev strip reduces map height. Full frame parity and assistive technology coverage remain unverified.

## Operations and handoff

Local launcher sets COURIER_V4=1, COURIER_SIMULATOR=1, COURIER_QUICK_START=1 and a transient DELIVERY_INTERNAL_KEY shared by both APIs. DELIVERY_API points to http://127.0.0.1:8091. Optional COURIER_RADIUS_KM defaults to 5. Outside simulation use an independent COURIER_EVIDENCE_KEY, secure EXPO_PUBLIC_API_URL and EXPO_PUBLIC_SOCKET_URL. Do not enable demo flags outside local review. Back up before applying root migrations 202612200001_delivery_v1 and 202612200002_delivery_roster. To pause intake set COURIER_V4=0 on the API, resolve existing custody and reconcile holds. Keep additive tables and ledger. Restore a pre-migration backup only in isolation.

Direct calls use the phone dialer (tel links). The assigned courier receives the recipient number only during TO_CUSTOMER and AT_CUSTOMER. Caller ID may be visible. Verify dialer handoff on hardware. Live routing and push are deferred until after integration. Verification delivery, provider payments and background tracking remain external. Demo quotes use 1.35 × straight-line distance rounded to 100 m. ETA uses vehicle speeds. No live route geometry or turn guidance. `?gps` requests device location with the demo map still labelled. Off-simulator v4 checkout refuses unavailable routing. Quick replies work only after pickup until closure. Test native camera, foreground/background location, permissions, push, Back, secure storage, resume and reconnect on hardware later. No APK, EAS, deployment, real payments or remote push.

Sardor handoff — consume docs/courier-v4/UB-D1.json at /api/restaurant/branches/{branchId}/delivery/v1. Run npm run dev:all and npm run test:courier. The submitted courier 5af5ede also contains standalone restaurant-pos using /online and user-account. They remain separate. GitHub authentication prevented final fetch. No feature/restaurant-delivery-v4 ref was available. POS canvas access was restricted. Once the exact desktop revision is available, combine the courier commits then that revision in a disposable worktree on refreshed main and repeat the six journeys with the desktop.
