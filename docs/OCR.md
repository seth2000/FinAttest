# OCR adapter: configurable, off by default

FinAttest's optional OCR adapter is a **CLI boundary**, not part of the static workbench and not part of the evidence pack. With the shipped configuration it is disabled:

```json
{
  "enabled": false,
  "provider": "http-json",
  "endpoint": "",
  "apiKeyEnv": "FINATTEST_OCR_API_KEY",
  "timeoutMs": 10000,
  "maxAttempts": 1,
  "retryDelayMs": 250,
  "language": "eng",
  "minConfidence": 0.85
}
```

The file is [`data/ocr-config.json`](../data/ocr-config.json). While `enabled` is `false`, the adapter returns `DISABLED / OCR_DISABLED` before reading a file, resolving an API key, validating an endpoint, or calling `fetch`. The browser never calls OCR at all.

## Try the runnable example

```bash
npm run ocr:example
```

This command:

1. runs the default config with an instrumented `fetch`, prints `DISABLED` and asserts **0 network calls**;
2. starts a local mock OCR bridge on `127.0.0.1:4318`;
3. loads [`data/ocr-config.example.json`](../data/ocr-config.example.json), which has `enabled: true`, and sends the synthetic scan [`examples/ocr/sample-scan.png`](../examples/ocr/sample-scan.png) as base64;
4. receives `Operating profit 744.0` with confidence `0.94` → `OK`;
5. sends a second fixture marked `LOW_CONFIDENCE_DEMO`; the mock returns confidence `0.62` → `NEEDS_REVIEW / LOW_CONFIDENCE`, with the text retained for a human;
6. closes the server.

The mock accepts only `POST /ocr` with a bearer token. For local convenience the example uses `local-demo-key` when `FINATTEST_OCR_API_KEY` is not set; a real bridge must receive a real secret through the environment.

The example proves configuration, authentication forwarding, transport, response normalisation and confidence gating. It does **not** claim that text was read from the image by an OCR engine: the local mock returns a fixed fixture response.

## Configuration reference

| Field | Meaning | Default |
|---|---|---|
| `enabled` | Explicit opt-in. When false, no call is made. | `false` |
| `provider` | Transport contract. Currently `http-json`. | `http-json` |
| `endpoint` | OCR bridge URL. Required when enabled. HTTPS is required except for localhost/127.0.0.1 testing. | empty |
| `apiKeyEnv` | Name of the environment variable holding the bearer token. The secret is never stored in JSON. Empty means no auth header. | `FINATTEST_OCR_API_KEY` |
| `timeoutMs` | Per-attempt timeout, 100–120000 ms. | `10000` |
| `maxAttempts` | Total attempts including the first, 1–5. Retries cover network errors, timeouts, HTTP 429 and 5xx. | `1` |
| `retryDelayMs` | Delay before a retry, 0–10000 ms. | `250` |
| `language` | OCR engine language hint passed as `options.language`. | `eng` |
| `minConfidence` | 0–1 threshold. Below this, the result is `NEEDS_REVIEW`, never `OK`. | `0.85` |

The reference example is [`data/ocr-config.example.json`](../data/ocr-config.example.json).

### Environment overrides

Environment variables override the JSON file, which is useful for a deployment without editing tracked files:

| Variable | Overrides |
|---|---|
| `FINATTEST_OCR_ENABLED` | `enabled` (`true/false/1/0/yes/no/on/off`) |
| `FINATTEST_OCR_ENDPOINT` | `endpoint` |
| `FINATTEST_OCR_LANGUAGE` | `language` |
| `FINATTEST_OCR_TIMEOUT_MS` | `timeoutMs` |
| `FINATTEST_OCR_MAX_ATTEMPTS` | `maxAttempts` |
| `FINATTEST_OCR_MIN_CONFIDENCE` | `minConfidence` |
| `FINATTEST_OCR_RETRY_DELAY_MS` | `retryDelayMs` |
| value named by `apiKeyEnv` (default `FINATTEST_OCR_API_KEY`) | bearer token |

Enabling through an environment variable has the same explicit opt-in semantics:

```bash
FINATTEST_OCR_ENABLED=true \
FINATTEST_OCR_API_KEY=your-secret \
npm run ocr -- --config data/ocr-config.json --file path/to/scan.png
```

The CLI reads the config, prints `OCR: DISABLED` and exits without touching the file if the effective config is disabled. If enabled, it prints the structured `OcrResult` JSON; an `ERROR` exit code is non-zero.

