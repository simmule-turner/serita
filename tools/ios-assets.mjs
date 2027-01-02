// Copies the web app and the shell's check page into shells/ios/www, which Xcode puts into the app.
// Usage: node tools/ios-assets.mjs
import { copyApp } from './android-assets.mjs';

export const iosAssets = () => copyApp('shells/ios/www', ['shells/ios/check.html', 'shells/ios/check.js', 'shells/selftest.js']);
if (process.argv[1]?.endsWith('ios-assets.mjs')) iosAssets();
