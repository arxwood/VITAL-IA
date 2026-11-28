// Ajusta el proyecto Android generado por Capacitor: versión y ícono de notificación.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const numero = parseInt(process.env.NUMERO_COMPILACION || '1', 10);

const gradle = 'android/app/build.gradle';
let g = readFileSync(gradle, 'utf8');
g = g.replace(/versionCode\s+\d+/, `versionCode ${numero}`).replace(/versionName\s+"[^"]*"/, `versionName "${pkg.version}"`);
writeFileSync(gradle, g);

// Ícono pequeño (blanco) para la barra de notificaciones: una hoja.
mkdirSync('android/app/src/main/res/drawable', { recursive: true });
writeFileSync('android/app/src/main/res/drawable/ic_stat_vitalia.xml',
`<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">
  <path android:fillColor="#FFFFFFFF" android:pathData="M20.5,3.5C14,3.6 8.2,5.4 5.6,9.6C3.7,12.7 4.2,16 5.4,18.1L3.3,20.2L4.7,21.6L6.8,19.5C8.9,20.7 12.2,21.1 15.3,19.2C19.5,16.6 21,10.6 20.5,3.5ZM8.2,17.2L15.6,9.8L14.2,8.4L6.8,15.8C6.3,14.3 6.5,12.4 7.4,10.9C9.1,8.1 12.9,6.4 18.4,5.6C17.9,11.2 16.4,15 13.6,16.7C12,17.6 9.8,17.8 8.2,17.2Z"/>
</vector>
`);
console.log(`Android configurado: versión ${pkg.version} (${numero})`);
