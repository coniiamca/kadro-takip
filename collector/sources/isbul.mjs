// isbul.net — İŞKUR izinli özel istihdam bürosu. Site, yazılım ajanları için açık bir arayüz yayımlıyor
// (robots.txt: Allow /api/agent; tanımı /api/agent/openapi.json). Yalnızca o arayüz kullanılır; ilan sitenin
// kendi sayfasına bağlanır ve ilan metni saklanmaz.
import { collectJobs, nearDeadline } from './ozel.mjs';
import { analyzeText, eduLevels, expField } from '../jobs.mjs';

export const id = 'isbul';
export const name = 'isbul.net';
export const homepage = 'https://www.isbul.net/is-ilanlari/antalya';
export const sector = 'ozel';
export const timeoutMs = 240000;

const API = 'https://www.isbul.net/api/agent/jobs';
const PAGES = [
  ...[1, 2, 3, 4, 5].map((p) => `${API}?city=antalya&per_page=25&page=${p}`),
  ...['home office', 'evden', 'uzaktan'].map((q) => `${API}?q=${encodeURIComponent(q)}&per_page=25&page=1`),
];

/** "30000 - 35000" → "30.000–35.000 TL" */
export function salaryText(value) {
  const nums = (String(value || '').match(/\d[\d.]*/g) || []).map((n) => Number(n.replace(/\./g, ''))).filter((n) => n >= 5000 && n < 1e6);
  if (!nums.length) return null;
  const fmt = (n) => n.toLocaleString('tr-TR');
  return `${nums.length > 1 && nums[0] !== nums[1] ? `${fmt(nums[0])}–${fmt(nums[1])}` : fmt(nums[0])} TL`;
}

function json(text) {
  try { return JSON.parse(text); } catch { return null; }
}

export function parseList(text, _url, ctx) {
  const rows = json(text)?.data;
  if (!Array.isArray(rows)) throw new Error('Beklenmeyen yanıt');
  return rows.filter((r) => r?.slug && r.title && /^https:\/\/www\.isbul\.net\//.test(r.url || '')).map((r) => {
    const local = /antalya/.test(ctx.fold(r.city || ''));
    const anywhere = !r.city; // il yazmayan ilan ülke geneli açılmıştır
    return {
      key: r.slug,
      url: r.url,
      // "Muratpaşa, Antalya - Gündüzlü Ofis Personeli Arıyorum" → konum zaten ayrı alanda
      title: ctx.cleanText(r.title).replace(/^[\p{L}]+, Antalya\s*[-–]\s*/u, '').replace(/^Antalya\s*\/\s*[\p{L}]+'[dt][ae]\s+/u, '').replace(/\s+(?:Arıyorum|Arıyoruz|Aranıyor)[.!]*$/u, ''),
      company: ctx.cleanText(r.company || ''),
      antalya: local || anywhere,
      multiCity: anywhere,
      district: r.district && !/^merkez$/i.test(r.district) ? r.district : null,
      work: r.work_type || null,
      branch: r.sector || null,
      salary: salaryText(r.salary),
      publishedAt: r.published_at ? String(r.published_at).slice(0, 10) : null,
    };
  });
}

export function parseDetail(text, card, ctx) {
  const d = json(text)?.data;
  if (!d) return null;
  if (d.is_open === false) return { gone: true };
  const facts = analyzeText(d.description || '');
  const edu = eduLevels(d.education_level);
  if (edu) facts.edu = edu;
  const exp = expField(d.experience_level);
  if (exp.exp) { facts.exp = exp.exp; facts.expYears = exp.expYears; }
  // Sitenin kendi unvan alanı başlıktan güvenilirdir ("Ofis Personeli" → "Çay Servis ve Temizlik Elemanı")
  const pos = ctx.fold(d.position || '');
  if (/(?<![a-z])cay(?![a-z])|temizlik|ocakci/.test(pos)) facts.service = true;
  if (/satis|pazarlama/.test(pos)) facts.sales = true;
  const salary = salaryText(d.salary) || card?.salary;
  if (salary) facts.salary = salary;
  if (d.vacancy_count > 1) facts.count = d.vacancy_count;
  return { facts, until: d.expires_at || null, publishedAt: d.published_at ? String(d.published_at).slice(0, 10) : null, deadline: nearDeadline(d.expires_at, ctx.today, ctx) };
}

export const fetchListings = (ctx) =>
  collectJobs(ctx, { id, pages: PAGES, parseList, parseDetail, detailUrl: (card) => `${API}/${encodeURIComponent(card.key)}`, gapMs: 700, maxDetails: 40 });
