import { createHash } from 'node:crypto';
import { copyFile, readFile, writeFile } from 'node:fs/promises';

const root = process.env.HASANI_WEB_OUTPUT_DIR
  ? new URL(`../${process.env.HASANI_WEB_OUTPUT_DIR.replace(/^\\/+|\\/+$/g, '')}/`, import.meta.url)
  : new URL('../build/web/', import.meta.url);
const file = name => new URL(name, root);
const [index, bootstrap, bundle] = await Promise.all([
  readFile(file('index.html'), 'utf8'),
  readFile(file('flutter_bootstrap.js'), 'utf8'),
  readFile(file('main.dart.js')),
]);
const version = createHash('sha256').update(bundle).update(bootstrap).update(index).digest('hex').slice(0, 16);
const bundleName = `main.${version}.dart.js`;
const bootstrapName = `flutter_bootstrap.${version}.js`;
const entryPoint = /("mainJsPath"\s*:\s*")main\.dart\.js(")/g;
if (!index.includes('__HASANI_WEB_VERSION__') || !index.includes('__HASANI_WEB_BOOTSTRAP__') ||
    !bootstrap.match(entryPoint)) {
  throw new Error('Could not locate Hasani web version markers or the Flutter JavaScript entry point.');
}

const versionedBootstrap = bootstrap.replace(entryPoint, (_, prefix, suffix) => prefix + bundleName + suffix);
await Promise.all([
  copyFile(file('main.dart.js'), file(bundleName)),
  writeFile(file(bootstrapName), versionedBootstrap),
  copyFile(new URL('./retire-flutter-worker.js', import.meta.url), file('flutter_service_worker.js')),
]);
await writeFile(file('index.html'), index
  .replaceAll('__HASANI_WEB_VERSION__', version)
  .replaceAll('__HASANI_WEB_BOOTSTRAP__', bootstrapName));
await writeFile(file('web-version.json'), JSON.stringify({ version }));
console.log(`Published Hasani web bundle ${version}`);
