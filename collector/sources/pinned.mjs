// Elle eklenen ilanlar: collector/pinned.json. Otomatik kaynakların yakalayamadığı
// ama kaçırılmaması gereken duyurular (ör. ÖSYM tercih dönemleri) buraya yazılır.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const id = 'sabit';
export const name = 'Elle eklenen';
export const homepage = 'https://www.osym.gov.tr/';
export const tier = 'resmi';

const FILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'pinned.json');

export async function fetchListings() {
  let entries;
  try {
    entries = JSON.parse(await readFile(FILE, 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw new Error(`pinned.json okunamadı: ${err.message}`);
  }
  // Kimlik başlığa bağlanır ki bağlantı değişse de aynı ilan sayılsın
  return entries.map((e) => ({ ...e, idKey: `sabit:${e.title}` }));
}
