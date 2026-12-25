/**
 * Looks for anything that could be a key: in all files, in the whole history
 * and in the built page. Says only where, never what, because the log of this
 * check is public.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const KINDS = {
  'a Sarvam key': /\bsk_[A-Za-z0-9]{6,}_[A-Za-z0-9]{12,}/,
  'a GitHub token': /\b(gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})/,
  'an address of the counter': /[a-z0-9-]{5,}\.upstash\.io/,
  'a private key': /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  'a signed token': /\beyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,}/,
  'a value for a secret name': /(api[-_]?(subscription[-_]?)?key|token|secret|password)["'\]]{0,2}\s*[:=]\s*["']?[A-Za-z0-9_\-/+]{24,}/i,
};

const found = new Set();
const look = (place, text) => {
  for (const [kind, pattern] of Object.entries(KINDS)) if (pattern.test(text)) found.add(`${place}: looks like ${kind}`);
};
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1 << 28 });

for (const file of git('ls-files', '--cached', '--others', '--exclude-standard').split('\n').filter(Boolean)) {
  if (/(^|\/)\.env(\.|$)/.test(file) && !file.endsWith('.env.example')) found.add(`${file}: such a file must not be here`);
  if (existsSync(file) && file !== 'package-lock.json') look(file, readFileSync(file, 'latin1'));
}

let commits = [];
try {
  commits = git('rev-list', '--all').split('\n').filter(Boolean);
} catch {
  // A folder without any commit has no history.
}
for (const commit of commits) look(`commit ${commit.slice(0, 7)}`, git('show', '--format=%an %ae%n%B', commit, '--', '.', ':!package-lock.json'));

const walk = (folder) => {
  for (const name of readdirSync(folder)) {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) walk(path);
    else look(path, readFileSync(path, 'latin1'));
  }
};
for (const folder of ['dist', '.vercel/output']) if (existsSync(folder)) walk(folder);

if (found.size > 0) {
  console.error([...found].join('\n'));
  process.exit(1);
}
console.log(`No keys in the files, in ${commits.length} commits or in the built page.`);
