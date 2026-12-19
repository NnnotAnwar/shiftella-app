/**
 * Regenerates src/shared/avatars/faces/f01..f23.svg — "Notionists" by Zoish
 * (CC0 1.0) via DiceBear. Not an app dependency; run from an empty folder:
 *   npm i --no-save @dicebear/core @dicebear/collection
 *   node <repo>/tools/generate-avatar-faces.cjs <repo>/src/shared/avatars/faces
 * Keep the order: stored choices are face:f01..f23.
 */
const { createAvatar } = require('@dicebear/core');
const { notionists } = require('@dicebear/collection');
const fs = require('fs');
const out = process.argv[2];
// Picked by eye from seeds shiftella-1..72: a balanced, varied set.
const seeds = [1, 4, 5, 15, 3, 7, 10, 23, 13, 20, 52, 24, 11, 21, 6, 27, 29, 35, 37, 39, 41, 44, 47];
const bg = ['c7d2fe', 'bbf7d0', 'fde68a', 'fecdd3', 'bae6fd', 'ddd6fe', 'fed7aa', 'a7f3d0'];
seeds.forEach((s, i) => {
  const svg = createAvatar(notionists, { seed: 'shiftella-' + s, backgroundColor: [bg[i % bg.length]] }).toString();
  fs.writeFileSync(`${out}/f${String(i + 1).padStart(2, '0')}.svg`, svg);
});
console.log('wrote', seeds.length);
