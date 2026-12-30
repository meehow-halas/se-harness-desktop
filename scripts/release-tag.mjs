// Usage: node scripts/release-tag.mjs [--dry-run] [--yes]
// Tags the current HEAD of the release branch with v<version>, pushes the tag,
// and follows the release workflow run. Refuses on any failed preflight check.
// Settings: optional "release" in harness.config.json or ../projects/<repo>/harness.config.project.json
// Defaults: branch "main", workflow "release.yml". Version: package.json "version".
//   --dry-run  run all checks, print the plan, change nothing
//   --yes      skip the interactive confirmation (for scripted use)
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const args = new Set(process.argv.slice(2));
const dryRun = args.has('--dry-run');
const assumeYes = args.has('--yes');
function loadReleaseSettings() {
  let config = {};
  const legacy = 'harness.config.json';
  const projectFile = path.join(
    process.cwd(),
    '..',
    'projects',
    path.basename(process.cwd()),
    'harness.config.project.json',
  );
  for (const file of [legacy, projectFile]) {
    if (!existsSync(file)) continue;
    try {
      config = { ...config, ...JSON.parse(readFileSync(file, 'utf8')) };
    } catch (err) {
      refuse(`${file} is not valid JSON (${err.message})`);
    }
  }
  const release = config.release ?? {};
  const branch = release.branch ?? 'main';
  const workflow = release.workflow ?? 'release.yml';
  if (typeof branch !== 'string' || branch === '') refuse('release.branch must be a non-empty string in harness.config.project.json');
  if (typeof workflow !== 'string' || workflow === '') refuse('release.workflow must be a non-empty string in harness.config.project.json');
  return { branch, workflow };
}

const { branch: BASE, workflow: WORKFLOW } = loadReleaseSettings();

function git(...argv) {
  return execFileSync('git', argv, { encoding: 'utf8' }).trim();
}

function gh(...argv) {
  return execFileSync('gh', argv, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function refuse(msg) {
  console.error(`BLOCKED: ${msg}`);
  process.exit(1);
}

function tryGh(...argv) {
  try {
    return gh(...argv);
  } catch {
    return null;
  }
}

// 1. Version and tag name
const version = JSON.parse(readFileSync('package.json', 'utf8')).version;
if (!version) refuse('package.json has no version');
const tag = `v${version}`;

// 2. On main, clean tree, in sync with origin/main
const branch = git('branch', '--show-current');
if (branch !== BASE) refuse(`on branch "${branch}", release tags are made from "${BASE}" (harness.config.json release.branch)`);

if (git('status', '--porcelain') !== '') refuse('working tree is not clean; commit or stash first');

git('fetch', 'origin', BASE, '--tags', '--quiet');
const head = git('rev-parse', 'HEAD');
const remoteMain = git('rev-parse', `origin/${BASE}`);
if (head !== remoteMain) refuse(`local ${BASE} (${head.slice(0, 7)}) differs from origin/${BASE} (${remoteMain.slice(0, 7)}); pull or push first`);

// 3. Tag must not exist anywhere
if (git('tag', '--list', tag) !== '') refuse(`tag ${tag} already exists locally`);
const remoteTag = git('ls-remote', '--tags', 'origin', `refs/tags/${tag}`);
if (remoteTag !== '') refuse(`tag ${tag} already exists on origin`);

// 4. No release yet for this tag (the workflow would fail anyway)
if (tryGh('release', 'view', tag, '--json', 'tagName') !== null) {
  refuse(`a GitHub release for ${tag} already exists; delete it by hand first if you really want to rebuild`);
}

// 5. Warn when HEAD is not a merge commit (squash merges are fine, but say so)
const parents = git('rev-list', '--parents', '-n', '1', 'HEAD').split(' ').length - 1;
const mergeNote = parents > 1 ? 'merge commit' : 'single-parent commit (squash merge?)';

console.log(`branch:  ${BASE}`);
console.log(`version: ${version}`);
console.log(`tag:     ${tag}`);
console.log(`commit:  ${head} (${mergeNote})`);
console.log(`subject: ${git('log', '-1', '--format=%s', 'HEAD')}`);

if (dryRun) {
  console.log('dry-run: no tag created, nothing pushed.');
  process.exit(0);
}

// 6. Confirm before the outward-facing push
if (!assumeYes) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question(`Create and push ${tag} at ${head.slice(0, 7)}? [y/N] `);
  rl.close();
  if (!/^y(es)?$/i.test(answer.trim())) refuse('not confirmed; nothing changed');
}

git('tag', tag, head);
git('push', 'origin', tag);
console.log(`pushed ${tag}`);

// 7. Find the run triggered by the tag push and follow it
let runId = null;
for (let i = 0; i < 30 && runId === null; i++) {
  const runs = tryGh('run', 'list', '--workflow', WORKFLOW, '--event', 'push', '--limit', '10', '--json', 'databaseId,headBranch') ?? '[]';
  const match = JSON.parse(runs).find((r) => r.headBranch === tag);
  if (match) runId = match.databaseId;
  else await new Promise((r) => setTimeout(r, 2000));
}
if (runId === null) refuse(`no ${WORKFLOW} run for ${tag} appeared; check the Actions tab`);

console.log(`following run ${runId}`);
const watch = spawnSync('gh', ['run', 'watch', String(runId), '--exit-status'], { stdio: 'inherit' });
if (watch.status !== 0) refuse(`release run ${runId} failed; see the Actions tab. Tag ${tag} stays on origin until you delete it.`);

// 8. Report assets and checksums
const assets = JSON.parse(gh('release', 'view', tag, '--json', 'isPrerelease,assets'));
console.log(`release ${tag} created (prerelease: ${assets.isPrerelease})`);
for (const a of assets.assets) console.log(`  - ${a.name}`);
