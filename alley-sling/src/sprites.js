// Pixel-art sprites for Stray-inspired targets: Zurk pests, Sentinel drones,
// and Corrupt Neon Relay Nodes.

const TARGET_PAL = {
  k: '#07081a',
  // Zurk (bioluminescent pink/orange pest)
  z: '#ff528e',
  Z: '#ff96b8',
  d: '#9e2058',
  e: '#ffe86b',
  // Sentinel drone (dark metallic shell + glowing red/amber eye)
  m: '#4a5578',
  M: '#8896bf',
  s: '#252b42',
  r: '#ff4254',
  R: '#ff9b6a',
  w: '#fff2e6',
  // Relay node (corrupt neon tech core)
  c: '#39d5ff',
  C: '#b3f6ff',
  p: '#d645ff',
  P: '#f7a6ff',
  a: '#ffaa33',
};

const ZURK_A = [
  '...kkkk...',
  '..kZZZZk..',
  '.kZZzZZZk.',
  'kZzeZzeZZk',
  'kzzzzzzzzk',
  'kdzdzzdzdk',
  '.kk.kk.kk.',
  'k..k..k..k',
];

const ZURK_B = [
  '..........',
  '...kkkk...',
  '..kZZZZk..',
  '.kZzeZeZk.',
  'kzzzzzzzzk',
  'kdzdzzdzdk',
  'k.kk..kk.k',
  '..k....k..',
];

const SENTINEL = [
  '....kkkk....',
  '..kkMMMMkk..',
  '.kMMmmmmMMk.',
  'kMmsrrrrsmMk',
  'kMmsrwRrsmMk',
  'kMmsrrrrsmMk',
  '.kmmssssmmk.',
  '..kkmmmmkk..',
  '...k.kk.k...',
  '....r..r....',
];

const RELAY = [
  '...k..k...',
  '..kPkkPk..',
  '.kmPPPPmk.',
  'kmpCCCCpmk',
  'kmpCwwCpmk',
  'kmpCCCCpmk',
  '.kmppppmk.',
  '..kkkkkk..',
  '...kssK...'.replace('K', 'k'),
  '..kmmmmk..',
];

function makeCanvas(rows, pal) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = rows[0].length;
  c.height = rows.length;
  const g = c.getContext('2d');
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const col = pal[row[x]];
      if (!col) continue;
      g.fillStyle = col;
      g.fillRect(x, y, 1, 1);
    }
  }
  return c;
}

export function buildTargetSprites() {
  return {
    zurkA: makeCanvas(ZURK_A, TARGET_PAL),
    zurkB: makeCanvas(ZURK_B, TARGET_PAL),
    sentinel: makeCanvas(SENTINEL, TARGET_PAL),
    relay: makeCanvas(RELAY, TARGET_PAL),
  };
}
