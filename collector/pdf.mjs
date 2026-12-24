// Bağımlılıksız, küçük bir PDF metin okuyucusu: her metin parçasını sayfadaki konumuyla döndürür.
// ÖSYM'nin kadro tabloları (Excel'den üretilmiş PDF) için yazıldı. Tablo sütunları konumdan ayrıldığı için
// "pdftotext" çıktısındaki satır kayması burada olmaz. Şifreli ya da taranmış (resim) PDF'leri okumaz.
import { inflateSync } from 'node:zlib';

const latin = (buf) => Buffer.from(buf).toString('latin1');

/** Nesne tablosunu kurar: doğrudan nesneler + sıkıştırılmış nesne akışları (ObjStm). */
function openPdf(bytes) {
  const buf = Buffer.from(bytes);
  const src = latin(buf);
  if (!src.startsWith('%PDF-')) throw new Error('PDF değil');
  if (/\/Encrypt\s+\d+\s+\d+\s+R/.test(src)) throw new Error('Şifreli PDF okunamıyor');
  const direct = new Map(); // nesne no → { start, end }
  const starts = [];
  for (const m of src.matchAll(/(?<!\d)(\d{1,7})\s+\d+\s+obj\b/g)) starts.push([Number(m[1]), m.index + m[0].length]);
  for (const [no, start] of starts) {
    const end = src.indexOf('endobj', start);
    direct.set(no, { start, end: end < 0 ? src.length : end });
  }

  const lengthOf = (dict) => {
    const ref = /\/Length\s+(\d+)\s+\d+\s+R/.exec(dict);
    if (ref) {
      const o = direct.get(Number(ref[1]));
      return o ? Number(/\d+/.exec(src.slice(o.start, o.end))?.[0]) : NaN;
    }
    return Number(/\/Length\s+(\d+)/.exec(dict)?.[1]);
  };
  const stream = (no) => {
    const o = direct.get(no);
    if (!o) return null;
    const k = src.indexOf('stream', o.start);
    if (k < 0) return null;
    const dict = src.slice(o.start, k);
    let from = k + 6;
    if (src[from] === '\r') from++;
    if (src[from] === '\n') from++;
    let len = lengthOf(dict);
    if (!Number.isFinite(len) || !/^\s*endstream/.test(src.slice(from + len, from + len + 20))) len = src.indexOf('endstream', from) - from;
    if (!(len >= 0)) return null;
    const raw = buf.subarray(from, from + len);
    if (!/\/Filter/.test(dict)) return { dict, data: raw };
    if (!/\/FlateDecode/.test(dict) || /\/DecodeParms|\/ASCII85Decode|\/LZWDecode/.test(dict)) return null;
    return { dict, data: inflateSync(raw) };
  };

  const packed = new Map(); // nesne no → sözlük metni
  for (const [no, o] of direct) {
    if (!/\/ObjStm/.test(src.slice(o.start, Math.min(o.end, o.start + 400)))) continue;
    const s = stream(no);
    if (!s) continue;
    const count = Number(/\/N\s+(\d+)/.exec(s.dict)?.[1]);
    const first = Number(/\/First\s+(\d+)/.exec(s.dict)?.[1]);
    const text = latin(s.data);
    const head = text.slice(0, first).trim().split(/\s+/).map(Number);
    for (let i = 0; i < count; i++) {
      const a = first + head[i * 2 + 1];
      const b = i + 1 < count ? first + head[i * 2 + 3] : text.length;
      packed.set(head[i * 2], text.slice(a, b));
    }
  }
  const dict = (no) => {
    if (packed.has(no)) return packed.get(no);
    const o = direct.get(no);
    if (!o) return '';
    const text = src.slice(o.start, o.end);
    const k = text.indexOf('stream');
    return k >= 0 ? text.slice(0, k) : text;
  };
  return { src, dict, stream };
}

const utf16 = (hex) => {
  let out = '';
  for (let i = 0; i + 4 <= hex.length; i += 4) out += String.fromCharCode(parseInt(hex.slice(i, i + 4), 16));
  return out;
};

