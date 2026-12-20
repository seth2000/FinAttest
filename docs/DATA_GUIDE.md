# FinAttest data guide

This guide explains the rules behind the validation pack in [`data/`](../data) and what to change when adding a case. It describes the v0.1 prototype only. The reasoning and roadmap are in [PLAN.md](PLAN.md). The user interface and computed messages are bilingual (English / Simplified Chinese); the Chinese overlay rules are in section 11.

The pack is **synthetic**. Every value, excerpt, hash input, and filing in it is invented to exercise the method.

## 1. Source-of-truth files

Everything the application shows comes from these JSON files:

| File | Contains | Main checks |
|---|---|---|
| [`manifest.json`](../data/manifest.json) | Pack name/version, synthetic notice, snapshot presets, evidence tolerance | Unique preset IDs; valid dates; non-negative tolerance |
| [`taxonomy.json`](../data/taxonomy.json) | Standard income-statement items: label, definition, sign convention, display order | Unique IDs; non-empty label and definition |
| [`companies.json`](../data/companies.json) | Issuer groups, headquarters, short name, listings | Unique group IDs; one primary listing; no repeated exchange/ticker pair |
| [`events.json`](../data/events.json) | Reporting events: company, period, scope, template, accounting basis, presentation standard, currency, expense/revenue/lease presentation | Company exists; exactly one event per company in v0.1; period ends after it starts; ISO-like currency |
| [`filings.json`](../data/filings.json) | Supplied documents: event, kind, title, publication timestamp, tier, language, SHA-256 content hash, page count | Event exists; lowercase 64-character hash; positive page count; unique ID |
| [`facts.json`](../data/facts.json) | Logical facts, versions, `knownFrom`, primary filing, observations | All rules in section 4 |
| [`formulas.json`](../data/formulas.json) | Versioned derived metric definitions | Semver; parseable expression; known identifiers; no cycles; applicable templates |
| [`validation-rules.json`](../data/validation-rules.json) | Versioned accounting identities evaluated before derivation | Parseable expression; only reported items; non-negative tolerance |
| [`locales/zh-CN.json`](../data/locales/zh-CN.json) | Chinese presentation overlay for manifest, presets, issuers, event context, taxonomy, filings, formulas, rules and revision notes | Keys are matched by stable ID; missing Chinese text falls back to canonical English |
| [`ocr-config.json`](../data/ocr-config.json) | Default OCR adapter config — **disabled** | See [OCR.md](OCR.md); default-off is asserted by tests |
| [`ocr-config.example.json`](../data/ocr-config.example.json) | Runnable enabled example for the local mock OCR bridge | Same schema as the default config; never used implicitly by the workbench |

Run `npm run verify` after editing. It prints any integrity errors and exits with status 1 instead of letting the UI compile a broken pack.

## 2. Mental model

```text
Company (issuer group)
 └─ Listing line(s)                 ticker, exchange, trading currency
     └─ Reporting event             group + period + scope + basis + presentation context
         ├─ Filing(s)               unique bytes by content hash
         └─ Logical fact            reporting event + standard item
             ├─ Fact version 1      knownFrom, primary filing, observations
             ├─ Fact version 2      replaces v1 from its knownFrom onward
             └─ Observations        one reported reading per filing
```

Three things are deliberately separate:

1. **Company and listing.** A ticker never owns a fact. Meridian has four listings but one group and one FY2026 event.
2. **A fact version and an observation.** A version is a statement of what we know for a period. An observation is one document's reading. Two agreeing observations make a version grade A; a later revision is a new version, not a third observation.
3. **Reported fact and derived metric.** A derived metric never becomes a reported fact. It is recalculated from the selected reported inputs and carries the formula version.

## 3. Reporting events, filings, and duplicate bytes

### 3.1 Event

Each event carries the context required to interpret its facts:

```json
{
  "id": "EVT_MRDN_FY2026",
  "companyId": "GRP_MRDN",
  "period": {
    "label": "FY2026",
    "start": "2025-07-01",
    "end": "2026-06-30",
    "kind": "FY"
  },
  "scope": "CONSOLIDATED",
  "template": "MINING",
  "accountingBasis": "IFRS",
  "presentationStandard": "IAS1",
  "presentationCurrency": "USD",
  "expenseView": "BY_NATURE",
  "revenueBasis": "GROSS_PRINCIPAL",
  "leaseModel": "IFRS16",
  "contextNote": "USD presentation currency; operating expenses presented by nature; IFRS 16 leases."
}
```

Current enumerations:

