/** Menambahkan WidgetLab ke proyek Android hasil patch. Hanya dipakai alur uji, tidak pernah ikut rilis. */
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';

const main = 'src-tauri/gen/android/app/src/main';
copyFileSync(
  'tools/uji-android/WidgetLab.kt',
  `${main}/java/com/moora/pos/WidgetLab.kt`,
);
const path = `${main}/AndroidManifest.xml`;
writeFileSync(
  path,
  readFileSync(path, 'utf8').replace(
    '</application>',
    '    <activity android:name=".WidgetLab" android:exported="true" android:configChanges="orientation|screenSize" />\n    </application>',
  ),
);
