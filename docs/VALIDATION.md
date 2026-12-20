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

The workbench itself is static. No database, server process, remote API, secret, or model call is involved at runtime. The optional OCR adapter is exercised only by the Node CLI/example and tests. The smoke test starts and stops a local Vite preview of the built bundle.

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

**5 test files, 36 tests passed.**

| File | Tests | What it covers |
|---|---:|---|
| `src/core/__tests__/formula.test.ts` | 4 | Tokenisation, precedence, unary minus, syntax errors and error position, rejection of unsafe or malformed input |
| `src/core/__tests__/data.test.ts` | 6 | Clean pack integrity; duplicate evidence rejected; revision notes/value change enforced; unknown identifiers rejected; formula cycles detected; observations cannot postdate `knownFrom` |
| `src/core/__tests__/engine.test.ts` | 14 | Multi-listing/dedup; versioned EBITDA; evidence propagation; conflict blocking; bank `NOT_APPLICABLE`; failed identity blocking derivation; point-in-time isolation; $16m recalculation; five comparability flags; bank/currency blockers; aligned verdict; draft formulas and errors; output-unit and reported-input checks |
| `src/core/__tests__/ocr.test.ts` | 7 | Default-off config makes zero fetch calls; env overrides; invalid/insecure/missing-key configs fail before fetch; request shape and bearer header; `OK` normalisation; low confidence becomes `NEEDS_REVIEW`; retry/attempts and bad HTTP/response handling |
| `src/i18n/__tests__/i18n.test.ts` | 5 | Key parity and non-empty translations; manifest/preset/formula/error localisation; project-story bilingual structure and matched phase states; Chinese compiled view, checks, evidence and flags; Chinese draft-formula feedback |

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
- In the Chinese compiled view, the EBITDA metric is `标准化 EBITDA`, the operating-profit fact is `营业利润`, the rule is `毛利恒等式`, and Kanso's blocked message contains no English `Operating profit`. Its value and status are unchanged.
- The default OCR config has `enabled: false` and never calls the injected `fetch`. Enabled configs reject invalid endpoints, non-local plain HTTP, missing bearer-key environment values and invalid confidence thresholds **before** fetch. The example request carries the bearer header, document base64, language and metadata; a `0.62` result with threshold `0.85` becomes `NEEDS_REVIEW / LOW_CONFIDENCE` with the text retained.
- The project story keeps the same 4 principles, 3 problem cards, 4 capabilities, 4 limits, 5 roadmap phases with the same `done/next/conditional/later` states, and 3 audience cards in English and Chinese.

### `npm run ocr:example` — PASS

Observed output summary:

```text
1. Default config — disabled
   enabled=false → DISABLED (OCR_DISABLED); fetch calls: 0

2. Example config against a local mock OCR bridge at 127.0.0.1:4318
   enabled=true → OK; confidence=0.94
   text: "Operating profit 744.0"; requestId=ocr_demo_ok_001; attempts=1

3. Same endpoint — low-confidence OCR result stays reviewable
   NEEDS_REVIEW (LOW_CONFIDENCE); confidence=0.62
   text retained for human review: "Operating profit 744.0"

Example bridge received 2 valid POST request(s).
OCR example: PASS
```

The mock bridge is in-process on loopback and is closed in a `finally` block. It validates `POST /ocr`, the bearer header, document fields and JSON. The default `npm run ocr` CLI separately printed `OCR: DISABLED` with the default config and stated that no file was read and no network call was made. The scan read by the example is the synthetic image [`examples/ocr/sample-scan.png`](../examples/ocr/sample-scan.png); the returned text is a fixed fixture from the mock, not a claim of real OCR recognition.

### `npm run build` — PASS

`tsc --noEmit` completed with no errors, followed by a successful Vite 8 production build. The output is a static `dist/` directory with relative asset paths. The main generated assets at the final run were:

- JavaScript: `index-CYp2Y3l8.js`, **387.04 kB** (120.67 kB gzip);
- CSS: `index-B1G1RQBZ.css`, **76.61 kB** (14.32 kB gzip);
- self-hosted font subsets and `favicon.svg`; no external font or script request.

Hashed asset filenames can change on a content edit; the sizes above are the observed build at the final check.

### `npm run smoke -- --capture` — PASS

