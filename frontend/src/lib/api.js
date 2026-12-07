// Small fetch wrapper for the backend API.
const BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
const TOKEN_KEY = 'akber_token';

function readToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

let token = readToken();

export function setToken(value) {
  token = value || '';
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage unavailable: the token lives in memory for this visit */
  }
}

export const hasToken = () => Boolean(token);

export class ApiError extends Error {
  constructor(status, code) {
    super(code || `HTTP ${status}`);
    this.status = status;
    this.code = code; // short machine code, translated in the UI (errors.*)
  }
}

function buildUrl(path, params) {
  const query = new URLSearchParams();
  Object.entries(params || {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '' && value !== false) query.set(key, value);
  });
  const qs = query.toString();
  return `${BASE}${path}${qs ? `?${qs}` : ''}`;
}

async function send(method, path, { json, form, params } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let body;
  if (form) body = form;
  else if (json !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(json);
  }
  let response;
  try {
    response = await fetch(buildUrl(path, params), { method, headers, body });
  } catch {
    throw new ApiError(0, 'network');
  }
  if (!response.ok) {
    let code = '';
    try {
      const data = await response.json();
      code = typeof data.detail === 'string' ? data.detail : 'validation';
    } catch {
      /* no JSON body */
    }
    if (response.status === 401 && token && code !== 'invalid_credentials') {
      setToken('');
      window.dispatchEvent(new Event('auth:expired'));
    }
    throw new ApiError(response.status, code);
  }
  return response;
}

async function json(method, path, options) {
  const response = await send(method, path, options);
  return response.json();
}

function filenameFrom(response, fallback) {
  const header = response.headers.get('Content-Disposition') || '';
  const utf = header.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf) {
    try {
      return decodeURIComponent(utf[1]);
    } catch {
      /* fall through */
    }
  }
  const plain = header.match(/filename="?([^";]+)"?/i);
  return plain ? plain[1] : fallback;
}

export const api = {
  get: (path, params) => json('GET', path, { params }),
  post: (path, body) => json('POST', path, { json: body ?? {} }),
  put: (path, body) => json('PUT', path, { json: body ?? {} }),
  del: (path) => json('DELETE', path),
  // multipart upload; `fields` may contain File objects
  upload(path, fields) {
    const form = new FormData();
    Object.entries(fields).forEach(([key, value]) => {
      if (value !== undefined && value !== null) form.append(key, value);
    });
    return json('POST', path, { form });
  },
  async photo(path) {
    const response = await send('GET', path);
    return response.blob();
  },
  // protected file download: fetched with the login token, then saved
  async download(path, params, fallbackName = 'download') {
    const response = await send('GET', path, { params });
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filenameFrom(response, fallbackName);
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  },
};

export const fileUrl = (id) => (id ? `${BASE}/api/public/files/${id}` : '');
