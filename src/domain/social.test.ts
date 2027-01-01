import { expect, it } from 'vitest';
import { instagramName } from './social';

it('nama akun Instagram dibaca dari tautan maupun ketikan biasa', () => {
  for (const text of [
    'moora.coffee',
    '@Moora.Coffee',
    ' https://www.instagram.com/moora.coffee/?hl=id ',
    'instagram.com/moora.coffee',
  ])
    expect(instagramName(text)).toBe('moora.coffee');
  for (const text of [
    '',
    '@',
    'kedai kopi',
    'https://tokosaya.com/moora',
    'a'.repeat(31),
  ])
    expect(instagramName(text)).toBe('');
});
