import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.shiftella.app',
  appName: 'Shiftella',
  webDir: 'dist',
  android: {
    // Every plugin except @capacitor/barcode-scanner: on Android the pairing QR
    // is scanned by the app's own PairQrScanner plugin (Google code scanner in
    // Play services), which keeps the camera libraries out of the app, needs no
    // camera and works from Android 7. iOS still uses @capacitor/barcode-scanner.
    // Add new Capacitor plugins here too, or they won't reach the Android app.
    includePlugins: [
      '@aparajita/capacitor-biometric-auth',
      '@capacitor/app',
      '@capacitor/browser',
      '@capacitor/filesystem',
      '@capacitor/haptics',
      '@capacitor/keyboard',
      '@capacitor/network',
      '@capacitor/preferences',
      '@capacitor/push-notifications',
      '@capacitor/share',
      '@capacitor/splash-screen',
      '@capacitor/status-bar',
    ],
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 0,
      launchAutoHide: false,
      backgroundColor: "#f8fafc",
      showSpinner: false,
      androidScaleType: "CENTER_CROP"
    },
    StatusBar: {
      overlaysWebView: true,
      style: "DARK"
    },
    Keyboard: {
      resize: "body",
      style: "DARK"
    }
  }
};

export default config;
