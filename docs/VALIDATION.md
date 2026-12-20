# Validation note

**Run date:** 20 December 2026
**Pack:** FinAttest Validation Pack v0.1.0
**Scope:** synthetic fixtures only

This note records what was actually run for the prototype, what passed, and what the result does not establish. The delivery plan and its real-world gates are in [PLAN.md](PLAN.md).

## 1. Environment

| Component | Version / context |
|---|---|
| OS | Windows, local workstation |
| Node.js | v24.19.0 |
| npm | 11.7.0 |
| Vite | 8.4.4 |
| TypeScript | 7.1.2 |
| Vitest | 5.1.2 |
| Browser smoke | Google Chrome 159.0.8154.108, headless via `playwright-core` 1.66.1 |
| Accessibility audit | axe-core 4.14.1 |
| Runtime requirement | Node.js 22.12 or newer |

The application is static. No database, server process, remote API, secret, or model call is involved at runtime. The smoke test starts and stops a local Vite preview of the built bundle.

## 2. Commands and observed results

### `npm run verify` — PASS

The data-integrity check reported **0 errors**. The calculation summary was:

| Snapshot | Known filings | Active filings | Duplicates skipped | Facts known | Evidence A / B / C |
|---|---:|---:|---:|---:|---|
| **20 Dec 2026 · Current** | 8 supplied | 7 | 1 | 18 | 10 / 7 / 1 |
| **1 Mar 2026 · Before revision** | 2 | 2 | 0 | 7 | 0 / 7 / 0 |

Current EBITDA dispositions:

| Issuer | Result | Evidence | Gate |
|---|---|---|---|
| Meridian Critical Minerals | **$972m** | A · Corroborated | `PASSED` |
| Cedar & Finch Foods | **$957m** | B · Single source | `PASSED` |
| Kanso Marketplace | **Blocked** | — | `NOT_RUN` |
| Aurelia Bank | **Not applicable** | — | `NOT_APPLICABLE` |

At 1 March 2026, Cedar & Finch returns the original **$941m** at grade B. FY2026 facts for Meridian and Kanso are `MISSING` because they were not public at that date. Aurelia remains `NOT_APPLICABLE`.

The default comparison, Meridian vs Cedar & Finch on `EBITDA_STD`, returns **CAUTION** with five cautions:

1. `ACCOUNTING_BASIS_DIFFERS`
2. `LEASE_MODEL_DIFFERS`
3. `EXPENSE_VIEW_DIFFERS`
4. `PERIOD_MISALIGNED`
5. `SINGLE_SOURCE_EVIDENCE`

### `npm test` — PASS

**3 test files, 24 tests passed.**

| File | Tests | What it covers |
|---|---:|---|
| `src/core/__tests__/formula.test.ts` | 4 | Tokenisation, precedence, unary minus, syntax errors and error position, rejection of unsafe or malformed input |
| `src/core/__tests__/data.test.ts` | 6 | Clean pack integrity; duplicate evidence rejected; revision notes/value change enforced; unknown identifiers rejected; formula cycles detected; observations cannot postdate `knownFrom` |
| `src/core/__tests__/engine.test.ts` | 14 | Multi-listing/dedup; versioned EBITDA; evidence propagation; conflict blocking; bank `NOT_APPLICABLE`; failed identity blocking derivation; point-in-time isolation; $16m recalculation; five comparability flags; bank/currency blockers; aligned verdict; draft formulas and errors; output-unit and reported-input checks |

Selected assertions worth calling out:

