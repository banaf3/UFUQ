import { describe, expect, it } from 'vitest';

import { inPlainLetters, plainLetters } from './plain-letters.js';

describe('one spelling of the Arabic names', () => {
  it('writes scholarly transliteration as the sky labels do', () => {
    expect(plainLetters('Banāt Naʿsh')).toBe("Banat Na'sh");
    expect(plainLetters('al-Jawzāʾ and al-Naẓm')).toBe('al-Jawza and al-Nazm');
    expect(plainLetters('al-Shiʿrā al-ʿAbūr')).toBe("al-Shi'ra al-Abur");
    expect(plainLetters('النظم, north-west')).toBe('النظم, north-west');
  });

  it('leaves cited titles and credits as printed', () => {
    const body = { title: 'al-Naẓm', references: ['Kitāb al-Anwāʾ'], stars: [1, 2] };
    expect(inPlainLetters(body)).toEqual({
      title: 'al-Nazm',
      references: ['Kitāb al-Anwāʾ'],
      stars: [1, 2],
    });
  });
});
