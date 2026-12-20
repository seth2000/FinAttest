import { readFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { applyOcrEnv, runOcr, type OcrConfig } from '../src/core/ocr';

function argument(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

function mimeTypeFor(filename: string): string {
  const extension = path.extname(filename).toLowerCase();
  const types: Record<string, string> = {
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.pdf': 'application/pdf',
    '.svg': 'image/svg+xml',
    '.tif': 'image/tiff',
    '.tiff': 'image/tiff',
  };
  return types[extension] ?? 'application/octet-stream';
}

const configPath = path.resolve(argument('--config') ?? 'data/ocr-config.json');
const inputPath = argument('--file');
const rawConfig = JSON.parse(await readFile(configPath, 'utf8')) as OcrConfig;
const config = applyOcrEnv(rawConfig, process.env);

if (!config.enabled) {
  console.log('OCR: DISABLED');
  console.log(`Config: ${configPath}`);
  console.log('No file was read and no network call was made.');
  console.log('Set "enabled": true (or FINATTEST_OCR_ENABLED=true) to opt in.');
  process.exit(0);
}

if (!inputPath) {
  console.error('OCR is enabled, but no --file <path> was provided.');
  process.exit(2);
}

const filename = path.resolve(inputPath);
const content = await readFile(filename);
const result = await runOcr(
  config,
  {
    filename: path.basename(filename),
    mimeType: mimeTypeFor(filename),
    contentBase64: content.toString('base64'),
  },
  { env: process.env },
);

console.log(JSON.stringify(result, null, 2));
if (result.status === 'ERROR') process.exitCode = 1;
