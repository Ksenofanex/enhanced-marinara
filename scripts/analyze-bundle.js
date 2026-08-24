/**
 * Reports which packages dominate the built bundles.
 *
 * Usage: npx webpack --config webpack/webpack.prod.js --json > stats.json
 *        node scripts/analyze-bundle.js stats.json
 */
const fs = require('fs');

const statsPath = process.argv[2] || 'stats.json';
const stats = JSON.parse(fs.readFileSync(statsPath, 'utf8'));

const byPackage = {};
const byChunk = {};

for (const mod of stats.modules || []) {
  const name = (mod.name || '').replace(/\\/g, '/');
  const size = mod.size || 0;

  for (const chunk of mod.chunks || []) {
    byChunk[chunk] = (byChunk[chunk] || 0) + size;
  }

  if (!name.includes('node_modules')) continue;
  const match = name.match(/node_modules\/((?:@[^/]+\/)?[^/]+)/);
  if (!match) continue;
  byPackage[match[1]] = (byPackage[match[1]] || 0) + size;
}

const chunkNames = {};
for (const chunk of stats.chunks || []) {
  chunkNames[chunk.id] = chunk.names.join(',') || String(chunk.id);
}

const rows = Object.entries(byPackage).sort((a, b) => b[1] - a[1]);
const total = rows.reduce((sum, [, size]) => sum + size, 0);

console.log('\npackage'.padEnd(32) + 'raw KiB'.padStart(10) + '   share');
console.log('-'.repeat(56));
for (const [pkg, size] of rows.slice(0, 15)) {
  const pct = ((size / total) * 100).toFixed(1) + '%';
  console.log(pkg.padEnd(32) + (size / 1024).toFixed(1).padStart(10) + pct.padStart(8));
}
console.log('-'.repeat(56));
console.log('total from node_modules'.padEnd(32) + (total / 1024).toFixed(1).padStart(10));

console.log('\nemitted assets');
console.log('-'.repeat(56));
for (const asset of (stats.assets || []).filter(a => a.name.endsWith('.js'))) {
  console.log(asset.name.padEnd(32) + (asset.size / 1024).toFixed(1).padStart(10) + ' KiB');
}
