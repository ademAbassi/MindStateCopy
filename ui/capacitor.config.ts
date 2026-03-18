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
    allowMixedContent: true
  },
  server: {
    androidScheme: 'https',
    hostname: 'ai.preprodmindstate.cloud'
  }
};

export default config;
