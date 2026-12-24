// Kaynakların sağlık bilgisi (uygulamadaki "Kaynaklar" listesi).
import { daysBetween } from './normalize.mjs';

/**
 * Kaynağın sağlık bilgisi: bugün okundu mu, okunmadıysa kaç gündür okunamıyor?
 * Kayıttan okunan kaynak "onbellek" durumundadır; kaynağın kendi `cacheDays` süresi içindeki kayıt taze sayılır.
 */
export function health(source, prev, today, { count = 0, error = null, cachedAt = null }) {
  const stopped = /tarama durduruldu/.test(error || '');
  const ok = !error;
  return {
    id: source.id, name: source.name, sector: source.sector === 'ozel' ? 'ozel' : 'kamu', tier: source.tier || null, url: source.homepage,
    ok, state: stopped ? 'durduruldu' : !ok ? 'hata' : cachedAt && daysBetween(cachedAt, today) > (source.cacheDays ?? -1) ? 'onbellek' : 'ok',
    count, error, cachedAt,
    lastOk: ok ? cachedAt || today : prev?.lastOk || null,
    failDays: ok ? 0 : (prev?.failDays || 0) + (prev?.checked === today && prev?.ok === false ? 0 : 1),
    checked: today,
  };
}
