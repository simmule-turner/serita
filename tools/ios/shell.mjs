// Builds the iOS shell and tests it on simulated iPhones, with the newest iOS of the Mac and the major version before it when it has both.
//   node tools/ios/shell.mjs [folder]      needs a Mac with Xcode and XcodeGen; .github/workflows/ios.yml runs it on two of GitHub's
// The folder gets the pictures, index.html to look through them, and report.txt with what the shell's check page said.
import { iosAssets } from '../ios-assets.mjs';
import { onPhones, uiTest } from './pictures.mjs';

const SERITA_VERSION = iosAssets();
await onPhones('The iOS shell with Serita', (phone, label) => uiTest(phone, label, { folder: 'shells/ios', project: 'Serita', scheme: 'Shell', theme: 'shell', env: { SERITA_VERSION } }), { strict: true });
