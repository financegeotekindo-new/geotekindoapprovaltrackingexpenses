/**
 * Node loader shim for Vite-style `?raw` imports of webhook.gs, so the
 * verify-dana-masuk-fix.ts unit script can run under plain Node + tsx.
 * Test-only helper; not used by the app build.
 */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

export async function resolve(specifier, context, next) {
  if (specifier.endsWith('.gs?raw')) {
    const resolved = await next(specifier.replace('?raw', ''), context);
    return { url: `${resolved.url}?raw`, shortCircuit: true };
  }
  return next(specifier, context);
}

export async function load(url, context, next) {
  if (url.endsWith('.gs?raw')) {
    const source = await readFile(fileURLToPath(url.slice(0, -'?raw'.length)), 'utf8');
    return { format: 'module', source: `export default ${JSON.stringify(source)};`, shortCircuit: true };
  }
  return next(url, context);
}
