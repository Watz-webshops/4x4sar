import { describe, expect, it } from 'vitest';
import nl from '../../messages/nl.json';
import fr from '../../messages/fr.json';
import en from '../../messages/en.json';
import de from '../../messages/de.json';
import { fromAcceptLanguage } from './config';

type Tree = { [k: string]: string | Tree };
const flat = (t: Tree, p = ''): Record<string, string> =>
  Object.entries(t).reduce((a, [k, v]) => (typeof v === 'string' ? { ...a, [p + k]: v } : { ...a, ...flat(v, `${p}${k}.`) }), {});
const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

const all = { nl: flat(nl as Tree), fr: flat(fr as Tree), en: flat(en as Tree), de: flat(de as Tree) };

describe('i18n messages', () => {
  it('all languages have exactly the same keys', () => {
    const keys = Object.keys(all.nl).sort();
    for (const l of ['fr', 'en', 'de'] as const) expect(Object.keys(all[l]).sort()).toEqual(keys);
  });
  it('no translation is empty and placeholders match the Dutch source', () => {
    for (const [k, v] of Object.entries(all.nl)) {
      for (const l of ['fr', 'en', 'de'] as const) {
        expect(all[l][k], `${l}:${k}`).not.toBe('');
        expect(placeholders(all[l][k]), `${l}:${k}`).toEqual(placeholders(v));
      }
    }
  });
  it('has a delete word per language that the action accepts', () => {
    for (const l of Object.values(all)) expect(['VERWIJDER', 'SUPPRIMER', 'DELETE', 'LÖSCHEN']).toContain(l['profile.deleteWord']);
  });
  it('picks a supported language from Accept-Language', () => {
    expect(fromAcceptLanguage('fr-BE,fr;q=0.9,en;q=0.8')).toBe('fr');
    expect(fromAcceptLanguage('es,de;q=0.5')).toBe('de');
    expect(fromAcceptLanguage('es')).toBeUndefined();
    expect(fromAcceptLanguage(null)).toBeUndefined();
  });
});
