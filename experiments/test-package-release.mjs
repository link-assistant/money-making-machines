/** Regression checks for the package identity used by the release pipeline. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const packageName = '@link-assistant/money-making-machines';
const read = (path) => readFileSync(join(root, path), 'utf8');

function withChangesets(run) {
  const directory = mkdtempSync(join(root, 'experiments', 'package-release-'));
  mkdirSync(join(directory, '.changeset'));
  const writeChangeset = (name, type, description, nameInFile = packageName) =>
    writeFileSync(
      join(directory, '.changeset', `${name}.md`),
      `---\n'${nameInFile}': ${type}\n---\n\n${description}\n`
    );
  const runScript = (name) =>
    spawnSync(process.execPath, [join(root, 'scripts', name)], {
      cwd: directory,
      encoding: 'utf8',
      timeout: 10000,
      env: {
        ...process.env,
        GITHUB_BASE_SHA: '',
        GITHUB_HEAD_SHA: '',
        BASE_SHA: '',
        HEAD_SHA: '',
        GITHUB_BASE_REF: '',
      },
    });
  try {
    run({ directory, writeChangeset, runScript });
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

test('manifest, lockfile, and release scripts use the repository package', () => {
  const manifest = JSON.parse(read('package.json'));
  const lock = JSON.parse(read('package-lock.json'));
  assert.equal(manifest.name, packageName);
  assert.equal(lock.name, packageName);
  assert.equal(lock.packages[''].name, packageName);
  assert.equal(lock.version, manifest.version);
  assert.equal(lock.packages[''].version, manifest.version);
  assert.equal(
    manifest.repository.url,
    'git+https://github.com/link-assistant/money-making-machines.git'
  );
  for (const script of [
    'validate-changeset',
    'merge-changesets',
    'create-manual-changeset',
    'publish-to-npm',
    'format-release-notes',
  ]) {
    const source = read(`scripts/${script}.mjs`);
    const target = source.match(/const PACKAGE_NAME = '([^']+)';/);
    assert.equal(target?.[1], packageName, `${script} release target`);
  }
});

test('scoped package is public and both OIDC release jobs use its scope', () => {
  assert.equal(JSON.parse(read('package.json')).publishConfig.access, 'public');
  assert.equal(JSON.parse(read('.changeset/config.json')).access, 'public');
  const workflow = read('.github/workflows/release.yml');
  for (const name of ['release', 'instant-release']) {
    const job = workflow
      .split(`\n  ${name}:\n`)[1]
      ?.split(/\n {2}[\w-]+:\n/)[0];
    assert.ok(job, `${name} job exists`);
    assert.match(job, /id-token: write/);
    assert.match(job, /node-version: '22.x'/);
    assert.match(job, /scope: '@link-assistant'/);
    assert.match(job, /registry-url: 'https:\/\/registry\.npmjs\.org'/);
    assert.match(job, /node scripts\/publish-to-npm\.mjs/);
  }
  assert.match(workflow, /run: npm run test:release/);
});

test('package can be imported by its new npm name', async () => {
  const { add } = await import('@link-assistant/money-making-machines');
  assert.equal(add(2, 3), 5);
});

test('changeset validation accepts the scoped name and rejects the placeholder', () => {
  withChangesets(({ writeChangeset, runScript }) => {
    writeChangeset('rename', 'patch', 'Rename package');
    const valid = runScript('validate-changeset.mjs');
    assert.equal(valid.status, 0, valid.stdout + valid.stderr);
    writeChangeset('rename', 'patch', 'Wrong target', 'my-package');
    const invalid = runScript('validate-changeset.mjs');
    assert.equal(invalid.status, 1, invalid.stdout + invalid.stderr);
    assert.ok(invalid.stderr.includes(packageName));
  });
});

test('merging scoped changesets retains their target, bump, and descriptions', () => {
  withChangesets(({ directory, writeChangeset, runScript }) => {
    writeChangeset('first', 'patch', 'First scoped change');
    writeChangeset('second', 'minor', 'Second scoped change');
    const result = runScript('merge-changesets.mjs');
    assert.equal(result.status, 0, result.stdout + result.stderr);
    const changesetDir = join(directory, '.changeset');
    const files = readdirSync(changesetDir);
    assert.equal(files.length, 1);
    const merged = readFileSync(join(changesetDir, files[0]), 'utf8');
    assert.ok(merged.includes(`'${packageName}': minor`));
    assert.ok(merged.includes('First scoped change'));
    assert.ok(merged.includes('Second scoped change'));
    const validation = runScript('validate-changeset.mjs');
    assert.equal(validation.status, 0, validation.stdout + validation.stderr);
  });
});
