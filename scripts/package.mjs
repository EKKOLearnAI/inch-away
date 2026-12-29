import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import assert from 'node:assert/strict';

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const base = resolve('artifacts', 'inch-away-' + version);
const app = '.tmp/ios-sim/Build/Products/Debug-iphonesimulator/App.app';
const apk = 'android/app/build/outputs/apk/debug/app-debug.apk';
const web = base + '-web.zip';
const simulator = base + '-ios-simulator.zip';
const unzip = (...args) => execFileSync('unzip', args, { maxBuffer: 32 * 1024 * 1024 });
const plist = (key) => execFileSync('plutil', ['-extract', key, 'raw', app + '/Info.plist'], { encoding: 'utf8' }).trim();

assert.equal(plist('CFBundleSupportedPlatforms.0'), 'iPhoneSimulator');
assert.equal(plist('CFBundleShortVersionString'), version);
const { applicationId, elements } = JSON.parse(readFileSync('android/app/build/outputs/apk/debug/output-metadata.json'));
assert.equal(applicationId, plist('CFBundleIdentifier'));
assert.equal(elements[0].versionName, version);
for (const config of ['ios/App/App/capacitor.config.json', 'android/app/src/main/assets/capacitor.config.json']) {
  assert.equal(JSON.parse(readFileSync(config)).appId, applicationId);
}

// Verify the files actually inside the app bundles, including the hashed entry point.
const files = readdirSync('dist', { recursive: true, withFileTypes: true }).filter((f) => f.isFile());
for (const file of files) {
  const name = relative('dist', resolve(file.parentPath, file.name));
  const data = readFileSync('dist/' + name);
  assert.ok(data.equals(readFileSync(app + '/public/' + name)), 'iOS asset mismatch: ' + name);
  assert.ok(data.equals(unzip('-p', apk, 'assets/public/' + name)), 'Android asset mismatch: ' + name);
}

mkdirSync('artifacts', { recursive: true });
for (const zip of [web, simulator]) rmSync(zip, { force: true });
execFileSync('zip', ['-qr', web, '.'], { cwd: 'dist' });
execFileSync('ditto', ['-c', '-k', '--keepParent', app, simulator]);
copyFileSync(apk, base + '-debug.apk');
for (const archive of [web, simulator, base + '-debug.apk']) unzip('-tq', archive);
console.log('Verified', applicationId, version, 'and', files.length, 'shared files. Packages in artifacts/');
