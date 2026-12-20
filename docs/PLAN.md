# FinAttest — Implementation Plan v3

**English** | [简体中文](PLAN.zh-CN.md)

**Status:** Working plan for validation and staged delivery
**Date:** 20 December 2026
**Supersedes:** Global Standardised Financial Data Service Plan v2 (3 December 2026)
**Companion prototype:** v0.1.0 in this repository

## 0. Executive decision

**Validate a trusted comparability layer for a few reported financial facts before building a global data platform.**

The v2 plan described a plausible end state, but it asked a solo builder to start with a global collection machine: 10,000+ issuers, 20,000–40,000 filings a year, PDFs and scans in many languages, Kafka, a fact store, a review UI, and a paid API. Nothing in that sequence tested whether an analyst would use the result, whether the evidence rules held on real filings, or whether one person could operate the first step.

This version reverses the order. The first product is a **working paper**, not a database:

> For a small set of issuers and a versioned definition of EBITDA, show the arithmetic, the reported facts behind it, the source evidence, and the reasons two numbers should not be compared naively.

That slice is now implemented as a static, file-driven prototype. It uses synthetic fixtures on purpose: the method is the thing being tested, and synthetic cases let us include a multi-listed issuer, a restatement, a source conflict, and a bank non-answer without making claims about real companies.

The next gate is **not more software**. It is a four-week evidence pilot with real public filings and target users. If the pilot fails its acceptance gates, the right decision is to narrow, reposition, or stop — not to start building connectors.

## 1. Review of plan v2

### 1.1 What v2 got right

- **Reporting events, not tickers, are the unit of truth.** A listing is a route to a company, not a separate company.
- **Keep reported facts and derived metrics separate.** A company's adjusted EBITDA is evidence about the company's definition, not our definition.
- **Preserve provenance and two timelines.** A fact has a reporting period and a date it became known.
- **Treat `NOT_APPLICABLE` as an answer.** Forcing corporate EBITDA onto a bank destroys trust faster than returning no value.
- **Make comparability part of the product.** Accuracy and comparability are different questions.
- **Phase the work and version the rules.** The direction was sound; the sequencing and granularity were not yet operable by one person.

### 1.2 What must change

| v2 assumption | Why it is not yet feasible | v3 decision |
|---|---|---|
| **Start with the global platform** (sections 10–12: connectors, Kafka, fact store, review UI, paid API) | A solo builder cannot validate demand, evidence quality, and six infrastructure layers at once. The plan jumps from strategy to production architecture with no falsifiable intermediate deliverable. | Build a vertical slice first. P0 is static and file-driven. Add a server only after user and economics gates pass. |
| **Numeric confidence scores, calibrated so 0.90 means about 90% accurate** (sections 6.2–6.3) | No labelled sample exists yet. Scores built from source tier, agreement, or mapping method are not probabilities. A precise-looking number creates false confidence before calibration is possible. | Use explicit evidence states: **A corroborated**, **B single source**, **C conflict**. C blocks derived values. Numeric accuracy and calibration come only after a real golden set exists. |
| **EBITDA includes an impairment add-back** (v2 section 5 formula; inconsistent with section 2.2) | Impairment is already inside operating profit. Adding it back changes the metric from ordinary EBITDA to “EBITDA before impairment”; the name hides a material definition choice. | `EBITDA_STD` v2.0.0 = `OPERATING_PROFIT + DEPRECIATION + AMORTISATION`. Impairment stays in. Any add-back is a separately named, separately versioned metric. No silent fallback formulas. |
| **Comparability is a set of qualitative flags** (section 8.3) and conversion is “on request” (sections 2.5, 8.2) | Basis, lease model, period, revenue definition, and evidence strength affect different metrics differently. Ranking absolute values in different currencies without FX is invalid, not merely a caveat. | Make metadata explicit on the event; emit **blockers** and **cautions** per metric. Without FX, a currency comparison is blocked. Default views are native-currency; ratios stay within one issuer. |
| **A fact has a primary filing and some corroborating filing IDs** (sections 7 and 9.2) | That does not say how disagreement is represented, how a revision differs from corroboration, or why a duplicate copy cannot count as a second source. | Separate **logical fact → immutable versions → observations per filing**. A version enters a snapshot at `knownFrom`. Duplicate `(event, contentHash)` copies are skipped and cannot corroborate anything. Evidence is computed from active observations. |
| **40 core items, five industry templates, client-defined metrics, peer statistics, segment data, and history near launch** (sections 4, 5, 8.4, 12) | Every extra item and template multiplies mapping, review, and golden-set work. Client-defined metrics add persistence and governance. A solo operator cannot maintain all of it. | P0/P1 use **7 income-statement items, 3 metrics, 2 fiscal years, 2 template families**, plus a hard-coded bank non-answer. Segments, peer statistics, FX, insurers, REITs, and full IFRS 18 logic are deferred. |
| **The phased milestones are mostly coverage and accuracy targets** (section 12) | “98% accurate” and “review rate ≤20%” mean little before the user problem, unit cost, and buyer are tested. There are no go/no-go criteria for demand or willingness to pay. | Add explicit gates for comprehension, real workflow use, curation cost, quality, and paid commitments. Failed gates stop the next phase. |
| **No named first customer or channel** (sections 1, 14–15) | “Paid API for global financial data” is a category, not a first buyer. It does not identify whose workflow is painful enough to change. | Focus the pilot on buy-side fundamental analysts and small research teams who repeatedly compare 5–20 issuers. Test that focus, do not assume it. |
| **Scale assumptions precede measurement** (10,000+ companies; 40,000 filings; human review estimates) | The numbers are guesses, and the biggest cost driver — human review per statement — is acknowledged but not turned into a capacity constraint. | Plan in founder-hours and per-event cost. First target is 10–12 issuers and 20–24 reporting events. Ten thousand issuers is not a first-year goal. |

