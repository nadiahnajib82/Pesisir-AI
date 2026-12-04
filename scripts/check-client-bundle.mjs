// Fails if anything that looks like a database credential ended up in the browser bundle
// (T-2 acceptance criterion: no database credentials in client bundles), or the AI key (T-16). Runs after
// `next build` in CI and on Vercel.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = '.next/static';
const PATTERNS = [
  { name: 'postgres connection string', re: /postgres(?:ql)?:\/\/[^\s"'`]+@/i },
  { name: 'Neon host', re: /\.neon\.tech/i },
  { name: 'Neon password', re: /\bnpg_[A-Za-z0-9]{8,}/ },
  { name: 'DATABASE_URL variable', re: /DATABASE_URL/ },
  { name: 'AI provider key variable (T-16)', re: /AI_PROVIDER_API_KEY/ },
];

function* files(dir) {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) yield* files(path);
    else if (/\.(js|mjs|css|html|json|map)$/.test(entry)) yield path;
  }
}

let checked = 0;
const problems = [];
try {
  for (const file of files(ROOT)) {
    checked += 1;
    const text = readFileSync(file, 'utf8');
    for (const { name, re } of PATTERNS) if (re.test(text)) problems.push(`${file}: ${name}`);
  }
} catch (err) {
  console.error(`check:bundle: cannot read ${ROOT} — run \`next build\` first.`, err.message);
  process.exit(1);
}

if (problems.length) {
  console.error('check:bundle: possible database credentials in client bundle:\n' + problems.join('\n'));
  process.exit(1);
}
console.log(`check:bundle: ${checked} client files checked, no database credentials found.`);