- `template`: `CORPORATE | MINING | BANK`
- `accountingBasis`: `IFRS | USGAAP | JGAAP`
- `presentationStandard`: `IAS1 | IFRS18 | US_GAAP | J_GAAP`
- `expenseView`: `BY_FUNCTION | BY_NATURE`
- `revenueBasis`: `GROSS_PRINCIPAL | NET_AGENT`
- `leaseModel`: `IFRS16 | ASC842 | OTHER`
- `scope`: `CONSOLIDATED`

The standard is a label in the pack. No logic in v0.1 interprets IFRS 18; the optional value exists so a future case can carry it.

### 3.2 Filing

A filing has an event ID, a SHA-256 hash, publication timestamp, and source tier. The content hash is over the source-file bytes in a real system; the prototype hashes are illustrative synthetic values.

Duplicate detection is deterministic:

1. Group filings by `(eventId, contentHash)`.
2. Sort each group by `publishedAt`, then ID.
3. The earliest filing is **active**.
4. Every other member is **DUPLICATE** with `duplicateOf` pointing at the first.

An active filing can corroborate. A duplicate cannot. A duplicate can be shown in the filing rail as “skipped”, but it can never be cited by a fact observation — `validateDataset` rejects that.

The same bytes in different reporting events are not collapsed; the event is part of the key. Different accounting bases should be different events, never two observations of the same fact.

### 3.3 `asOf` snapshots

- A filing is visible in a snapshot when `publishedAt <= asOf`.
- A fact version is visible when `knownFrom <= asOf` and its primary filing is an active filing visible at that date.
- For each logical fact, the engine selects the highest visible version and hides every other version from the snapshot payload. The earlier snapshot does not contain the later revision in its HTML or engine state.
- A version can only cite filings published no later than its `knownFrom`. This prevents an anachronistic observation.
- A revision requires a new `knownFrom`, a non-empty `changeNote`, and a different primary amount from the previous version. Versions must number 1..n with no gaps.
- Reporting-event calendar metadata and the curated context (period, template, basis) remain visible at every snapshot; they are research setup, not filing evidence. No fact or filing from after `asOf` is included.

The current `knownFrom` is conservative: a fact version becomes visible when its primary filing is public. It does not try to model a market reaction to a preliminary release that lacks the primary evidence. P1 can add that rule if a real user needs it.

## 4. Fact versions and observations

### 4.1 Shape

```json
{
  "logicalId": "EVT_CFF_FY2025:OPERATING_PROFIT",
  "item": "OPERATING_PROFIT",
  "version": 2,
  "knownFrom": "2026-05-12T13:00:00Z",
  "primaryFilingId": "FIL_CFF_REVISION_2026",
  "changeNote": "Operating profit increased by $16.0m following the customer rebate correction.",
  "observations": [
    {
      "filingId": "FIL_CFF_REVISION_2026",
      "amount": 744,
      "unit": "MILLIONS",
      "currency": "USD",
      "label": "Operating profit",
      "excerpt": "Operating profit 744.0",
      "page": 53,
      "section": "Consolidated statements of operations — revised",
      "method": "XBRL"
    }
  ]
}
```

`logicalId` must be `<eventId>:<item>`. `item` must match the suffix and exist in `taxonomy.json`.

`amount` is always a **positive magnitude in millions** of the observation currency. A source may display `(1,915.0)` for a cost; `excerpt` preserves that sign. The internal amount is `1915`, and the formula states whether to add or subtract it. `unit` is fixed to `MILLIONS` in v0.1; the engine multiplies by 1,000,000 before arithmetic.

`primaryFilingId` must be one of the version's observation filing IDs. The primary is preferred for display and defines the displayed normalised amount. In this pack:

- Meridian facts use `FIL_MRDN_20F` (structured XBRL) as primary; the annual report corroborates.
- Kanso uses the annual report as primary; the preliminary release is its second observation.
- Cedar & Finch v2 uses the revision filing as primary; v1 remains on the original 10-K.

### 4.2 Evidence calculation

Given the selected version's active observations at `asOf`:

1. Compute normalised values: `amount × 1,000,000`.
2. Let `maxAbs` be the largest absolute observation and `tolerance = maxAbs × 0.5%`.
3. An observation agrees when its absolute difference from the primary is within tolerance.
4. One active filing → `SINGLE_SOURCE`, grade **B**.
5. Two or more active filings and all agree → `CORROBORATED`, grade **A**.
6. Two or more active filings and any disagreement → `CONFLICT`, grade **C**.

The tolerance is configured once in `manifest.evidenceTolerancePct` for v0.1; it is not yet calibrated per item. The UI shows the spread percentage and the tolerance with a conflict.

