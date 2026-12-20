export interface OcrConfig {
  enabled: boolean;
  provider: 'http-json';
  endpoint: string;
  apiKeyEnv: string;
  timeoutMs: number;
  maxAttempts: number;
  retryDelayMs?: number;
  language: string;
  minConfidence: number;
}

export interface OcrRequest {
  filename: string;
  mimeType: string;
  contentBase64: string;
  documentId?: string;
  page?: number;
}

export interface OcrBlock {
  text: string;
  confidence: number;
  page: number | null;
  bbox: number[] | null;
}

export type OcrStatus = 'DISABLED' | 'OK' | 'NEEDS_REVIEW' | 'ERROR';

export interface OcrResult {
  status: OcrStatus;
  provider: string;
  text: string | null;
  confidence: number | null;
  blocks: OcrBlock[];
  requestId: string | null;
  httpStatus: number | null;
  attempts: number;
  reason: string | null;
}

export interface OcrRuntime {
  fetchImpl?: typeof fetch;
  env?: Record<string, string | undefined>;
  sleep?: (milliseconds: number) => Promise<void>;
}

interface OcrConfigProblem {
  code: string;
  message: string;
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

function emptyResult(
  status: OcrStatus,
  provider: string,
  reason: string | null,
  extra: Partial<OcrResult> = {},
): OcrResult {
  return {
    status,
    provider,
    text: null,
    confidence: null,
    blocks: [],
    requestId: null,
    httpStatus: null,
    attempts: 0,
    reason,
    ...extra,
  };
}

function parseBoolean(value: string): boolean | null {
  const normalized = value.trim().toLowerCase();
  if (['1', 'true', 'yes', 'on'].includes(normalized)) return true;
  if (['0', 'false', 'no', 'off'].includes(normalized)) return false;
  return null;
}

/**
 * Environment variables are optional overrides on top of the JSON file. The API
 * key is never read from a config file: only from the variable named by
 * `apiKeyEnv`.
 */
export function applyOcrEnv(
  config: OcrConfig,
  env: Record<string, string | undefined>,
): OcrConfig {
  const next: OcrConfig = { ...config };
  const enabled = env.FINATTEST_OCR_ENABLED;
  if (enabled !== undefined) {
    const parsed = parseBoolean(enabled);
    if (parsed !== null) next.enabled = parsed;
  }
  if (env.FINATTEST_OCR_ENDPOINT?.trim()) next.endpoint = env.FINATTEST_OCR_ENDPOINT.trim();
  if (env.FINATTEST_OCR_LANGUAGE?.trim()) next.language = env.FINATTEST_OCR_LANGUAGE.trim();
  if (
    env.FINATTEST_OCR_RETRY_DELAY_MS !== undefined &&
    env.FINATTEST_OCR_RETRY_DELAY_MS.trim() !== '' &&
    Number.isFinite(Number(env.FINATTEST_OCR_RETRY_DELAY_MS))
  ) {
    next.retryDelayMs = Number(env.FINATTEST_OCR_RETRY_DELAY_MS);
  }
  for (const field of ['timeoutMs', 'maxAttempts', 'minConfidence'] as const) {
    const key = `FINATTEST_OCR_${field === 'timeoutMs' ? 'TIMEOUT_MS' : field === 'maxAttempts' ? 'MAX_ATTEMPTS' : 'MIN_CONFIDENCE'}`;
    const raw = env[key];
    if (raw !== undefined && raw.trim() !== '' && Number.isFinite(Number(raw))) {
      next[field] = Number(raw);
    }
  }
  return next;
}

function validateOcrConfig(config: OcrConfig): OcrConfigProblem | null {
  if (config.provider !== 'http-json') {
    return {
      code: 'UNSUPPORTED_PROVIDER',
      message: `Unsupported OCR provider "${String(config.provider)}". Use "http-json".`,
    };
  }
  let endpoint: URL;
  try {
    endpoint = new URL(config.endpoint);
  } catch {
    return {
      code: 'INVALID_ENDPOINT',
      message: 'OCR is enabled but endpoint is not a valid URL.',
    };
  }
  if (endpoint.protocol !== 'https:' && !(endpoint.protocol === 'http:' && LOCAL_HOSTS.has(endpoint.hostname))) {
    return {
      code: 'ENDPOINT_MUST_USE_HTTPS',
      message: 'OCR endpoint must use HTTPS unless it is localhost/127.0.0.1 for local testing.',
    };
  }
  if (!Number.isFinite(config.timeoutMs) || config.timeoutMs < 100 || config.timeoutMs > 120_000) {
    return {
      code: 'INVALID_TIMEOUT',
      message: 'OCR timeoutMs must be between 100 and 120000.',
    };
  }
  if (!Number.isInteger(config.maxAttempts) || config.maxAttempts < 1 || config.maxAttempts > 5) {
    return {
      code: 'INVALID_MAX_ATTEMPTS',
      message: 'OCR maxAttempts must be an integer from 1 to 5.',
    };
  }
  if (config.retryDelayMs !== undefined && (!Number.isFinite(config.retryDelayMs) || config.retryDelayMs < 0 || config.retryDelayMs > 10_000)) {
    return {
      code: 'INVALID_RETRY_DELAY',
      message: 'OCR retryDelayMs must be between 0 and 10000.',
    };
  }
  if (
    !Number.isFinite(config.minConfidence) ||
    config.minConfidence < 0 ||
    config.minConfidence > 1
  ) {
    return {
      code: 'INVALID_MIN_CONFIDENCE',
      message: 'OCR minConfidence must be between 0 and 1.',
    };
  }
  if (!config.language.trim()) {
    return { code: 'INVALID_LANGUAGE', message: 'OCR language must not be empty.' };
  }
  return null;
}

function parseBlocks(value: unknown): OcrBlock[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((candidate): OcrBlock[] => {
    if (typeof candidate !== 'object' || candidate === null) return [];
    const block = candidate as Record<string, unknown>;
    if (typeof block.text !== 'string' || typeof block.confidence !== 'number') return [];
    return [
      {
        text: block.text,
        confidence: Math.min(1, Math.max(0, block.confidence)),
        page: typeof block.page === 'number' ? block.page : null,
        bbox:
          Array.isArray(block.bbox) && block.bbox.every((value) => typeof value === 'number')
            ? (block.bbox as number[])
            : null,
      },
    ];
  });
}

function defaultSleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

/**
 * Calls the configured OCR bridge only when explicitly enabled. A disabled
 * config returns before reading credentials or touching fetch. OCR text is an
 * untrusted suggestion: it is never written to the evidence pack by this
 * module, and low-confidence output is marked NEEDS_REVIEW.
 */
export async function runOcr(
  config: OcrConfig,
  request: OcrRequest,
  runtime: OcrRuntime = {},
): Promise<OcrResult> {
  if (!config.enabled) {
    return emptyResult('DISABLED', config.provider, 'OCR_DISABLED');
  }

  const problem = validateOcrConfig(config);
  if (problem) return emptyResult('ERROR', config.provider, problem.code);

  const env = runtime.env ?? {};
  let apiKey: string | undefined;
  if (config.apiKeyEnv.trim()) {
    apiKey = env[config.apiKeyEnv];
    if (!apiKey) {
      return emptyResult('ERROR', config.provider, 'MISSING_API_KEY');
    }
  }

  const fetchImpl = runtime.fetchImpl ?? globalThis.fetch;
  if (typeof fetchImpl !== 'function') {
    return emptyResult('ERROR', config.provider, 'FETCH_UNAVAILABLE');
  }
  const sleep = runtime.sleep ?? defaultSleep;
  const retryDelay = config.retryDelayMs ?? 250;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
  const body = JSON.stringify({
    document: {
      filename: request.filename,
      mimeType: request.mimeType,
      contentBase64: request.contentBase64,
    },
    options: { language: config.language },
    metadata: {
      documentId: request.documentId ?? null,
      page: request.page ?? null,
    },
  });

  let lastReason = 'NETWORK_ERROR';
  let lastHttpStatus: number | null = null;

  for (let attempt = 1; attempt <= config.maxAttempts; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), config.timeoutMs);
    let response: Response;
    try {
      response = await fetchImpl(config.endpoint, {
        method: 'POST',
        headers,
        body,
        signal: controller.signal,
      });
    } catch (error) {
      clearTimeout(timeout);
      lastReason = (error as { name?: string })?.name === 'AbortError' ? 'TIMEOUT' : 'NETWORK_ERROR';
      if (attempt < config.maxAttempts) {
        await sleep(retryDelay);
        continue;
      }
      return emptyResult('ERROR', config.provider, lastReason, { attempts: attempt });
    }
    clearTimeout(timeout);
    lastHttpStatus = response.status;

