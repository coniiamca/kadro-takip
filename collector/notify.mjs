// ntfy üzerinden telefon bildirimi.
import { addDays } from './normalize.mjs';

function trDate(iso) {
  if (!iso) return null;
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
}

/**
 * İlan daha önce bir bildirimde yer aldı mı?
 * Durum taramalar arasında taşınır: sessiz bir taramada (kod gönderimi, gece çalışması) bulunan ilan,
 * bir sonraki bildirime kadar "bekliyor" kalır. Bu alan eklenmeden önceki kayıtlar bildirilmiş sayılır.
 * @param {object|undefined} prev  ilanın önceki taramadaki kaydı
 */
export const wasNotified = (prev, firstSeen, today) => (prev ? prev.notified !== false : firstSeen !== today);

/** Günlük bildirimin içeriğini hazırlar; gönderilecek bir şey yoksa null. */
export function buildDigest(listings, today, { notifyWhenEmpty = true } = {}) {
  const open = (l) => !l.deadline || l.deadline >= today;
  const fresh = listings.filter((l) => l.notified === false && l.scope !== 'diger' && l.match.level !== 'uygun_degil' && open(l));
  // Kamu ilanları önce: sayıları az, başvuru süreleri kısa
  const kamuFirst = (a, b) => (a.sector === 'ozel') - (b.sector === 'ozel');
  const strong = fresh.filter((l) => l.match.level === 'uygun').sort(kamuFirst);
  const maybe = fresh.filter((l) => l.match.level === 'incele').sort(kamuFirst);
  const tomorrow = addDays(today, 1);
  const closing = listings.filter(
    (l) => l.notified !== false && l.match.level === 'uygun' && l.scope !== 'diger' && (l.deadline === today || l.deadline === tomorrow),
  );

  if (!fresh.length && !closing.length) {
    if (!notifyWhenEmpty) return null;
    return {
      title: 'Bugün yeni uygun ilan yok',
      message: 'Kaynaklar tarandı. Açık ilanlara uygulamadan bakabilirsin.',
      priority: 2,
      tags: ['white_check_mark'],
    };
  }

  const lines = [];
  const openRoles = (l) => (l.roles || []).filter((r) => r.fit === 'hedef' || r.fit === 'acik').slice(0, 2).map((r) => r.name).join(', ');
  const short = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
  const extra = (l) => (l.sector === 'ozel' ? short(l.institution || '', 38) : openRoles(l));
  const line = (l) => `• ${l.title}${extra(l) ? ` — ${extra(l)}` : ''}${l.deadline ? ` (son: ${trDate(l.deadline)})` : ''}`;
  const top = [...strong, ...maybe].slice(0, 5);
  for (const l of top) lines.push(line(l));
  if (fresh.length > top.length) lines.push(`+${fresh.length - top.length} ilan daha`);
  if (closing.length) {
    if (lines.length) lines.push('');
    lines.push('Süresi dolmak üzere:');
    for (const l of closing.slice(0, 3)) lines.push(`• ${l.title} (${l.deadline === today ? 'bugün son gün' : 'yarın son gün'})`);
  }

  let title;
  const nOzel = strong.filter((l) => l.sector === 'ozel').length;
  const split = nOzel && nOzel < strong.length ? ` · ${strong.length - nOzel} kamu, ${nOzel} özel` : nOzel ? ' · özel sektör' : '';
  if (strong.length) title = `${strong.length} yeni uygun ilan${split}${maybe.length ? ` (+${maybe.length} incelenecek)` : ''}`;
  else if (maybe.length) title = `${maybe.length} yeni ilan incelemeni bekliyor`;
  else title = `${closing.length} ilanın süresi dolmak üzere`;

  return {
    title,
    message: lines.join('\n'),
    priority: strong.length || closing.length ? 4 : 3,
    tags: strong.length ? ['briefcase'] : closing.length ? ['hourglass_flowing_sand'] : ['mag'],
  };
}

export async function sendNtfy(digest, { topic, server = 'https://ntfy.sh', click } = {}) {
  if (!topic) return { sent: false, reason: 'NTFY_TOPIC tanımlı değil' };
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
      ...(click ? { click } : {}),
    }),
  });
  if (!res.ok) return { sent: false, reason: `ntfy HTTP ${res.status}` };
  return { sent: true };
}