### 4.3 What happens to a conflict

A conflicted fact stays visible with its evidence grade **C** and both observations. It is never replaced by the primary value for calculation:

- `runChecks` marks a rule using it as blocked.
- The formula engine refuses to evaluate any identifier that resolves to it and returns `BLOCKED` with reason `INPUT_CONFLICT`.
- A parent metric reports grade `null` and no numeric value. Its `leaves` still include the conflicted fact so the user can inspect the reason.

This is the Kanso case: 21,800 vs 21,600 JPY million, 0.9174% spread, tolerance 0.5%.

## 5. Validation rules

Rules live in [`validation-rules.json`](../data/validation-rules.json). Each rule is an expression over reported taxonomy items plus a percentage tolerance.

Current example:

```json
{
  "id": "CHK_GROSS_PROFIT",
  "name": "Gross profit identity",
  "description": "Revenue less cost of sales equals reported gross profit, within a 0.1% rounding tolerance.",
  "expression": "REVENUE - COST_OF_SALES - GROSS_PROFIT",
  "tolerancePct": 0.1,
  "applicableTemplates": ["CORPORATE", "MINING"]
}
```

The engine evaluates the expression using normalised reported facts. The difference is compared with `max(abs(inputs)) × tolerancePct`. Possible results:

- `PASSED`: within tolerance.
- `FAILED`: outside tolerance; all derived metrics for the event become `BLOCKED` with `VALIDATION_FAILED`.
- `NOT_RUN`: a required input is absent in this snapshot/event; no failure is invented.
- `NOT_APPLICABLE`: the event template is not in the rule's list.
- `BLOCKED`: a rule input is itself conflicted.

The gross-profit check is intentionally stronger than the product needs at scale. In v0.1, a failed/blocked gate stops every metric for that event. Later phases can narrow gating to the actual dependency graph once there is real data.

## 6. Formula definitions

### 6.1 Shape

```json
{
  "id": "EBITDA_STD",
  "version": "2.0.0",
  "name": "Standardised EBITDA",
  "shortName": "EBITDA",
  "description": "Operating profit plus depreciation and amortisation. No add-back for impairment, share-based payments or other one-offs.",
  "expression": "OPERATING_PROFIT + DEPRECIATION + AMORTISATION",
  "unit": "currency",
  "applicableTemplates": ["CORPORATE", "MINING"],
  "tags": ["core", "income statement"],
  "order": 1
}
```

Other fields:

- `unit`: `currency | percent`. A currency formula must resolve to a currency amount; a percent formula returns a scalar that the UI formats as a percentage.
- `applicableExpenseViews`: optional; gross margin uses `["BY_FUNCTION"]`.
- `order`: display order in the metric tabs.

### 6.2 Language

The parser accepts only:

- numbers (for example `100`, `0.5`);
- identifiers: taxonomy items or saved metric IDs (`[A-Za-z_][A-Za-z0-9_]*`);
- unary `+` and `-`;
- binary `+`, `-`, `*`, `/`;
- parentheses.

It does not accept function calls, property access, strings, assignment, or any host expression. Unknown identifiers are a data-integrity error for saved formulas and a visible error in the sandbox. Cycles are rejected by `validateDataset`; at runtime a cycle guard also returns `FORMULA_CYCLE`. Division by zero is blocked.

Unit rules inside an expression:

- Adding or subtracting two currency amounts requires the same currency; a scalar can be combined with a currency amount.
- Multiplying two currency amounts is blocked (`INCOMPATIBLE_UNITS`).
- Dividing currency by the same currency gives a scalar; currency divided by a scalar stays currency; scalar divided by currency is blocked.
- A number has no currency; `* 100` after a ratio produces a scalar that the metric's `unit: percent` presents as a percentage.
- The metric's declared output `unit` must match the result: `currency` requires a currency result, and `percent` requires a dimensionless result. Otherwise the metric is `BLOCKED` with `UNIT_MISMATCH`.
- A formula that references no reported fact (for example a constant `1 + 2`) is `BLOCKED` with `NO_REPORTED_INPUT`; there is no evidence grade without evidence.

### 6.3 Evaluation and evidence propagation

Each formula evaluation returns a `MetricResult` with:

- metric ID, version, expression, description, and unit;
- `status` (`OK | NOT_APPLICABLE | BLOCKED | MISSING`), numeric value when `OK`, currency for currency output;
- evidence grade and evidence status (`CORROBORATED | SINGLE_SOURCE | UNAVAILABLE`);
- reasons and a human-readable message;
- unique reported leaf facts and referenced derived metric IDs.