### 1.3 Boundary of the refactor

This is not a claim that XBRL, OCR, industry-specific templates, FX, or IFRS 18 do not matter. They do. They are poor first steps because they add cost and ambiguity before the core promise has been tested:

> **A client can see why a number is usable, where it came from, and when it is not comparable.**

## 2. Product hypothesis, user, and wedge

### 2.1 The job to be done

An analyst wants a quick, defensible first pass on 5–20 companies: “What is the standardised EBITDA, what explains the gap, and can I rely on these numbers in a note or model?”

Today that work is a mixture of looking up reported figures, rebuilding EBITDA, checking lease and expense presentation, noticing restatements, and remembering that two companies' fiscal years or revenue definitions do not line up. The output may be correct but the reasoning is expensive to reproduce.

**FinAttest's wedge:** a concise, inspectable working paper that returns:

1. a value or a precise non-answer;
2. the evidence grade and source trail;
3. validation gates that passed, were skipped, or blocked the calculation;
4. the comparability differences that sit between two issuers.

It is deliberately not a terminal, a price feed, a forecasting product, or a replacement for an analyst's judgement.

### 2.2 Five hypotheses to test

| # | Hypothesis | What would falsify it |
|---|---|---|
| **H1 · Comprehension** | With no coaching, target users can see why a pair is marked “use with caution” and why one issuer is blocked. | Fewer than 4 of 5 users answer 4 of 5 scripted comprehension questions correctly. |
| **H2 · Workflow pull** | The output is useful enough to enter a real workflow, not just be called “interesting”. | Fewer than 2 of 5 users use an output in a live task (memo, model note, research conversation) within two weeks of follow-up. |
| **H3 · Evidence economics** | One curator can add a reporting event from public filings in 45 minutes or less once the first five are complete. | Median time stays above 90 minutes per event after five events, or unexplained numeric errors exceed one per 20 events. |
| **H4 · Technical integrity** | Every published value is traceable; conflicts are blocked; missing data never turns into zero; point-in-time snapshots do not leak later revisions. | Any published derived value has an untraceable input, an unresolved conflict, or shows a future fact in an earlier snapshot. |
| **H5 · Commercial pull** | At least two design partners will commit to a small paid pilot after seeing a real pack and an explicit price. | Fewer than two paid commitments after the price is presented. A warm “keep me posted” does not count. |

### 2.3 Kill and pivot rules

- **H1 or H4 fails:** fix the working paper before adding issuers. If H4 fails on a real filing, publish nothing derived from that event until it is resolved.
- **H2 or H5 fails after two interview rounds:** do not build the ingestion pipeline or API. Either change the user, change the deliverable, or stop the project.
- **H3 fails:** reduce item/template scope or change the source mix before adding automation. Do not hide a manual-cost problem behind a crawler.
- **All gates pass:** move to the next phase with the evidence attached; do not skip a phase because the architecture is exciting.

## 3. What is implemented in v0.1.0