## HTTP bridge contract

The adapter sends one JSON `POST` per attempt to `endpoint`:

```http
Authorization: Bearer <value of apiKeyEnv>
Content-Type: application/json
Accept: application/json
```

```json
{
  "document": {
    "filename": "sample-scan.png",
    "mimeType": "image/png",
    "contentBase64": "<base64 of the file bytes>"
  },
  "options": { "language": "eng" },
  "metadata": { "documentId": "SYNTHETIC_OCR_DEMO", "page": 1 }
}
```

The bridge returns:

```json
{
  "requestId": "ocr_demo_ok_001",
  "text": "Operating profit 744.0",
  "confidence": 0.94,
  "blocks": [
    {
      "text": "Operating profit 744.0",
      "confidence": 0.94,
      "page": 1,
      "bbox": [86, 336, 554, 392]
    }
  ]
}
```

- `text` must be non-empty; `confidence` must be a finite number from 0 to 1. Anything else is `ERROR / INVALID_RESPONSE`.
- `blocks`, `requestId` and `bbox` are optional. Invalid individual blocks are dropped.
- A non-2xx response is an error. HTTP 429 and 5xx are retried up to `maxAttempts`; 4xx is not.
- A result at or above `minConfidence` becomes `OK`. Below it becomes `NEEDS_REVIEW` with reason `LOW_CONFIDENCE`; the text is returned with the warning, not published as a fact.

Provider-specific APIs (for example a cloud document-intelligence service) can sit behind this small bridge, or a new provider can be added to `runOcr`. Keep the bridge dumb and keep provider SDKs out of the core.

## Result states

| Status | Meaning |
|---|---|
| `DISABLED` | `enabled` is false; reason `OCR_DISABLED`; zero attempts. |
| `OK` | Valid response with confidence at or above the threshold. |
| `NEEDS_REVIEW` | Valid text below the threshold; reason `LOW_CONFIDENCE`. |
| `ERROR` | Invalid config/endpoint/key, timeout, network/HTTP failure, or invalid response. |

Error reasons currently include `INVALID_ENDPOINT`, `ENDPOINT_MUST_USE_HTTPS`, `UNSUPPORTED_PROVIDER`, `INVALID_TIMEOUT`, `INVALID_MAX_ATTEMPTS`, `INVALID_RETRY_DELAY`, `INVALID_MIN_CONFIDENCE`, `INVALID_LANGUAGE`, `MISSING_API_KEY`, `FETCH_UNAVAILABLE`, `TIMEOUT`, `NETWORK_ERROR`, `HTTP_ERROR`, `HTTP_RETRYABLE`, and `INVALID_RESPONSE`.

## Hard boundaries

- **The static workbench does not call OCR.** It only reads the default config to display its status; toggle state is honest even if someone enables the file.
- **OCR output is untrusted text.** `runOcr` never writes a fact, observation, filing, formula, or evidence excerpt. There is no path from an OCR result into the published pack.
- **No automatic publication.** A future pipeline must still map, extract structured values, validate identities, preserve provenance and pass the same evidence gates. For OCR-derived evidence, store the OCR engine/version and raw result alongside the image location.
- **Default stays off.** `data/ocr-config.json` has `enabled: false`; tests assert zero fetch calls while disabled. Enabling is an explicit deployment decision.
- **Secrets stay in the environment.** Do not put API keys in `data/ocr-config.json`, tests, screenshots, or browser state.
- **Not yet included:** actual OCR vendor integration, document parsing, layout/table reconstruction, language detection, mapping OCR text into standard items, per-field confidence, human review UI, or OCR-specific rate-limit handling.

## Code and tests

- [`src/core/ocr.ts`](../src/core/ocr.ts) — config/env merge, validation, HTTP transport, retries, normalisation and result states.
- [`scripts/ocr.ts`](../scripts/ocr.ts) — opt-in CLI runner (`npm run ocr`).
- [`scripts/ocr-example.ts`](../scripts/ocr-example.ts) — local mock demo (`npm run ocr:example`).
- [`src/core/__tests__/ocr.test.ts`](../src/core/__tests__/ocr.test.ts) — seven tests covering default-off zero calls, env overrides, invalid/insecure/missing-key configs before fetch, request shape/auth, low-confidence review, retry/attempts, and bad HTTP/response handling.

![English OCR boundary panel](images/ocr-panel.png)
