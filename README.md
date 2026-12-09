# Net Worth Simulator

A client-side net worth and retirement simulator with multi-account tracking, life events, Monte Carlo analysis, and the 4% rule.

## Features

- **Multi-account management** — Add and track pension, Roth IRA, 401(k), and other investment accounts with individual return rates and tax rules
- **Life events** — Model one-time income or expenses (home purchase, inheritance, etc.) on exact calendar dates
- **Monte Carlo simulation** — Run seeded portfolio paths in a local Web Worker to see net-worth p10/p50/p90 bands and dated cash-need funding success
- **Scenario comparison** — Switch between base, optimistic (+2%), and pessimistic (-2%) return scenarios
- **4% rule tracker** — FIRE progress bar showing how close current assets are to the target retirement number
- **Debt modeling** — Mortgage, student loans, car loans with individual interest rates
- **i18n** — Korean (KRW) and English (USD) with locale-aware formatting
- **Data export** — Copy full simulator state to clipboard for pasting into a chat
- **Mobile-friendly** — Bottom tab navigation with responsive layout
- **LocalStorage** — All inputs persist across sessions, no server required

## Project Structure

```
index.html          # Root page (Korean locale)
ko/index.html       # Korean version
eng/index.html      # English version
css/style.css       # Styles
js/app.js           # Existing UI actions and chart adapters
js/core.js          # Validation, migration, storage, and FX helpers
js/workspace.js     # Persistence, recovery, currency entry, and accessible UI
js/events.js        # Calendar-date editors and chronological life-event timeline
js/finance-state.js # Versioned assumptions and shared form schemas
js/finance-tax.js   # Pure effective-tax and equity-settlement helpers
js/finance-policy.js # Reference-year US/CA tax, IRA eligibility and ISA settlement estimates
js/finance-timeline.js # Dated/monthly model compilation
js/finance-engine.js # Shared deterministic/stochastic financial ledger
js/finance-ui.js    # Itemized finance settings and private-file import
js/finance-adapter.js # Gross/net/liquidity reports and exports
js/finance-worker.js # Browser-local Monte Carlo worker
tests/              # Isolated headless Chrome regression tests
docs/               # Design notes and guides
```

## Usage

No build step or Node installation is required. For local review, serve the repository with `python3 -m http.server 8765 --bind 127.0.0.1` and open `http://127.0.0.1:8765/eng/`. HTTP(S) is required for reliable worker/crypto behavior. Financial inputs stay client-side; the static server does not receive profile contents.

## Saving, backup, and multiple currencies

