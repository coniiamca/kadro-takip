// Özel sektör ilan sitelerinin ortak akışı.
//  1. Arama sayfaları sırayla ve aralıklı okunur (site başına günde birkaç on istek; robots.txt'in izin verdiği sayfalar).
//  2. Başlığı hedef iş alanlarına girmeyen ilanlar atılır.
//  3. Yeni ilanların sayfası bir kez okunup şartlar (öğrenim, deneyim, dil…) çıkarılır; ilan metni saklanmaz.
//  4. Sonuç collector/cache/<kaynak>.json dosyasına yazılır; siteye ulaşılamayan taramalar bu kopyayı kullanır.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { classify, relDate } from '../jobs.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cacheUrl = (id) => new URL(`../cache/${id}.json`, import.meta.url);
const CACHE_MAX_AGE_DAYS = 3;
// Site isteği reddediyorsa (erişim engeli ya da hız sınırı) üstüne gidilmez: tarama orada durur
const REFUSED = /HTTP (?:401|403|429|503)/;

/** HTML'i, etiket sınırları "|" olacak biçimde düz metne çevirir (alan adı | değer çiftlerini okumak için). */
export function pipeText(html) {
  return String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<[^>]+>/g, '|')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;|&rsquo;|&lsquo;/gi, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&([cgiosu])(cedil|breve|uml|circ);/gi, (_, ch, kind) => ENTITY[`${ch}${kind.toLowerCase()}`] || ch)
    .replace(/\s+/g, ' ')
    .replace(/(?:\|\s*)+/g, '|')
    .trim();
}
const ENTITY = { ccedil: 'ç', Ccedil: 'Ç', ouml: 'ö', Ouml: 'Ö', uuml: 'ü', Uuml: 'Ü', gbreve: 'ğ', Gbreve: 'Ğ', icirc: 'î', ucirc: 'û', scedil: 'ş', Scedil: 'Ş' };

/** Sayfadaki JobPosting yapısal verisini (JSON-LD) döndürür; yoksa null. */
export function jobPosting(html) {
  for (const m of String(html || '').matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    if (!/JobPosting/.test(m[1])) continue;
    try {
      const data = JSON.parse(m[1].replace(/[\u0000-\u001f]+/g, ' '));
      const list = Array.isArray(data) ? data : [data];
      const job = list.find((d) => d && d['@type'] === 'JobPosting');
      if (job) return job;
    } catch {
      // Bozuk JSON: alanları tek tek ayıkla
      const pick = (key) => new RegExp(`"${key}"\\s*:\\s*"([^"]*)"`).exec(m[1])?.[1] || null;
      return { datePosted: pick('datePosted'), validThrough: pick('validThrough'), description: pick('description'), addressLocality: pick('addressLocality'), broken: true };
    }
  }
  return null;
}

/** İlanın kapanış tarihi yakınsa (3 hafta içinde) son gün sayılır; uzak tarihler sitenin yayın süresidir. */
export function nearDeadline(value, today, ctx) {
  const d = value ? ctx.parseTrDate(String(value)) : null;
  if (!d || d < today) return null;
  const days = (Date.parse(d) - Date.parse(today)) / 864e5;
  return days <= 21 ? d : null;
}

async function readCache(id) {
  try {
    const data = JSON.parse(await readFile(cacheUrl(id), 'utf8'));
    return { savedAt: data.savedAt || null, items: Array.isArray(data.items) ? data.items : [] };
  } catch {
    return { savedAt: null, items: [] };
  }
}

async function writeCache(id, today, items) {
  try {
    await mkdir(new URL('./', cacheUrl(id)), { recursive: true });
    await writeFile(cacheUrl(id), `${JSON.stringify({ savedAt: today, items }, null, 1)}\n`, 'utf8');
  } catch {
    // Önbellek yazılamazsa tarama yine de sürer
  }
}

/**
 * @param {object} ctx  toplayıcı bağlamı (fetchText, today, known…)
 * @param {object} def  { id, pages, parseList(html, url, ctx), parseDetail(html, card, ctx), gapMs, maxDetails, budgetMs }
 */
