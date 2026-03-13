import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.mindstate.app',
  appName: 'Mindstate App',
  webDir: 'dist',
  server: {
    cleartext: true,
    androidScheme: 'http'
  },
  android: {
    allowMixedContent: true   // ← this is the key line (allows HTTP fetch from HTTPS WebView)
  }
};

export default config;
