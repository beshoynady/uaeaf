import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { categoriesForBirthYear } from './age-category-rules.js';

// The API keeps a copy of packages/content/athletics/age.ts (Task 3).
// The full rule tests live there; this one keeps the two copies identical.
describe('age-category rules (API copy)', () => {
  it('is byte-identical to the shared rules between the markers', () => {
    const shared = readFileSync(join(process.cwd(), '..', 'packages', 'content', 'athletics', 'age.ts'), 'utf-8');
    const local = readFileSync(new URL('./age-category-rules.ts', import.meta.url), 'utf-8');
    const rule = (source: string) => source.split('// RULE-START')[1]?.split('// RULE-END')[0]?.replace(/\r\n/g, '\n') ?? '';

    expect(rule(local)).not.toBe('');
    expect(rule(local)).toBe(rule(shared));
  });

  it('gives both categories for a birth year split by a mid-year reference date', () => {
    const row = (code: string, minAge: number, maxAge: number) => ({ code, minAge, maxAge, bornFrom: null, bornTo: null });

    expect(categoriesForBirthYear('AgeAtDate', [row('U16', 14, 15), row('U18', 16, 17)], '2026-06-30', 2010)).toEqual([
      'U16',
      'U18',
    ]);
  });
});
