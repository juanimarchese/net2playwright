const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;
const URL_RE = /^https?:\/\/[^\s/$.?#].[^\s]*$/i;
const IDENT_RE = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

export function toPascalCase(input) {
  const cleaned = String(input || 'Response')
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .trim();
  if (!cleaned) return 'ApiResponse';
  const pascal = cleaned
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join('');
  return /^[0-9]/.test(pascal) ? `Api${pascal}` : pascal;
}

export function deriveSchemaName(method, urlStr, index = 0) {
  try {
    const u = new URL(urlStr);
    const parts = u.pathname
      .split('/')
      .filter((p) => p && !/^\d+$/.test(p) && !UUID_RE.test(p))
      .slice(-2);
    const base = toPascalCase(`${method.toLowerCase()} ${parts.join(' ') || 'root'}`);
    return `${base}Schema`;
  } catch {
    return `Endpoint${index + 1}Schema`;
  }
}

function inferPrimitiveZod(value) {
  if (value === null) return 'z.null()';
  if (typeof value === 'boolean') return 'z.boolean()';
  if (typeof value === 'number') {
    return Number.isInteger(value) ? 'z.number().int()' : 'z.number()';
  }
  if (typeof value === 'string') {
    if (UUID_RE.test(value)) return 'z.string().uuid()';
    if (EMAIL_RE.test(value)) return 'z.string().email()';
    if (ISO_DATE_RE.test(value)) return 'z.string().datetime()';
    if (URL_RE.test(value)) return 'z.string().url()';
    return 'z.string()';
  }
  return 'z.unknown()';
}

function mergeObjectShapes(items) {
  const keyMap = new Map();
  for (const item of items) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    for (const [k, v] of Object.entries(item)) {
      if (!keyMap.has(k)) keyMap.set(k, []);
      keyMap.get(k).push(v);
    }
  }
  const total = items.length;
  const result = {};
  for (const [k, values] of keyMap.entries()) {
    result[k] = {
      values,
      optional: values.length < total
    };
  }
  return result;
}

export function valueToZod(value, indent = 0) {
  const pad = '  '.repeat(indent);
  const innerPad = '  '.repeat(indent + 1);

  if (value === null || typeof value !== 'object') {
    return inferPrimitiveZod(value);
  }

  if (Array.isArray(value)) {
    if (value.length === 0) return 'z.array(z.unknown())';
    const allObjects = value.every((v) => v && typeof v === 'object' && !Array.isArray(v));
    if (allObjects) {
      const shape = mergeObjectShapes(value);
      const lines = Object.entries(shape).map(([k, info]) => {
        const keyStr = IDENT_RE.test(k) ? k : JSON.stringify(k);
        const nonNull = info.values.filter((v) => v !== null);
        const hasNull = info.values.some((v) => v === null);
        let zodExpr = 'z.unknown()';
        if (nonNull.length > 0) {
          const inferred = Array.from(new Set(nonNull.map((v) => valueToZod(v, indent + 1))));
          if (inferred.length === 1) {
            zodExpr = inferred[0];
          } else if (inferred.every((t) => t === 'z.number().int()' || t === 'z.number()')) {
            zodExpr = 'z.number()';
          } else {
            zodExpr = `z.union([${inferred.join(', ')}])`;
          }
        }
        if (hasNull && nonNull.length > 0) zodExpr += '.nullable()';
        if (info.optional) zodExpr += '.optional()';
        return `${innerPad}${keyStr}: ${zodExpr}`;
      });
      return `z.array(z.object({\n${lines.join(',\n')}\n${pad}}))`;
    }
    const types = Array.from(new Set(value.map((v) => valueToZod(v, indent))));
    if (types.length === 1) return `z.array(${types[0]})`;
    return `z.array(z.union([${types.join(', ')}]))`;
  }

  const entries = Object.entries(value);
  if (entries.length === 0) return 'z.record(z.unknown())';

  const lines = entries.map(([k, v]) => {
    const keyStr = IDENT_RE.test(k) ? k : JSON.stringify(k);
    return `${innerPad}${keyStr}: ${valueToZod(v, indent + 1)}`;
  });

  return `z.object({\n${lines.join(',\n')}\n${pad}})`;
}

export function generateZodFile(requests, options = {}) {
  const { isPro = true, maxFreeEndpoints = 2 } = options;
  if (!requests || requests.length === 0) {
    return `import { z } from 'zod';\n\n// No JSON responses selected.\n`;
  }

  const activeList = isPro ? requests : requests.slice(0, maxFreeEndpoints);
  const truncatedCount = isPro ? 0 : Math.max(0, requests.length - maxFreeEndpoints);

  const usedNames = new Set();
  const blocks = [];

  activeList.forEach((req, idx) => {
    let schemaName = deriveSchemaName(req.method || 'GET', req.url || '', idx);
    while (usedNames.has(schemaName)) {
      schemaName = `${schemaName}${idx + 1}`;
    }
    usedNames.add(schemaName);
    const typeName = schemaName.replace(/Schema$/, '');

    if (isPro && req.requestBody) {
      const reqParsed = safeJsonParse(req.requestBody);
      if (reqParsed.ok) {
        const reqSchemaName = `${typeName}RequestSchema`;
        blocks.push(
          `// Request payload: ${req.method || 'POST'} ${req.url || ''}\n` +
          `export const ${reqSchemaName} = ${valueToZod(reqParsed.data, 0)};\n` +
          `export type ${typeName}Request = z.infer<typeof ${reqSchemaName}>;`
        );
      }
    }

    const parsed = safeJsonParse(req.responseBody);
    const zodExpr = parsed.ok ? valueToZod(parsed.data, 0) : 'z.unknown()';

    blocks.push(
      `// ${req.method || 'GET'} ${req.url || ''}\n` +
      `export const ${schemaName} = ${zodExpr};\n` +
      `export type ${typeName} = z.infer<typeof ${schemaName}>;`
    );
  });

  const footer = truncatedCount > 0
    ? `\n// [Free Tier] ${truncatedCount} additional endpoint(s) omitted. Activate Pro for unlimited endpoints + request body schemas.\n`
    : '';

  return `import { z } from 'zod';\n\n${blocks.join('\n\n')}\n${footer}`;
}

