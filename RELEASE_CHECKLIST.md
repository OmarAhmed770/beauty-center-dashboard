# Release Checklist

## Current verdict

**Ready for internal testing. Not approved for a client pilot.**

No critical issue remains open after Phase 11 fixes. Important pilot gates remain below.

## Phase 11 findings

### Fixed

- **Critical:** Serialized PostgreSQL financial writes and daily close/reopen with transaction-scoped advisory locks, preventing a write from committing against a date while its stored closing snapshot is being calculated.
- **Important:** Rejected refund business dates earlier than the original invoice date and added rollback coverage.
- **Important:** Rejected passwords over BCrypt's 72-byte limit as generic invalid credentials instead of allowing encoder-dependent behavior.
- **Important:** Added coverage proving a token stops working after its user is deactivated.
- **Important:** Returned standard 404 JSON for unknown authenticated/static resources instead of an unexpected 500.
- **Important:** Corrected `.gitignore` so Flyway source migrations remain trackable while backup `.sql` files stay ignored.

### Important open gates

- `npm install` reports two high-severity advisory entries. The detailed external `npm audit` query was not authorized in this review; identify the exact dependency/advisory, apply a non-breaking patched version or document formal acceptance, then rerun all frontend checks.
- Approve and exercise scheduled backup, encrypted off-host copy, failure alerting, retention, and monthly restore drills. Current application backup is manual.
- Run a controlled acceptance session with at least two workstations, representative catalog/employee/expense/sales data, every role, closing/reopening, printing, and host restart.
- Decide invoice-wide/direct sale discount allocation, item-level refund/cost/commission reversal, opening-cash carry-forward, invoice numbering policy, and the provisional hair formula.
- Decide whether cost data must be confidential from RECEPTIONIST API clients. Current UI hides it, but catalog/hair response DTOs include it for authenticated readers.
- Add/approve HTTPS certificates on every LAN workstation. Plain HTTP is not acceptable for a client pilot.

### Minor

- Feature screens remain Arabic-first; the English/LTR toggle does not translate all business-page copy.
- Expense and employee financial records are cancellable rather than editable; edit-specific audit behavior in the early requirement record is therefore not implemented.
- Backup attempt state/checksum is partly process-memory state; the newest file is rediscovered after restart, but there is no persistent backup-run table.
- Report/print queries cap displayed rows at 500; very large installations need paginated export.
- Master selectors load up to 100 matches.
- Login rate limiting, refresh tokens, and a server-side revocation list are not implemented.
- Full request metadata/correlation IDs are not stored with every audit event.

### Optional

- PDF generation/unattended thermal printing and specific printer calibration.
- WebSocket push between workstations.
- Receipt upload/storage instead of receipt-path metadata.
- Zero-activity trend rows and richer exports.

## Requirement comparison

| Confirmed area | Review result | Release note |
|---|---|---|
| Modular backend/common errors/timezone/CORS | Complete | DTO-only controllers and standard validation/errors present |
| Users, roles, login, JWT, bootstrap OWNER | Complete | No refresh/revocation list or rate limiter; deactivation takes effect on next request |
| Employees and balances | Complete with limitation | Profiles and cancellable transactions/statements complete; financial edit workflow is intentionally absent |
| Expenses/categories/payment methods | Complete with limitation | Create/cancel/filter/totals complete; expense editing/receipt upload are absent |
| Catalog and price history | Complete | Updates require reason and preserve immutable history |
| Discounts | Partial | Line/catalog/category discounts work; invoice-wide/ad-hoc allocation policy is unresolved |
| Hair installation | Complete under documented assumption | Formula is isolated; business formula and installation fee treatment need sign-off |
| Invoices and split payments | Complete | Exact tender matching, snapshots, rollback, completion immutability, cancellation pass |
| Refund foundation | Partial | Safe total-level refund/tenders complete; item/cost/commission reversal and refund cancellation absent |
| Dashboard/formulas/reports | Complete under documented formulas | JSON DTOs plus browser print; row caps and no PDF export are known |
| Daily closing | Complete | Stored snapshot, mismatch, reopen audit, closed-date enforcement, and PostgreSQL serialization pass |
| Audit | Required events complete | No request IP/device/correlation ID or universal before/after master snapshots |
| Backup/restore | Manual foundation complete | Manual backup/retention/restore drill pass; scheduled/off-host operations remain a gate |
| Windows/LAN deployment | Documented | Actual target-host HTTPS, services, firewall, and multi-user acceptance remain a gate |
| Arabic RTL/frontend states | Arabic complete for implemented UI | English/LTR direction exists, but feature copy is not fully translated |

## Permission review

