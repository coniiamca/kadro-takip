// ntfy üzerinden telefon bildirimi.
import { addDays } from './normalize.mjs';

const MONTHS = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
const shortDate = (iso) => { const [, m, d] = iso.split('-').map(Number); return `${d} ${MONTHS[m - 1]}`; };
const short = (s, n) => { const t = String(s || '').trim(); return t.length > n ? `${t.slice(0, n - 1).replace(/[\s.,;:–-]+$/, '')}…` : t; };
// Uzun resmî başlık yerine: "Sağlık Bakanlığı: 8.939 sürekli işçi alımı"
const nameOf = (l) => (l.sector !== 'ozel' && String(l.title).length > 70 && l.headcount && l.kind && l.institution
  ? `${l.institution.split(' – ')[0]}: ${l.headcount.toLocaleString('tr-TR')} ${l.kind} alımı` : l.title);

/**
 * İlan daha önce bir bildirimde yer aldı mı?
 * Durum taramalar arasında taşınır: sessiz bir taramada (kod gönderimi, gece çalışması) bulunan ilan,
 * bir sonraki bildirime kadar "bekliyor" kalır. Bu alan eklenmeden önceki kayıtlar bildirilmiş sayılır.
 * @param {object|undefined} prev  ilanın önceki taramadaki kaydı
 */
export const wasNotified = (prev, firstSeen, today) => (prev ? prev.notified !== false : firstSeen !== today);

/**
 * Günlük bildirimin içeriğini hazırlar; gönderilecek bir şey yoksa null.
 * Öncelik sırası: bugün kapanan → yarın kapanan → yeni uygun → kontrol edilecek.
 * Bildirime dokununca en önemli ilan, düğmelerle de sıradaki iki ilan açılır.
 */
export function buildDigest(listings, today, { notifyWhenEmpty = true, site = '' } = {}) {
  const live = (l) => l.scope !== 'diger' && l.match.level !== 'uygun_degil' && (!l.deadline || l.deadline >= today);
  const tomorrow = addDays(today, 1);
  // Kamu ilanları önce: sayıları az, başvuru süreleri kısa
  const order = (a, b) => (a.sector === 'ozel') - (b.sector === 'ozel') || b.match.score - a.match.score;
  const closing = listings
    .filter((l) => live(l) && l.match.level === 'uygun' && (l.deadline === today || l.deadline === tomorrow))
    .sort((a, b) => a.deadline.localeCompare(b.deadline) || order(a, b));
  const closingIds = new Set(closing.map((l) => l.id));
  const fresh = listings.filter((l) => live(l) && l.notified === false && !closingIds.has(l.id));
  // Karttaki önemli ilanlar (onem.mjs) bildirimde de önce yazılır; son günü yakın olan üstte
  const key = fresh.filter((l) => l.important).sort((a, b) => (a.deadline || '9').localeCompare(b.deadline || '9') || order(a, b));
  const strong = fresh.filter((l) => !l.important && l.match.level === 'uygun').sort(order);
  const maybe = fresh.filter((l) => !l.important && l.match.level === 'incele').sort(order);
  const link = (l) => (site ? `${site}#ilan/${l.id}` : undefined);

  if (!fresh.length && !closing.length) {
    if (!notifyWhenEmpty) return null;
    return { title: 'Bugün yeni uygun ilan yok', message: 'Kaynaklar tarandı. Açık ilanlar uygulamada.', priority: 2, tags: ['white_check_mark'], click: site || undefined };
  }

  const what = (l) => {
    if (l.sector === 'ozel') return short([l.institution, l.facts?.district].filter(Boolean).join(', '), 40);
    return (l.roles || []).filter((r) => r.fit === 'hedef' || r.fit === 'acik').slice(0, 2).map((r) => short(r.name, 32)).join(', ');
  };
  const line = (l) => `• ${short(nameOf(l), 70)}${what(l) ? ` — ${what(l)}` : ''}${l.deadline ? ` (son ${shortDate(l.deadline)})` : ''}`;
  const lines = [];
  for (const l of closing.slice(0, 3)) {
    lines.push(`⏰ ${l.deadline === today ? `Bugün${l.deadlineTime ? ` ${l.deadlineTime}` : ''}` : 'Yarın'} kapanıyor: ${short(nameOf(l), 70)}`);
  }
  const top = [...key.slice(0, 3), ...strong.slice(0, 5 - Math.min(3, key.length)), ...maybe.slice(0, Math.max(0, Math.min(2, 5 - strong.length - key.length)))];
  if (top.length && lines.length) lines.push('');
  for (const l of top) lines.push(line(l));
  if (fresh.length > top.length) lines.push(`+${fresh.length - top.length} ilan daha`);

  const closingToday = closing.filter((l) => l.deadline === today).length;
  const parts = [];
  if (key.length) parts.push(key.some((l) => l.important.kind === 'katip') ? 'Kâtiplik alımı çıktı' : 'Antalya KPSS alımı çıktı');
  if (closingToday) parts.push(`Bugün son gün: ${closingToday} başvuru`);
  else if (closing.length) parts.push(`Yarın son gün: ${closing.length} başvuru`);
  if (strong.length) parts.push(`${strong.length} yeni uygun ilan`);
  if (!parts.length) parts.push(`${maybe.length} yeni ilana göz at`);

  const first = [...key, ...closing, ...strong, ...maybe];
  return {
    title: parts.join(' · '),
    message: lines.join('\n'),
    priority: closingToday ? 5 : key.length || strong.length || closing.length ? 4 : 3,
    tags: closing.length ? ['alarm_clock'] : key.length || strong.length ? ['briefcase'] : ['mag'],
    click: first.length === 1 || key.length || closing.length ? link(first[0]) : site || undefined,
    actions: site ? first.slice(0, 3).map((l) => ({ action: 'view', label: short(nameOf(l), 30), url: link(l) })) : [],
  };
}

export async function sendNtfy(digest, { topic, server = 'https://ntfy.sh', click } = {}) {
  if (!topic) return { sent: false, reason: 'NTFY_TOPIC tanımlı değil' };
  const target = digest.click || click;
  const res = await fetch(server, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(20000),
    body: JSON.stringify({
      topic,
      title: digest.title,
      message: digest.message,
      priority: digest.priority,
      tags: digest.tags,
      ...(target ? { click: target } : {}),
      ...(digest.actions?.length ? { actions: digest.actions } : {}),
    }),
  });
  if (!res.ok) return { sent: false, reason: `ntfy HTTP ${res.status}` };
  return { sent: true };
}
