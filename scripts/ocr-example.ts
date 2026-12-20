import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import process from 'node:process';
import { applyOcrEnv, runOcr, type OcrConfig } from '../src/core/ocr';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const configFromFile = async (relativePath: string) =>
  JSON.parse(await readFile(path.join(root, relativePath), 'utf8')) as OcrConfig;

const defaultConfig = await configFromFile('data/ocr-config.json');
const exampleConfig = await configFromFile('data/ocr-config.example.json');
const apiKey = process.env.FINATTEST_OCR_API_KEY || 'local-demo-key';
const port = 4318;

console.log('FinAttest OCR example');
console.log('=====================');
console.log('');
console.log('1. Default config — disabled');

let disabledFetchCalls = 0;
const disabledResult = await runOcr(
  defaultConfig,
  { filename: 'sample-scan.png', mimeType: 'image/png', contentBase64: '' },
  {
    fetchImpl: (async () => {
      disabledFetchCalls += 1;
      throw new Error('A disabled OCR config must never reach fetch.');
    }) as typeof fetch,
    env: {},
  },
);
console.log(`   config.data/ocr-config.json → enabled=${defaultConfig.enabled}`);
console.log(`   result: ${disabledResult.status} (${disabledResult.reason})`);
console.log(`   fetch calls: ${disabledFetchCalls}`);
if (disabledResult.status !== 'DISABLED' || disabledFetchCalls !== 0) {
  throw new Error('Default-off invariant failed.');
}

let validRequests = 0;
const server = createServer((request: IncomingMessage, response: ServerResponse) => {
  if (request.method !== 'POST' || request.url !== '/ocr') {
    response.writeHead(404).end('Not found');
    return;
  }
  if (request.headers.authorization !== `Bearer ${apiKey}`) {
    response.writeHead(401).end('Missing or invalid bearer token');
    return;
  }

  let raw = '';
  request.setEncoding('utf8');
  request.on('data', (chunk: string) => {
    raw += chunk;
  });
  request.on('end', () => {
    try {
      const payload = JSON.parse(raw) as {
        document?: { filename?: string; mimeType?: string; contentBase64?: string };
        options?: { language?: string };
        metadata?: { documentId?: string; page?: number };
      };
      if (
        !payload.document?.filename ||
        !payload.document.mimeType ||
        !payload.document.contentBase64
      ) {
        response.writeHead(400).end('Missing document fields');
        return;
      }
      validRequests += 1;
      const lowConfidence = payload.metadata?.documentId === 'LOW_CONFIDENCE_DEMO';
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end(
        JSON.stringify({
          requestId: lowConfidence ? 'ocr_demo_low_001' : 'ocr_demo_ok_001',
          text: 'Operating profit 744.0',
          confidence: lowConfidence ? 0.62 : 0.94,
          blocks: [
            {
              text: 'Operating profit 744.0',
              confidence: lowConfidence ? 0.62 : 0.94,
              page: 1,
              bbox: [86, 336, 554, 392],
            },
          ],
        }),
      );
    } catch {
      response.writeHead(400).end('Invalid JSON');
    }
  });
});

await new Promise<void>((resolve, reject) => {
  server.once('error', reject);
  server.listen(port, '127.0.0.1', () => resolve());
});

try {
  const samplePath = path.join(root, 'examples/ocr/sample-scan.png');
  const sample = await readFile(samplePath);
  const runtimeConfig = applyOcrEnv(exampleConfig, {
    FINATTEST_OCR_API_KEY: apiKey,
  });
  const request = {
    filename: 'sample-scan.png',
    mimeType: 'image/png',
    contentBase64: sample.toString('base64'),
    documentId: 'SYNTHETIC_OCR_DEMO',
    page: 1,
  };

  console.log('');
  console.log(`2. Example config against a local mock OCR bridge at 127.0.0.1:${port}`);
  const result = await runOcr(runtimeConfig, request, {
    env: { FINATTEST_OCR_API_KEY: apiKey },
  });
  console.log(`   config.data/ocr-config.example.json → enabled=${runtimeConfig.enabled}`);
  console.log(`   result: ${result.status}; confidence=${result.confidence}`);
  console.log(`   text: "${result.text}"`);
  console.log(`   requestId=${result.requestId}; attempts=${result.attempts}`);
  console.log('   note: OCR text is untrusted and is NOT written into the evidence pack.');
  if (result.status !== 'OK' || validRequests !== 1) {
    throw new Error(`Expected an OK OCR result, received ${JSON.stringify(result)}`);
  }

  console.log('');
  console.log('3. Same endpoint — low-confidence OCR result stays reviewable');
  const low = await runOcr(
    runtimeConfig,
    { ...request, documentId: 'LOW_CONFIDENCE_DEMO' },
    { env: { FINATTEST_OCR_API_KEY: apiKey } },
  );
  console.log(`   result: ${low.status} (${low.reason}); confidence=${low.confidence}`);
  console.log(`   text retained for human review: "${low.text}"`);
  if (low.status !== 'NEEDS_REVIEW' || low.text !== 'Operating profit 744.0') {
    throw new Error(`Expected NEEDS_REVIEW with text, received ${JSON.stringify(low)}`);
  }

  console.log('');
  console.log(`Example bridge received ${validRequests} valid POST request(s).`);
  console.log('OCR example: PASS');
} finally {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
}
