import { describe, expect, it } from 'vitest';
import defaultConfigJson from '../../../data/ocr-config.json';
import exampleConfigJson from '../../../data/ocr-config.example.json';
import {
  applyOcrEnv,
  runOcr,
  type OcrConfig,
  type OcrRequest,
} from '../ocr';

const defaultConfig = defaultConfigJson as OcrConfig;
const exampleConfig = exampleConfigJson as OcrConfig;
const enabledConfig: OcrConfig = {
  ...exampleConfig,
  endpoint: 'https://ocr.example.test/v1/recognize',
  apiKeyEnv: 'TEST_OCR_API_KEY',
};
const request: OcrRequest = {
  filename: 'sample-scan.png',
  mimeType: 'image/png',
  contentBase64: 'c3ludGhldGlj',
  documentId: 'SYNTHETIC_DOC_1',
  page: 1,
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const validPayload = {
  requestId: 'ocr_test_001',
  text: 'Operating profit 744.0',
  confidence: 0.94,
  blocks: [
    {
      text: 'Operating profit 744.0',
      confidence: 0.94,
      page: 1,
      bbox: [86, 336, 554, 392],
    },
  ],
};

describe('OCR config and default-off boundary', () => {
  it('ships a disabled default config and never calls fetch while disabled', async () => {
    expect(defaultConfig.enabled).toBe(false);
    expect(exampleConfig.enabled).toBe(true);
    let calls = 0;
    const result = await runOcr(
      { ...defaultConfig, endpoint: '' },
      { ...request, contentBase64: '' },
      {
        fetchImpl: (async () => {
          calls += 1;
          throw new Error('fetch must not be called');
        }) as unknown as typeof fetch,
      },
    );
    expect(calls).toBe(0);
    expect(result).toMatchObject({
      status: 'DISABLED',
      reason: 'OCR_DISABLED',
      text: null,
      attempts: 0,
    });
  });

  it('lets environment variables opt in and override numeric settings', () => {
    const next = applyOcrEnv(defaultConfig, {
      FINATTEST_OCR_ENABLED: 'true',
      FINATTEST_OCR_ENDPOINT: 'https://ocr.example.test/recognize',
      FINATTEST_OCR_LANGUAGE: 'eng+jpn',
      FINATTEST_OCR_TIMEOUT_MS: '2500',
      FINATTEST_OCR_MAX_ATTEMPTS: '2',
      FINATTEST_OCR_MIN_CONFIDENCE: '0.9',
      FINATTEST_OCR_RETRY_DELAY_MS: '50',
    });
    expect(next).toMatchObject({
      enabled: true,
      endpoint: 'https://ocr.example.test/recognize',
      language: 'eng+jpn',
      timeoutMs: 2500,
      maxAttempts: 2,
      minConfidence: 0.9,
      retryDelayMs: 50,
    });
    expect(applyOcrEnv({ ...defaultConfig, enabled: true }, { FINATTEST_OCR_ENABLED: 'false' }).enabled).toBe(false);
    expect(applyOcrEnv({ ...defaultConfig, enabled: true }, { FINATTEST_OCR_ENABLED: 'not-a-boolean' }).enabled).toBe(true);
  });

  it('rejects invalid, insecure or unauthenticated enabled configs before fetch', async () => {
    let calls = 0;
    const fakeFetch = (async () => {
      calls += 1;
      return jsonResponse(validPayload);
    }) as unknown as typeof fetch;

    const missingEndpoint = await runOcr(
      { ...enabledConfig, endpoint: '' },
      request,
      { fetchImpl: fakeFetch, env: { TEST_OCR_API_KEY: 'secret' } },
    );
    expect(missingEndpoint).toMatchObject({ status: 'ERROR', reason: 'INVALID_ENDPOINT' });

    const insecure = await runOcr(
      { ...enabledConfig, endpoint: 'http://ocr.example.test/recognize' },
      request,
      { fetchImpl: fakeFetch, env: { TEST_OCR_API_KEY: 'secret' } },
    );
    expect(insecure).toMatchObject({ status: 'ERROR', reason: 'ENDPOINT_MUST_USE_HTTPS' });

    const missingKey = await runOcr(enabledConfig, request, { fetchImpl: fakeFetch, env: {} });
    expect(missingKey).toMatchObject({ status: 'ERROR', reason: 'MISSING_API_KEY' });

    const badConfidence = await runOcr(
      { ...enabledConfig, minConfidence: 2 },
      request,
      { fetchImpl: fakeFetch, env: { TEST_OCR_API_KEY: 'secret' } },
    );
    expect(badConfidence).toMatchObject({ status: 'ERROR', reason: 'INVALID_MIN_CONFIDENCE' });
    expect(calls).toBe(0);
  });
});

describe('OCR HTTP bridge adapter', () => {
  it('posts the configured document shape with a bearer key and normalises the result', async () => {
    let calledUrl = '';
    let calledInit: RequestInit | undefined;
    const fakeFetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
      calledUrl = String(url);
      calledInit = init;
      return jsonResponse(validPayload);
    }) as unknown as typeof fetch;

    const result = await runOcr(enabledConfig, request, {
      fetchImpl: fakeFetch,
      env: { TEST_OCR_API_KEY: 'secret-key' },
    });
    expect(result).toEqual({
      status: 'OK',
      provider: 'http-json',
      text: 'Operating profit 744.0',
      confidence: 0.94,
      blocks: [
        {
          text: 'Operating profit 744.0',
          confidence: 0.94,
          page: 1,
          bbox: [86, 336, 554, 392],
        },
      ],
      requestId: 'ocr_test_001',
      httpStatus: 200,
      attempts: 1,
      reason: null,
    });
    expect(calledUrl).toBe('https://ocr.example.test/v1/recognize');
    expect(calledInit?.method).toBe('POST');
    expect((calledInit?.headers as Record<string, string>).Authorization).toBe('Bearer secret-key');
    const body = JSON.parse(String(calledInit?.body));
    expect(body).toMatchObject({
      document: {
        filename: 'sample-scan.png',
        mimeType: 'image/png',
        contentBase64: 'c3ludGhldGlj',
      },
      options: { language: 'eng' },
      metadata: { documentId: 'SYNTHETIC_DOC_1', page: 1 },
    });
  });

  it('marks low-confidence text for review instead of publishing it as OK', async () => {
    const fakeFetch = (async () =>
      jsonResponse({ ...validPayload, confidence: 0.62 })) as unknown as typeof fetch;
    const result = await runOcr(enabledConfig, request, {
      fetchImpl: fakeFetch,
      env: { TEST_OCR_API_KEY: 'secret-key' },
    });
    expect(result).toMatchObject({
      status: 'NEEDS_REVIEW',
      reason: 'LOW_CONFIDENCE',
      confidence: 0.62,
      text: 'Operating profit 744.0',
    });
  });

  it('retries a retryable HTTP failure and reports attempts', async () => {
    let calls = 0;
    let sleeps = 0;
    const fakeFetch = (async () => {
      calls += 1;
      return calls === 1 ? jsonResponse({ error: 'busy' }, 503) : jsonResponse(validPayload);
    }) as unknown as typeof fetch;
    const result = await runOcr(
      { ...enabledConfig, maxAttempts: 2, retryDelayMs: 1 },
      request,
      {
        fetchImpl: fakeFetch,
        env: { TEST_OCR_API_KEY: 'secret-key' },
        sleep: async () => {
          sleeps += 1;
        },
      },
    );
    expect(result).toMatchObject({ status: 'OK', attempts: 2, httpStatus: 200 });
    expect(calls).toBe(2);
    expect(sleeps).toBe(1);
  });

  it('returns structured errors for bad HTTP and malformed response bodies', async () => {
    const unauthorized = await runOcr(enabledConfig, request, {
      fetchImpl: (async () =>
        jsonResponse({ error: 'no' }, 401)) as unknown as typeof fetch,
      env: { TEST_OCR_API_KEY: 'secret-key' },
    });
    expect(unauthorized).toMatchObject({
      status: 'ERROR',
      reason: 'HTTP_ERROR',
      httpStatus: 401,
      attempts: 1,
    });

    const malformed = await runOcr(enabledConfig, request, {
      fetchImpl: (async () =>
        jsonResponse({ text: '', confidence: 0.9 })) as unknown as typeof fetch,
      env: { TEST_OCR_API_KEY: 'secret-key' },
    });
    expect(malformed).toMatchObject({
      status: 'ERROR',
      reason: 'INVALID_RESPONSE',
      text: null,
    });
  });
});
