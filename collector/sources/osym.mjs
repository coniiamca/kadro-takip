// ÖSYM duyuruları — KPSS merkezi yerleştirme (tercih) dönemleri.
// Dönem açıldığında kılavuz sayfasındaki "Tablo-1 (ortaöğretim)" PDF'i okunur ve seçili ildeki kadrolar
// kodlarıyla çıkarılır. Tablo okunamazsa kayıt yalnızca "kontrol et" diye duyurulur; varsayımla "uygun" denmez.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { pdfText } from '../pdf.mjs';
import { fold, PROVINCES } from '../normalize.mjs';

export const id = 'osym';
export const name = 'ÖSYM Duyurular';
export const homepage = 'https://www.osym.gov.tr/Duyurular/Index';
export const tier = 'resmi';

const MAX_AGE_DAYS = 21;
const TAG_RE = /<a\b[^>]*class="[^"]*duyuru-list-item[^"]*"[^>]*>/g;
const CACHE = new URL('../cache/osym.json', import.meta.url);
const APPLY = 'https://ais.osym.gov.tr/';

// Lise düzeyinde nitelik kodları: 2001 herhangi bir alan, 2015 büro yönetimi alanı
const OPEN_CODES = new Set(['2001', '2015']);
const CONDITIONS = { 6262: 'temizlik', 7302: 'şoför', 7248: 'vardiyalı', 6514: 'D sınıfı ehliyet' };
const OFFICE_RE = /buro|memur|katip|sekreter|veri hazirlama|isletmeni/;

const attr = (tag, key) => new RegExp(`\\s${key}="([^"]*)"`).exec(tag)?.[1] || '';
const ageDays = (today, date) => Math.round((Date.parse(today) - Date.parse(date)) / 864e5);
const title1 = (s) => String(s || '').toLocaleLowerCase('tr').replace(/(^|[\s(/-])(\p{L})/gu, (_, a, b) => a + b.toLocaleUpperCase('tr')).replace(/ Ve /g, ' ve ');
const PROVINCE_KEYS = new Set(PROVINCES.map((p) => fold(p)));

/** Konumlu metin parçalarından kadro satırlarını kurar. Satır, 9 haneli ÖSYM koduyla başlar. */
export function tableRows(cells) {
  const nitX = cells.find((c) => /^Nit1$/i.test(c.text.trim()))?.x ?? 705;
  const lines = new Map();
  for (const c of cells) {
    const key = `${c.page}:${Math.round(c.y)}`;
    if (!lines.has(key)) lines.set(key, []);
    lines.get(key).push({ x: c.x, t: c.text.trim() });
  }
  const rows = [];
  for (const line of lines.values()) {
    line.sort((a, b) => a.x - b.x);
    if (!/^\d{9}$/.test(line[0]?.t || '')) continue;
    const nits = line.filter((c) => c.x >= nitX - 8 && /^\d{4}$/.test(c.t)).map((c) => c.t);
    const left = line.filter((c) => c.x < nitX - 8);
    const ilAt = left.findIndex((c, i) => i >= 3 && PROVINCE_KEYS.has(fold(c.t)));
    if (ilAt < 0 || !nits.length) continue;
    rows.push({
      code: line[0].t, inst: left[2]?.t || '', kind: left[3]?.t || '', title: left[ilAt - 1].t,
      il: left[ilAt].t, ilce: left[ilAt + 1]?.t || '', count: Number(left.at(-1).t) || 1, nits,
    });
  }
  return rows;
}

/** Seçili ildeki satırları arayüzün kadro biçimine çevirir; önce sana açık olanlar. */
export function rowsToRoles(rows, il) {
  const roles = rows.filter((r) => fold(r.il) === fold(il)).map((r) => {
    const edu = r.nits.filter((n) => /^2/.test(n));
    const open = edu.some((n) => OPEN_CODES.has(n));
    const notes = r.nits.map((n) => CONDITIONS[n]).filter(Boolean);
    const main = notes.find((n) => n === 'temizlik' || n === 'şoför');
    return {
      name: `${title1(r.title)}${main ? ` (${main})` : ''} · ${title1(r.inst).replace(/ (Genel Müdürlüğü|Başkanlığı)$/, '')}`,
      count: r.count, level: 'lise', local: open ? r.count : null, code: r.code, notes,
      fit: !open ? 'kapali' : OFFICE_RE.test(fold(r.title)) ? 'hedef' : 'acik',
      places: [/tum ilceler|merkez/.test(fold(r.ilce)) ? `${title1(r.il)}${fold(r.ilce) === 'merkez' ? ' Merkez' : ''}` : title1(r.ilce)],
    };
  });
  const rank = { hedef: 0, acik: 1, kapali: 2 };
  return roles.sort((a, b) => rank[a.fit] - rank[b.fit]);
}

async function cached() {
  try { return JSON.parse(await readFile(CACHE, 'utf8')); } catch { return {}; }
}

/** Duyuru sayfasından kılavuza, oradan Tablo-1 PDF'ine gider. */
async function readTable(ctx, noticeUrl, period) {
  const cache = await cached();
  if (cache[period]?.roles) return cache[period];
  const notice = await ctx.fetchText(noticeUrl, { timeoutMs: 20000 });
  const text = ctx.cleanText(notice);
  const deadline = ctx.findDeadline(text)?.date || null;
  const deadlineTime = deadline && /23[.:]59/.test(text) ? '23:59' : null;
  const guideHref = [...notice.matchAll(/href="([^"]*tercih-kilavuzu[^"]*)"/g)].map((m) => m[1])[0];
  if (!guideHref) return { deadline, roles: null };
  const guide = await ctx.fetchText(ctx.absoluteUrl(guideHref, noticeUrl), { timeoutMs: 20000 });
  const pdfHref = [...guide.matchAll(/href="([^"]+\.pdf)"/g)].map((m) => m[1]).find((h) => /tablo-?1[^/]*ortaogretim/i.test(h));
  if (!pdfHref) return { deadline, roles: null };
  const rows = tableRows(pdfText(await ctx.fetchBytes(ctx.absoluteUrl(pdfHref, noticeUrl), { timeoutMs: 40000 })));
  if (rows.length < 5) return { deadline, roles: null };
  const entry = { deadline, deadlineTime, total: rows.length, roles: rowsToRoles(rows, 'Antalya'), table: ctx.absoluteUrl(pdfHref, noticeUrl) };
  try {
    await mkdir(new URL('./', CACHE), { recursive: true });
    await writeFile(CACHE, `${JSON.stringify({ [period]: entry }, null, 1)}\n`, 'utf8');
  } catch { /* önbellek yazılamazsa tarama sürer */ }
  return entry;
}

function describe(period, table, puan) {
  const open = (table?.roles || []).filter((r) => r.fit !== 'kapali');
  const office = open.filter((r) => r.fit === 'hedef');
  const base = { scope: 'ulusal', cities: [], positions: [], tags: ['ÖSYM yerleştirme', 'P94'] };
  if (!table?.roles) {
    return { fixed: { ...base, level: 'incele', score: 60, reasons: ['ÖSYM’nin KPSS yerleştirme duyurusu'], warnings: ['Kadro tablosu otomatik okunamadı; kılavuzdaki Tablo-1’den Antalya kadrolarına bakın'] } };
  }
  if (!open.length) {
    return { roles: table.roles, fixed: { ...base, level: 'incele', score: 34, reasons: [`KPSS-${period} lise tablosu okundu`], warnings: ['Antalya’da nitelik kodunuza (2001 ya da 2015) açık kadro yok'] } };
  }
  const n = open.reduce((s, r) => s + (r.count || 1), 0);
  return {
    roles: table.roles,
    headcount: n,
    fixed: {
      ...base, scope: 'antalya', cities: ['Antalya'], level: 'uygun', score: office.length ? 98 : 88,
      reasons: [`P94 puanıyla (${puan}) sınavsız ve mülakatsız tercih yapılabiliyor`, `Antalya’da size açık ${open.length} kadro kodu, ${n} kişilik kontenjan var`],
      warnings: [
        ...(office.length ? [] : ['Bu dönem Antalya’da lise düzeyinde büro kadrosu yok']),
        'Bir kadroya yerleşen aday aynı KPSS puanını sonraki alımlarda kullanamaz; kılavuzdan doğrulayın',
        'Kodları tercih ekranında kılavuzdaki Tablo-1 ile karşılaştırın',
      ],
    },
  };
}

export async function fetchListings(ctx) {
  const html = await ctx.fetchText(homepage, { timeoutMs: 20000, retries: 2 });
  const tags = html.match(TAG_RE) || [];
  if (!tags.length) throw new Error('Duyuru listesi okunamadı (sayfa yapısı değişmiş olabilir)');

  const byPeriod = new Map();
  for (const tag of tags) {
    const title = ctx.cleanText(attr(tag, 'title'));
    const href = attr(tag, 'href').replace(/&amp;/g, '&');
    const f = ctx.fold(title);
    const m = /kpss[\s-]*(20\d\d)\s*\/\s*([12])/.exec(f);
    // Yalnızca tercih alma duyurusu: sonuç, kılavuz düzeltmesi ve alan sınavları tek başına kayıt olmaz
    if (!m || !href || !/tercih/.test(f) || /sonuc|oabt|dhbt|ogretmen/.test(f)) continue;
    const publishedAt = ctx.parseTrDate(ctx.cleanText(attr(tag, 'data-search-text')));
    if (publishedAt && ageDays(ctx.today, publishedAt) > MAX_AGE_DAYS) continue;
    const period = `${m[1]}/${m[2]}`;
    const url = ctx.absoluteUrl(href.replace(/^\/\//, 'https://'), 'https://www.osym.gov.tr/');
    const taking = /tercih alinmasi|tercihlerin alinmasi|tercih islemleri/.test(f);
    if (!byPeriod.has(period) || (taking && !byPeriod.get(period).taking)) byPeriod.set(period, { period, url, publishedAt, taking });
  }

  const items = [];
  for (const { period, url, publishedAt } of byPeriod.values()) {
    let table = null;
    try { table = await readTable(ctx, url, period); } catch (err) { console.log(`    osym: KPSS-${period} tablosu okunamadı (${err.message})`); }
    const d = describe(period, table, ctx.profile?.puan ?? '');
    items.push({
      idKey: `osym:kpss-${period}`, central: period, centralEvent: true,
      title: `KPSS-${period} Merkezi Yerleştirme Tercihleri`, institution: 'ÖSYM',
      url, officialUrl: url, applyUrl: APPLY, publishedAt, deadline: table?.deadline || null, deadlineTime: table?.deadlineTime || null,
      summary: table?.roles ? `ÖSYM’nin lise tablosu (Tablo-1) okundu: ${table.total || ''} satırdan Antalya’ya ait ${table.roles.length} kadro kodu aşağıda.` : '',
      roles: d.roles, headcount: d.headcount, fixed: d.fixed,
    });
  }
  return items;
}