| Capability | OWNER | MANAGER | RECEPTIONIST |
|---|---:|---:|---:|
| User/master administration | Yes | Selected operational masters | No |
| Employees and transactions | Full | Full operational | Read plus allowed daily wage entry |
| Expenses | Full | Create/view/cancel | Create/view; restricted cancellation policy |
| Normal sales | Yes | Yes | Yes |
| Price override/invoice cancel/refund | Yes | Yes | No |
| Dashboard/reports/close day | Yes | Yes | No |
| Reopen day/manual backup/audit search | Yes | No | No |

Method authorization is enforced in backend services; hidden frontend actions are not the security boundary. One unresolved confidentiality question remains: direct catalog/hair API DTOs include cost data for authenticated receptionists.

## Formula and migration review

| Formula | Implemented source rule |
|---|---|
| Gross sales | Completed invoice subtotal snapshots |
| Net sales | Gross sales - discounts - refunds |
| Employee cost | Daily wages + bonuses + commissions |
| Net profit | Net sales - sold product/hair cost snapshots - active expenses - employee cost |
| Expected cash | Cash receipts - cash expenses - cash advances/payments - cash refunds + active cash adjustments |
| Employee entitlement | Wages + bonuses + commissions - deductions - advances - payments |

Advances and employee payments reduce entitlement/cash but are not counted again as profit cost. Cancelled financial rows/invoices are excluded. Refunds use their own business date. Integration/unit coverage validates no double-counting.

Flyway V1-V6 were reviewed in order: users/roles; employees/transactions; payment methods/categories/expenses; catalog/discounts/hair/history; invoices/payments/refunds/audit; closings/cash adjustments/report indexes. Constraints, restricted foreign keys, money scales, lifecycle consistency, and indexes are present. Applied migrations were not edited; PostgreSQL 18 applied all six successfully.

## Automated verification

- [x] `mvn test`: 53 passed; 0 failures, errors, skips.
- [x] `mvn clean package`: `BUILD SUCCESS`; executable JAR created.
- [x] `npm install`: completed; 179 packages; advisory count recorded.
- [x] `npm run typecheck`: passed.
- [x] `npm run test`: 25 passed in 12 files.
- [x] `npm run build`: passed; 2,067 modules transformed.
- [x] PostgreSQL 18 Flyway V1-V6 startup and Hibernate schema validation.
- [x] Packaged-app JWT login/current-user smoke test.
- [x] PostgreSQL daily close plus 409 closed-date write rejection.
- [x] Manual backup plus restore into a separate database.
- [x] Production OpenAPI disabled and returns 404.
- [x] Arabic RTL desktop/mobile login visual check with no horizontal overflow or console errors.

## Security gate

- [x] BCrypt strength 12; generic credential failures; inactive users rejected.
- [x] JWT signature, issuer, expiry, active status, and current database roles checked.
- [x] Stateless API; no password hashes/entities returned; method authorization present.
- [x] Explicit CORS origins; production examples bind backend/database to loopback and disable OpenAPI.
- [x] Bootstrap OWNER disabled by default and requires environment-only credentials.
- [x] Targeted scan found no populated `.env`, private key, JWT, password assignment, dump, receipt, or real personal-data artifact.
- [ ] Resolve/accept the two npm high-severity advisory entries.
- [ ] Deploy HTTPS and hardened response headers.
- [ ] Initialize Git, review `git status`, and inspect the exact first commit; this workspace currently has no Git metadata.
- [ ] Establish login-failure monitoring/rate-limit policy.

## Financial and data-integrity gate

- [x] Employee entitlement formula tested; cancelled rows excluded.
- [x] Percentage/fixed discount boundaries and nonnegative results tested.
- [x] Invoice totals, split tenders, references, rollback, immutability, and snapshots tested.
- [x] Expense totals/grouping/cancellation tested.
- [x] Net profit and expected cash formulas tested, including cash/electronic outflows and no double-counting of advances/payments.
- [x] Closing/no-activity/mismatch/reopen/stored snapshot/date restrictions tested.
- [x] PostgreSQL business-date transaction lock used by financial writes and close/reopen.
- [ ] Business owner signs off the unresolved formulas/policies listed above.

## Operational gate for client pilot

- [ ] JDK 17 runtime smoke test on the target Windows host.
- [ ] Dedicated service/database accounts and least-privilege ACLs.
- [ ] HTTPS trusted on every workstation; firewall rules verified from both allowed and denied hosts.
- [ ] Automatic service startup/recovery and bounded logs tested after reboot.
- [ ] Scheduled/off-host backup and a recorded restore drill completed.
- [ ] OWNER, ADMIN, and RECEPTIONIST user acceptance signed.
- [ ] Invoice A4/80 mm, daily closing, employee statement, expense, and sales prints accepted on target printers.
- [ ] Opening balances and cutover date approved; real data imported only through an approved process.
- [ ] Support, incident, password-reset, and restore contacts documented outside this repository.

When every unchecked important/operational item is resolved or formally accepted, rerun all commands and reconsider the verdict for a client pilot.
