import { generatePlaywrightSpec, generateZodFile, safeJsonParse } from '../lib/generators.js';
import {
  CHECKOUT_URL,
  FREE_ENDPOINT_LIMIT,
  activateLicense,
  clearLicense,
  getLicenseState,
  revalidateLicense
} from '../lib/license.js';

const state = {
  recording: true,
  activeTab: 'playwright',
  filter: '',
  requests: [],
  pageUrl: 'https://example.com',
  isPro: false
};

const els = {
  recordDot: document.getElementById('recordDot'),
  planBadge: document.getElementById('planBadge'),
  toggleRecordBtn: document.getElementById('toggleRecordBtn'),
  loadDemoBtn: document.getElementById('loadDemoBtn'),
  clearBtn: document.getElementById('clearBtn'),
  filterInput: document.getElementById('filterInput'),
  upgradeBtn: document.getElementById('upgradeBtn'),
  licenseBar: document.getElementById('licenseBar'),
  licenseKeyInput: document.getElementById('licenseKeyInput'),
  activateLicenseBtn: document.getElementById('activateLicenseBtn'),
  buyProLink: document.getElementById('buyProLink'),
  licenseMsg: document.getElementById('licenseMsg'),
  reqCount: document.getElementById('reqCount'),
  selectAllBtn: document.getElementById('selectAllBtn'),
  requestList: document.getElementById('requestList'),
  codeOutput: document.getElementById('codeOutput'),
  copyBtn: document.getElementById('copyBtn'),
  downloadBtn: document.getElementById('downloadBtn'),
  tabs: document.querySelectorAll('.tab')
};

els.buyProLink.href = CHECKOUT_URL;

function updateLicenseUI(isPro) {
  state.isPro = isPro;
  els.planBadge.textContent = isPro ? 'PRO' : `FREE (${FREE_ENDPOINT_LIMIT} max)`;
  els.planBadge.classList.toggle('pro', isPro);
  els.upgradeBtn.textContent = isPro ? 'Pro Active' : 'Activate Pro';
  if (isPro) els.licenseBar.classList.add('hidden');
  renderOutput();
}

function getFilteredRequests() {
  const q = state.filter.trim().toLowerCase();
  if (!q) return state.requests;
  return state.requests.filter(
    (r) => r.url.toLowerCase().includes(q) || r.method.toLowerCase().includes(q)
  );
}

function getSelectedRequests() {
  return state.requests.filter((r) => r.selected);
}

function renderList() {
  const filtered = getFilteredRequests();
  els.reqCount.textContent = String(state.requests.length);
  els.requestList.innerHTML = '';

  for (const req of filtered) {
    const li = document.createElement('li');
    li.className = 'request-item';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = req.selected;
    checkbox.addEventListener('change', () => {
      req.selected = checkbox.checked;
      renderOutput();
    });

    const methodSpan = document.createElement('span');
    methodSpan.className = `method ${req.method}`;
    methodSpan.textContent = req.method;

    const statusSpan = document.createElement('span');
    statusSpan.className = 'status';
    statusSpan.textContent = String(req.status);

    const urlSpan = document.createElement('span');
    urlSpan.className = 'url';
    try {
      const u = new URL(req.url);
      urlSpan.textContent = u.pathname + u.search;
      urlSpan.title = req.url;
    } catch {
      urlSpan.textContent = req.url;
    }

    li.append(checkbox, methodSpan, statusSpan, urlSpan);
    li.addEventListener('click', (e) => {
      if (e.target !== checkbox) {
        req.selected = !req.selected;
        checkbox.checked = req.selected;
        renderOutput();
      }
    });

    els.requestList.appendChild(li);
  }
}

function getCurrentOutputText() {
  const selected = getSelectedRequests();
  const opts = { isPro: state.isPro, maxFreeEndpoints: FREE_ENDPOINT_LIMIT };
  if (state.activeTab === 'playwright') {
    return generatePlaywrightSpec(selected, state.pageUrl, opts);
  }
  if (state.activeTab === 'zod') {
    return generateZodFile(selected, opts);
  }
  const list = state.isPro ? selected : selected.slice(0, FREE_ENDPOINT_LIMIT);
  const mocks = list.map((r) => {
    const parsed = safeJsonParse(r.responseBody);
    return {
      method: r.method,
      url: r.url,
      status: r.status,
      body: parsed.ok ? parsed.data : r.responseBody
    };
  });
  return JSON.stringify(mocks, null, 2);
}

function renderOutput() {
  els.codeOutput.textContent = getCurrentOutputText();
}

function addCapturedRequest(req) {
  state.requests.push({ ...req, selected: true });
  renderList();
  renderOutput();
}

els.upgradeBtn.addEventListener('click', async () => {
  if (state.isPro) {
    const shouldClear = confirm('Pro license is active. Deactivate license on this browser?');
    if (shouldClear) {
      await clearLicense();
      updateLicenseUI(false);
    }
    return;
  }
  els.licenseBar.classList.toggle('hidden');
});