The prototype in this repository is the P0 deliverable. It is one static application backed by JSON files, with no runtime API, database, login, crawler, or model call. The interface is bilingual (English / Simplified Chinese), and an optional OCR adapter exists only as a default-off CLI boundary outside the evidence pack.

![FinAttest overview](images/overview.png)

Chinese interface: [overview](images/overview-zh-CN.png).

### 3.1 The data pack

The pack is synthetic. It has four issuer groups, seven listing lines, eight supplied filings (seven active after one byte-identical copy is collapsed), four reporting events, and 18 current fact versions across seven income-statement items. The cases are chosen to test failure modes, not to resemble an investment universe.

| Case | What it tests | What the prototype returns |
|---|---|---|
| **Meridian Critical Minerals** — four listing lines, IFRS, USD, mining, FY2026 | Group identity; filing-event grouping; cross-filing corroboration; annual-report PDF plus structured 20-F; ASX copy with the same hash | **$972m EBITDA, grade A.** Primary observation: Form 20-F; annual report corroborates within tolerance. The exchange filing copy is marked duplicate and skipped. Four listing lines still count as one issuer. |
| **Cedar & Finch Foods** — US GAAP, USD, corporate, FY2025 | By-function layout; single-source evidence; revision and point-in-time snapshots | **$957m EBITDA, grade B**, after a customer-rebate correction. At 1 March 2026 the same pack returns **$941m** from v1 and does not expose the later revision. EBITDA moves by $16m when the revision becomes known. |
| **Kanso Marketplace** — J-GAAP, JPY, corporate, FY2026, by nature, net-agent revenue | Evidence conflict; by-nature non-answer for gross margin; March year-end; net revenue | Operating profit is **21,800** in the annual report and **21,600** in the preliminary release (JPY million): **0.92% apart**, above the 0.5% evidence tolerance. The fact is grade C and **EBITDA is blocked**, not averaged or picked. Gross margin is `NOT_APPLICABLE` because expenses are presented by nature. |
| **Aurelia Bank** — IFRS, GBP, bank, FY2025 | Deliberate non-answer; template mismatch | **`NOT_APPLICABLE`**. Corporate EBITDA and margins are not defined for a bank in this release. No facts are forced into the corporate template to manufacture a number. |

The default comparison, Meridian vs Cedar & Finch on standardised EBITDA, has two usable values and **five cautions**: different accounting bases, lease models, expense presentation, fiscal period ends, and evidence strength. Native USD is the same, so the comparison is not blocked; it is still not “like-for-like”.

### 3.2 What a user can do

- Switch among EBITDA, EBITDA margin, and gross margin; a non-answer stays explicit.
- Compare any two issuers; see blocker vs caution flags and the exact metadata behind each one.
- Open any issuer's working paper: formula version, term-by-term inputs, fact versions, evidence grades, validation gate, source excerpts, and filing set.
- Move the snapshot back to 1 March 2026; later filings and revisions disappear, and the original EBITDA is returned.
- Type a draft formula in a sandbox; it uses the same reported facts, parser, and evidence gates, and is never saved.
- Switch the entire interface between English and Simplified Chinese from the header; the choice persists, computed messages localize too, and canonical IDs, formulas, amounts and original filing excerpts do not change.
- See the OCR adapter's status in the boundary section: disabled by default, never called by the browser, and unable to write into the pack.
- Open the dedicated bilingual project story from **About**: why the project exists, what is real now, what is not proven, and the gated P0–P4 path. Proof cards link straight into the working papers.

### 3.3 Implementation map

| Piece | Where it lives | Why it matters |
|---|---|---|
| Raw source-of-truth files | `data/*.json` | Readable, diffable, reviewable by a non-engineer. No hidden state. |
| Integrity checks | `src/core/dataset.ts` | Rejects dangling references, duplicate evidence, gap-filled revisions, unknown formula identifiers, and dependency cycles. |
| Evidence and calculation engine | `src/core/engine.ts` | One deterministic pipeline from `asOf` to facts, evidence, checks, metrics, and pair reports. Shared by CLI and browser. |
| Restricted formula language | `src/core/formula.ts` | Identifiers, numbers, `+ - * / ( )`; no `eval`, functions, property access, or scripts. |
| Bilingual overlay | `src/i18n/`, `data/locales/zh-CN.json` | UI copy and engine messages exist in both languages; data-derived text falls back to English when no Chinese overlay entry exists. |
| Project story page | `src/components/ProjectStory.tsx`, `src/i18n/story.ts` | A first-time visitor can understand the problem, current evidence, limits and gated roadmap without reading the full plan first. |
| Static interface | `src/App.tsx`, `src/components/`, `src/styles.css` | Makes the reasoning inspectable; no backend process. |
| OCR boundary | `src/core/ocr.ts`, `data/ocr-config*.json`, `scripts/ocr*.ts` | `http-json` adapter, disabled by default; CLI-only; no publishing path from OCR text into evidence. |
| Verification | `scripts/verify-data.ts`, Vitest files, `scripts/smoke.mjs` | Proves the data invariants, calculation rules, browser interactions, and mobile overflow checks. |