    if (!response.ok) {
      const retryable = response.status === 429 || response.status >= 500;
      lastReason = retryable ? 'HTTP_RETRYABLE' : 'HTTP_ERROR';
      if (retryable && attempt < config.maxAttempts) {
        await sleep(retryDelay);
        continue;
      }
      return emptyResult('ERROR', config.provider, lastReason, {
        attempts: attempt,
        httpStatus: response.status,
      });
    }

    let payload: unknown;
    try {
      payload = JSON.parse(await response.text());
    } catch {
      return emptyResult('ERROR', config.provider, 'INVALID_RESPONSE', {
        attempts: attempt,
        httpStatus: response.status,
      });
    }
    if (typeof payload !== 'object' || payload === null) {
      return emptyResult('ERROR', config.provider, 'INVALID_RESPONSE', {
        attempts: attempt,
        httpStatus: response.status,
      });
    }
    const record = payload as Record<string, unknown>;
    if (
      typeof record.text !== 'string' ||
      !record.text.trim() ||
      typeof record.confidence !== 'number' ||
      !Number.isFinite(record.confidence) ||
      record.confidence < 0 ||
      record.confidence > 1
    ) {
      return emptyResult('ERROR', config.provider, 'INVALID_RESPONSE', {
        attempts: attempt,
        httpStatus: response.status,
      });
    }

    const confidence = record.confidence;
    const needsReview = confidence < config.minConfidence;
    return {
      status: needsReview ? 'NEEDS_REVIEW' : 'OK',
      provider: config.provider,
      text: record.text,
      confidence,
      blocks: parseBlocks(record.blocks),
      requestId: typeof record.requestId === 'string' ? record.requestId : null,
      httpStatus: response.status,
      attempts: attempt,
      reason: needsReview ? 'LOW_CONFIDENCE' : null,
    };
  }

  return emptyResult('ERROR', config.provider, lastReason, {
    attempts: config.maxAttempts,
    httpStatus: lastHttpStatus,
  });
}
