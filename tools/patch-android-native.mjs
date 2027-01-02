/**
 * Memasang kode native Moora ke proyek Android hasil `tauri android init`.
 * Sumber aslinya ada di android-native/. Aman dijalankan berulang kali.
 */
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const app = join(root, 'src-tauri', 'gen', 'android', 'app');
const main = join(app, 'src', 'main');
const source = join(root, 'android-native');
const fail = (message) => {
  console.error(`Gagal: ${message}`);
  process.exit(1);
};

if (!existsSync(join(main, 'AndroidManifest.xml')))
  fail('proyek Android belum ada. Jalankan `npx tauri android init` dulu.');
if (!existsSync(join(main, 'java', 'com', 'moora', 'pos')))
  fail(
    'paket com.moora.pos tidak ditemukan. Periksa identifier di tauri.conf.json.',
  );

cpSync(join(source, 'java'), join(main, 'java'), { recursive: true });
// Ikon aplikasi, layar pembuka, dan warna sistem. Menimpa ikon bawaan Tauri.
cpSync(join(source, 'res'), join(main, 'res'), { recursive: true });
mkdirSync(join(main, 'res', 'xml'), { recursive: true });
cpSync(
  join(source, 'file_paths.xml'),
  join(main, 'res', 'xml', 'moora_file_paths.xml'),
);
mkdirSync(join(main, 'res', 'raw'), { recursive: true });
cpSync(join(root, 'public', 'ding.mp3'), join(main, 'res', 'raw', 'ding.mp3'));
cpSync(join(source, 'proguard-moora.pro'), join(app, 'proguard-moora.pro'));

// ── Nama aplikasi ─────────────────────────────────────────────────────────
const stringsPath = join(main, 'res', 'values', 'strings.xml');
writeFileSync(
  stringsPath,
  readFileSync(stringsPath, 'utf8').replace(
    /(<string name="(?:app_name|main_activity_title)">)[^<]*/g,
    '$1"Moora POS"',
  ),
);

// ── Notifikasi FCM ────────────────────────────────────────────────────────
// Tanda pengenal publik proyek Firebase. Tanpa nilai ini aplikasi tetap jalan, hanya notifikasi saat tertutup yang mati.
const firebase = {
  google_app_id: process.env.MOORA_FIREBASE_ANDROID_APP_ID,
  gcm_defaultSenderId: process.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  google_api_key: process.env.VITE_FIREBASE_API_KEY,
  project_id: process.env.VITE_FIREBASE_PROJECT_ID,
};
const missing = Object.keys(firebase).filter((name) => !firebase[name]);
if (missing.length)
  console.warn(
    `Notifikasi saat aplikasi tertutup tidak dipasang, belum ada: ${missing.join(', ')}`,
  );
else {
  const escape = (value) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const lines = Object.entries(firebase).map(
    ([name, value]) =>
      `    <string name="${name}" translatable="false">${escape(value)}</string>`,
  );
  writeFileSync(
    join(main, 'res', 'values', 'moora_firebase.xml'),
    `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n${lines.join('\n')}\n</resources>\n`,
  );
}