/** ToUnicode eşlemesi: karakter kodu → metin. */
function readCMap(text) {
  const map = new Map();
  for (const block of text.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
    for (const m of block[1].matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g)) map.set(parseInt(m[1], 16), utf16(m[2]));
  }
  for (const block of text.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    for (const m of block[1].matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*(?:<([0-9A-Fa-f]+)>|\[([^\]]*)\])/g)) {
      const lo = parseInt(m[1], 16);
      const hi = Math.min(parseInt(m[2], 16), lo + 0xffff);
      if (m[3]) {
        const base = parseInt(m[3].slice(-4), 16);
        const pre = utf16(m[3].slice(0, -4));
        for (let c = lo; c <= hi; c++) map.set(c, pre + String.fromCharCode(base + c - lo));
      } else {
        const items = [...m[4].matchAll(/<([0-9A-Fa-f]+)>/g)].map((x) => utf16(x[1]));
        for (let c = lo; c <= hi && c - lo < items.length; c++) map.set(c, items[c - lo]);
      }
    }
  }
  return map;
}

const cp1252 = new TextDecoder('windows-1252');
const single = (code) => cp1252.decode(Uint8Array.of(code));

function loadFont(pdf, no) {
  const d = pdf.dict(no);
  const wide = /\/Type0/.test(d);
  const uni = /\/ToUnicode\s+(\d+)\s+\d+\s+R/.exec(d);
  const s = uni ? pdf.stream(Number(uni[1])) : null;
  const cmap = s ? readCMap(latin(s.data)) : null;
  return (bytes) => {
    let out = '';
    if (wide) for (let i = 0; i + 1 < bytes.length; i += 2) out += cmap?.get(bytes[i] * 256 + bytes[i + 1]) ?? '';
    else for (const b of bytes) out += cmap?.get(b) ?? single(b);
    return out;
  };
}

/** "(…)" dizgisini bayt dizisine çevirir; `at` açılış parantezinin yeridir. */
function literal(text, at) {
  const out = [];
  let depth = 1;
  let i = at + 1;
  for (; i < text.length; i++) {
    const ch = text[i];
    if (ch === '\\') {
      const n = text[++i];
      if (/[0-7]/.test(n)) {
        const oct = /^[0-7]{1,3}/.exec(text.slice(i, i + 3))[0];
        out.push(parseInt(oct, 8) & 255);
        i += oct.length - 1;
      } else if (n === '\r') { if (text[i + 1] === '\n') i++; } else if (n !== '\n') {
        out.push(({ n: 10, r: 13, t: 9, b: 8, f: 12 })[n] ?? n.charCodeAt(0));
      }
    } else if (ch === '(') { depth++; out.push(40); } else if (ch === ')') { if (--depth === 0) break; out.push(41); } else out.push(ch.charCodeAt(0));
  }
  return { bytes: out, end: i + 1 };
}

const hexBytes = (hex) => {
  const h = hex.replace(/\s+/g, '');
  const out = [];
  for (let i = 0; i < h.length; i += 2) out.push(parseInt(h.slice(i, i + 2).padEnd(2, '0'), 16));
  return out;
};

const mul = (m, n) => [
  m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3],
  m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3],
  m[4] * n[0] + m[5] * n[2] + n[4], m[4] * n[1] + m[5] * n[3] + n[5],
];