function toRoutePattern(urlStr) {
  try {
    const u = new URL(urlStr);
    const path = u.pathname.replace(/\/\d+(?=\/|$)/g, '/*').replace(/\/[0-9a-f-]{36}(?=\/|$)/gi, '/*');
    return `**${path}${u.search ? '?*' : ''}`;
  } catch {
    return `**/*`;
  }
}

export function generatePlaywrightSpec(requests, pageUrl = 'https://example.com', options = {}) {
  const { isPro = true, maxFreeEndpoints = 2 } = options;
  if (!requests || requests.length === 0) {
    return `import { test, expect } from '@playwright/test';\n\n// Select at least one captured request to generate a test.\n`;
  }

  const activeList = isPro ? requests : requests.slice(0, maxFreeEndpoints);
  const truncatedCount = isPro ? 0 : Math.max(0, requests.length - maxFreeEndpoints);

  const usedNames = new Set();
  const schemaImports = [];
  const routeBlocks = [];

  activeList.forEach((req, idx) => {
    let schemaName = deriveSchemaName(req.method || 'GET', req.url || '', idx);
    while (usedNames.has(schemaName)) {
      schemaName = `${schemaName}${idx + 1}`;
    }
    usedNames.add(schemaName);
    const typeName = schemaName.replace(/Schema$/, '');
    schemaImports.push(schemaName);

    const hasReqSchema = isPro && req.requestBody && safeJsonParse(req.requestBody).ok;
    const reqSchemaName = `${typeName}RequestSchema`;
    if (hasReqSchema) schemaImports.push(reqSchemaName);

    const pattern = toRoutePattern(req.url || '');
    const method = (req.method || 'GET').toUpperCase();
    const status = req.status || 200;
    const parsed = safeJsonParse(req.responseBody);
    const bodyLiteral = parsed.ok
      ? JSON.stringify(parsed.data, null, 2).replace(/\n/g, '\n      ')
      : JSON.stringify(req.responseBody ?? '');

    const reqValidationLine = hasReqSchema
      ? `    ${reqSchemaName}.parse(route.request().postDataJSON());\n`
      : '';

    routeBlocks.push(
      `  await page.route('${pattern}', async (route) => {\n` +
      `    if (route.request().method() !== '${method}') {\n` +
      `      return route.fallback();\n` +
      `    }\n` +
      reqValidationLine +
      `    const mockPayload = ${bodyLiteral};\n` +
      `    ${schemaName}.parse(mockPayload);\n` +
      `    await route.fulfill({\n` +
      `      status: ${status},\n` +
      `      contentType: 'application/json',\n` +
      `      body: JSON.stringify(mockPayload),\n` +
      `    });\n` +
      `  });`
    );
  });

  const footer = truncatedCount > 0
    ? `\n// [Free Tier] ${truncatedCount} additional endpoint(s) omitted. Activate Pro for unlimited endpoints + POST request assertions.\n`
    : '';

  return (
    `import { test, expect } from '@playwright/test';\n` +
    `import { ${schemaImports.join(', ')} } from './schemas';\n\n` +
    `test('mocks captured API responses and renders page', async ({ page }) => {\n` +
    `${routeBlocks.join('\n\n')}\n\n` +
    `  await page.goto('${pageUrl}');\n` +
    `  await expect(page).toHaveURL(/.*/);\n` +
    `});\n${footer}`
  );
}

export function safeJsonParse(text) {
  if (typeof text !== 'string') {
    if (text && typeof text === 'object') return { ok: true, data: text };
    return { ok: false, data: null };
  }
  try {
    return { ok: true, data: JSON.parse(text) };
  } catch {
    return { ok: false, data: null };
  }
}

export function parseInputToRequests(rawText) {
  const parsed = safeJsonParse(rawText);
  if (!parsed.ok) return [];
  const data = parsed.data;

  // Support HAR 1.2 format
  if (data && data.log && Array.isArray(data.log.entries)) {
    return data.log.entries
      .filter((e) => {
        const mime = e?.response?.content?.mimeType || '';
        return mime.includes('json') || (e?.response?.content?.text || '').trim().startsWith('{') || (e?.response?.content?.text || '').trim().startsWith('[');
      })
      .map((e, i) => ({
        id: `har-${i}`,
        method: e.request?.method || 'GET',
        url: e.request?.url || 'https://api.example.com/data',
        status: e.response?.status || 200,
        responseBody: e.response?.content?.text || '{}'
      }));
  }

  // Fallback: raw JSON payload
  return [
    {
      id: 'pasted-1',
      method: 'GET',
      url: 'https://api.example.com/v1/resource',
      status: 200,
      responseBody: JSON.stringify(data, null, 2)
    }
  ];
}
