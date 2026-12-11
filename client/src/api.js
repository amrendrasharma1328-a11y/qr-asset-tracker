const KEY = 'assettrace.token';
const API_BASE = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');

export const apiUrl = (path) => `${API_BASE}/api${path}`;

export const tokenStore = {
  get: () => localStorage.getItem(KEY),
  set: (t) => localStorage.setItem(KEY, t),
  clear: () => localStorage.removeItem(KEY),
};

export async function api(path, { method = 'GET', body } = {}) {
  const token = tokenStore.get();
  let res;
  try {
    res = await fetch(apiUrl(path), {
      method,
      headers: { ...(body && { 'Content-Type': 'application/json' }), ...(token && { Authorization: `Bearer ${token}` }) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error(
      import.meta.env.PROD && !API_BASE
        ? 'API is not configured. Set VITE_API_URL to the deployed backend URL.'
        : 'Cannot reach the server. Check your connection.',
    );
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && token) window.dispatchEvent(new Event('auth:expired'));
    throw Object.assign(new Error(data.error || 'Request failed'), { status: res.status });
  }
  return data;
}

export async function apiBlob(path, filename) {
  const token = tokenStore.get();
  let res;
  try {
    res = await fetch(apiUrl(path), { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  } catch {
    throw new Error(
      import.meta.env.PROD && !API_BASE
        ? 'API is not configured. Set VITE_API_URL to the deployed backend URL.'
        : 'Cannot reach the server. Check your connection.',
    );
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && token) window.dispatchEvent(new Event('auth:expired'));
    throw Object.assign(new Error(data.error || 'Download failed'), { status: res.status });
  }
  const url = URL.createObjectURL(await res.blob());
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
