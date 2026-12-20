# OCR 适配层：可配置，默认关闭

FinAttest 的可选 OCR 适配层是一个 **CLI 边界**，不属于静态工作台，也不属于证据数据包。仓库默认配置为关闭：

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

配置文件位于 [`data/ocr-config.json`](../data/ocr-config.json)。当 `enabled` 为 `false` 时，适配层直接返回 `DISABLED / OCR_DISABLED`，不会读取文件、解析 API Key、校验 endpoint 或调用 `fetch`。浏览器端从不调用 OCR。

## 运行示例

```bash
npm run ocr:example
```

该命令会：

1. 用带计数的 `fetch` 运行默认配置，输出 `DISABLED`，并断言 **0 次网络调用**；
2. 在 `127.0.0.1:4318` 启动本地模拟 OCR 桥接服务；
3. 加载 [`data/ocr-config.example.json`](../data/ocr-config.example.json)（其中 `enabled: true`），把合成扫描图片 [`examples/ocr/sample-scan.png`](../examples/ocr/sample-scan.png) 转为 base64 发送；
4. 收到 `Operating profit 744.0`、置信度 `0.94`，返回 `OK`；
5. 再发送一个标记为 `LOW_CONFIDENCE_DEMO` 的请求，模拟服务返回置信度 `0.62`，适配层返回 `NEEDS_REVIEW / LOW_CONFIDENCE`，并保留文本供人工复核；
6. 关闭服务。

模拟服务只接受带 Bearer token 的 `POST /ocr`。为了本地开箱即用，未设置 `FINATTEST_OCR_API_KEY` 时示例使用 `local-demo-key`；接入真实服务时必须通过环境变量提供真实密钥。

这个示例验证的是配置、鉴权转发、传输、响应归一化和置信度门槛；它**不声称**文本由真实 OCR 引擎从图片中识别，本地模拟服务返回的是固定样例。

## 配置项

| 字段 | 含义 | 默认 |
|---|---|---|
| `enabled` | 显式开关；为 false 时不发起任何调用。 | `false` |
| `provider` | 传输协议，目前为 `http-json`。 | `http-json` |
| `endpoint` | OCR 桥接服务 URL；启用时必填。除本地测试的 localhost/127.0.0.1 外必须使用 HTTPS。 | 空 |
| `apiKeyEnv` | 存放 Bearer token 的环境变量名；密钥不写入 JSON。为空表示不发送鉴权头。 | `FINATTEST_OCR_API_KEY` |
| `timeoutMs` | 单次尝试超时，100–120000 毫秒。 | `10000` |
| `maxAttempts` | 总尝试次数（含首次），1–5；网络错误、超时、HTTP 429/5xx 会重试。 | `1` |
| `retryDelayMs` | 重试前等待毫秒数，0–10000。 | `250` |
| `language` | OCR 语言提示，作为 `options.language` 发送。 | `eng` |
| `minConfidence` | 置信度阈值 0–1；低于阈值返回 `NEEDS_REVIEW`，不会返回 `OK`。 | `0.85` |

可运行的启用配置示例：[`data/ocr-config.example.json`](../data/ocr-config.example.json)。

### 环境变量覆盖

环境变量会覆盖 JSON 配置，方便部署时无需修改受版本控制的文件：

| 环境变量 | 覆盖字段 |
|---|---|
| `FINATTEST_OCR_ENABLED` | `enabled`（`true/false/1/0/yes/no/on/off`） |
| `FINATTEST_OCR_ENDPOINT` | `endpoint` |
| `FINATTEST_OCR_LANGUAGE` | `language` |
| `FINATTEST_OCR_TIMEOUT_MS` | `timeoutMs` |
| `FINATTEST_OCR_MAX_ATTEMPTS` | `maxAttempts` |
| `FINATTEST_OCR_MIN_CONFIDENCE` | `minConfidence` |
| `FINATTEST_OCR_RETRY_DELAY_MS` | `retryDelayMs` |
| `apiKeyEnv` 指定的变量（默认 `FINATTEST_OCR_API_KEY`） | Bearer token |

通过环境变量启用同样属于显式 opt-in：

```bash
FINATTEST_OCR_ENABLED=true \
FINATTEST_OCR_API_KEY=your-secret \
npm run ocr -- --config data/ocr-config.json --file path/to/scan.png
```

