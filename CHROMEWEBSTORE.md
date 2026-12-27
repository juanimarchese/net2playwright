# Chrome Web Store Listing — Net2Playwright

**Last Updated:** 2026-12-27
**Version:** 1.0.0

## Short Description (max 132 chars)
Capture live browser API traffic in DevTools and generate Playwright E2E tests with page.route() mocks and TypeScript Zod schemas.

## Detailed Description
Stop writing Playwright network mocks and Zod validation schemas by hand.

Net2Playwright captures JSON API responses directly inside Chrome DevTools and turns them into ready-to-run TypeScript files:
- Generates Playwright `test()` blocks with `page.route()` mock handlers and status codes
- Infers TypeScript types and Zod schemas (`uuid`, `email`, `datetime`, `url`, nullable/optional array properties)
- Instant JSON & HAR 1.2 paste mode from the extension popup
- 100% local processing: zero external servers, zero telemetry

## Permissions Justification
- `storage`: Stores the user's Pro license activation state locally in the browser.
- `clipboardWrite`: Allows one-click copying of generated Playwright tests and Zod schemas to the clipboard.
- `host_permissions` (`https://api.lemonsqueezy.com/*`): Used strictly to activate and validate optional Pro license keys via the Lemon Squeezy License API.

## Privacy & Data Use
- All network inspection and code generation runs 100% locally in the user's browser.
- No browsing history, API payloads, or personal data are transmitted to external servers. Only an optional license key is sent to `api.lemonsqueezy.com` when the user activates Pro.

## Version History
- `1.0.0` (2026-12-27): Initial release with DevTools network capture, Playwright `.spec.ts` generator, Zod `.schema.ts` inference, and Popup HAR/JSON mode.