const TOKEN = /\s+|%[^\n\r]*|<<|>>|<([0-9A-Fa-f\s]*)>|\(|\[|\]|\/[^\s<>[\]()/%]*|[-+]?\d*\.?\d+|[A-Za-z'"*]+[0-9]?|./gy;

function readContent(text, fonts, page, out) {
  let ctm = [1, 0, 0, 1, 0, 0];
  const stack = [];
  let tm = ctm;
  let line = ctm;
  let leading = 0;
  let font = null;
  let size = 0;
  let args = [];
  const show = (parts) => {
    if (!font) return;
    let s = '';
    for (const p of parts) {
      if (Array.isArray(p)) s += font(p);
      else if (typeof p === 'number' && p < -180) s += ' '; // geniş aralık sözcük arasıdır
    }
    if (!s.trim()) return;
    const at = mul(tm, ctm);
    out.push({ page, x: at[4], y: at[5], size: Math.abs(size * at[3]) || Math.abs(size), text: s.replace(/\s+/g, ' ') });
  };
  const nextLine = (tx, ty) => { line = mul([1, 0, 0, 1, tx, ty], line); tm = line; };
  TOKEN.lastIndex = 0;
  let list = null;
  while (TOKEN.lastIndex < text.length) {
    const at = TOKEN.lastIndex;
    const m = TOKEN.exec(text);
    if (!m) break;
    const t = m[0];
    if (/^\s|^%/.test(t)) continue;
    const push = (v) => (list || args).push(v);
    if (t === '(') { const s = literal(text, at); push(s.bytes); TOKEN.lastIndex = s.end; continue; }
    if (m[1] !== undefined) { push(hexBytes(m[1])); continue; }
    if (t === '[') { list = []; continue; }
    if (t === ']') { if (list) args.push(list); list = null; continue; }
    if (t[0] === '/') { push(t.slice(1)); continue; }
    if (/^[-+.\d]/.test(t)) { push(Number(t)); continue; }
    if (t === '<<' || t === '>>') continue;
    const n = args.filter((a) => typeof a === 'number');
    switch (t) {
      case 'q': stack.push(ctm); break;
      case 'Q': ctm = stack.pop() || ctm; break;
      case 'cm': if (n.length >= 6) ctm = mul(n.slice(-6), ctm); break;
      case 'BT': tm = [1, 0, 0, 1, 0, 0]; line = tm; break;
      case 'Tf': font = fonts.get(args.find((a) => typeof a === 'string')) || null; size = n.at(-1) || 0; break;
      case 'TL': leading = n.at(-1) || 0; break;
      case 'Tm': if (n.length >= 6) { tm = n.slice(-6); line = tm; } break;
      case 'Td': nextLine(n.at(-2) || 0, n.at(-1) || 0); break;
      case 'TD': leading = -(n.at(-1) || 0); nextLine(n.at(-2) || 0, n.at(-1) || 0); break;
      case 'T*': nextLine(0, -leading); break;
      case 'Tj': show([args.at(-1)]); break;
      case 'TJ': show(args.at(-1) || []); break;
      case "'": case '"': nextLine(0, -leading); show([args.at(-1)]); break;
      default: break;
    }
    args = [];
  }
}

/**
 * PDF'deki metin parçalarını konumlarıyla döndürür (x sola, y alta göre; birim 1/72 inç).
 * @param {Uint8Array|Buffer} bytes
 * @returns {{ page: number, x: number, y: number, size: number, text: string }[]}
 */
export function pdfText(bytes) {
  const pdf = openPdf(bytes);
  const rootRef = /\/Root\s+(\d+)\s+\d+\s+R/.exec(pdf.src)?.[1];
  let root = rootRef ? pdf.dict(Number(rootRef)) : '';
  if (!/\/Pages/.test(root)) {
    // Çapraz başvuru akışı (PDF 1.5+): kök, akış sözlüğünde yazar
    const alt = [...pdf.src.matchAll(/\/Root\s+(\d+)\s+\d+\s+R/g)].map((m) => pdf.dict(Number(m[1]))).find((d) => /\/Pages/.test(d));
    root = alt || root;
  }
  const pages = [];
  const seen = new Set();
  const walk = (no, inherited) => {
    if (seen.has(no)) return;
    seen.add(no);
    const d = pdf.dict(no);
    const res = /\/Resources/.test(d) ? d : inherited;
    const kids = /\/Kids\s*\[([^\]]*)\]/.exec(d);
    if (kids) for (const k of kids[1].matchAll(/(\d+)\s+\d+\s+R/g)) walk(Number(k[1]), res);
    else pages.push({ dict: d, res });
  };
  const top = /\/Pages\s+(\d+)\s+\d+\s+R/.exec(root)?.[1];
  if (!top) throw new Error('PDF sayfa ağacı bulunamadı');
  walk(Number(top), '');

  const cache = new Map();
  const out = [];
  pages.forEach((p, i) => {
    let res = p.res;
    const ref = /\/Resources\s+(\d+)\s+\d+\s+R/.exec(res);
    if (ref) res = pdf.dict(Number(ref[1]));
    let block = /\/Font\s*<<([\s\S]*?)>>/.exec(res)?.[1] || '';
    const fref = /\/Font\s+(\d+)\s+\d+\s+R/.exec(res);
    if (!block && fref) block = pdf.dict(Number(fref[1]));
    const fonts = new Map();
    for (const m of block.matchAll(/\/([^\s/<>[\]()]+)\s+(\d+)\s+\d+\s+R/g)) {
      const no = Number(m[2]);
      if (!cache.has(no)) cache.set(no, loadFont(pdf, no));
      fonts.set(m[1], cache.get(no));
    }
    const contents = /\/Contents\s*(?:\[([^\]]*)\]|(\d+)\s+\d+\s+R)/.exec(p.dict);
    if (!contents) return;
    const nos = contents[2] ? [Number(contents[2])] : [...contents[1].matchAll(/(\d+)\s+\d+\s+R/g)].map((m) => Number(m[1]));
    const text = nos.map((no) => { const s = pdf.stream(no); return s ? latin(s.data) : ''; }).join('\n');
    readContent(text, fonts, i + 1, out);
  });
  return out;
}