`EBITDA_MARGIN` is `EBITDA_STD / REVENUE * 100`. Its value is derived from the already gated EBITDA and revenue. A unique leaf map carries every underlying reported fact. Grade is the minimum grade of the leaves: if any leaf is B, the result is B; if any leaf is C, it would be `BLOCKED` and have no grade.

No formula has an automatic fallback. If operating profit is missing, EBITDA is `MISSING`; it does not switch to profit before tax plus finance costs. A fallback is a different definition and needs its own ID, version, and evidence.

### 6.4 Changing a formula

1. Change the definition in `data/formulas.json`, not in a React component.
2. Bump `version` when the output could change (semantic versioning: `2.1.0` for a compatible new definition, `3.0.0` for a meaning change).
3. Update/add tests that assert the new result and evidence propagation.
4. Run `npm run check`.
5. Never overwrite history in a real release: old snapshots must keep the old formula version. In this prototype the formula file is the current snapshot; the P1 persistence layer should store the formula definition alongside the result.

The formula sandbox is a **draft only**: it is evaluated in memory against the current snapshot, uses the same parser/evidence gates, cannot modify `formulas.json`, and is never included in a saved pack.

## 7. Comparability rules

`comparePair(data, view, leftCompanyId, rightCompanyId, metricId)` returns:

- `verdict`: `ALIGNED | CAUTION | BLOCKED`;
- summary text;
- the two `MetricResult`s;
- a list of `PairFlag`s with severity, code, label, and a human-readable detail.

Evaluation order:

1. If either side is not `OK`, add a `VALUE_UNAVAILABLE` blocker with each side's disposition.
2. A bank vs non-bank pair adds `TEMPLATE_MISMATCH` (blocker).
3. If both are `OK`, the metric output is currency, and currencies differ, add `CURRENCY_NOT_CONVERTED` (blocker).
4. If both are `OK`, add context cautions from differences in basis, presentation standard (only when basis matches), lease model, expense view, period end, revenue basis, and grade B evidence.
5. Any blocker → `BLOCKED`; else any caution → `CAUTION`; else `ALIGNED`.

For `EBITDA_MARGIN` there is no `CURRENCY_NOT_CONVERTED` flag: the ratio is formed inside each issuer. The underlying currency context is still shown in the working paper and can be flagged by evidence or basis differences.

To add a comparability dimension, update `ReportingEvent`, the data pack, `comparePair`, the type `PairFlag` usage, and at least one unit test. Do not put such logic in a React component.

## 8. Adding a case to the pack

### Add an issuer or event

1. Add a company to `companies.json` with at least one primary listing.
2. Add exactly one event to `events.json` with the full context and period.
3. Add filings to `filings.json` with unique IDs, an event ID, publication timestamps, and plausible 64-character hashes. Use the same hash only when two filing records are byte-identical copies.
4. Add fact versions to `facts.json`. For each version:
   - use a new `logicalId` for a new event/item;
   - cite only active filings (not the later duplicate record);
   - include every active observation or at least the primary; only active observations at or before `knownFrom` count;
   - set `knownFrom` no earlier than the latest cited filing's publication;
   - when adding version 2+, change the primary amount and add a `changeNote`.
5. Add observations with amounts in millions, same currency as the event, correct attribution, and source-like synthetic excerpts.
6. Run `npm run verify`; then `npm run test`; then `npm run build` and inspect the UI if you changed a component.

You do not need to update any calculation code to add facts or issuers.

### Add a reported item

1. Add the item to `taxonomy.json` with ID, label, definition, sign convention, and order.
2. Add observations to facts for each event where it applies.
3. If a formula or rule should use it, edit `formulas.json` or `validation-rules.json` and bump the relevant version.
4. Add or update tests. Do not add an item just to make a number calculate; missing must remain a valid answer.

### Add a derived metric

1. Add a definition to `formulas.json` with a version and application scope.
2. The dependency graph is derived from identifiers in `expression`; a formula may reference another metric ID, in any file order.
3. Tests should cover `OK`, applicability, missing inputs, and at least one evidence-blocked path when relevant.

## 9. Engine entry points

Import from `src/core`:

| Function | Purpose |
|---|---|
| `validateDataset(data)` | Returns an array of data-integrity errors. Empty means valid. |
| `compileView(data, asOf, locale = 'en')` | Returns the full `CompiledView` for a timestamp and locale: companies, facts, evidence, checks, derived metrics, stats. |
| `comparePair(data, view, leftId, rightId, metricId)` | Returns a pair comparability report. |
| `evaluateDraftFormula(data, view, { expression, unit, name? })` | Evaluates a local draft for every company; returns `{ results, error }`. |
| `parseFormula`, `tokenizeFormula`, `collectIdentifiers` | Parser utilities for the restricted language. |
| `formatMetricValue`, `formatMillions`, `formatDateShort` | Presentation helpers. |
| `runOcr(config, request, runtime?)`, `applyOcrEnv(config, env)` | Optional OCR adapter and environment override; see [OCR.md](OCR.md). Never called by the static UI. |

The functions are deterministic and have no I/O. `data` is loaded once from JSON in `src/core/dataset.ts`; tests clone it to create counterexamples.

## 10. Common failures

| Symptom | Likely cause |
|---|---|
| `Fact "…" primary filing is not among its observations` | `primaryFilingId` does not match any `filingId` in that version's observations. |
| `byte-identical duplicate cannot be independent evidence` | An observation cites the later duplicate filing record. Cite the canonical filing only. |
| `versions must become known in strictly increasing time order` | Version 2 has an earlier or equal `knownFrom`; fix dates or make it a new logical fact. |
| `repeats the previous primary amount` | A new version has the same amount; editions that do not change the fact should not create a version. |
| `Unknown identifier` in verify | Formula or rule references an ID not in `taxonomy.json`/`formulas.json`; check spelling and case. |
| `Formula dependency cycle` | A metric references itself directly or through other formulas. |
| `UNIT_MISMATCH` | The formula resolves to currency while the metric declares `percent`, or resolves to a scalar while it declares `currency`. Fix the expression or the declared output unit. |
| `NO_REPORTED_INPUT` | A formula is only constants or derived terms that carry no reported fact; an evidence grade cannot exist without reported inputs. |
| A metric is `MISSING` after adding a fact | `knownFrom` or primary filing `publishedAt` is after the selected `asOf`, or the logical event ID does not match. |
| `NOT_RUN` for gross-profit identity | The event lacks cost-of-sales or gross profit (by-nature cases such as Kanso). This is expected; it is not a calculation bug. |

## 11. Language overlay and UI copy

English is the canonical language of the data pack. Chinese is a presentation overlay keyed by stable IDs; it never changes IDs, amounts, dates, formulas or the source excerpts.

- UI copy and dynamic engine messages live in [`src/i18n/messages.ts`](../src/i18n/messages.ts). Each key exists in both `enMessages` and `zhMessages`; TypeScript and a unit test enforce key parity.
- The longer-form bilingual project story lives in [`src/i18n/story.ts`](../src/i18n/story.ts), with matching structured English and Chinese copy for the `#about` page. Its P0–P4 phases mirror the gates in the plan.
- Data-backed text lives in [`data/locales/zh-CN.json`](../data/locales/zh-CN.json): `manifest`, `presets`, `companies`, `events`, `taxonomy`, `filings`, `formulas`, `rules` and `facts` (change notes). Missing Chinese entries fall back to English rather than breaking the page.
- `compileView(data, asOf, locale)` localizes fact names, check rules and details, evidence summaries, metric definitions/messages and comparability flags inside the engine, so React does not re-implement domain wording.
- Canonical field names such as `OPERATING_PROFIT`, `EBITDA_STD`, event IDs and ticker symbols stay the same in both languages. This keeps formulas and exports stable.
- Only presentation-layer facts localize: event period labels such as `FY2026` become `2026 财年`, and date formatting uses the selected locale. Original filing titles have translated display labels; verbatim excerpts, original line labels and section names remain in the filing's language.
- The selected language is stored in `localStorage` under `finattest.locale`; initial selection follows `navigator.languages`/`navigator.language` when no choice exists.

To add Chinese content for a new issuer, add matching IDs to the overlay. To add a new UI string, add the key to both dictionaries and let `npm run build` catch a missing Chinese entry. External links to the long-form plan/guide/validation docs are English; this guide, [OCR.md](OCR.md), and [OCR.zh-CN.md](OCR.zh-CN.md) are part of the repository documentation.

## 12. OCR boundary

OCR is deliberately outside the static app and outside evidence publication. The default [`data/ocr-config.json`](../data/ocr-config.json) has `enabled: false`; `runOcr` returns `DISABLED` before any network action. The optional CLI and local mock example are documented in [OCR.md](OCR.md). An OCR response is untrusted text with a confidence gate; it has no code path into `data/facts.json`, derived metrics or evidence grades. To integrate OCR in a future pipeline, add a separate, reviewed mapping step that produces normal fact-version observations with provenance and passes the same validation/evidence gates.
