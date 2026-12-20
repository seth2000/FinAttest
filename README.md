# FinAttest

**Evidence before comparison.** A file-driven validation prototype for standardised financial data.

**English** | [简体中文](README.zh-CN.md)

FinAttest is a small, static application that asks one question well:

> Can a standardised EBITDA be traced to its reported inputs, blocked when the evidence disagrees, and compared without hiding the reasons two issuers are different?

It is not a production data service. It is the first vertical slice of a staged plan: a working paper for four synthetic issuer groups, with no server, database, crawler, or LLM in the loop. An optional OCR adapter is an explicit, default-off CLI boundary and never writes into the evidence pack.

![FinAttest — evidence before comparison](docs/images/overview.png)

## What the prototype demonstrates

The current data pack returns four different kinds of answer, on purpose:

| Synthetic issuer | Situation | Answer |
|---|---|---|
| **Meridian Critical Minerals** | Four listing lines, IFRS, USD mining group. Form 20-F and annual report agree; a byte-identical ASX filing copy must not count as a third source. | **$972m EBITDA · grade A.** One event, one issuer. Two active observations; the duplicate copy is skipped. |
| **Cedar & Finch Foods** | US GAAP, USD, by-function food manufacturer. A customer-rebate correction changes FY2025 comparatives. | **$957m EBITDA · grade B.** $941m before the revision; $957m after it. The earlier snapshot hides the later version. |
| **Kanso Marketplace** | J-GAAP, JPY, FY ends in March, by-nature expenses, net-agent revenue. Preliminary and annual operating profit disagree. | **Review required.** Operating profit is 21,800 vs 21,600 JPY million (0.92% apart, outside the 0.5% tolerance). EBITDA is blocked; gross margin is `NOT_APPLICABLE` for a by-nature presenter. |
| **Aurelia Bank** | IFRS, GBP bank. | **`NOT_APPLICABLE`.** Corporate EBITDA is not defined for a bank in this release. A non-answer is the answer. |

The default comparison, Meridian vs Cedar & Finch on EBITDA, is marked **“Use with caution”** with five cautions: accounting basis, lease model, expense presentation, period alignment, and single-source evidence. No adjustment is applied and no fake certainty is assigned.

Things you can actually do in the interface:

- switch among EBITDA, EBITDA margin, and gross margin;
- compare any two issuers and inspect every flag;
- open the arithmetic term by term, then the filing excerpt behind each input;
- move from 20 December 2026 back to 1 March 2026 and watch the later revision disappear;
- edit a draft formula in a sandbox that uses the same restricted parser and evidence gates.
- open the project story from **About** to see why the project exists, what is real now, and the gated roadmap.

## Project story page

The header’s **About / 项目说明** link opens a dedicated bilingual page at `#about` (`#about-why`, `#about-now`, `#about-next`, `#about-join`). It answers three questions for a first-time visitor:

- **Why:** the same financial label can hide different arithmetic; a clean table can still be the wrong comparison; confidence without a trail is theatre.
- **Now:** the delivered prototype, live proof cards, honest limits, and the validation evidence behind them.
- **Next:** P0–P4 with time budgets, exit gates and the rule to narrow or stop when a gate fails.

Proof cards on the story page deep-link into the relevant issuer’s working paper, and the header switches between the story navigation and the workbench controls.

![Project story — English](docs/images/about-overview.png)

[中文项目说明截图](docs/images/about-overview-zh-CN.png)

## Try it

Requires **Node.js 22.12 or newer** and npm.

```bash
npm install
npm run dev        # http://127.0.0.1:4173
npm run verify     # validate the file pack and print a calculation summary
npm test           # unit tests: rules, OCR boundary, bilingual copy
npm run ocr:example # prove OCR is off by default, then run a local mock example
npm run ocr        # optional CLI runner; prints DISABLED with the default config
npm run build      # type-check and build the static bundle into dist/
npm run smoke      # optional bilingual Chrome/Edge checks and axe audits
```

`npm run check` runs verification, unit tests, and the production build together. `npm run smoke -- --capture` also regenerates the images in [docs/images](docs/images).

The production output is plain files in `dist/` and uses relative asset paths, so it can be hosted from any subpath, including GitHub Pages.

## A 90-second walkthrough