- Basic monetary fields have separate USD and KRW inputs. Both amounts are added, not treated as alternative representations of the same balance. Leave the other currency blank if it does not apply.
- Each account, life event, and housing scenario has its own input currency. Account balances and fixed contributions use that account's currency. Percentage contributions use the explicitly selected net-income or eligible-gross salary basis.
- The display-currency selector changes charts, summary cards, and tables without modifying entered amounts. Calculations normalize amounts to USD internally.
- USD/KRW reference rates come from [Frankfurter](https://frankfurter.dev/). The UI shows the reference date and fetch time. These are not live trading quotes or bank conversion prices. Long-term projections hold the selected exchange rate constant.
- Rates are checked on entry, on returning to the tab, and hourly while visible, with a one-hour freshness window. Offline, the last valid rate is used with a warning; rates over four days old are flagged. Without a rate, cross-currency results pause, while raw inputs and encrypted backup remain available. A manual rate can be entered for offline use.
- Autosave belongs to this browser profile and does not synchronize across devices. Local saves are not encrypted. Save failures are shown; invalid or unreadable stored data is not automatically replaced with examples.
- Older saves lack currency metadata. Reviewing and migrating that separate copy is optional; preview its amounts before choosing the original currency. If you have entered new USD/KRW values, **Save current entries** preserves those values and archives the stored original without a currency prompt. Calculations remain available while overwrite protection is active.
- Use **Create Backup → Download encrypted file** and **Restore Backup → Choose encrypted backup file** to transfer data. Keep the password separately. Existing long backup tokens remain supported. Short relay codes expire after 48 hours and are not permanent backups.
- Recovery controls can restore the previous valid snapshot or download the stored original. Recovery JSON and clipboard exports are unencrypted; keep them private and out of Git.
- Changes in another tab pause saving to avoid silently overwriting that tab's data. Export any edits before reloading.

## Life-event dates

Set the projection start date beside your current age. New life events use an exact date (and an optional exclusive end date for recurring additions). The timeline is chronological; selecting an item opens its editor. Graphs and yearly rows show calendar year alongside modeled age.

Income/expense change events replace only the base amount in the event's selected currency. Setting KRW income to zero does not clear USD income, and vice versa. Wage growth and inflation continue independently on the remaining currency streams. Additional recurring events stay additive. Same-date changes in different currencies are independent of insertion order; multiple changes in the same currency follow date/ID order.

The first report row covers the start date (included) through December 31; later rows cover full calendar years. The internal ledger splits on exact events and month boundaries, including future years. Monthly amounts use actual month overlap; annual rates use actual days in that year (365/366). Inputs remain annual rates or explicitly monthly amounts, never silently rescaled in storage.

Accrued salary and expenses settle at month end by default. Explicit payment days override accrual without duplicating it. Dated deposits, stock settlement and home purchases use their dates; future salary is not available before settlement. Returns compound over actual elapsed fractions. Opening balances are snapshots; pre-start transactions are not replayed.

Existing age-based events keep their original start/end timing and display an approximate year. Their exact date is left blank until explicitly selected. Existing end-age timing is retained until an end date is chosen or **No end date** is selected. Exact dates and the projection anchor are included in saved data and backups.

Taxable accounts have no withdrawal-age restriction in the simulator. Their age field is omitted, and a previously saved withdrawal age does not block access to those funds. Retirement-account withdrawal settings are unchanged.

## Integrated finance model

### Reading the interface

The default yearly view separates ten fields: year/age, cash income including retained net interest/dividends, investment price change, spending needs, personal saving/investment deposits, net account withdrawals, accessible cash balances, estimated available funds, net worth and funding gaps. Price changes are not spendable cash, realized gains are not added again as wealth, and withdrawal proceeds are transfers of existing assets. Accessible cash includes named cash pots but excludes locked term savings; the main currency buckets remain separately reconciled. **Detailed breakdown** and exports retain gross withdrawals, tax, modeled brokerage basis sold and realized gain/loss as distinct fields. Available funds exclude locked assets and are before protection targets.

Click a year row (or its keyboard-accessible year button) to open its read-only calculation detail. It explains income sources and payroll counts, gross versus after-deduction amounts, spending, automatic investments, asset transfers, opening-to-ending cash/net-worth reconciliation and accessible funds. Amounts use full currency precision instead of K/M abbreviations. Summary cards jump to the relevant explanation; dated entries are expandable. The annual detail uses the table's deterministic path, not a Monte Carlo percentile, and does not change inputs. Unknown business deductions, funding gaps and incomplete journals are explicitly marked. Asset value changes are reconciled from balances/flows, not represented as extra cash deposits. Unfunded costs are not silently described as paid expenses.

Input navigation separates Overview, Accounts and Life plans. Secondary asset/debt/retirement fields, exchange-rate recovery tools, backup/export actions and the calculation ledger are collapsed by default. Profile JSON import remains prominent. Estimated-result and funding-gap warnings stay visible without opening the advanced report.

**Edit income & plans** has four tabs: Income & spending, Saving & investing, Life plans, and Advanced. Optional links/IDs and technical fields are nested under **Connections & advanced fields** inside each record. Links from timelines automatically reveal the correct tab and record. Unknown values remain unknown; changing the view never changes a financial assumption or reruns Monte Carlo.

Life plans show major changes and transfers by default. Enable **Also show income / spending schedules** to see recurring-budget start dates, which are not one-off payment dates. Undated plans are available from **Review plans without dates**. Display preferences are presentation-only and are not added to profile JSON.

Open **Edit income & plans** for itemized income/expenses, savings and life changes; use its **Advanced** tab for account taxes, equity compensation and retirement assumptions. A blank value is unknown, not confirmed zero. In itemized mode, the old annual fields/cash-flow events remain in the backup but are not counted again. Converting legacy flows is explicit; conditional legacy events require review.

### Income plans

The **Baseline / Career / Goal** control above the forecast is separate from investment-return scenarios. Open **Organize income**, classify existing income and equity records, and explicitly enable reviewed income plans. Enablement starts on Baseline. Older profiles keep their existing calculation until opt-in; no classifications, channel targets or salary amounts are inferred from names.

- **Baseline:** confirmed pay plus baseline assumptions, including the saved ordinary wage-growth assumption (or a record's explicit growth rate).
- **Career:** Baseline plus explicitly selected career assumptions. A career salary must name the salary it replaces and have a start date; otherwise it stays excluded with a review warning. Replacement suppresses the linked salary and its ancestors only during the effective dates, with fallback dates and growth anchors preserved. Competing overlapping replacements are rejected instead of stacking salaries.
- **Goal:** Career plus own-channel targets. Channel goals use business/other income records, not salary or gross-TC records. Business costs and modeled taxes still apply; revenue is not guaranteed net income.

Needs-review income stays saved but is excluded from enabled plans. Partner contributions retain their separate household switch. Independent life-change scenarios remain independent unless explicitly classified as an income assumption; classify a career-linked move if its linked expenses and employment end dates should follow Career/Goal. Equity settlements follow their classifications, and a TC target does not generate fallback cash merely because its declared components were excluded. The same compiled selection drives charts, annual details, exports and Monte Carlo; changing the plan invalidates prior Monte Carlo results. Turning plans off restores the existing calculation without deleting classifications.

- **Cash vs market assets:** legacy non-pension balances become cash/deposit buckets with a visible unconfirmed 0% yield until reviewed. The old generic return is preserved as reference, not automatically applied to bank cash. Market accounts retain individual total expected returns, dividend yields and volatility groups.
- **Dividend settlement:** dividend yield is part of the account's total expected return, not an additional return. Ordinary brokerage accounts can keep reinvesting, or reinvest before retirement and pay net dividends into same-currency bank cash afterward. Cash-paid dividends are not also retained in shares or added to cost basis; effective or enabled US-policy taxes recognize the gross dividend once. Annual detail identifies the cash payout separately from retained dividends. ISA and retirement wrappers do not automatically distribute cash. Existing surplus-investment rules still apply to unspent cash; payout is not a prohibition on separately configured investing.
- **Automatic surplus investing:** configure per-currency emergency and additional planned lump-sum cash targets, a brokerage destination, settlement-date window and percentage of new net surplus. Empty targets/percentages remain unknown and pause incomplete rules; explicitly enter zero only when intended. At month end, expenses, debt, ESPP and existing account contributions settle first. The percentage applies to the smaller of remaining new net cash and source cash above both targets, not the entire opening balance. Deposit refunds and account withdrawals are not new earnings. No automatic investment occurs in a month with funding gaps or account withdrawals, and investing never sells another asset to raise cash. Only one enabled rule per currency may overlap. Purchases transfer cash and increase basis without generating income; returns begin after purchase. These are simulation instructions, not actual brokerage orders.
- **Phased monthly saving:** Saving & investing includes fixed monthly deposits into named cash, brokerage or retirement accounts. Amounts use the destination currency and settle after bills on eligible month ends, with exclusive end dates and scenario/retirement controls. Unlike legacy annual deposits, a monthly amount is not divided by year-day fractions. Incomplete schedules pause; insufficient bank cash creates an explicit missed-deposit warning rather than selling assets or fabricating principal. Overlapping schedules into one account and simultaneous legacy personal contributions are rejected. Earmarked cash-account balances remain owned, accessible assets, but are excluded from discretionary funds; required bills can still consume them. A saving pot is not a completed purchase or confirmed product enrollment.
- **Optional US/California policy:** Advanced contains a dated, scenario-linked planning estimator based on 2026 federal/CA brackets and standard deductions, Social Security/Medicare and self-employment taxes, Additional Medicare, CA SDI and NIIT. Indexed reference amounts grow only by the saved future-indexing assumption; fixed statutory thresholds are not all indexed. This is annual year-to-date liability, not exact payroll withholding or tax-return preparation. Credits, itemization, AMT, RMDs, treaty/PFIC treatment and capital-loss carryforwards are not determined. Spouse income is tax context only, not another cash receipt. The original effective-rate mode remains available when policy is disabled.
- **US retirement saving:** A dedicated pre-tax 401(k) destination receives employee principal before federal/CA income tax but not before FICA. Employer matches obey the entered employee-match rate, optional salary-percentage ceiling and annual dollar cap; unverified terms are flagged. Roth IRA contributions settle once at year end using modeled compensation, MAGI phaseouts and the combined IRA cap less entered other IRA contributions. Future limits are projections of the 2026 reference, not enacted future limits. Legacy/scheduled deposits cannot overlap these destinations. No automatic backdoor conversion or assertion of rollover/withdrawal eligibility is made.
- **ISA wrapper:** Taxable accounts can select an ISA planning wrapper and opening date, eligible-gain exemption and effective settlement rates. The three-year minimum holding period is distinct from contract maturity and does not force liquidation or stop deposits. Partial modeled sales use proportional basis and consume only the remaining eligible-gain exemption; early settlement uses its separate rate. All return treated as ISA-eligible profit is an approximation, not a determination of individual holdings' tax treatment. During US residency the US securities approximation takes precedence, with a foreign-ISA/PFIC warning.
- **Term savings:** A conditional savings plan uses a dedicated cash account, fixed month-end principal, a month count, simple interest and an optional grant percentage of actual paid principal. Interest on a conditional grant is separately configurable. Grant/interest remain a maturity estimate, not an extra owned principal balance before payout. At maturity, principal returns once; only net interest and an assumed-eligible grant are new income. Invalid grant eligibility gives no grant or qualifying exemption. Product approval, future recruitment and actual contract eligibility are not inferred; a disabled-plan cash-saving alternative can be compared separately. The dedicated account cannot also receive overlapping ordinary contribution rules.
- **Vehicles:** Life plans supports dated vehicle purchases, an optional preferred cash pot, acquisition fees, depreciation and an explicitly entered sale date. Purchases transfer cash into a vehicle once; fees and depreciation reduce wealth. An optional cleanup returns the selected pot's entire unused balance to same-currency bank cash only after a funded purchase, clears its modeled basis/protection, and does not count returned principal as new earnings or new investable surplus. It never sweeps unrelated pots or locked term savings. Unfunded purchases create no vehicle and leave reserves intact. Unknown fees/depreciation are flagged, not verified zero, and no sale proceeds or replacement-car budget are invented. Keep running costs in separate dated expense records and review whether they are already in the general living budget.
- **Unknown product assumptions:** turning off an account's return-assumption checkbox keeps it principal-only, including optimistic/pessimistic and Monte Carlo paths, with a visible warning. This is not a confirmed 0% product return. Product-specific maturity, government matching, pension credits and statutory ISA/retirement tax treatment are not inferred from account names. Monthly deposits and their destinations appear in annual calculation details; saving schedules can also be shown on the timeline.
- **Protection and free funds:** manual cash targets earmark existing money; they do not create an asset or automatically forecast future bills. Required spending and existing contribution instructions can still consume reserve cash. Reports distinguish actual protected cash held, target shortfall and available financial assets after deducting the full protection targets. Free funds and reserve-adjusted FI coverage stay unknown until targets in both currencies are explicitly entered. Available-fund estimates remain provisional when taxes/basis are unconfirmed.
- **Planning input review:** recorded plans, calculation inclusion and reviewed required inputs are separate states. Planning-note amounts do not add cash flows. Linked inputs and missing-assumption notes survive saving and encrypted backups; deleting a linked input clears its review rather than silently marking the plan complete.
- **Replacement revenue comparisons:** manually compare an alternate business revenue, date, costs and effective tax by replacing one source flow in an isolated calculation. A comparison never adds another business to the base projection or mutates the original profile. Missing dates/costs/taxes pause the comparison.
- **Net worth vs liquidity:** net worth includes gross account balances, refundable rental deposits, modeled properties and ESPP clearing, less debt. Available funds exclude deposits, clearing, home equity and inaccessible retirement accounts. Withdrawal taxes are estimated before an account can fund a cash need.
- **Rental deposits:** use deposit payment/refund events. Cash/owned-asset transfers conserve wealth before fees and tax-funded liquidation effects. Refunds precede payments on the same date. Unfunded payments create no deposit asset; excessive refunds cannot create cash.
- **Tax assumptions:** cash interest and reinvested dividends have separate effective tax rates. Brokerage sales use pooled proportional basis and tax only positive realized gain; no loss credits/carryforwards are modeled. Deferred and Roth distributions both respect the explicit effective withdrawal rate. Roth qualification and cross-country tax outcomes are user assumptions, not legal/treaty determinations. Unknown basis provisionally uses opening value and is prominently flagged.
- **Gross vs net:** net salary is not taxed again or falsely shown as known gross pay. Gross TC targets are separate from cash settlement; linked salary/vesting components are not added a second time. Business receipts deduct costs and estimated tax; operating losses consume funds rather than disappearing. The tax column includes additional modeled taxes, not withholding already included in net-pay inputs.
- **DC:** employer contributions credit the retirement account, not salary cash. Fixed amount overrides percentage instead of being added to it. Posting schedule, eligible gross base and opening balance are separate assumptions. First-year forecasts and employment dates constrain annual contributions.
- **DB / severance:** the dedicated form records a manually estimated total and payment date, not a statutory salary/tenure calculation. New records are disabled by default; new entitlements also require confirmation they are not already included in DC, assets or other income. Gross benefits use the entered payment tax, while net benefits are not taxed again. Cash and retirement-account destinations settle once, without prorating the lump sum. Existing retirement assets instead move from a selected source: modeled retirement-to-retirement transfers carry proportional basis without new income or payment tax; cash distributions respect source access/tax assumptions and owned-balance limits. Confirm actual rollover eligibility independently. Complete active records can replace linked old one-time income/events; incomplete/disabled records do not suppress them. Finance schema 2 reads schema 1 without inventing benefits.
- **ESPP:** employee principal moves to owned clearing, never new income. Already-deducted payroll is not deducted again. Explicit purchase quotes and lookback assumptions determine shares/benefit; missing prices leave money in clearing. Tax timing is configurable as a modeling assumption; recognized benefit adjusts basis to prevent duplicate gain tax. Actual plan limits and jurisdiction rules must be reviewed.
- **RSU:** unvested awards are not owned liquid assets. Actual dated vesting settles once into after-tax shares or cash. Later sale transfers existing value rather than repeating salary. Fixed-value schedules are capped by declared award value; share-based schedules can use an explicit share cap, without treating historical grant FMV as a legal ceiling on later share value.
- **Retirement:** choose target monthly spending in today's purchasing power or retirement-date nominal terms, or keep the existing expense path. A target replaces base spending, while explicitly additional expenses remain separate. Government pension only starts at the entered age. Cash, brokerage, then accessible retirement funds cover obligations both before and after retirement.
- **Bridge / partial FI:** reports show available opening funds, needs and shortages before deferred-account access. A funding gap fails even with positive net worth. Partial FI uses a separately entered coverage goal/maintained work-income assumption; it does not automatically retire the user or treat business revenue as passive net income.
- **Household / home scenarios:** partner and missing family budgets are not assumed to be confirmed zero. Included-in-parent expenses are split, not duplicated. Home down payments/principal are asset/liability transfers; interest, closing and running costs are expenses. Only the linked rent component stops. Unknown home price/loan terms cannot fabricate a house.
- **Monte Carlo:** Base uses fixed expected returns. MC uses the same ledger for every market account, common normal shocks within a market group, time-scaled drift and square-root-time volatility. Cash is not randomly exposed to market volatility. Percentiles show net worth; success requires funding every dated need. Seed/runs and provisional status are visible. FX stays at the selected reference rate; advanced correlations and statutory tax calculations are not provided.
- **Reading MC versus the table:** A visible note distinguishes yearly percentile bands from a single life path and from the fixed-return table/summary. Failed paths are counted by first-shortfall year, including a separate count during the retirement-access bridge. Positive vehicle values or locked accounts can remain when spending is unfunded. The path success ratio is conditional on model inputs, not a validated real-world bankruptcy probability. Read-only return diagnostics do not change financial balances, tax calculations, random draws or saved inputs.

Profiles save as root schema version 7 with finance sub-schema 7. Root versions 2–6 and earlier finance sub-schemas remain readable without a currency reconfirmation. Existing profiles retain dividend reinvestment and do not automatically enable vehicle-reserve cleanup or income plans; neither financial amounts nor instructions are invented. Older apps reject schema-seven profiles rather than silently stripping income classifications and replacement links. Finance sub-schemas 1 and 2 upgrade with no automatic investment instructions and unknown cash reserve targets. Unversioned saves retain the explicit preview/migration flow. Private profile JSON imports are browser-local and unencrypted files must remain private; encrypted backup includes all finance settings. Publishing code does not import or change a personal browser profile; use **Load private JSON profile** in the matching app version after backing up current entries.

## Tests

Run `python3 tests/run.py` with Google Chrome installed. `python3 tests/run.py --finance-only` runs independent analytic model tests without Chart.js or network access. Pass `--chrome /path/to/chrome` for a different executable.

The test runner uses Python's standard library, a localhost-only server, temporary Chrome profiles, the pinned Chart.js version, and deterministic fake exchange rates. It does not access your normal browser data or depend on the live exchange-rate API. Internet access is required to obtain Chart.js from its existing CDN.

Coverage includes mixed-currency calculations and display toggles, load/migration failures, save conflicts and quota errors, import validation, encrypted file/token round trips, stale/offline FX handling, locale pages, and keyboard-accessible dialogs. No build step or Node installation is required.

## Tech Stack

- Vanilla JavaScript (no framework)
- [Chart.js](https://www.chartjs.org/) for visualizations
- Mulberry32 PRNG for deterministic Monte Carlo runs
- LocalStorage for state persistence
