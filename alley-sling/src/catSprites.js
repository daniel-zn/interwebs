// Dedicated cat sprite, coat palette, and markings module.
//
// CUSTOMIZING OSCAR'S LOOK:
// Edit OSCAR_COAT colors or the pixel rows in OSCAR_GRIDS below to match
// reference photos of Oscar (coat base, stripes/patches, belly, muzzle, paws,
// eye color, and ear tips). Every sprite pose and HUD icon is built directly
// from this palette + grid data, so changes propagate everywhere automatically.

export const OSCAR_COAT = {
  outline: '#07081a',   // k - crisp dark pixel outline
  primary: '#f28c38',   // o - main tabby orange fur
  light: '#ffba66',     // l - sunlit orange highlight / forehead
  stripe: '#b8541e',    // s - darker tabby mackerel stripes & tail rings
  belly: '#fff0d4',     // w - cream chest, belly, muzzle, paw tips
  earInner: '#ff96a8',  // p - inner ear pink
  nose: '#ff7b8a',      // n - nose pink
  eyes: '#98ff66',      // e - bright green cat eyes
  harness: '#4b5575',   // h - Stray-style cyberpunk harness straps
  harnessHi: '#7e8bb3', // H - harness buckle highlight
  led: '#5cf2ff',       // c - B-12 / harness cyan LED
  glow: '#ff52c8',      // m - neon magenta accent (ability / trio)
  amber: '#ffd15c',     // a - warm amber accent (chonker)
};

export const CAT_TYPES = {
  oscar: {
    id: 'oscar',
    name: 'OSCAR',
    ability: 'POUNCE DASH',
    hint: 'TAP MID-AIR: NEON POUNCE DASH',
    accent: '#ff9b54',
    radius: 7.5,
    mass: 1.15,
    coatOverrides: {},
  },
  defluxor: {
    id: 'defluxor',
    name: 'DEFLUXOR',
    ability: 'UV EMP PULSE',
    hint: 'TAP MID-AIR: UV SHOCKWAVE BLAST',
    accent: '#5cf2ff',
    radius: 7.5,
    mass: 1.1,
    coatOverrides: {
      harness: '#264466',
      harnessHi: '#5cf2ff',
      led: '#aafaff',
    },
  },
  chonker: {
    id: 'chonker',
    name: 'CHONKER',
    ability: 'ROOFTOP SLAM',
    hint: 'TAP MID-AIR: HEAVY DIVE SLAM',
    accent: '#ffd15c',
    radius: 9.2,
    mass: 2.05,
    coatOverrides: {
      primary: '#e07b39',
      light: '#f5a962',
      stripe: '#8f3f1d',
      harness: '#5e4c2e',
      led: '#ffd15c',
    },
  },
  trio: {
    id: 'trio',
    name: 'ALLEY TRIO',
    ability: 'ZOOMIES SPLIT',
    hint: 'TAP MID-AIR: SPLIT INTO 3 KITTENS',
    accent: '#ff6ad5',
    radius: 6.4,
    mass: 0.88,
    coatOverrides: {
      primary: '#f59c42',
      light: '#ffd080',
      stripe: '#c45b22',
      harness: '#543063',
      led: '#ff6ad5',
    },
  },
};

function paletteFor(typeId) {
  const cfg = CAT_TYPES[typeId] || CAT_TYPES.oscar;
  const c = { ...OSCAR_COAT, ...(cfg.coatOverrides || {}) };
  return {
    k: c.outline,
    o: c.primary,
    l: c.light,
    s: c.stripe,
    w: c.belly,
    p: c.earInner,
    n: c.nose,
    e: c.eyes,
    h: c.harness,
    H: c.harnessHi,
    c: c.led,
    m: c.glow,
    a: c.amber,
  };
}

