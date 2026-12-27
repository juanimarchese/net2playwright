const LICENSE_STORAGE_KEY = 'net2pw_license';
const POLAR_ACTIVATE_URL = 'https://api.polar.sh/v1/customer-portal/license-keys/activate';
const POLAR_VALIDATE_URL = 'https://api.polar.sh/v1/customer-portal/license-keys/validate';

export const FREE_ENDPOINT_LIMIT = 2;
export const POLAR_ORGANIZATION_ID = 'REPLACE_WITH_YOUR_POLAR_ORGANIZATION_ID';
export const CHECKOUT_URL = 'https://polar.sh/juanimarchese';

export async function getLicenseState() {
  const result = await chrome.storage.local.get(LICENSE_STORAGE_KEY);
  const lic = result[LICENSE_STORAGE_KEY];
  if (!lic || !lic.key) {
    return { isPro: false, key: '', activationId: '', status: 'free' };
  }
  return lic;
}

export async function activateLicense(licenseKey) {
  const key = String(licenseKey || '').trim();
  if (!key) return { ok: false, error: 'Enter a valid license key.' };

  try {
    const res = await fetch(POLAR_ACTIVATE_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        key,
        organization_id: POLAR_ORGANIZATION_ID,
        label: 'chrome-extension'
      })
    });

    const data = await res.json();
    if (!res.ok || !data?.id) {
      return { ok: false, error: data?.detail || data?.error || 'License activation failed.' };
    }

    const nextState = {
      isPro: true,
      key,
      activationId: data.id,
      status: data.license_key?.status || 'granted',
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
    const res = await fetch(POLAR_VALIDATE_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        key: current.key,
        organization_id: POLAR_ORGANIZATION_ID,
        activation_id: current.activationId || undefined
      })
    });
    const data = await res.json();
    const valid = Boolean(res.ok && data?.status === 'granted');
    const nextState = {
      ...current,
      isPro: valid,
      status: data?.status || (valid ? 'granted' : 'revoked'),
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
  return { isPro: false, key: '', activationId: '', status: 'free' };
}
