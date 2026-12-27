const LICENSE_STORAGE_KEY = 'net2pw_license';
const LEMON_ACTIVATE_URL = 'https://api.lemonsqueezy.com/v1/licenses/activate';
const LEMON_VALIDATE_URL = 'https://api.lemonsqueezy.com/v1/licenses/validate';

export const FREE_ENDPOINT_LIMIT = 2;
export const CHECKOUT_URL = 'https://net2playwright.lemonsqueezy.com/buy/pro';

export async function getLicenseState() {
  const result = await chrome.storage.local.get(LICENSE_STORAGE_KEY);
  const lic = result[LICENSE_STORAGE_KEY];
  if (!lic || !lic.key) {
    return { isPro: false, key: '', instanceId: '', status: 'free' };
  }
  return lic;
}

export async function activateLicense(licenseKey) {
  const key = String(licenseKey || '').trim();
  if (!key) return { ok: false, error: 'Enter a valid license key.' };

  try {
    const res = await fetch(LEMON_ACTIVATE_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        license_key: key,
        instance_name: 'chrome-extension'
      })
    });

    const data = await res.json();
    if (!res.ok || !data.activated) {
      return { ok: false, error: data.error || 'License activation failed.' };
    }

    const nextState = {
      isPro: true,
      key,
      instanceId: data.instance?.id || '',
      status: data.license_key?.status || 'active',
      validatedAt: new Date().toISOString()
    };
    await chrome.storage.local.set({ [LICENSE_STORAGE_KEY]: nextState });
    return { ok: true, state: nextState };
  } catch (err) {
    return { ok: false, error: `Network error: ${err.message}` };
  }
}

export async function revalidateLicense() {
  const current = await getLicenseState();
  if (!current.key) return current;

  try {
    const res = await fetch(LEMON_VALIDATE_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        license_key: current.key,
        instance_id: current.instanceId || undefined
      })
    });
    const data = await res.json();
    const valid = Boolean(data.valid && data.license_key?.status === 'active');
    const nextState = {
      ...current,
      isPro: valid,
      status: data.license_key?.status || (valid ? 'active' : 'inactive'),
      validatedAt: new Date().toISOString()
    };
    await chrome.storage.local.set({ [LICENSE_STORAGE_KEY]: nextState });
    return nextState;
  } catch {
    return current;
  }
}

export async function clearLicense() {
  await chrome.storage.local.remove(LICENSE_STORAGE_KEY);
  return { isPro: false, key: '', instanceId: '', status: 'free' };
}
