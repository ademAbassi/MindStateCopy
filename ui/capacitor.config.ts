import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.mindstate.app',
  appName: 'Mindstate App',
  webDir: 'dist',
  server: {
    url: 'https://ui.preprodmindstate.cloud',
    cleartext: false  // HTTPS, so no need for cleartext
  }
  // android: {
  //   allowMixedContent: true   // ← this is the key line (allows HTTP fetch from HTTPS WebView)
  // }
};

export default config;