The detailed mechanics are in [the data guide](DATA_GUIDE.md). The run record is in [the validation note](VALIDATION.md).

## 4. Product contract

This section is the contract the next phase should preserve unless a deliberate version change says otherwise.

### 4.1 Every answer has four parts

1. **Value or disposition** — a number, or one of `NOT_APPLICABLE`, `BLOCKED`, `MISSING`.
2. **Evidence** — grade, observations, active filings, tolerance, and excerpt/location.
3. **Calculation** — metric ID and version, expression, input versions, validation gate result.
4. **Context** — reporting event, period, scope, currency, accounting basis, presentation standard, template, lease model, expense and revenue presentation, and `asOf`.

If one of these is absent, the answer is incomplete.

### 4.2 Statuses are not interchangeable

| Status | Meaning | UI language | May feed a derived value? |
|---|---|---|---|
| `OK` | Inputs exist, evidences are usable, applicable gates passed. | Value shown with grade | Yes |
| `NOT_APPLICABLE` | The metric is not meaningful or not defined for this template or expense presentation. | Not applicable | No |
| `BLOCKED` | Inputs exist but conflict, units are incompatible, or a validation gate failed. | Review required | No |
| `MISSING` | A required reported fact is not available in this reporting event/snapshot. | Not available | No |

`MISSING` is not zero. `BLOCKED` is not “low confidence”. Neither is a comparable value.

### 4.3 Evidence grades

The v0.1 rules are deliberately simple and inspectable:

- Observations are taken from **active filings** for the same reporting event. A byte-identical duplicate `(event, contentHash)` is not active and cannot be counted as independent evidence.
- Two or more active observations that agree within tolerance produce grade **A — Corroborated**.
- One active observation produces grade **B — Single source**.
- Two or more active observations outside tolerance produce grade **C — Conflict**; the fact cannot feed any derived metric until resolved.
- A derived value takes the **weakest evidence grade of its reported inputs**. It cannot be more certain than its weakest input. Formula evaluation itself does not add a probabilistic score.
- The prototype's evidence tolerance is **0.5% of the largest observation** for the fact. The gross-profit identity check uses 0.1% of the largest input. Both are fixture-level policies that P1 must calibrate per item; they are not claims about acceptable error for a commercial service.

There is no numeric “0.97 confidence” in v0.1. Such a number should appear only after a labelled, representative test set and a calibration report. Until then, a precise-looking score is a liability.

### 4.4 Facts, versions, and observations

The unit of published truth is a **fact version**:

```text
reporting event (group + period + scope + accounting basis + presentation context)
  └─ logical fact (event + standard item)
       ├─ version 1: knownFrom, primary filing, observations, change note
       ├─ version 2: replaces v1 for snapshots at or after knownFrom
       └─ derivation: metric ID + version + input versions + evidence grade
```

Rules:

- An observation belongs to a filing in the same event. Facts never hang off a ticker.
- `knownFrom` is when the version becomes knowable. A point-in-time view selects at most the highest version with `knownFrom <= asOf` and hides later versions completely.
- A revision is a new version of the same logical fact, not a corroborating second observation. It requires a change note and a changed primary amount. In v0.1, the primary filing must be public for the version to enter a snapshot; a preliminary-only view can be added later if a real workflow needs it.
- Observations from the same filing cannot corroborate each other; one filing is one source.
- A restatement never overwrites the earlier version. Derived values are recalculated from the selected input versions; their metric version stays explicit.
- In v0.1 one issuer has one reporting event and all amounts are in millions of the event's presentation currency. Both are scoped simplifications, not a general model limit.

### 4.5 Units, signs, periods, currencies