- Standardised EBITDA for Meridian is **$972m**, not **$1,067m**; the $95m impairment is in the evidence table and is not added back.
- Cedar & Finch's current EBITDA is **$957m** at grade B; before the revision it is **$941m**. The after-minus-before difference is exactly **$16m**.
- Kanso's two operating-profit observations differ by **0.9174%** and exceed the 0.5% tolerance. EBITDA is `BLOCKED` with `INPUT_CONFLICT`, value `null`, grade `null`; its operating profit remains visible as the explaining leaf.
- Changing Cedar & Finch's cost of sales enough to break `REVENUE - COST_OF_SALES - GROSS_PROFIT` turns the gate to `FAILED` and EBITDA to `BLOCKED` with `VALIDATION_FAILED`.
- After repairing Kanso's conflict in a temporary copy of the data, Meridian vs Kanso EBITDA is blocked by `CURRENCY_NOT_CONVERTED` (USD vs JPY). EBITDA **margin** is not currency-blocked and retains the basis, lease, presentation, period, revenue-basis and evidence cautions.
- A temporary comparison with tracked metadata aligned produces an `ALIGNED` verdict with no flags.
- The draft formula with an impairment add-back returns **$1.07bn** for Meridian and **$981m** for Cedar & Finch, with grades A and B. Kanso stays blocked and Aurelia stays not applicable.
- A formula draft containing an unknown identifier or incomplete syntax returns an error and zero computed company results; `dataset.formulas` is unchanged.
- A draft labelled Percent whose expression resolves to currency (for example `REVENUE`) is `BLOCKED` with `UNIT_MISMATCH`; a purely numeric draft with no reported input is `BLOCKED` with `NO_REPORTED_INPUT`. Neither gets a grade.

### `npm run build` — PASS

`tsc --noEmit` completed with no errors, followed by a successful Vite 8 production build. The output is a static `dist/` directory with relative asset paths. The main generated assets at the final run were:

- JavaScript: `index-D45Vr6tb.js`, **312.11 kB** (94.63 kB gzip);
- CSS: `index-Bi7i3XRV.css`, **56.66 kB** (11.18 kB gzip);
- self-hosted font subsets and `favicon.svg`; no external font or script request.

Hashed asset filenames can change on a content edit; the sizes above are the observed build at the final check.

### `npm run smoke -- --capture` — PASS

Fifteen browser checks passed against the built bundle at desktop (1440 × 1000) and mobile (390 × 844) sizes, with **no browser console errors** and no horizontal overflow at either width. The checks include five axe-core audits: the default snapshot, Kanso conflict, the earlier snapshot with Cedar & Finch open, gross margin with blocker flags, and the 390px mobile overview. Each reported **zero serious or critical accessibility violations** at rest.

The ten behaviour checks were:

1. The static bundle loads at desktop width without console errors or overflow.
2. EBITDA shows two usable values, one blocked calculation, and one non-answer. Kanso has no grade letter.
3. The comparability lens explains five tracked differences for Meridian vs Cedar & Finch.
4. Selecting Kanso opens its working paper; the result is `Review required`, both conflicting source cards are present (21,800 and 21,600), the conflict callout appears, and the formula term reads “conflict”.
5. Switching to 1 March 2026 restores Cedar & Finch's **$941m** original, hides the later revision and its history row, and leaves Meridian and Kanso unavailable.
6. Gross margin is `NOT_APPLICABLE` for both by-nature presenters; Cedar & Finch shows **35.4%**; the default pair becomes `BLOCKED` (`VALUE_UNAVAILABLE`).
7. Pairing Meridian with Aurelia yields `TEMPLATE_MISMATCH` and `VALUE_UNAVAILABLE`; choosing an issuer already on the other side swaps the pair rather than comparing an issuer with itself.
8. Cedar & Finch's current working paper shows two revision rows for Revenue, the rebate change note, and the revised **4,836.0** excerpt.
9. The formula sandbox reproduces the standard and impairment-add-back values, rejects malformed syntax visibly, blocks a currency expression labelled Percent for `UNIT_MISMATCH`, and leaves Kanso blocked and Aurelia not applicable for a draft margin.
10. The 390px mobile layout has no horizontal overflow and keeps the snapshot selector and metric controls visible.

