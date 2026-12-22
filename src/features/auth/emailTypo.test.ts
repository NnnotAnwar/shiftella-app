import { describe, expect, it } from 'vitest';
import { suggestEmail } from './emailTypo';

describe('suggestEmail', () => {
  it.each([
    ['jan@gmail.vom', 'jan@gmail.com'],
    ['jan@gmial.com', 'jan@gmail.com'],
    ['jan@gmal.com', 'jan@gmail.com'],
    ['jan@gmail.co', 'jan@gmail.com'],
    ['jan@seznam.cy', 'jan@seznam.cz'],
    ['jan@sezman.cz', 'jan@seznam.cz'],
    ['jan@hotmial.com', 'jan@hotmail.com'],
    ['jan@outlok.com', 'jan@outlook.com'],
    ['jan@icloud.con', 'jan@icloud.com'],
    ['jan@mojefirma.con', 'jan@mojefirma.com'],
    ['Jan.Novak@GMAIL.VOM', 'Jan.Novak@gmail.com'],
  ])('%s → %s', (typed, expected) => {
    expect(suggestEmail(typed)).toBe(expected);
  });

  it.each([
    'jan@gmail.com',
    'jan@seznam.cz',
    'jan@mojefirma.cz',
    'jan@kavarna-u-mostu.cz',
    'jan@firma.com',
    'jan@startup.co',
    'jan@email.com',
    'jan@post.sk',
    'jan@outlook.sk',
    'jan@atlas.sk',
    'jan@azet.sk',
    'jan@zoznam.sk',
    'jan@centrum.sk',
    'jan@pobox.sk',
    'jan@quick.cz',
    'jan@',
    'jan',
    '@gmail.vom',
    '',
  ])('leaves %s alone', (typed) => {
    expect(suggestEmail(typed)).toBeNull();
  });
});
