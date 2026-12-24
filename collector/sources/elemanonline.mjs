// elemanonline.com.tr — özel sektör ilanları. Site verisini sayfadaki __NEXT_DATA__ içinde düzenli alanlarla verir;
// robots.txt bütün sayfalara izin verir. Antalya listesi 10'arlı sayfalar hâlindedir.
import { collectJobs } from './ozel.mjs';
import { analyzeText, isRemote } from '../jobs.mjs';

export const id = 'elemanonline';
export const name = 'Eleman Online';
export const homepage = 'https://www.elemanonline.com.tr/is-ilanlari/antalya';
export const sector = 'ozel';
export const timeoutMs = 200000;

const BASE = 'https://www.elemanonline.com.tr';
const PAGES = [1, 2, 3, 4, 5, 6].map((p) => `${BASE}/is-ilanlari/antalya${p > 1 ? `?page=${p}` : ''}`);

function pageProps(html) {
  try {
    return JSON.parse(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(String(html))[1]).props.pageProps || null;
  } catch {
    return null;
  }
}
const day = (v) => (/^\d{4}-\d{2}-\d{2}/.test(String(v || '')) ? String(v).slice(0, 10) : null);
const pay = (v) => (Number(v) >= 5000 && Number(v) < 1e6 ? `${Number(v).toLocaleString('tr-TR')} TL` : null);

export function parseList(html, _url, ctx) {
  const jobs = pageProps(html)?.jobs?.jobs;
  return (Array.isArray(jobs) ? jobs : []).filter((j) => j?._id && j.position && /^\/is-ilani\//.test(j.slug || '')).map((j) => {
    const loc = Array.isArray(j.location) ? j.location : [];
    const here = loc.find((l) => /antalya/.test(ctx.fold(l?.provinceText || '')));
    // "Türkiye Geneli" ilanı Antalya'dan da başvuru alır; hangi ilde çalışılacağı ilandan kontrol edilir
    const all = loc.some((l) => /turkiye geneli/.test(ctx.fold(l?.provinceText || '')));
    return {
      key: String(j._id),
      url: BASE + j.slug,
      title: ctx.cleanText(j.position),
      company: ctx.cleanText(j.company?.title || ''),
      antalya: Boolean(here || all),
      multiCity: loc.length > 1 || (!here && all),
      district: here && !/tum|antalya/.test(ctx.fold(here.townText || '')) ? ctx.cleanText(here.townText || '') || null : null,
      work: ctx.cleanText(j.workingTypeText || '') || null,
      salary: pay(j.salary),
      publishedAt: day(j.publishDate),
    };
  });
}

export function parseDetail(html, _card, ctx) {
  const props = pageProps(html);
  if (!props) return null;
  const d = props.job;
  if (!d || (d.status && d.status !== 'APPROVE')) return { gone: true };
  // Satır sonu madde sınırıdır: "tercihen" bağlamı madde içinde aranır
  const facts = analyzeText(ctx.cleanText(String(d.content || '').replace(/<br\s*\/?>|<\/(?:p|li)>|\n/gi, ' | ')));
  if (/^erkek$/.test(ctx.fold(d.genderText || ''))) facts.male = true;
  if (!facts.age && d.minAge && d.maxAge) facts.age = [Number(d.minAge), Number(d.maxAge)];
  if (d.workingTypeText) facts.work = ctx.cleanText(d.workingTypeText);
  if (isRemote(d.workingPreferenceText || '')) facts.model = ctx.cleanText(d.workingPreferenceText);
  if (pay(d.salary)) facts.salary = pay(d.salary);
  return { facts, publishedAt: day(d.publishDate) };
}

export const fetchListings = (ctx) => collectJobs(ctx, { id, pages: PAGES, parseList, parseDetail, gapMs: 1100, maxDetails: 30 });
