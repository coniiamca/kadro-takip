// Ana sayfadaki "senin için önemli" kartına girecek ilanları seçer.
// Kural (24 Aralık 2026): Antalya'da KPSS ile alınan, liseye uygun, temizlik dışındaki her kadro; kâtiplik de buna dahildir.
// Kâtiplik ilanları Türkiye geneli yayımlandığı için Antalya kontenjanı metinde ayrıca yazmasa da alınır.
// Temizlik kadroları bu karta girmez; aynı ilan listelerde görünmeye devam eder.
import { fold } from './normalize.mjs';

const KATIP_RE = /(?<![a-z])katip(?![a-z])|(?<![a-z])katib[ie]|(?<![a-z])katipli[kg]/;
// Yanında başka bir iş yazmayan "destek personeli" uygulamada temizlik kadrosudur
const OTHER_SUPPORT_RE = /sofor|surucu|asci|garson|guvenlik|teknisyen|kalorifer|bahc|bekci|elektrik|tesisat|buro|sekreter|santral/;

export function isCleaning(name) {
  const f = fold(name);
  return /temizlik|hizmetli/.test(f) || (/destek personel/.test(f) && !OTHER_SUPPORT_RE.test(f));
}

/**
 * @param {object} l  title, scope, locationNote, tier, level, roles
 * @param {object} c  evaluate() ölçütleri: targets, support, kpss, byLot, edu, orta
 * @returns {{kind:'katip'|'kpss', roles:string[]}|null}
 */
export function importance(l, c) {
  if (l.level === 'uygun_degil' || l.scope === 'diger') return null;
  if (c?.edu === 'yuksek' && !c.orta) return null;
  const all = l.roles || [];
  const hasLocal = all.some((r) => r.local);
  // Kaynak il bildirdiyse yalnızca Antalya'daki kadrolara bakılır
  const open = all.filter((r) => r.fit !== 'kapali' && (!hasLocal || r.local));
  const names = [...new Set(all.length ? open.map((r) => r.name) : [...(c?.targets || []), ...(c?.support || [])])];
  const katip = names.filter((n) => KATIP_RE.test(fold(n)));
  if (!katip.length && !all.length && KATIP_RE.test(fold(l.title))) katip.push('Kâtip');
  const kind = katip.length ? 'katip' : 'kpss';

  // Haber metninde Antalya geçmesi kadronun orada olduğunu göstermez
  const inAntalya = l.scope === 'antalya' && !(l.locationNote === 'govde' && l.tier === 'haber');
  if (inAntalya && c?.kpss && !c.byLot) {
    const rest = [...katip, ...names.filter((n) => !katip.includes(n) && !isCleaning(n))];
    if (rest.length) return { kind, roles: rest.slice(0, 3) };
    // Kadrolar hiç bilinmiyorsa başlığa bakılır; biliniyorsa hepsi temizliktir
    return names.length || all.length || isCleaning(l.title) ? null : { kind, roles: [] };
  }
  return katip.length ? { kind, roles: katip.slice(0, 3) } : null;
}