The smoke test uses a locally installed Chrome/Edge browser. `npm run smoke -- --capture` also writes the images in [images/](images); these are documentation captures of the actual built interface, not design mockups:

- [Overview](images/overview.png)
- [Decision view](images/decision.png)
- [Comparability lens](images/comparability.png)
- [Working paper — revised Cedar & Finch](images/working-paper.png)
- [Kanso conflict](images/kanso-conflict.png)
- [Earlier snapshot](images/history-cedar.png)
- [Formula sandbox](images/formula-lab.png)
- [Mobile overview](images/mobile.png)

## 3. Scenario summary

| Scenario | Expected under the rules | Observed |
|---|---|---|
| Multi-listed issuer | One group, one event; duplicate bytes skipped | Meridian: four listings, one event, two active sources plus one skipped ASX copy; $972m grade A |
| Two sources disagree | No value; conflict surfaced and blocks derivation | Kanso: 21,800 vs 21,600, 0.92% > 0.50%; grade C; EBITDA blocked |
| One source only | Value allowed with weaker evidence label | Cedar & Finch: grade B; its derived margins inherit B |
| Metric not defined / not meaningful | `NOT_APPLICABLE`, not zero or missing | Aurelia bank returns not applicable; Meridian and Kanso gross margin not applicable |
| By-nature presentation | No cost-of-sales inference, no gross margin | Kanso and Meridian gross margin `NOT_APPLICABLE`; gross-profit identity `NOT_RUN` when required items are absent |
| Revision | New version, future view recalculates, past view hides it | Cedar & Finch Revenue/Operating Profit/Gross Profit v2; $941m → $957m; old snapshot has no v2 payload |
| Failed accounting identity | Stop derivation | Confirmed with a mutated fixture in unit tests |
| Comparison across currencies | Block absolute-currency pairing; ratio may proceed with cautions | Confirmed with a repaired-Kanso fixture in unit tests |
| Draft formula with add-back | Recalculate, preserve evidence gates, never persist | $972m → $1.07bn for Meridian; Kanso still blocked; file unchanged |
| Malformed or unknown draft | Refuse before result | Parser/unknown-ID errors surfaced; no result rows |

## 4. What this validation does not establish

- **No real-world accuracy claim.** The filings, issuers, excerpts, values, and hashes used as evidence inputs are synthetic. Nothing here estimates accuracy on real PDFs, XBRL, HTML, scans, or foreign-language filings.
- **No extraction validation.** No parser, OCR, crawler, LLM, or label-mapping component exists. Labels and excerpts were authored with the fixtures.
- **No demand, pricing, or legal validation.** A working prototype does not prove that analysts will use it, pay for it, or that a source can be redistributed. Those are P1/P2 gates.
- **No calibrated confidence.** Grades A/B/C are rule-based states. No claim is made that grade A is “99% accurate”.
- **No general taxonomy claim.** Only seven income-statement items and three derived metrics are exercised. Full financial statements, segments, notes, cash flow, balance sheet, and IFRS 18 transition logic are out of scope.
- **No FX, TTM, calendarisation, or peer statistics.** Different currencies and periods are flagged, not converted.
- **No multi-browser or full manual accessibility audit.** axe-core reports no serious or critical automated violations in five tested states, and the mobile/desktop overflow checks pass in Chrome. axe is not a substitute for a manual WCAG audit or screen-reader testing; Firefox and Safari remain unverified.
- **GitHub-hosted workflows were not executed here.** CI and Pages workflow files are included and syntactically reviewed, but this session did not push to GitHub or observe a remote Actions run. The same `npm run check` command passed locally.

## 5. Reproduce

```bash
npm ci
npm run check
npm run smoke
```

`npm run smoke` uses a local Chrome or Edge executable. Set `CHROME_PATH` if the browser is installed elsewhere. Add `-- --capture` after the command to refresh the documentation screenshots.

To inspect the built site without the browser smoke test:

```bash
npm run build
npm run preview   # http://127.0.0.1:4174
```