Twenty-nine browser checks passed against the built bundle at desktop (1440 × 1000) and mobile (390 × 844) sizes, with **no browser console errors** and no horizontal overflow in either language. The checks include **twelve axe-core audits**, all reporting zero serious or critical violations at rest: the English default snapshot, Kanso conflict, the earlier snapshot with Cedar & Finch open, gross margin with blocker flags, the Chinese working-paper state after a live switch, the Chinese default snapshot after reload, the 390px Chinese overview, the 390px English overview, the English and Chinese project story, and the 390px English and Chinese project story.

The seventeen behaviour checks were:

1. The static bundle loads at desktop width without errors or overflow. The OCR boundary shows `Off by default`, `Disabled by config` and `Browser calls: 0`.
2. EBITDA shows two usable values, one blocked calculation, and one non-answer. Kanso has no grade letter.
3. The comparability lens explains five tracked differences for Meridian vs Cedar & Finch.
4. Selecting Kanso opens its working paper; the result is `Review required`, both conflicting source cards are present (21,800 and 21,600), the conflict callout appears, and the formula term reads “conflict”.
5. Switching to 1 March 2026 restores Cedar & Finch's **$941m** original, hides the later revision and its history row, and leaves Meridian and Kanso unavailable.
6. Gross margin is `NOT_APPLICABLE` for both by-nature presenters; Cedar & Finch shows **35.4%**; the default pair becomes `BLOCKED` (`VALUE_UNAVAILABLE`).
7. Pairing Meridian with Aurelia yields `TEMPLATE_MISMATCH` and `VALUE_UNAVAILABLE`; choosing an issuer already on the other side swaps the pair rather than comparing an issuer with itself.
8. Cedar & Finch's current working paper shows two revision rows for Revenue, the rebate change note, and the revised **4,836.0** excerpt.
9. The formula sandbox reproduces the standard and impairment-add-back values, rejects malformed syntax visibly, blocks a currency expression labelled Percent for `UNIT_MISMATCH`, and leaves Kanso blocked and Aurelia not applicable for a draft margin.
10. Clicking **中文** changes `<html lang>`, document title, h1, issuer cards, flags, working-paper metric and evidence headings live without a reload. Chinese values include `已印证`, `单一来源`, `需复核`, `不适用`; the working paper reads `标准化 EBITDA` / `营业利润`; the OCR boundary reads `默认关闭` / `配置为关闭` / `浏览器端调用：0`.
11. The chosen language persists across a reload. After reload, the document stays `zh-CN`, h1 remains `可比的数字，附带必要的保留。`, and the hero caption reads `本快照中有可用 EBITDA 的发行人组。`
12. At 390 × 844 both Chinese and English layouts have no horizontal overflow, keep the snapshot selector and metric controls, and switch back to English through the visible **EN** button.
13. The request log contains no request to the OCR endpoint (`:4318` / `/ocr`) and no external request outside the preview origin; browser errors are empty.
14. Clicking **About** in the header opens `#about` on a dedicated English page: title changes, h1 reads “Financial data should show its work.”, the section heading has correct spacing, section navigation is `Why / Now / Roadmap / Take part`, the snapshot control is replaced by a **Workbench** link, all five P0–P4 phase cards exist with `done / next / conditional` states, and four live proof cards show `$972m`, `Review required`, `Not applicable`.
15. Switching to Chinese while on the story page changes title, h1, headings, nav, the current dossier (`P0 · 已交付`, `02 / 04`, `18`, `01`), and the Kanso/Aurelia proof cards (`需复核`, `不适用`) without a reload.
16. Clicking Kanso’s proof card on the About page switches to the workbench at `#working-paper`, selects Kanso’s tab, shows `需复核`, and keeps the metric heading `标准化 EBITDA`.
17. At 390 × 844 both Chinese and English project-story pages have no horizontal overflow and switch language through the visible header; the story remains reachable from the mobile header’s **项目说明** link and returns to the workbench via **工作台**.

The smoke test uses a locally installed Chrome/Edge browser. `npm run smoke -- --capture` also writes the images in [images/](images); these are documentation captures of the actual built interface, not design mockups:

- [Overview](images/overview.png) · [中文概览](images/overview-zh-CN.png)
- [Decision view](images/decision.png)
- [Comparability lens](images/comparability.png)
- [Working paper — revised Cedar & Finch](images/working-paper.png) · [中文工作底稿](images/working-paper-zh-CN.png)
- [Kanso conflict](images/kanso-conflict.png)
- [Earlier snapshot](images/history-cedar.png)
- [Formula sandbox](images/formula-lab.png)
- [OCR boundary — English](images/ocr-panel.png) · [中文](images/ocr-panel-zh-CN.png)
- [Mobile overview — English](images/mobile.png) · [中文](images/mobile-zh-CN.png)
- [Project story — English](images/about-overview.png) · [中文项目说明](images/about-overview-zh-CN.png)
- Story sections in Chinese: [status](images/about-now-zh-CN.png) · [roadmap](images/about-next-zh-CN.png) · [take part](images/about-join-zh-CN.png)
- [Project story mobile — English](images/about-mobile.png) · [中文](images/about-mobile-zh-CN.png)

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
| Switch language mid-session | Every string, computed message and dated label localizes; IDs, formulas, amounts and source excerpts stay unchanged | Verified live for English → Chinese, then back to English; 36 unit tests include Chinese engine/draft feedback; preference survives reload |
| OCR default | Disabled config performs zero fetch calls and touches no file | Unit test and `ocr:example` step 1 both observed 0 calls; browser request log has no OCR call |
| OCR enabled example | Configurable `http-json` call with auth, timeout and confidence gate | Local mock returned 0.94 → `OK`; 0.62 < 0.85 → `NEEDS_REVIEW`; mock closed |
| OCR bad configuration | Reject invalid/non-local-HTTP/missing-key config before fetch | Unit tests observed `INVALID_ENDPOINT`, `ENDPOINT_MUST_USE_HTTPS`, `MISSING_API_KEY`, `INVALID_MIN_CONFIDENCE` with zero calls |
| OCR failure handling | Bound attempts, structured error; bad response invalid | Unit tests observed one retry on 503 → `OK` with attempts=2; 401 → `HTTP_ERROR`; empty text → `INVALID_RESPONSE` |
| Dedicated project story | Explain why / now / next bilingually, show honest limits, keep phases aligned with the plan, link back to workbench | `#about` shows 4 principles, 3 problem cards, 4 capabilities, 4 limits, 5 P0–P4 phases, 4 proof cards and 3 audience cards; English/Chinese captures and 4 axe audits pass; Kanso proof card opens Kanso’s working paper |

## 4. What this validation does not establish

- **No real-world accuracy claim.** The filings, issuers, excerpts, values, and hashes used as evidence inputs are synthetic. Nothing here estimates accuracy on real PDFs, XBRL, HTML, scans, or foreign-language filings.
- **No extraction or real OCR validation.** No PDF parser, crawler, LLM, or label-mapping component exists. The OCR adapter is tested only against a local mock and synthetic image; it does not recognise text, map it to standard items, or write facts.
- **No demand, pricing, or legal validation.** A working prototype does not prove that analysts will use it, pay for it, or that a source can be redistributed. Those are P1/P2 gates.
- **No calibrated confidence.** Grades A/B/C are rule-based states. No claim is made that grade A is “99% accurate”.
- **No general taxonomy claim.** Only seven income-statement items and three derived metrics are exercised. Full financial statements, segments, notes, cash flow, balance sheet, and IFRS 18 transition logic are out of scope.
- **No FX, TTM, calendarisation, or peer statistics.** Different currencies and periods are flagged, not converted.
- **No multi-browser or full manual accessibility audit.** axe-core reports no serious or critical automated violations in twelve tested English/Chinese desktop/mobile workbench and story states, and the overflow checks pass in Chrome. axe is not a substitute for a manual WCAG audit or screen-reader testing; Firefox and Safari remain unverified.
- **No professional translation review.** Chinese copy is authored as part of the prototype and covered by key-parity/UI tests. Accounting terminology should receive a native/domain review before commercial release.
- **No real OCR vendor integration.** The `http-json` bridge and local mock are tested; provider-specific SDKs, rate limits, layout recovery and OCR provenance in the evidence pack are future work.
- **GitHub-hosted workflows were not executed here.** CI and Pages workflow files are included and syntactically reviewed, but this session did not push to GitHub or observe a remote Actions run. The same `npm run check` and `npm run smoke` commands passed locally.

## 5. Reproduce

```bash
npm ci
npm run check            # verify + 36 tests + OCR example + build
npm run smoke            # English/Chinese browser checks and axe audits
npm run ocr              # prints OCR: DISABLED with the shipped config
```

`npm run check` now includes `npm run ocr:example`. `npm run smoke` uses a local Chrome or Edge executable; set `CHROME_PATH` if it is installed elsewhere. Add `-- --capture` after the command to refresh the documentation screenshots.

To inspect the built site without the browser smoke test:

```bash
npm run build
npm run preview   # http://127.0.0.1:4174
```