1. **Compare.** The first section shows four issuer cards for EBITDA. Notice that Kanso has no grade and no value: “Review required” is a result, not a missing number.
2. **Read the comparability lens.** Meridian vs Cedar & Finch shows five cautions. Change Issuer B to Kanso (blocked), or to Aurelia (template blocker). Change the metric to gross margin and Meridian becomes a by-nature `NOT_APPLICABLE`.
3. **Open the working paper.** Select Meridian's card or its tab. The formula `OPERATING_PROFIT + DEPRECIATION + AMORTISATION` shows $612m + $318m + $42m = $972m. Impairment of $95m exists in the evidence table but is not added back. Click a fact row to view its filing excerpt, corroborating observation, and evidence grade.
4. **Inspect a conflict.** Select Kanso. Operating profit shows two source values, a 0.92% difference, and a note that the fact is excluded from every derived metric. The formula term itself says “conflict”.
5. **Move back in time.** Use “As known at” in the header and select **1 Mar 2026 · Before revision**. Cedar & Finch becomes $941m; FY2026 events are not available yet. Return to the current snapshot, open Cedar & Finch's working paper, select Revenue, and see v1 and v2 with the rebate note.
6. **Change the definition, not the data.** In the formula sandbox choose **Add back impairment**. Meridian becomes $1.07bn and Cedar & Finch $981m. Kanso stays blocked and Aurelia stays not applicable. Type an invalid expression to see the parser refuse it.
7. **Switch language.** Use **EN / 中文** in the header. The full interface, computed messages and facts localize live; the choice is remembered, and the initial choice follows the browser language. Original filing excerpts remain in their filing language.
8. **Check the OCR boundary.** In Method, the OCR adapter shows **Disabled by config**. `npm run ocr:example` demonstrates zero calls while disabled, then a runnable local mock integration and a low-confidence review state.
9. **Read the story.** Click **About** in the header. You land on `#about` with the problem, current status, P0–P4 roadmap, and ways to contribute. Click Kanso’s proof card to jump straight back to its working paper.

## How it works

```text
data/*.json
    │
    ▼
validateDataset ──► errors stop the run
    │
    ▼
compileView(asOf)
    ├─ collapse byte-identical copies within an event
    ├─ select fact versions known by asOf
    ├─ compute evidence from active observations
    ├─ run validation gates
    ├─ evaluate versioned formulas
    └─ return facts, checks, metrics, filings
    │
    ├─► comparePair(...)       comparability flags
    ├─► evaluateDraftFormula   local sandbox
    └─► static React bundle
```

There is no runtime backend. The browser bundles the JSON files and evaluates the same TypeScript engine used by the tests and CLI. Changing data or a formula requires a rebuild; a failed data invariant is visible immediately.

### Project map

| Path | Purpose |
|---|---|
| [`data/`](data/) | Source-of-truth validation pack: manifest, taxonomy, companies, events, filings, facts, formulas, gate rules. |
| [`data/locales/zh-CN.json`](data/locales/zh-CN.json) | Chinese overlay for issuer context, taxonomy, formulas, rules, presets and revision notes; IDs and amounts never change with language. |
| [`data/ocr-config.json`](data/ocr-config.json) | Default OCR config: **disabled**. The example is [`data/ocr-config.example.json`](data/ocr-config.example.json). |
| [`src/core/`](src/core/) | Pure TypeScript domain engine: dataset validation, formula parser, evidence, calculations, comparisons, formatting, plus the optional OCR adapter. |
| [`src/i18n/`](src/i18n/) | Chinese/English message dictionary, locale context and file-driven data overlays. |
| [`src/i18n/story.ts`](src/i18n/story.ts) | Bilingual project-story copy: why, now, roadmap phases, participation, and closing principle. |
| [`src/components/ProjectStory.tsx`](src/components/ProjectStory.tsx) | The dedicated `#about` page: status dossier, proof cards, staged roadmap and calls to participate. |
| [`src/components/`](src/components/) | Interface sections: decision view, comparability lens, working paper, formula sandbox, method. |
| [`scripts/verify-data.ts`](scripts/verify-data.ts) | Human-readable CLI output of pack integrity and the two snapshots. |
| [`scripts/ocr.ts`](scripts/ocr.ts), [`scripts/ocr-example.ts`](scripts/ocr-example.ts) | Opt-in OCR CLI and runnable local mock bridge example. |
| [`scripts/smoke.mjs`](scripts/smoke.mjs) | Playwright smoke test against the built bundle using a locally installed Chrome/Edge. |
| [`docs/PLAN.md`](docs/PLAN.md) · [中文](docs/PLAN.zh-CN.md) | Refactored, solo-feasible plan v3: review of v2, hypotheses, gates, phases, risks. |
| [`docs/DATA_GUIDE.md`](docs/DATA_GUIDE.md) | Data contract, evidence rules, formula language, and how to extend the pack. |
| [`docs/OCR.md`](docs/OCR.md) | OCR configuration reference, HTTP contract, states, example and hard boundaries (also [中文](docs/OCR.zh-CN.md)). |
| [`docs/VALIDATION.md`](docs/VALIDATION.md) | Commands run, observed results, passed scenarios, and limits. |