- All fixture amounts are stored per observation as amounts in millions with a currency. The engine converts them to whole currency units before arithmetic and reports normalised amounts in millions in the UI.
- Expense and contra-revenue facts are stored as **positive magnitudes**. Formulas state the accounting direction. Negative display in a source excerpt is retained verbatim and never used as the internal sign.
- P0 supports annual **flows** only. Balance-sheet snapshots, TTM and calendarisation are out of scope.
- Currency stays the issuer's **presentation currency**. A listing's trading currency never changes a reported fact. No FX translation is implemented.
- An absolute-value comparison across different presentation currencies is a **blocker**; a percent metric can still be compared with cautions because the ratio is formed inside each issuer.

### 4.6 Formula definitions

`EBITDA_STD` v2.0.0:

```text
OPERATING_PROFIT + DEPRECIATION + AMORTISATION
```

- Impairment stays in operating profit. It is **not** added back.
- Share-based payments and one-off items are not added back.
- No automatic fallback such as “if operating profit is missing, use profit before tax plus finance costs”. A fallback is a different definition and must have its own ID and version.
- If a future product needs “EBITDA before impairment”, it is a separate named metric with its own version and tests.
- The definition applies only to templates in its `applicableTemplates`. In v0.1: `CORPORATE` and `MINING`; `BANK` receives `NOT_APPLICABLE`.
- Gross margin requires expenses presented by function. A by-nature issuer receives `NOT_APPLICABLE`; cost of sales is not inferred.
- The current lattice is: current-price flows, reported items, and three derived metrics (`EBITDA_STD`, `EBITDA_MARGIN`, `GROSS_MARGIN`). The formula sandbox is a local draft, not a stored client metric.

### 4.7 Validation gates

- P0 has one accounting identity: `REVENUE - COST_OF_SALES - GROSS_PROFIT` must be within tolerance.
- If a gate **fails** or is **blocked by a conflict**, every derived metric for that event is `BLOCKED` in v0.1. This is intentionally conservative for a small data pack.
- If inputs are missing (for example a by-nature issuer has no cost-of-sales line), the gate is `NOT_RUN`, not failed, and the formula engine decides whether a metric is applicable or missing.
- Additional gates — cash-flow/notes ties, parent totals, other identities — are added only with a corresponding mapping and test case.

### 4.8 Comparability rules in v0.1

| Code | Severity | Trigger in v0.1 | What it says |
|---|---|---|---|
| `VALUE_UNAVAILABLE` | Blocker | Either side is not `OK` | The pair cannot be compared on this metric yet. The exact disposition is included. |
| `TEMPLATE_MISMATCH` | Blocker | A bank is paired with a non-bank | Corporate-style EBITDA is not meaningful for a bank. |
| `CURRENCY_NOT_CONVERTED` | Blocker | Both values are `OK`, metric output is currency, presentation currencies differ | Values exist, but no FX conversion is applied. |
| `ACCOUNTING_BASIS_DIFFERS` | Caution | IFRS / US GAAP / J-GAAP differ | Operating-profit and lease accounting can differ; no adjustment is applied. |
| `PRESENTATION_STANDARD_DIFFERS` | Caution | Same accounting basis, different presentation standard | The operating-profit subtotal can sit at a different point (relevant to IAS 1 vs IFRS 18 later). |
| `LEASE_MODEL_DIFFERS` | Caution | IFRS 16 / ASC 842 / Other differ | Lease accounting can affect operating profit and EBITDA; no adjustment is applied. |
| `EXPENSE_VIEW_DIFFERS` | Caution | By function vs by nature | D&A can appear in different lines or only in the notes. |
| `PERIOD_MISALIGNED` | Caution | Period end dates differ | No calendarisation or TTM alignment is applied. |
| `REVENUE_BASIS_DIFFERS` | Caution | Gross/principal vs net/agent | Revenue levels and margin bases differ. |
| `SINGLE_SOURCE_EVIDENCE` | Caution | Either usable value inherits grade B | At least one input is supported by one active filing, not independent corroboration. |

Blockers are not averaged with cautions. If there are no flags, the verdict is `ALIGNED` and still says this is not a guarantee. These rules describe recorded context; they do not adjust either value and do not claim to quantify a comparable “true” EBITDA.

### 4.9 OCR is opt-in text input, never evidence by itself

