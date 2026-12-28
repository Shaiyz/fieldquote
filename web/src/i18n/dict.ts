import type { Locale } from "./config";
import en, { type Dict } from "./dictionaries/en";
import ar from "./dictionaries/ar";

export const dicts: Record<Locale, Dict> = { en, ar };
export const dictFor = (l: Locale): Dict => dicts[l];
export type { Dict };

export function fill(s: string, v: Record<string, string | number>) {
  return s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? `{${k}}`));
}
