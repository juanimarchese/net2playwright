# Net2Playwright — E2E & Zod Generator

Chrome Extension (Manifest V3) that captures live JSON API traffic in Chrome DevTools and generates ready-to-run **Playwright** `page.route()` tests and **TypeScript + Zod** schemas in one click.

## Features
- **DevTools Network Capture**: Records JSON/XHR/Fetch traffic in real time.
- **Playwright `.spec.ts` Generator**: Emits `page.route()` mocks, HTTP status codes, and payload assertions.
- **Smart Zod Schema Inference**: Detects UUIDs, emails, ISO datetimes, URLs, nullable/optional fields, and `POST`/`PUT` request body schemas.
- **100% Local Processing**: Zero external servers; only optional Pro license keys validate against Lemon Squeezy.

## Links
- Landing & Privacy Policy: `https://juanimarchese.github.io/net2playwright/`