- **Default off.** `data/ocr-config.json` ships with `enabled: false`, an empty endpoint, and no credential. Disabled calls return `DISABLED / OCR_DISABLED` before reading a file or touching the network. Tests assert zero `fetch` calls.
- **Explicitly configurable.** `enabled`, provider, endpoint, bearer-key environment variable name, timeout, bounded retries, language hint and `minConfidence` are configurable in JSON and overridable through `FINATTEST_OCR_*` environment variables. Secrets come only from the environment.
- **Bridge contract.** The optional CLI posts document bytes as base64 to an `http-json` endpoint and expects `{ text, confidence, blocks?, requestId? }`. HTTPS is required except for localhost testing. Invalid responses and failures are structured errors.
- **Review, not publication.** Text below `minConfidence` is `NEEDS_REVIEW / LOW_CONFIDENCE`. `runOcr` never creates facts, observations, evidence, or derived metrics. OCR-derived evidence in a future pipeline must carry engine/version/raw response/source location and still pass mapping, validation and evidence gates.
- **Not a backend or a browser feature.** The static application only shows the configured status. OCR remains a local CLI integration until a future phase justifies a server-side pipeline with a real review workflow and vendor choice.

The full contract and runnable example are in [OCR.md](OCR.md).

## 5. Architecture: what to keep, and when to add a backend

### 5.1 As built

```text
data/*.json
   │
   ▼
validateDataset ──► errors stop the build
   │
   ▼
compileView(asOf)
   ├─ group listings under issuer; collapse duplicate filings
   ├─ select fact versions known at asOf
   ├─ compute evidence from active observations
   ├─ run validation gates
   ├─ evaluate versioned formula graph
   └─ expose company views
   │
   ├─► comparePair(...)     ──► comparability flags
   └─► evaluateDraftFormula ──► local formula sandbox
   │
   ▼
React static bundle (no runtime server)
```

Why this shape now:

- **Reproducible:** same files, same version, same outputs. The JSON is readable in a pull request.
- **Cheap to change:** a new item, formula, or source is a reviewable file diff, not a migration.
- **No hidden operational work:** no database backup, auth, hosting bill, queue, or on-call rotation while the product is still unproven.
- **Easy to falsify:** if the evidence rules are wrong, tests and fixtures can expose that before a crawler scales the error.

### 5.2 What replaces Kafka and the database in each phase

| Need | P0/P1 answer | Add only when |
|---|---|---|
| Durable storage | Git-versioned JSON files, source snapshots referenced by URL/hash in P1 | File size or concurrent editing makes review painful; then one small database |
| Review | Human-authored packs plus `npm run verify` and a visible issue log | More than one reviewer or more than a few events per day |
| Change history | Git history + immutable fact versions | Programmatic API needs a queryable as-of index |
| Ingestion scheduling | A documented local script run manually | One-market source access is proven and at least two pilots need recurring refresh |
| Event transport | None | Multiple independent consumers need replay at throughput that a single job cannot handle; Kafka is not a default |

### 5.3 When a server is justified

A small hosted backend is the P3 decision, not a P1 assumption. It becomes justified when:

1. P1's comprehension, workflow, and paid-commitment gates pass;
2. two or more design partners need recurring access that cannot be served by a generated static pack or file;
3. the operator has measured refresh time and can keep the review queue under control.

The first server should be boring: one small read-only API over the same normalised snapshot contract, object storage for source files, one managed database for query/index/metadata, and a scheduled build job. Keep the calculation engine shared with the static builder. Do not split into services or introduce an event bus until concurrency and replay requirements are measured.

## 6. Delivery plan for a solo builder

### 6.1 Working assumptions

- One founder, **20–25 focused hours per week**, in 12-week blocks; no full-time team.
- Cash budget through P2: **≤US$150/month** excluding founder time, legal advice, and any paid data. P3 adds hosting and billing fees, still below roughly **US$300/month** before a gate.
- One market and one core metric first. Extra issuer coverage is not a substitute for a passing gate.
- P0 is complete. The durations below are estimates and should be replaced by measured weekly burndown.

### 6.2 From prototype to paid pilot

