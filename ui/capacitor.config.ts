import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.mindstate.app',
  appName: 'Mindstate App',
  webDir: 'dist',
  // server: {
  //   url: 'http://10.0.2.2:80',   // ← replace with your real local IP
  //   cleartext: true
  // }
  android: {
    allowMixedContent: true
  },
  server: {
    androidScheme: 'https',
    hostname: 'app.mindstate.cloud'
  }
};

export default config;
