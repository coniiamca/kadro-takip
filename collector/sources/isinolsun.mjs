// İşin Olsun (isinolsun.com) — özel sektör ilanları. Antalya için pozisyon sayfaları okunur.
import { collectJobs, pipeText } from './ozel.mjs';
import { analyzeText } from '../jobs.mjs';

export const id = 'isinolsun';
export const name = 'İşin Olsun';
export const homepage = 'https://isinolsun.com/is-ilanlari/antalya';
export const sector = 'ozel';
export const timeoutMs = 280000;

const BASE = 'https://isinolsun.com';
const SLUGS = [
  'sekreter', 'tibbi-sekreter', 'asistan', 'ofis-elemani', 'ofis-gorevlisi', 'buro-elemani', 'idari-personel',
  'muhasebe', 'on-muhasebe-elemani', 'resepsiyonist', 'musteri-temsilcisi', 'danisma-gorevlisi', 'banko-elemani',
  'insan-kaynaklari-elemani', 'rezervasyon-elemani', 'satis-destek-temsilcisi', 'operasyon-gorevlisi',
];
const PAGES = SLUGS.map((s) => `${BASE}/is-ilanlari/antalya-${s}`);

export function parseList(html, _url, ctx) {
  const out = [];
  for (const m of String(html).matchAll(/<article[^>]*data-job-id="([A-Za-z0-9]{12,})"[^>]*>([\s\S]*?)<\/article>/g)) {
    const [, key, body] = m;
    const link = /<a[^>]*href="(\/is-ilani\/[^"]+)"[^>]*>([^<]+)<\/a>/.exec(body);
    if (!link) continue;
    const company = /data-preview="company"[^>]*>([\s\S]*?)<\/p>/.exec(body)?.[1] || '';
    const address = /data-preview="address"[^>]*>([^<]*)</.exec(body)?.[1] || '';
    const city = /data-city="([^"]*)"/.exec(body)?.[1] || '';
    const parts = ctx.cleanText(address).split(',').map((s) => s.trim()).filter(Boolean);
    out.push({
      key,
      url: BASE + link[1],
      title: ctx.cleanText(link[2]),
      company: ctx.cleanText(company.replace(/<em[\s\S]*?<\/em>/g, ' ')),
      antalya: /antalya/.test(ctx.fold(`${city} ${address}`)),
      district: parts.length >= 2 ? parts[parts.length - 2] : null,
      dateText: /data-card-status[^>]*>([^<]+)</.exec(body)?.[1] || '',
      work: ctx.cleanText(/_tags"[^>]*>\s*<span[^>]*>([^<]+)</.exec(body)?.[1] || '') || null,
    });
  }
  return out;
}

export function parseDetail(html, _card, ctx) {
  const text = pipeText(html);
  const from = text.indexOf('|İş Tanımı|');
  if (from < 0) return /ilan yayinda degil|ilan bulunamadi|yayindan kaldirildi/.test(ctx.fold(text)) ? { gone: true } : null;
  const to = text.indexOf('|Çalışma Türü|', from);
  const facts = analyzeText(text.slice(from, to > from ? to : from + 6000));
  const work = /\|Çalışma Türü\|([^|]+)\|/.exec(text)?.[1];
  if (work) facts.work = work.trim();
  return { facts };
}

export const fetchListings = (ctx) => collectJobs(ctx, { id, pages: PAGES, parseList, parseDetail, gapMs: 3000, maxDetails: 20, budgetMs: 200000 });