els.activateLicenseBtn.addEventListener('click', async () => {
  els.licenseMsg.textContent = 'Validating...';
  const result = await activateLicense(els.licenseKeyInput.value);
  if (!result.ok) {
    els.licenseMsg.textContent = result.error;
    return;
  }
  els.licenseMsg.textContent = 'Activated!';
  updateLicenseUI(true);
});

els.toggleRecordBtn.addEventListener('click', () => {
  state.recording = !state.recording;
  els.toggleRecordBtn.textContent = state.recording ? 'Pause' : 'Resume';
  els.recordDot.classList.toggle('paused', !state.recording);
});

els.clearBtn.addEventListener('click', () => {
  state.requests = [];
  renderList();
  renderOutput();
});

els.filterInput.addEventListener('input', (e) => {
  state.filter = e.target.value;
  renderList();
});

els.selectAllBtn.addEventListener('click', () => {
  const anyUnselected = state.requests.some((r) => !r.selected);
  state.requests.forEach((r) => {
    r.selected = anyUnselected;
  });
  renderList();
  renderOutput();
});

els.tabs.forEach((tabBtn) => {
  tabBtn.addEventListener('click', () => {
    els.tabs.forEach((b) => b.classList.remove('active'));
    tabBtn.classList.add('active');
    state.activeTab = tabBtn.dataset.tab;
    renderOutput();
  });
});

els.copyBtn.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(getCurrentOutputText());
    const prev = els.copyBtn.textContent;
    els.copyBtn.textContent = 'Copied!';
    setTimeout(() => {
      els.copyBtn.textContent = prev;
    }, 1200);
  } catch (err) {
    console.error('Copy failed:', err);
  }
});

els.downloadBtn.addEventListener('click', () => {
  if (!state.isPro) {
    els.licenseBar.classList.remove('hidden');
    els.licenseMsg.textContent = 'File download is a Pro feature. Use Copy or activate Pro.';
    return;
  }
  const extMap = {
    playwright: 'generated.spec.ts',
    zod: 'schemas.ts',
    json: 'mocks.json'
  };
  const blob = new Blob([getCurrentOutputText()], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = extMap[state.activeTab] || 'output.txt';
  a.click();
  URL.revokeObjectURL(url);
});

els.loadDemoBtn.addEventListener('click', () => {
  state.requests = [];
  addCapturedRequest({
    id: 'demo-1',
    method: 'GET',
    url: 'https://api.acme.dev/v1/users/42',
    status: 200,
    responseBody: JSON.stringify({
      id: '550e8400-e29b-41d4-a716-446655440000',
      email: 'alex@acme.dev',
      role: 'admin',
      createdAt: '2026-12-20T10:15:30Z',
      seats: 12,
      active: true
    })
  });
  addCapturedRequest({
    id: 'demo-2',
    method: 'POST',
    url: 'https://api.acme.dev/v1/projects',
    status: 201,
    requestBody: JSON.stringify({ name: 'New API', region: 'eu-west-1' }),
    responseBody: JSON.stringify({ id: 3, name: 'New API', status: 'healthy', latencyMs: 18.4 })
  });
  addCapturedRequest({
    id: 'demo-3',
    method: 'GET',
    url: 'https://api.acme.dev/v1/projects',
    status: 200,
    responseBody: JSON.stringify([
      { id: 1, name: 'Billing API', status: 'healthy', latencyMs: 42.5 },
      { id: 2, name: 'Webhook Relay', status: 'degraded', latencyMs: 185.2, alertEmail: null }
    ])
  });
});

if (chrome?.devtools?.network?.onRequestFinished) {
  chrome.devtools.inspectedWindow.eval('window.location.href', (result) => {
    if (typeof result === 'string' && result.startsWith('http')) {
      state.pageUrl = result;
    }
  });

  if (chrome.devtools.network.onNavigated) {
    chrome.devtools.network.onNavigated.addListener((navUrl) => {
      if (typeof navUrl === 'string' && navUrl.startsWith('http')) {
        state.pageUrl = navUrl;
      }
    });
  }

  chrome.devtools.network.onRequestFinished.addListener((entry) => {
    if (!state.recording) return;
    const url = entry?.request?.url || '';
    const method = entry?.request?.method || 'GET';
    const status = entry?.response?.status || 200;
    const mime = entry?.response?.content?.mimeType || '';
    const resourceType = entry?._resourceType || '';
    const requestBody = entry?.request?.postData?.text || '';

    const looksLikeApi =
      mime.includes('json') || resourceType === 'xhr' || resourceType === 'fetch';
    if (!looksLikeApi || !url.startsWith('http')) return;

    entry.getContent((content) => {
      if (!content) return;
      const parsed = safeJsonParse(content);
      if (!parsed.ok) return;
      addCapturedRequest({
        id: `${Date.now()}-${Math.random()}`,
        method,
        url,
        status,
        requestBody,
        responseBody: content
      });
    });
  });
}

(async () => {
  const lic = await getLicenseState();
  updateLicenseUI(Boolean(lic.isPro));
  if (lic.key) {
    const refreshed = await revalidateLicense();
    updateLicenseUI(Boolean(refreshed.isPro));
  }
})();