// ── AndroidManifest.xml ───────────────────────────────────────────────────
const manifestPath = join(main, 'AndroidManifest.xml');
let manifest = readFileSync(manifestPath, 'utf8');
const MARK = '<!-- moora-native -->';
if (!manifest.includes(MARK)) {
  const permission = (name, extra = '') =>
    `    <uses-permission android:name="android.permission.${name}"${extra} />\n`;
  const permissions = [
    ['ACCESS_NETWORK_STATE'],
    ['ACCESS_LOCAL_NETWORK'],
    ['CAMERA'],
    ['VIBRATE'],
    ['POST_NOTIFICATIONS'],
    ['REQUEST_INSTALL_PACKAGES'],
    ['RECEIVE_BOOT_COMPLETED'],
    ['UPDATE_PACKAGES_WITHOUT_USER_ACTION'],
    ['ACCESS_COARSE_LOCATION'],
    ['ACCESS_FINE_LOCATION'],
    ['BLUETOOTH', ' android:maxSdkVersion="30"'],
    ['BLUETOOTH_ADMIN', ' android:maxSdkVersion="30"'],
    ['BLUETOOTH_CONNECT'],
  ]
    .filter(([name]) => !manifest.includes(`permission.${name}"`))
    .map(([name, extra]) => permission(name, extra))
    .join('');
  manifest = manifest
    .replace(
      /(\s*)<application\b/,
      `\n    ${MARK}\n${permissions}    <uses-feature android:name="android.hardware.camera" android:required="false" />\n    <uses-feature android:name="android.hardware.bluetooth" android:required="false" />\n    <uses-feature android:name="android.hardware.usb.host" android:required="false" />\n    <uses-feature android:name="android.hardware.location.gps" android:required="false" />\n\n    <application`,
    )
    .replace(
      '</application>',
      `    <activity
            android:name=".ScannerActivity"
            android:exported="false"
            android:screenOrientation="portrait"
            android:theme="@style/Theme.AppCompat.NoActionBar" />
        <service
            android:name=".MooraMessagingService"
            android:exported="false">
            <intent-filter>
                <action android:name="com.google.firebase.MESSAGING_EVENT" />
            </intent-filter>
        </service>
        <service
            android:name=".UpdateCheckJob"
            android:exported="true"
            android:permission="android.permission.BIND_JOB_SERVICE" />
        <receiver
            android:name=".UpdateReceiver"
            android:exported="false">
            <intent-filter>
                <action android:name="android.intent.action.MY_PACKAGE_REPLACED" />
            </intent-filter>
        </receiver>
        <receiver
            android:name=".ShortcutWidget"
            android:exported="false"
            android:label="@string/moora_widget_menu">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
            </intent-filter>
            <meta-data android:name="android.appwidget.provider" android:resource="@xml/moora_widget_menu" />
        </receiver>
        <receiver
            android:name=".SalesWidget"
            android:exported="false"
            android:label="@string/moora_widget_sales">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
            </intent-filter>
            <meta-data android:name="android.appwidget.provider" android:resource="@xml/moora_widget_sales" />
        </receiver>
        <meta-data android:name="firebase_messaging_auto_init_enabled" android:value="false" />
        <meta-data android:name="firebase_analytics_collection_enabled" android:value="false" />
        <provider
            android:name=".MooraFileProvider"
            android:authorities="\${applicationId}.moorafiles"
            android:exported="false"
            android:grantUriPermissions="true">
            <meta-data android:name="android.support.FILE_PROVIDER_PATHS" android:resource="@xml/moora_file_paths" />
        </provider>
    </application>`,
    );
  if (!manifest.includes('.ScannerActivity'))
    fail('AndroidManifest.xml punya format yang tidak dikenal.');
}
manifest = manifest.replace(
  /android:theme="@style\/Theme\.moora_pos"/,
  'android:theme="@style/Theme.Moora"',
);
if (!manifest.includes('Theme.Moora.Splash')) {
  manifest = manifest.replace(
    'android:name=".MainActivity"',
    `android:name=".MainActivity"
            android:theme="@style/Theme.Moora.Splash"
            android:windowSoftInputMode="adjustResize"`,
  );
}
if (
  !manifest.includes('"@style/Theme.Moora"') ||
  !manifest.includes('Theme.Moora.Splash')
)
  fail('tema aplikasi tidak bisa dipasang di AndroidManifest.xml.');
writeFileSync(manifestPath, manifest);

// ── build.gradle.kts ──────────────────────────────────────────────────────
const gradlePath = join(app, 'build.gradle.kts');
let gradle = readFileSync(gradlePath, 'utf8');
if (!gradle.includes('moora-native')) {
  if (
    !/\ndependencies \{/.test(gradle) ||
    !gradle.includes('getByName("release") {')
  )
    fail('build.gradle.kts punya format yang tidak dikenal.');
  gradle = gradle
    .replace(
      /\ndependencies \{/,
      `\ndependencies {
    // moora-native
    implementation("androidx.camera:camera-camera2:1.4.2")
    implementation("androidx.camera:camera-lifecycle:1.4.2")
    implementation("androidx.camera:camera-view:1.4.2")
    implementation("com.google.mlkit:barcode-scanning:17.3.0")
    implementation("com.google.firebase:firebase-messaging:24.1.2")`,
    )
    .replace(
      /\n(\s*)buildTypes \{/,
      `\n$1signingConfigs {
        create("moora") {
            System.getenv("MOORA_KEYSTORE_FILE")?.let {
                storeFile = file(it)
                storePassword = System.getenv("MOORA_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("MOORA_KEY_ALIAS")
                keyPassword = System.getenv("MOORA_KEY_PASSWORD")
            }
        }
    }\n$1buildTypes {`,
    )
    .replace(
      'getByName("release") {',
      `getByName("release") {
            // Tanpa kunci rilis, APK ditandatangani kunci debug agar tetap bisa dipasang untuk uji coba.
            signingConfig = signingConfigs.getByName(if (System.getenv("MOORA_KEYSTORE_FILE") != null) "moora" else "debug")`,
    );
}
if (!gradle.includes('core-splashscreen')) {
  gradle = gradle.replace(
    '// moora-native',
    '// moora-native\n    implementation("androidx.core:core-splashscreen:1.2.0")',
  );
}
writeFileSync(gradlePath, gradle);
console.log(
  'Kode native Moora terpasang (bridge, printer Bluetooth, pemindai, berbagi berkas, ikon, layar pembuka).',
);
