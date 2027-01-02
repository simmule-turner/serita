// Builds the iOS shell and tests it on simulated iPhones, with the newest iOS of the Mac and the major version before it when it has both.
//   node tools/ios/shell.mjs [folder]      needs a Mac with Xcode and XcodeGen; .github/workflows/ios.yml runs it on two of GitHub's
// The folder gets the pictures, index.html to look through them, and report.txt with what the shell's check page said.
import { iosAssets } from '../ios-assets.mjs';
import { onPhones, simctl, uiTest } from './pictures.mjs';

const SERITA_VERSION = iosAssets();
const test = { folder: 'shells/ios', project: 'Serita', scheme: 'Shell', env: { SERITA_VERSION } };
await onPhones('The iOS shell with Serita', async (phone, label) => {
  await simctl('ui', phone.udid, 'appearance', 'light');
  if (!await uiTest(phone, label, { ...test, theme: 'light' })) return;
  await simctl('ui', phone.udid, 'appearance', 'dark');
  await uiTest(phone, label, { ...test, theme: 'dark', only: 'ShellTests/ShellTests/test2App' });
}, { strict: true, duo: true });
