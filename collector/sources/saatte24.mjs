// 24 Saatte İş — özel sektör ilanları (robots.txt tüm sayfalara izin veriyor).
import { collectJobs, jobPosting, nearDeadline, pipeText } from './ozel.mjs';
import { analyzeText } from '../jobs.mjs';

export const id = 'saatte24';
export const name = '24 Saatte İş';
export const homepage = 'https://www.24saatteis.com/is-ilanlari/antalya';
export const sector = 'ozel';
export const timeoutMs = 200000;

const BASE = 'https://www.24saatteis.com';
const PAGES = [
  `${BASE}/is-ilanlari/antalya`,
  ...['ofis-calisani', 'muhasebe-personeli', 'cagri-merkezi-calisani', 'resepsiyonist'].map((s) => `${BASE}/is-ilanlari/${s}/antalya`),
];

export function parseList(html, _url, ctx) {
  const out = [];
  for (const [art] of String(html).matchAll(/<article[\s\S]*?<\/article>/g)) {
    const href = /href="(\/is-ilani\/[a-z0-9-]+\/([a-z0-9-]+)\/([0-9a-f-]{36}))"/.exec(art);
    const title = ctx.cleanText(/<h2[^>]*>([\s\S]*?)<\/h2>/.exec(art)?.[1] || '');
    if (!href || !title) continue;
    const texts = [...art.matchAll(/<p[^>]*>([^<]{2,90})<\/p>/g)].map((m) => ctx.cleanText(m[1]));
    const place = texts.find((t) => /, ?Antalya$/.test(t)) || '';
    out.push({
      key: href[3],
      url: BASE + href[1],
      title: title.replace(/\s+(?:Aranıyor|Arıyoruz|Arıyorum)[.!]*$/u, ''),
      company: texts.find((t) => t !== place) || '',
      antalya: href[2] === 'antalya',
      district: place.split(',')[0].trim() || null,
    });
  }
  return out;
}

export function parseDetail(html, _card, ctx) {
  const job = jobPosting(html);
  if (!job) return null;
  const facts = analyzeText(pipeText(job.description || ''));
  const months = Number(job.experienceRequirements?.monthsOfExperience);
  if (months > 0) { facts.exp = 'var'; facts.expYears = Math.max(1, Math.round(months / 12)); }
  return {
    facts,
    publishedAt: job.datePosted ? ctx.parseTrDate(String(job.datePosted)) : null,
    until: job.validThrough || null,
    deadline: nearDeadline(job.validThrough, ctx.today, ctx),
  };
}

export const fetchListings = (ctx) => collectJobs(ctx, { id, pages: PAGES, parseList, parseDetail, gapMs: 1200, maxDetails: 25 });