## Language and OCR boundary

**Bilingual interface.** English and Simplified Chinese are first-class: static labels, issuer context, taxonomy definitions, formula descriptions, engine messages, flags, checks, dates and disclaimers all localize. The toggle is in the header; the choice persists in `localStorage`. Canonical IDs, formulas, amounts and original filing excerpts are not translated or mutated. The Chinese data overlay lives in [`data/locales/zh-CN.json`](data/locales/zh-CN.json), so adding an issuer does not require touching component copy.

**OCR is an opt-in adapter, not a publishing path.** The browser never calls OCR. [`src/core/ocr.ts`](src/core/ocr.ts) exposes an `http-json` CLI adapter with configurable endpoint, bearer-key environment variable, timeout, bounded retries, language hint and minimum confidence. The shipped [`data/ocr-config.json`](data/ocr-config.json) has `enabled: false`; in that state the adapter returns `DISABLED` before any file read, key lookup or `fetch`. When explicitly enabled, a result below `minConfidence` is `NEEDS_REVIEW`, and no OCR text is ever written into the evidence pack automatically. See [`docs/OCR.md`](docs/OCR.md) or run `npm run ocr:example`.

## The data contract in brief

- **An issuer group is counted once.** Ticker and listing rows point to the group; facts belong to a reporting event, never to a ticker.
- **A fact version is immutable.** A revision adds a new version with `knownFrom` and a change note. Earlier snapshots keep the earlier version.
- **An observation is one reading of a filing.** Two active filings that agree produce grade **A**; one filing produces grade **B**; disagreement beyond tolerance produces grade **C** and blocks derived metrics.
- **Derived values inherit the weakest input grade.** Arithmetic does not increase confidence.
- **`NOT_APPLICABLE`, `BLOCKED`, and `MISSING` are different.** None becomes zero; a conflict never averages away.
- **Formula definitions are versioned data, not hidden code.** The language is limited to identifiers, numbers, `+ - * /`, and parentheses. No `eval`, functions, or scripts.
- **Comparability flags do not adjust values.** They identify recorded context that affects interpretation.

Read [docs/DATA_GUIDE.md](docs/DATA_GUIDE.md) for exact fields and rules.

## What this does not prove

This is a synthetic method test, not a data product. It does **not** include or validate:

- real issuer data, document acquisition, PDF parsing, OCR-driven ingestion, XBRL ingestion, translation, or automatic label mapping; the OCR adapter only transports and gates text for a future review step;
- FX translation, TTM/calendarisation, balance-sheet snapshots, notes, segments, or peer statistics;
- bank, insurer, REIT, or full IFRS 18 templates and transition logic;
- numeric confidence scores or calibrated probabilities;
- accounts, review workflow, commercial API, SLA, billing, or source redistribution rights.

The code and tests demonstrate that the narrow rules behave as described on synthetic fixtures. They say nothing yet about demand, willingness to pay, accuracy on real filings, or legal reuse rights. Those are the gates in [docs/PLAN.md](docs/PLAN.md).

## Deploying a static demo

The repository includes:

- [`.github/workflows/ci.yml`](.github/workflows/ci.yml) — `npm ci` + `npm run check` on pushes and pull requests;
- [`.github/workflows/pages.yml`](.github/workflows/pages.yml) — build and deploy `dist/` to GitHub Pages on `main`.

To publish: push the repository to GitHub, open **Settings → Pages**, and choose **GitHub Actions** as the source. The Vite base is relative, so the demo works under `https://<user>.github.io/FinAttest/` without configuration. No secrets or server are required.

## Status and licence

**v0.1.0 — validation prototype.** All companies, filings, excerpts, and figures in the pack are synthetic. Nothing here is investment advice.

No open-source licence has been selected yet. Choose one before accepting outside contributions or distributing the project commercially.
