import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { contrast } from './color';
import { splashHex, THEME_COLORS } from './theme';

const read = (path: string) => readFileSync(path, 'utf8');
const day = read('android-native/res/values/moora_theme.xml');
const android12 = read('android-native/res/values-v31/moora_theme.xml');
const kotlin = read('android-native/java/com/moora/pos/SplashTheme.kt');

it.each(THEME_COLORS.map((theme) => [theme.name, theme.hue]))(
  'layar pembuka Android mengikuti tema %s',
  (_, hue) => {
    const color = splashHex(hue);
    expect(day).toContain(
      `<color name="moora_splash_${hue}">${color.toUpperCase()}</color>`,
    );
    expect(android12).toContain(`@color/moora_splash_${hue}<`);
    expect(android12).toContain(`"Theme.Moora.Launch.H${hue}"`);
    expect(kotlin).toContain(
      `"${hue}" to Look(R.color.moora_splash_${hue}, R.style.Theme_Moora_Launch_H${hue})`,
    );
    expect(contrast(color, '#ffffff')).toBeGreaterThanOrEqual(4.5);
  },
);
