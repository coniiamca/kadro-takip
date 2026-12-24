// Zaman aşımlı, karakter kümesine duyarlı basit HTTP yardımcıları.
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function pickCharset(contentType, bytes) {
  const fromHeader = /charset=["']?([\w-]+)/i.exec(contentType || '');
  if (fromHeader) return fromHeader[1];
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 2048));
  const fromMeta = /<meta[^>]+charset=["']?([\w-]+)/i.exec(head) || /encoding=["']([\w-]+)["']/i.exec(head);
  return fromMeta ? fromMeta[1] : 'utf-8';
}

function decode(bytes, charset) {
  const name = String(charset || 'utf-8').toLowerCase().replace('iso-8859-9', 'windows-1254');
  try {
    return new TextDecoder(name).decode(bytes);
  } catch {
    return new TextDecoder('utf-8').decode(bytes);
  }
}

async function request(url, { method = 'GET', headers = {}, body, timeoutMs = 25000, retries = 1 } = {}, read) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        method,
        body,
        redirect: 'follow',
        signal: AbortSignal.timeout(timeoutMs),
        headers: {
          'User-Agent': UA,
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,application/json;q=0.8,*/*;q=0.7',
          'Accept-Language': 'tr-TR,tr;q=0.9,en;q=0.5',
          ...headers,
        },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return read(res, new Uint8Array(await res.arrayBuffer()));
    } catch (err) {
      lastError = err;
      if (attempt < retries) await new Promise((r) => setTimeout(r, 1500));
    }
  }
  const reason = lastError?.name === 'TimeoutError' ? `Zaman aşımı (${Math.round(timeoutMs / 1000)} sn)` : lastError?.message || String(lastError);
  throw new Error(reason);
}

export const fetchText = (url, opts) => request(url, opts, (res, bytes) => decode(bytes, pickCharset(res.headers.get('content-type'), bytes)));

/** İkili dosya (ör. PDF) indirir. */
export const fetchBytes = (url, opts) => request(url, opts, (_res, bytes) => bytes);

export async function fetchJson(url, opts = {}) {
  const text = await fetchText(url, { ...opts, headers: { Accept: 'application/json, text/plain, */*', ...(opts.headers || {}) } });
  return JSON.parse(text);
}

/** Aynı anda en çok `limit` iş çalıştırır; hataları null olarak döndürür. */
export async function mapLimit(items, limit, fn) {
  const out = new Array(items.length).fill(null);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      try {
        out[i] = await fn(items[i], i);
      } catch {
        out[i] = null;
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

export function absoluteUrl(href, base) {
  try {
    return new URL(href, base).toString();
  } catch {
    return null;
  }
}
