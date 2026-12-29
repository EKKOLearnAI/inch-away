import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.ekkolearnai.inchaway',
  appName: '一寸远方',
  webDir: 'dist',
  backgroundColor: '#1b2833',
  loggingBehavior: 'debug',
  ios: {
    contentInset: 'never',
    scrollEnabled: false,
  },
};

export default config;
