// SecretCV — özel sektör ilanları. Antalya için pozisyon sayfaları okunur.
// Arama sonuçlarına başka illerin ilanları da karışır; yalnızca kartında Antalya yazanlar alınır.
import { collectJobs, pipeText, jobPosting, nearDeadline } from './ozel.mjs';
import { analyzeText, eduLevels } from '../jobs.mjs';

export const id = 'secretcv';
export const name = 'SecretCV';
export const homepage = 'https://www.secretcv.com/is-ilanlari/antalya-is-ilanlari';
export const sector = 'ozel';
export const timeoutMs = 280000;

const BASE = 'https://www.secretcv.com';
const SLUGS = [
  'sekreter', 'yonetici-asistani', 'ofis-elemani', 'buro-elemani', 'tibbi-sekreter', 'muhasebe-elemani',
  'on-muhasebe-elemani', 'resepsiyonist', 'musteri-temsilcisi', 'insan-kaynaklari', 'hasta-danismani',
];
const PAGES = [
  ...SLUGS.map((s) => `${BASE}/is-ilanlari/antalya-${s}-is-ilanlari`),
  { url: `${BASE}/is-ilanlari/home-office-is-ilanlari`, remote: true },
];

export function parseList(html, _url, ctx) {
  const out = [];
  const chunks = String(html).split('data-job-detail-link').slice(1);
  for (const chunk of chunks) {
    const head = /^[^>]*href="(https:\/\/www\.secretcv\.com\/[^"]*?-(\d{5,}))"[^>]*>\s*([^<]+)</.exec(chunk);
    if (!head) continue;
    const card = chunk.slice(0, 2500);
    const city = /bi-geo-alt-fill"><\/i>\s*([^<]+)</.exec(card)?.[1] || '';
    const district = /bi-building"><\/i>\s*([^<]+)</.exec(card)?.[1] || '';
    out.push({
      key: head[2],
      url: head[1],
      title: ctx.cleanText(head[3]),
      company: ctx.cleanText(/class="company\s*"[^>]*>\s*([^<]+)</.exec(card)?.[1] || ''),
      antalya: /antalya/.test(ctx.fold(city)),
      district: ctx.cleanText(district) || null,
      dateText: (/İlan Tarihi:\s*([^<]+)</.exec(card)?.[1] || '').trim(),
    });
  }
  return out;
}

export function parseDetail(html, card, ctx) {
  const job = jobPosting(html);
  const text = pipeText(html);
  if (!job && !/İş Açıklaması/.test(text)) return null;
  const city = job?.jobLocation?.address?.addressLocality || job?.addressLocality || /\|Şehirler\s*\|([^|]+)\|/.exec(text)?.[1] || '';
  if (city && !card?.remote && !/antalya/.test(ctx.fold(city))) return { gone: true };
  const from = text.indexOf('İş Açıklaması');
  const to = text.indexOf('İlanı Şikayet Et', from);
  const body = from >= 0 ? text.slice(from, to > from ? to : from + 6000) : `${job?.description || ''} ${job?.qualifications || ''}`;
  const facts = analyzeText(body);
  const edu = eduLevels(/Eğitim Seviyesi\s*\|\s*([^|]+)/.exec(text)?.[1]);
  if (edu) facts.edu = edu;
  const work = /İstihdam Türü\s*\|\s*([^|]+)/.exec(text)?.[1];
  if (work) facts.work = work.trim();
  const branch = /\|Sektör\s*\|\s*([^|]+)\|/.exec(text)?.[1];
  if (branch) facts.branch = branch.trim();
  return {
    facts,
    publishedAt: job?.datePosted ? ctx.parseTrDate(String(job.datePosted)) : null,
    until: job?.validThrough || null,
    deadline: nearDeadline(job?.validThrough, ctx.today, ctx),
  };
}

export const fetchListings = (ctx) => collectJobs(ctx, { id, pages: PAGES, parseList, parseDetail, gapMs: 1200, maxDetails: 30 });
