#!/usr/bin/env node
// "No new errors" gate for ESLint and TypeScript.
//
// The codebase already has lint / type errors, so a plain "must pass" gate would be red from day one
// and get ignored. Instead this compares the error count against .github/ratchet-baseline.json:
//   - more errors than the baseline  -> fail (the change introduced new ones)
//   - same or fewer                  -> pass (fewer prints a reminder to lower the baseline)
//
// Usage (from anywhere):  node .github/scripts/ratchet.mjs <app-dir> <eslint|tsc> [--update]
//   <app-dir>  folder name under System/apps, e.g. adapt-ipaas | ihomis | wah-hospital
//   --update   rewrite that entry in the baseline file with the current count (use after fixing errors)
//
// Run `npm ci` in System/ first. Needs Node 20+.

import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const baselinePath = join(repoRoot, '.github', 'ratchet-baseline.json');

const args = process.argv.slice(2);
const update = args.includes('--update');
const [app, tool] = args.filter((a) => !a.startsWith('--'));

if (!app || !['eslint', 'tsc'].includes(tool)) {
  console.error('Usage: node .github/scripts/ratchet.mjs <app-dir> <eslint|tsc> [--update]');
  process.exit(2);
}

const appDir = join(repoRoot, 'System', 'apps', app);
if (!existsSync(appDir)) {
  console.error(`::error::App folder not found: ${relative(repoRoot, appDir)}`);
  process.exit(2);
}

const toolArgs = tool === 'eslint' ? ['eslint', '.', '--format', 'json'] : ['tsc', '--noEmit', '--pretty', 'false'];
const run = spawnSync('npx', ['--no-install', ...toolArgs], {
  cwd: appDir,
  encoding: 'utf8',
  maxBuffer: 256 * 1024 * 1024,
  shell: process.platform === 'win32', // npx is a .cmd shim on Windows
});

/** @type {string[]} one human-readable line per error */
let problems = [];

if (tool === 'eslint') {
  let results;
  try {
    results = JSON.parse(run.stdout);
  } catch {
    // ESLint crashed (bad config, missing plugin...) before it could produce a report.
    console.error(`::error::ESLint did not produce a report for ${app}.\n${run.stderr || run.stdout}`);
    process.exit(1);
  }
  for (const file of results) {
    for (const m of file.messages) {
      if (m.severity === 2) {
        problems.push(`${relative(appDir, file.filePath)}:${m.line}:${m.column}  ${m.ruleId ?? 'parse-error'}  ${m.message.split('\n')[0]}`);
      }
    }
  }
} else {
  problems = `${run.stdout}\n${run.stderr}`.split('\n').filter((l) => /error TS\d+/.test(l));
  if (run.status !== 0 && problems.length === 0) {
    // Non-zero exit with no TS diagnostics means tsc itself failed to run.
    console.error(`::error::tsc failed to run for ${app}.\n${run.stderr || run.stdout}`);
    process.exit(1);
  }
}

const count = problems.length;
const baseline = existsSync(baselinePath) ? JSON.parse(readFileSync(baselinePath, 'utf8')) : {};
const allowed = baseline[app]?.[tool];

if (update) {
  baseline[app] = { ...baseline[app], [tool]: count };
  const sorted = Object.fromEntries(Object.keys(baseline).sort().map((k) => [k, baseline[k]]));
  writeFileSync(baselinePath, JSON.stringify(sorted, null, 2) + '\n');
  console.log(`${app} ${tool}: baseline set to ${count}`);
  process.exit(0);
}

if (allowed === undefined) {
  console.error(`::error::No baseline for ${app}/${tool}. Run: node .github/scripts/ratchet.mjs ${app} ${tool} --update`);
  process.exit(1);
}

console.log(`${app} ${tool}: ${count} error(s), baseline ${allowed}`);

if (count > allowed) {
  console.log(`\nAll current ${tool} errors (${count - allowed} more than the baseline are new):`);
  for (const p of problems.slice(0, 300)) console.log(`  ${p}`);
  console.error(`::error title=New ${tool} errors in ${app}::${count} errors found, the baseline allows ${allowed}. Fix the ${count - allowed} new one(s).`);
  process.exit(1);
}

if (count < allowed) {
  console.log(`::notice title=${app} ${tool} improved::Down from ${allowed} to ${count}. Lock it in: node .github/scripts/ratchet.mjs ${app} ${tool} --update`);
}