// 18x14 pixel grids for Oscar (facing right).
// Legend: '.' transparent, 'k' outline, 'o' primary fur, 'l' highlight,
// 's' tabby stripe, 'w' cream belly/muzzle/paws, 'p' ear pink, 'n' nose,
// 'e' eye, 'h'/'H' harness, 'c' cyan LED.
export const OSCAR_GRIDS = {
  idle: [
    '.........kk...kk..',
    '........kpok.kpok.',
    '..kk....kolskolok.',
    '.ksk....koolllook.',
    '.kok....koekloeko.',
    '..ksk...koolwnook.',
    '...kok..kkwwwwwkk.',
    '...kskkkhhHccHhhk.',
    '....kooshhhhhhhok.',
    '....koosooHooowwk.',
    '.....ksooooooowwk.',
    '.....kkoowwkkowwk.',
    '......kwwkk..kwwk.',
    '......kkkk...kkkk.',
  ],
  blink: [
    '.........kk...kk..',
    '........kpok.kpok.',
    '..kk....kolskolok.',
    '.ksk....koolllook.',
    '.kok....kokklokko.',
    '..ksk...koolwnook.',
    '...kok..kkwwwwwkk.',
    '...kskkkhhHccHhhk.',
    '....kooshhhhhhhok.',
    '....koosooHooowwk.',
    '.....ksooooooowwk.',
    '.....kkoowwkkowwk.',
    '......kwwkk..kwwk.',
    '......kkkk...kkkk.',
  ],
  // Ears pinned back, crouched low while pulling the slingshot
  crouch: [
    '..................',
    '..................',
    '........kk...kk...',
    '.......kpok.kpok..',
    '..kkk..ksolslook..',
    '.kskok.koolllook..',
    '..kkskkkoeekoeeko.',
    '....kskkhHccHhwnk.',
    '...kkooshhhhhhwwk.',
    '...koosooooHooowk.',
    '...kwwkoooooowwwk.',
    '...kkkkwwwwwwkkkk.',
    '......kkkkkkkk....',
    '..................',
  ],
  // Stretched mid-air pounce pose
  fly: [
    '..................',
    '...........kk..kk.',
    '..........kpokkpok',
    '..........ksollook',
    '.kkk......koolleek',
    'kskokkkk..kooolwnk',
    '.kkksooshhHccHwwwk',
    '....kooshhhhhhhook',
    '.....ksoooHoooook.',
    '....kwwkkkkkkoowwk',
    '....kkkk....kkkkk.',
    '..................',
  ],
  // Heavy chonker pose (wider 18x14)
  chonkerIdle: [
    '........kk...kk...',
    '.......kpok.kpok..',
    '..kk...kolskolok..',
    '.ksk..koolllloook.',
    '.kok..koeekloeeko.',
    '..ksk.koollwnlook.',
    '...kokkkwwwwwwwkk.',
    '..kkskkhhHccHhhok.',
    '.kkoosshhhhhhhook.',
    '.koosooooHoooowwk.',
    '.koosooooooooowwk.',
    '..kkoooowwwwoowwk.',
    '...kkwwkkkkkkwwkk.',
    '....kkkk....kkkk..',
  ],
  chonkerFly: [
    '..................',
    '.........kk...kk..',
    '........kpok.kpok.',
    '..kk...ksolslolok.',
    '.kskkk.koollleeko.',
    '..kkskkhHccHhhwnk.',
    '...kooshhhhhhhwwk.',
    '..kkoosooHoooowwk.',
    '..koosoooooooowwk.',
    '...kkwwkkkkkkwwkk.',
    '....kkkk....kkkk..',
    '..................',
  ],
  // Compact HUD portrait icon (12x10)
  icon: [
    '..kk....kk..',
    '.kpok..kpok.',
    '.kolskkslok.',
    'koollllloook',
    'koekloolkeok',
    'koollwnllook',
    '.kwwwwwwwwk.',
    '..khhccHhk..',
    '...kkkkkk...',
    '............',
  ],
};

// B-12 hovering companion drone (9x8)
const B12_PAL = {
  k: '#07081a',
  w: '#d8e4f2',
  g: '#7e8bb3',
  d: '#394466',
  c: '#5cf2ff',
  C: '#c2fcff',
};

const B12_GRID = [
  '..kkkkk..',
  '.kwwwwwk.',
  'kwgcccgwk',
  'kwgcCcgwk',
  'kdgcccgdk',
  '.kdddddk.',
  '..kk.kk..',
  '...c.c...',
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

export function buildCatSprites() {
  const sprites = {};
  for (const id of Object.keys(CAT_TYPES)) {
    const pal = paletteFor(id);
    const isChonker = id === 'chonker';
    sprites[id] = {
      idle: makeCanvas(isChonker ? OSCAR_GRIDS.chonkerIdle : OSCAR_GRIDS.idle, pal),
      blink: makeCanvas(isChonker ? OSCAR_GRIDS.chonkerIdle : OSCAR_GRIDS.blink, pal),
      crouch: makeCanvas(OSCAR_GRIDS.crouch, pal),
      fly: makeCanvas(isChonker ? OSCAR_GRIDS.chonkerFly : OSCAR_GRIDS.fly, pal),
      icon: makeCanvas(OSCAR_GRIDS.icon, pal),
    };
  }
  sprites.b12 = makeCanvas(B12_GRID, B12_PAL);
  return sprites;
}
