// Kaynak listesi. Sıra önceliktir: aynı ilan birden çok kaynakta varsa üstteki kalır.
import * as memurlar from './memurlar.mjs';
import { isinolsa, kpsshaber } from './rss.mjs';

export const SOURCES = [memurlar, isinolsa, kpsshaber];