export async function collectJobs(ctx, def) {
  const started = Date.now();
  const gapMs = def.gapMs ?? 900;
  const budgetMs = def.budgetMs ?? 170000;
  const cache = await readCache(def.id);
  const cachedByUrl = new Map(cache.items.map((it) => [it.url, it]));

  // 1. Arama sayfaları
  const cards = new Map();
  let okPages = 0;
  let lastError = null;
  let refusedAt = null; // 'liste' | 'ayrıntı'
  let failed = 0;
  for (const url of def.pages) {
    if (Date.now() - started > budgetMs * 0.55) break;
    try {
      const html = await ctx.fetchText(url, { timeoutMs: 20000, retries: 0 });
      okPages++;
      for (const card of def.parseList(html, url, ctx)) {
        if (card?.key && card.title && card.url && !cards.has(card.key)) cards.set(card.key, card);
      }
    } catch (err) {
      lastError = err;
      if (REFUSED.test(String(err?.message))) { refusedAt = 'liste'; break; }
      // Site hiç yanıt vermiyorsa (ör. yalnızca Türkiye'den açılıyorsa) kalan sayfalar beklenmez
      if (!okPages && ++failed >= 2) break;
    }
    await sleep(gapMs);
  }
  if (!okPages) {
    const age = cache.savedAt ? (Date.parse(ctx.today) - Date.parse(cache.savedAt)) / 864e5 : Infinity;
    if (cache.items.length && age <= CACHE_MAX_AGE_DAYS) {
      console.log(`    ${def.id}: siteye ulaşılamadı (${lastError?.message || 'bilinmiyor'}); ${cache.savedAt} tarihli önbellek kullanıldı`);
      return Object.assign([...cache.items], { cachedAt: cache.savedAt });
    }
    throw lastError || new Error('Hiçbir sayfa okunamadı');
  }

  // 2. Hedef iş alanları ve Antalya
  const wanted = [...cards.values()].filter((c) => c.antalya && !c.disabled && classify(c.title));
  if (process.env.KADRO_DEBUG) {
    // Kuralları ayarlarken: hedef dışı sayılan Antalya ilanlarının başlıkları
    const skipped = [...cards.values()].filter((c) => c.antalya && !c.disabled && !classify(c.title)).map((c) => c.title);
    console.log(`    ${def.id} hedef dışı: ${[...new Set(skipped)].join(' ¦ ')}`);
  }

  // 3. Şartlar: önceki taramadan ya da önbellekten bilinenler yeniden okunmaz
  const items = [];
  const pending = [];
  for (const card of wanted) {
    const dates = relDate(card.dateText, ctx.today);
    const item = {
      idKey: `${def.id}:${card.key}`,
      title: card.title,
      institution: card.company || null,
      url: card.url,
      applyUrl: card.url,
      publishedAt: card.publishedAt || dates.publishedAt,
      deadline: dates.deadline,
      cities: ['Antalya'],
      sector: 'ozel',
      multiCity: card.multiCity === true,
      facts: { work: card.work || null, model: card.model || null, district: card.district || null, branch: card.branch || null },
    };
    const prev = ctx.known?.(card.url) || null;
    const cached = cachedByUrl.get(card.url) || null;
    const before = prev?.facts?.detail ? prev : cached?.facts?.detail ? cached : prev || cached;
    // "15+ gün" gibi üst sınırlı tarihte ilk görülen tarih korunur; yoksa ilan hep 15 günlük görünür
    if (dates.capped && before?.publishedAt && before.publishedAt < item.publishedAt) item.publishedAt = before.publishedAt;
    if (before?.facts?.detail) {
      item.facts = { ...before.facts, ...Object.fromEntries(Object.entries(item.facts).filter(([, v]) => v)) };
      if (!item.deadline && before.deadline && before.deadline >= ctx.today) item.deadline = before.deadline;
      if (!item.publishedAt && before.publishedAt) item.publishedAt = before.publishedAt;
    } else {
      pending.push({ card, item });
    }
    items.push(item);
  }
  pending.sort((a, b) => String(b.item.publishedAt || '').localeCompare(String(a.item.publishedAt || '')));
  const gone = new Set();
  let read = 0;
  for (const { card, item } of refusedAt ? [] : pending.slice(0, def.maxDetails ?? 40)) {
    if (Date.now() - started > budgetMs) break;
    try {
      const html = await ctx.fetchText(card.url, { timeoutMs: 20000, retries: 0 });
      const detail = def.parseDetail(html, card, ctx);
      if (detail?.gone) gone.add(item.idKey);
      else if (detail) {
        item.facts = { ...item.facts, ...Object.fromEntries(Object.entries(detail.facts || {}).filter(([, v]) => v != null && v !== false && !(Array.isArray(v) && !v.length))), detail: true };
        if (detail.deadline) item.deadline = detail.deadline;
        if (detail.publishedAt) item.publishedAt = detail.publishedAt;
        read++;
      }
    } catch (err) {
      // Ayrıntı okunamadı: ilan şartları bilinmeden listelenir, sonraki taramada yeniden denenir
      if (REFUSED.test(String(err?.message))) { refusedAt = 'ayrıntı'; break; }
    }
    await sleep(gapMs);
  }
  let out = items.filter((it) => !gone.has(it.idKey));
  if (refusedAt === 'liste') {
    // Arama sayfaları yarıda kesildi: görülemeyen ilanlar taze önbellekten tamamlanır, önbellek tarihi yenilenmez
    const age = cache.savedAt ? (Date.parse(ctx.today) - Date.parse(cache.savedAt)) / 864e5 : Infinity;
    const seen = new Set(out.map((it) => it.url));
    if (age <= CACHE_MAX_AGE_DAYS) out = [...out, ...cache.items.filter((it) => !seen.has(it.url))];
  }
  console.log(`    ${def.id}: ${okPages}/${def.pages.length} sayfa, ${cards.size} kart, ${out.length} hedef ilan, ${read} yeni ayrıntı${refusedAt ? `, site ${refusedAt} aşamasında isteği reddetti (${lastError?.message || 'HTTP'})` : ''} (${Math.round((Date.now() - started) / 1000)} sn)`);
  if (out.length && refusedAt !== 'liste') await writeCache(def.id, ctx.today, out);
  return out;
}
