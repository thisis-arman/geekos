/**
 * Writes docs/08-api-reference.md from the code (NFR-28), so the reference cannot drift:
 * reads the mount points in src/app.ts and every `router.<method>('<path>')` in the routers,
 * with the comment just above each route as its description.
 *
 *   npm run docs:api -w server
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const read = (file: string) => readFileSync(file, 'utf8');

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return full.endsWith('.ts') ? [full] : [];
  });
}

/** Router factory name → its source text. */
const routers = new Map<string, string>();
for (const file of sourceFiles(path.join(root, 'src/modules'))) {
  const text = read(file);
  const starts = [...text.matchAll(/export function (\w+Router)\(/g)];
  starts.forEach((match, index) => {
    const end = starts[index + 1]?.index ?? text.length;
    routers.set(match[1] ?? '', text.slice(match.index, end));
  });
}

/** The comment block or line right above a route, flattened to one sentence. */
function describe(before: string): string {
  const lines = before.trimEnd().split('\n').reverse();
  const comment: string[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!/^(\/\/|\/\*\*|\*)/.test(trimmed)) break;
    comment.unshift(trimmed.replace(/^\/\/\s?|^\/\*\*\s?|^\*\/?\s?|\*\/$/g, '').trim());
  }
  return comment.filter(Boolean).join(' ');
}

const app = read(path.join(root, 'src/app.ts'));
const sections: string[] = [];
let count = 0;
for (const mount of app.matchAll(/api\.use\('([^']+)',\s*(signedIn,\s*)?(\w+Router)\(/g)) {
  const [, prefix, signedIn, name] = mount;
  const source = routers.get(name ?? '');
  if (!source) continue;
  const rows: string[] = [];
  for (const route of source.matchAll(/router\.(get|post|patch|put|delete)\(\s*'([^']*)'/g)) {
    const fullPath = `/api/v1${prefix}${route[2] === '/' ? '' : (route[2] ?? '')}`;
    // The route's own code, up to the next route: its input schema and any sign-in check.
    const next = source.indexOf('router.', route.index + 7);
    const args = source.slice(route.index, next === -1 ? undefined : next);
    const input = /validate\((?:\w+\.)?(\w+)\)/.exec(args)?.[1];
    const note = [
      describe(source.slice(0, route.index)),
      /signedIn|requireAuth/.test(args) ? 'Signed in.' : '',
      input ? `Input: \`${input}\`.` : '',
    ]
      .filter(Boolean)
      .join(' ')
      .replace(/\|/g, '\\|');
    rows.push(`| \`${(route[1] ?? '').toUpperCase()}\` | \`${fullPath}\` | ${note} |`);
    count++;
  }
  if (!rows.length) continue;
  const access = signedIn
    ? 'Signed in.'
    : 'No session needed (checks its own secret or sign-in where noted).';
  sections.push(
    `## ${prefix}\n\n${access}\n\n| Method | Path | Notes |\n| --- | --- | --- |\n${rows.join('\n')}\n`,
  );
}

const header = `# API reference

Generated from the code by \`npm run docs:api -w server\`; do not edit by hand. ${count} endpoints.

Conventions (see [requirements](./00-requirements.md#api-conventions)): JSON in and out; every
change needs the \`X-CSRF-Token\` header matching the \`geekos_csrf\` cookie; errors look like
\`{ "error": { "code", "message", "field?", "details?", "requestId" } }\`; something you may not
see answers 404, something you may see but not change answers 403. Request and response shapes
are the Zod schemas in \`shared/src/schemas\` and the types in \`shared/src/types\`.
`;
writeFileSync(path.resolve(root, '../docs/08-api-reference.md'), `${header}\n${sections.join('\n')}`);
console.log(`docs/08-api-reference.md: ${count} endpoints in ${sections.length} sections`);
