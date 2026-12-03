/**
 * Raises the extension version everywhere it is written down.
 *
 * Usage: node scripts/bump-version.js <patch|minor|major|x.y.z>
 *
 * Updates package.json, both version fields of package-lock.json and
 * public/manifest.json, then prints the new version (and nothing else) on
 * stdout so the release workflow can capture it. Only the version text is
 * swapped, so each file keeps its own formatting and line endings.
 */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const fail = (msg) => {
  console.error(`bump-version: ${msg}`);
  process.exit(1);
};

// "1.2" counts as "1.2.0", so a patch bump of it gives "1.2.1".
function nextVersion(current, bump) {
  const [major = 0, minor = 0, patch = 0] = current.split('.').map(Number);
  if (bump === 'major') return `${major + 1}.0.0`;
  if (bump === 'minor') return `${major}.${minor + 1}.0`;
  if (bump === 'patch') return `${major}.${minor}.${patch + 1}`;
  return bump;
}

// Chrome compares versions number by number and refuses one that isn't higher.
function isHigher(a, b) {
  const x = a.split('.').map(Number);
  const y = b.split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  }
  return false;
}

// Each file, how many "version" fields hold the extension version, and how to
// read them back for the check afterwards.
const FILES = [
  { file: 'package.json', count: 1, read: (j) => [j.version] },
  { file: 'package-lock.json', count: 2, read: (j) => [j.version, j.packages[''].version] },
  { file: 'public/manifest.json', count: 1, read: (j) => [j.version] },
];

function bump(arg) {
  if (!arg) fail('say patch, minor, major or a version like 1.2.3.');
  if (!['patch', 'minor', 'major'].includes(arg) && !/^\d+(\.\d+){1,3}$/.test(arg)) {
    fail('the version must be patch, minor, major or numbers and dots like 1.2.3.');
  }

  const current = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version;
  const version = nextVersion(current, arg);
  if (!isHigher(version, current)) fail(`${version} isn't higher than the current ${current}.`);

  // Work out every file's new text first and write only if all of them check out.
  const updates = FILES.map(({ file, count, read }) => {
    const full = path.join(root, file);
    let left = count;
    const text = fs.readFileSync(full, 'utf8').replace(/("version":\s*")([^"]*)(")/g, (all, a, old, b) => {
      if (left === 0) return all;
      left--;
      return `${a}${version}${b}`;
    });
    const found = read(JSON.parse(text));
    if (left !== 0 || found.some((v) => v !== version)) {
      fail(`${file} doesn't have the version where it was expected; no file was changed.`);
    }
    return [full, text];
  });
  for (const [full, text] of updates) fs.writeFileSync(full, text);

  console.log(version);
}

if (require.main === module) bump(process.argv[2]);
module.exports = { nextVersion, isHigher };