| Phase | When / effort | Deliverable | Exit gate |
|---|---|---|---|
| **P0 — Trust slice** | **Delivered**; 1–2 founder-weeks | This repository: static working paper, evidence grades, comparability report, revision view, formula sandbox, tests, plan | Repo checks pass; a target user can explain the default Meridian vs Cedar flags and the Kanso blocker without coaching. **Next action:** run three walkthroughs and record where the explanation fails. |
| **P1 — Evidence pilot** | Weeks 1–4; **~80–100 h** | A real, small public-filing pack: **10–12 issuers × 2 fiscal years ≈ 20–24 events**, 7 core items, source URLs + file hashes, excerpts, a curation log, and a written issue list. Recruit 5–8 target analysts; run 3 scripted task sessions and 2 two-week follow-ups. | **H1:** ≥4/5 users answer ≥4/5 comprehension questions correctly. **H2:** ≥2/5 use an output in a live task. **H3:** median curation ≤45 min/event after the first five; no unexplained numeric errors. **H5:** ≥2 explicit paid pilot commitments at a stated price once the real pack is shown. |
| **P2 — One-market evidence pipeline** | Weeks 5–12; **~140–180 h** | Choose one source market from P1 feedback. Default recommendation: **US SEC EDGAR** for US-listed, non-bank issuers because structured XBRL and public filing APIs reduce source ambiguity. Scope: **50–100 issuers, 2 fiscal years, the same 7 items**. Automate download, hashing, XBRL extraction for the core fields, normalisation, versioning, evidence checks, and snapshot rebuild; PDF fallback remains manual. Build a double-reviewed **20-event golden set**. | All published facts trace to an active filing; extraction passes the golden sample with **no known unexplained numeric errors**, acceptance precision ≥99% on the double-reviewed subset, and recall reported honestly (not hidden); median refresh ≤20 min per issuer; ≥2 paying design partners still active after two cycles. |
| **P3 — Hosted commercial beta** | Weeks 13–24; **~180–240 h** | Only if P2 passes: **100–300 US issuers**, 2 fiscal years, read-only API plus weekly file drops, one small managed database, object storage for source snapshots, auth/billing (for example Stripe), runbook and incident log. Keep the working-paper UI. | ≥3 paying customers renew for at least two cycles; support ≤4 h/week; infra + tools ≤US$300/month; no unreviewed publication path; measured response/refresh times written down. If pricing is not covering costs and support, do not expand coverage. |
| **P4 — Earn the right to expand** | After month 6; re-plan quarterly | Only after P3: IFRS/ESEF and IFRS 18 transition handling; bank/insurer templates with an accountant reviewer; more history, notes, and segments. | Each new segment requires its own golden set, accuracy and economics gate. **10,000+ companies is a financing/team decision, not a near-term delivery target.** |

P0 did not start with a global crawler, and P1 should not start with one either. The first paid deliverable may be a curated weekly working-paper pack; an API is how it scales after someone is already paying for the answer.

### 6.3 A workable week

- **Monday:** choose one evidence question and one acceptance criterion; no implementation before the criterion is written.
- **Tuesday–Thursday:** curate or code only against that criterion; add a failing fixture if a new rule is introduced.
- **Friday:** run `npm run check`, manually inspect one real case, write the issue log, and demo the result. If a gate moved backward, fix it before adding scope.
- Keep the formula change log and data-pack changes separate so a definition change is not hidden inside a data refresh.

### 6.4 P1 interview script (short)

1. Show the real pack for three issuers. Ask: “What does this answer, and what would you still need to check yourself?”
2. Ask the user to decide which of two issuers to compare and why; see whether they notice a blocker or caution without being prompted.
3. Ask them to find one value's original line and explain the evidence grade.
4. Ask: “Where in the last month would this have changed what you did?”
5. Show a fixed price for a small coverage set. Ask for a paid commitment or a specific reason for no. Record the objection; do not negotiate the product in the room.

## 7. Quality, evidence, and legal guardrails

### 7.1 Quality process for real data

- Store source URL, retrieval timestamp, file hash, issuer, period, scope, basis, page/section, original label, and excerpt for every observation.
- Never overwrite a published fact. Corrections create a new version with a change note and a new `knownFrom`.
- Build the real golden set in P1 from independently re-keyed samples. P2 expands it; commercial beta requires an independent reviewer for the core set, not only self-review.
- Measure per item and per template: numeric mismatch rate, missing value rate, conflict rate, review time, source failure rate. Report by segment; do not average away the hard cases.
- A missed extraction (false negative) is not hidden by publishing only high-confidence matches. Report coverage and recall alongside precision.
- Truth is adjudicated from the filing, not from another vendor feed. If a source is ambiguous, mark `BLOCKED` with a note; do not train the rule on the vendor's answer.

### 7.2 Legal and commercial guardrails

