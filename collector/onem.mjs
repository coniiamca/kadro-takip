// Ana sayfanın en başındaki "senin için önemli" kartına girecek ilanları seçer.
// Kural (24 Aralık 2026): kâtiplik en önemlisi, sonra Antalya'daki KPSS alımları. Temizlik kadrosu bu karta girmez;
// aynı ilan listelerde görünmeye devam eder.
import { fold } from './normalize.mjs';

const KATIP_RE = /(?<![a-z])katip(?![a-z])|(?<![a-z])katib[ie]|(?<![a-z])katipli[kg]/;
const OFFICE_RE = /buro|sekreter|veri hazirlama|vhki|veri giris|hasta kayit|hasta kabul|(?<![a-z])memur|bilgisayar isletmeni|santral|tahsildar|veznedar|mubasir/;
// Yanında başka bir iş yazmayan "destek personeli" uygulamada temizlik kadrosudur
const OTHER_SUPPORT_RE = /sofor|surucu|asci|garson|guvenlik|teknisyen|kalorifer|bahc|bekci|elektrik|tesisat|buro|sekreter|santral/;

export function isCleaning(name) {
  const f = fold(name);
  return /temizlik|hizmetli/.test(f) || (/destek personel/.test(f) && !OTHER_SUPPORT_RE.test(f));
}
const isDriver = (name) => /sofor|surucu/.test(fold(name));

/**
 * @param {object} l  title, scope, locationNote, tier, level, roles, positions
 * @param {object} c  evaluate() ölçütleri: targets, support, kpss, byLot
 * @returns {{kind:'katip'|'kpss', rank:number, roles:string[]}|null}  rank küçükse daha önemli
 */
export function importance(l, c, profile) {
  if (l.level === 'uygun_degil' || l.scope === 'diger') return null;
  const all = l.roles || [];
  const hasLocal = all.some((r) => r.local);
  // Kaynak il bildirdiyse yalnızca Antalya'daki kadrolara bakılır
  const open = all.filter((r) => r.fit !== 'kapali' && (!hasLocal || r.local));
  const names = [...new Set((all.length ? open.map((r) => r.name) : [...(c?.targets || []), ...(c?.support || [])]))];
  const inAntalya = l.scope === 'antalya' && l.locationNote !== 'govde';

  const katip = names.filter((n) => KATIP_RE.test(fold(n)));
  if (!katip.length && !all.length && KATIP_RE.test(fold(l.title))) katip.push('Kâtip');
  if (katip.length) return { kind: 'katip', rank: inAntalya ? 0 : 1, roles: katip.slice(0, 3) };

  // Haber metninde Antalya geçmesi kadronun orada olduğunu göstermez
  if (l.scope !== 'antalya' || (l.locationNote === 'govde' && l.tier === 'haber')) return null;
  if (!c?.kpss || c.byLot) return null;
  const licence = (profile?.belgeler || []).includes('ehliyet');
  const rest = names.filter((n) => !isCleaning(n) && (licence || !isDriver(n)));
  // Kadrolar biliniyorsa en az biri temizlik dışında olmalı; hiç bilinmiyorsa başlığa bakılır
  if (names.length || all.length ? !rest.length : isCleaning(l.title)) return null;
  return { kind: 'kpss', rank: rest.some((n) => OFFICE_RE.test(fold(n))) ? 2 : 3, roles: rest.slice(0, 3) };
}