CLI 会先读取配置；若最终配置仍为关闭，只打印 `OCR: DISABLED` 并退出，不会读取文件；若已启用，则打印结构化的 `OcrResult` JSON，`ERROR` 状态会返回非零退出码。

## HTTP 桥接约定

每次尝试向 `endpoint` 发送一个 JSON `POST`：

```http
Authorization: Bearer <apiKeyEnv 对应的值>
Content-Type: application/json
Accept: application/json
```

```json
{
  "document": {
    "filename": "sample-scan.png",
    "mimeType": "image/png",
    "contentBase64": "<文件字节的 base64>"
  },
  "options": { "language": "eng" },
  "metadata": { "documentId": "SYNTHETIC_OCR_DEMO", "page": 1 }
}
```

桥接服务返回：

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

- `text` 必须非空，`confidence` 必须是 0–1 的有限数字，否则返回 `ERROR / INVALID_RESPONSE`。
- `blocks`、`requestId`、`bbox` 可选；不合法的小块会被丢弃。
- 非 2xx 响应视为错误；HTTP 429 和 5xx 在 `maxAttempts` 内重试，4xx 不重试。
- 置信度达到阈值为 `OK`；低于阈值为 `NEEDS_REVIEW / LOW_CONFIDENCE`，文本会带警告返回供人工复核，而不是当作已发布事实。

具体 OCR 厂商（例如云端文档智能服务）可以放在该桥接服务后面，也可以在 `runOcr` 中新增 provider。供应商 SDK 不应进入核心引擎。

## 结果状态

| 状态 | 含义 |
|---|---|
| `DISABLED` | `enabled` 为 false；原因 `OCR_DISABLED`；尝试次数为 0。 |
| `OK` | 响应合法，且置信度不低于阈值。 |
| `NEEDS_REVIEW` | 文本有效但置信度低于阈值；原因 `LOW_CONFIDENCE`。 |
| `ERROR` | 配置/endpoint/密钥无效、超时、网络/HTTP 错误或响应非法。 |

错误原因包括 `INVALID_ENDPOINT`、`ENDPOINT_MUST_USE_HTTPS`、`UNSUPPORTED_PROVIDER`、`INVALID_TIMEOUT`、`INVALID_MAX_ATTEMPTS`、`INVALID_RETRY_DELAY`、`INVALID_MIN_CONFIDENCE`、`INVALID_LANGUAGE`、`MISSING_API_KEY`、`FETCH_UNAVAILABLE`、`TIMEOUT`、`NETWORK_ERROR`、`HTTP_ERROR`、`HTTP_RETRYABLE`、`INVALID_RESPONSE`。

## 硬边界

- **静态工作台不调用 OCR。** 它只读取默认配置来显示状态；即使有人在文件里启用了 OCR，浏览器端仍然不会调用。
- **OCR 输出是不可信文本。** `runOcr` 从不写入事实、观测、申报、公式或摘录，不存在从 OCR 结果直接进入已发布数据包的路径。
- **不自动发布。** 未来如果接入，需要映射、结构化抽取、恒等式校验、来源记录，并经过相同的证据门槛；如果证据来自 OCR，还需要保存引擎/版本和原始结果以及图片位置。
- **默认保持关闭。** `data/ocr-config.json` 的 `enabled` 为 `false`，测试断言关闭时 `fetch` 调用次数为 0；启用必须是明确的部署决定。
- **密钥留在环境变量。** 不要把 API Key 放进配置、测试、截图或浏览器状态。
- **当前未包含：** 具体 OCR 厂商接入、文档解析、版面/表格还原、语言检测、OCR 文本到标准科目的映射、字段级置信度、人工复核 UI 或 OCR 专用限流。

## 代码与测试

- [`src/core/ocr.ts`](../src/core/ocr.ts)：配置/环境变量合并、校验、HTTP 传输、重试、响应归一化与状态。
- [`scripts/ocr.ts`](../scripts/ocr.ts)：可选的 CLI 运行器（`npm run ocr`）。
- [`scripts/ocr-example.ts`](../scripts/ocr-example.ts)：本地模拟示例（`npm run ocr:example`）。
- [`src/core/__tests__/ocr.test.ts`](../src/core/__tests__/ocr.test.ts)：7 个测试，覆盖默认关闭零调用、环境变量覆盖、非法/不安全/缺密钥配置在 fetch 前被拒绝、请求结构与鉴权、低置信度复核、重试与尝试次数、坏 HTTP/响应处理。

![中文 OCR 边界面板](images/ocr-panel-zh-CN.png)
