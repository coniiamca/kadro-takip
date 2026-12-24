// Eleman.net — özel sektör ilanları. Antalya için pozisyon sayfaları ve en yeni ilanlar sayfası okunur.
import { collectJobs, pipeText, jobPosting, nearDeadline } from './ozel.mjs';
import { analyzeText } from '../jobs.mjs';

export const id = 'elemannet';
export const name = 'Eleman.net';
export const homepage = 'https://www.eleman.net/is-ilanlari/antalya';
export const sector = 'ozel';
export const timeoutMs = 280000;

const BASE = 'https://www.eleman.net';
const SLUGS = [
  '', 'sekreter', 'yonetici-asistani', 'tip-sekreteri', 'buro-elemani', 'ofis-elemani', 'on-muhasebe-elemani',
  'muhasebe-elemani', 'resepsiyonist', 'musteri-hizmetleri', 'rezervasyon-elemani', 'halkla-iliskiler-elemani',
];
const PAGES = [
  ...SLUGS.map((s) => `${BASE}/is-ilanlari/antalya${s ? `/${s}` : ''}`),
  // Genel Antalya listesinin sonraki sayfaları (30'ar ilan)
  ...[2, 3, 4].map((p) => `${BASE}/is-ilanlari/antalya?sy=${p}`),
  { url: `${BASE}/is-ilanlari/home-office`, remote: true },
];

export function parseList(html, _url, ctx) {
  const out = [];
  for (const m of String(html).matchAll(/id="ilan_id_(\d+)"[^>]*>([\s\S]*?)<\/a>/g)) {
    const [, key, body] = m;
    const href = /href="(https:\/\/www\.eleman\.net\/is-ilani\/[^"]+)"/.exec(body)?.[1];
    const title = /<h3[^>]*>\s*([^<]+)/.exec(body)?.[1];
    if (!href || !title) continue;
    const loc = ctx.cleanText(/hgi-location-01"><\/i>\s*([^<]+)/.exec(body)?.[1] || '');
    const parts = loc.split(/\s+-\s+/).map((s) => s.trim()).filter(Boolean);
    out.push({
      key,
      url: href,
      title: ctx.cleanText(title),
      company: ctx.cleanText(/hgi-corporate"><\/i>\s*([^<]+)/.exec(body)?.[1] || ''),
      antalya: /antalya/.test(ctx.fold(loc)),
      district: parts.length >= 2 && !/tum ilceler/.test(ctx.fold(parts[1])) ? parts[1] : null,
      dateText: '',
    });
  }
  return out;
}

export function parseDetail(html, _card, ctx) {
  const job = jobPosting(html);
  if (!job) return /ilan yayindan kaldirilmis|ilan bulunamadi|suresi dolmus/.test(ctx.fold(pipeText(html))) ? { gone: true } : null;
  // <br> madde sınırıdır: "tercihen" bağlamı madde içinde aranır
  const plain = (v) => ctx.cleanText(ctx.cleanText(String(v || '').replace(/&lt;br\s*\/?&gt;|<br\s*\/?>/gi, ' | ')));
  const facts = analyzeText(`${plain(job.description)} | ${plain(job.qualifications)}`);
  const text = pipeText(html);
  const age = /\|(\d{2})\s*-\s*(\d{2}) arası\|/.exec(text);
  if (age && !facts.age) facts.age = [Number(age[1]), Number(age[2])];
  if (/\|Erkek\|/.test(text) && !/Kadın veya Erkek/.test(text)) facts.male = true;
  if (typeof job.employmentType === 'string' && job.employmentType) facts.work = job.employmentType;
  return {
    facts,
    publishedAt: job.datePosted ? ctx.parseTrDate(String(job.datePosted)) : null,
    until: job.validThrough || null,
    deadline: nearDeadline(job.validThrough, ctx.today, ctx),
  };
}

export const fetchListings = (ctx) => collectJobs(ctx, { id, pages: PAGES, parseList, parseDetail, gapMs: 900, maxDetails: 30 });
