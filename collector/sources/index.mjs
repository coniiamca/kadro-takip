// Kaynak listesi. Sıra önceliktir: aynı ilan birden çok kaynakta varsa üstteki kalır.
import * as pinned from './pinned.mjs';
import * as memurlar from './memurlar.mjs';
import { isinolsa, kpsshaber } from './rss.mjs';

export const SOURCES = [pinned, memurlar, isinolsa, kpsshaber];