- This repository contains synthetic fixtures only. Company names, filings, excerpts, hashes, and values are invented to exercise the method.
- No vendor data is assumed. Do not ingest or redistribute a vendor feed without a written licence that permits the intended use.
- For real packs, prefer regulator/issuer primary sources. Store links and hashes; do not commit or redistribute raw PDFs or long excerpts unless the terms and advice allow it. Legal review comes before selling access, not after.
- Do not claim assurance, audit status, investment advice, or a calibrated accuracy probability. The evidence grade is a rule-based provenance state.
- Template assignment is a curated research label, not a licensed industry classification. GICS-style classifications are not used in P0/P1.

### 7.3 Risk register

| Risk | Early signal | Response |
|---|---|---|
| The problem is not painful enough | Users understand the demo but do not use it in a real task | Stop after P1; do not reward interest with more features |
| Comparability flags become noise | Users dismiss cautions or ask for fewer of them | Measure comprehension; keep only flags that change a decision or prevent a wrong one |
| Manual curation is uneconomic | Median time per event stays above 90 min | Narrow items/templates, improve the source mix, or stop before automation |
| Quiet numeric error | A rule passes while a source line disagrees | Fail closed; add a fixture; rerun golden set; correct with a version |
| Source access or licensing blocks reuse | Terms unclear for a market | Prefer primary filings, link-only packs, or choose another single market |
| Restatement/point-in-time mistake | A later value appears in an earlier snapshot | Snapshot tests; hide later versions; never read “latest” inside an as-of query |
| Solo capacity overload | Weekly gate not met two weeks running | Cut scope, pause interviews, or delay the next phase; do not add infrastructure |
| Definition disagreement | Analyst and founder disagree on EBITDA add-backs | Write the definition, version it, put it in the output; use an external accounting reviewer before P2 |
| Overconfidence in a prototype | Demo language drifts into “accurate” or “audited” | Keep the synthetic notice, evidence grades, limits section, and legal review visible |

### 7.4 Metrics that matter

- User: comprehension pass rate, real-task usage, paid commitments, time to answer.
- Data: numeric error escapes per published fact, conflict rate, missing rate, coverage/recall, median review time per event, refresh time per issuer.
- Operations: support hours per week, experiments per phase, cash cost per month.
- Do **not** optimise company count, item count, follower count, or infrastructure sophistication before the gates above.

## 8. Decisions made in this revision

These are the defaults for the next cycle, not permanent answers. Each is revisitable only with evidence.

1. **No vendor redistribution assumption.** Build from primary filings; legal review before real distribution.
2. **Initial user:** buy-side fundamental analysts and small independent research teams comparing 5–20 issuers. Validate with P1 interviews.
3. **Initial scope:** 7 income-statement items, 3 metrics, 2 fiscal years, corporate and mining templates, one bank non-answer. No segments, peers, FX, insurers, or full IFRS 18 logic.
4. **First market recommendation:** US SEC EDGAR for P2, because it gives a public, structured path for a solo builder. Revisit after P1 if users predominantly need IFRS/ESEF issuers.
5. **Accounting basis is never merged.** Parallel bases may later be separate events; the default for A+H issuers is deferred until a real case is in the pack.
6. **Template assignment is curated, not licensed from GICS.** It is a comparability aid, not an industry classification product.
7. **Definition ownership:** the founder is the editor in P1; an external accounting reviewer signs off the definition and golden sample before P2. Every change gets a metric version and a test.
8. **Name and licence:** FinAttest is the working name. No open-source licence has been chosen yet; choose one before outside contributions or commercial distribution.

## 9. Sources

- Original working document: Global Standardised Financial Data Service Plan v2 (3 December 2026), superseded by this plan.
- IFRS Foundation, *IFRS 18 Presentation and Disclosure in Financial Statements*: https://www.ifrs.org/issued-standards/list-of-standards/ifrs-18-presentation-and-disclosure-in-financial-statements/
- Wide GAAP, *Is EBITDA an MPM under IFRS 18?*: https://www.widegaap.com/post/ifrs-18-is-ebitda-a-management-defined-performance-measure
- ACCWire, *Management-Defined Performance Measures in IFRS 18*: https://www.accwire.com/management-defined-performance-measures-ifrs-18/
- BHP 2026 Annual Report — listing structure example, not used as data in this repo: https://www.bhp.com/-/media/documents/investors/annual-reports/2026/260818_bhpannualreport2026
- ASX release, BHP 2026 US Annual Report (Form 20-F): https://announcements.asx.com.au/asxpdf/20260819/pdf/072x52ksp3p1hv.pdf

The standards references motivated the presentation-standard tag and MPM caution. No claim in this repository depends on a real company's 2026 figures; all values and filings in the pack are synthetic.
