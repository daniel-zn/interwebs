// Dedicated cat sprite, coat palette, and markings module.
//
// ============================================================================
// CUSTOMIZING OSCAR'S APPEARANCE (NO GAMEPLAY CODE CHANGES NEEDED)
// ============================================================================
// Once reference photos of Oscar arrive, edit OSCAR_APPEARANCE below:
//   - coatPattern: 'tabby' | 'tuxedo' | 'calico' | 'solid' | 'bicolor' | 'patches'
//   - palette: adjust primary/secondary fur, stripes/patches, belly/bib, muzzle,
//     paws, earTips, earInner, nose, eyes, tailTip, and Stray harness/LED colors.
// Every sprite pose (idle, blink, crouch, fly) and HUD icon is generated
// directly from OSCAR_APPEARANCE so changes propagate everywhere automatically.

export const OSCAR_APPEARANCE = {
  name: 'OSCAR',
  // Supported patterns: 'tabby' | 'tuxedo' | 'calico' | 'solid' | 'bicolor' | 'patches'
  coatPattern: 'tabby',
  palette: {
    outline: '#07081a',    // k - crisp dark pixel outline
    primary: '#f28c38',    // o - main fur color
    secondary: '#ffba66',  // l - highlight / secondary patch color
    stripe: '#b8541e',     // s - tabby stripes or dark patches
    belly: '#fff0d4',      // w - chest/belly/bib fur
    muzzle: '#fff4df',     // u - muzzle & chin fur
    paws: '#fff4df',       // f - front & back paw mittens
    earTips: '#c96224',    // t - ear tip shading
    earInner: '#ff96a8',   // p - inner ear pink
    nose: '#ff7b8a',       // n - nose pink
    eyes: '#98ff66',       // e - eye color
    tailTip: '#fff0d4',    // T - tail tip color
    harness: '#4b5575',    // h - Oscar's signature Stray cyberpunk harness
    harnessHi: '#8596c7',  // H - harness buckle & strap highlight
    led: '#5cf2ff',        // c - B-12 / harness cyan LED pack
  },
};

// Backwards-compatible alias for direct palette lookups
export const OSCAR_COAT = OSCAR_APPEARANCE.palette;

export const CAT_TYPES = {
  oscar: {
    id: 'oscar',
    name: 'OSCAR',
    isHero: true,
    hasHarness: true,
    hasB12: true,
    ability: 'POUNCE DASH',
    hint: 'TAP MID-AIR: OSCAR NEON POUNCE DASH!',
    accent: '#ff9b54',
    trailColors: ['#ffd15c', '#5cf2ff'],
    radius: 7.5,
    mass: 1.2,
  },
  defluxor: {
    id: 'defluxor',
    name: 'DEFLUXOR',
    isHero: false,
    hasHarness: false,
    hasB12: false,
    ability: 'UV EMP PULSE',
    hint: 'TAP MID-AIR: UV SHOCKWAVE BLAST',
    accent: '#5cf2ff',
    trailColors: ['#5cf2ff', '#aafaff'],
    radius: 7.5,
    mass: 1.1,
    palette: {
      outline: '#07081a',
      primary: '#667594',
      secondary: '#93a3c4',
      stripe: '#3f4a66',
      belly: '#d6e1f5',
      muzzle: '#e2ebfa',
      paws: '#d6e1f5',
      earTips: '#3f4a66',
      earInner: '#d48aa8',
      nose: '#ff8da8',
      eyes: '#5cf2ff',
      tailTip: '#d6e1f5',
      collar: '#224566',
      collarHi: '#5cf2ff',
    },
  },
  chonker: {
    id: 'chonker',
    name: 'CHONKER',
    isHero: false,
    hasHarness: false,
    hasB12: false,
    ability: 'ROOFTOP SLAM',
    hint: 'TAP MID-AIR: HEAVY DIVE SLAM',
    accent: '#ffd15c',
    trailColors: ['#ffd15c', '#ff9b54'],
    radius: 9.2,
    mass: 2.05,
    palette: {
      outline: '#07081a',
      primary: '#8a6c56',
      secondary: '#b39278',
      stripe: '#543e30',
      belly: '#ede0d1',
      muzzle: '#f5ece1',
      paws: '#ede0d1',
      earTips: '#543e30',
      earInner: '#e08d99',
      nose: '#d97380',
      eyes: '#ffd15c',
      tailTip: '#543e30',
      collar: '#694e26',
      collarHi: '#ffd15c',
    },
  },
  trio: {
    id: 'trio',
    name: 'ALLEY TRIO',
    isHero: false,
    hasHarness: false,
    hasB12: false,
    ability: 'ZOOMIES SPLIT',
    hint: 'TAP MID-AIR: SPLIT INTO 3 KITTENS',
    accent: '#ff6ad5',
    trailColors: ['#ff6ad5', '#ffd0f0'],
    radius: 6.4,
    mass: 0.88,
    palette: {
      outline: '#07081a',
      primary: '#453c59',
      secondary: '#6b5e87',
      stripe: '#292238',
      belly: '#f0e6ff',
      muzzle: '#f7f0ff',
      paws: '#f0e6ff',
      earTips: '#292238',
      earInner: '#ff85c0',
      nose: '#ff70b8',
      eyes: '#ff80e5',
      tailTip: '#f0e6ff',
      collar: '#6e2760',
      collarHi: '#ff6ad5',
    },
  },
};

// Base 18x14 pixel grids for Oscar (facing right) with Stray harness/LED (`h`, `H`, `c`).
// Tokens: '.' transparent, 'k' outline, 'o' primary, 'l' secondary/highlight,
// 's' stripe/patch, 'w' belly/bib, 'u' muzzle, 'f' paws, 't' ear tips,
// 'p' ear inner, 'n' nose, 'e' eye, 'T' tail tip, 'h'/'H'/'c' Stray harness + LED.
export const OSCAR_GRIDS = {
  idle: [
    '.........kk...kk..',
    '........ktpk.ktpk.',
    '..kk....kolskolok.',
    '.kTk....koolllook.',
    '.kok....koekloeko.',
    '..ksk...koolunook.',
    '...kok..kkuuuuukk.',
    '...kskkkhhHccHhhk.',
    '....kooshhhhhhhok.',
    '....koosooHooowwk.',
    '.....ksooooooowwk.',
    '.....kkoowwkkowwk.',
    '......kffkk..kffk.',
    '......kkkk...kkkk.',
  ],
  blink: [
    '.........kk...kk..',
    '........ktpk.ktpk.',
    '..kk....kolskolok.',
    '.kTk....koolllook.',
    '.kok....kokklokko.',
    '..ksk...koolunook.',
    '...kok..kkuuuuukk.',
    '...kskkkhhHccHhhk.',
    '....kooshhhhhhhok.',
    '....koosooHooowwk.',
    '.....ksooooooowwk.',
    '.....kkoowwkkowwk.',
    '......kffkk..kffk.',
    '......kkkk...kkkk.',
  ],
  crouch: [
    '..................',
    '..................',
    '........kk...kk...',
    '.......ktpk.ktpk..',
    '..kkk..ksolslook..',
    '.kTkok.koolllook..',
    '..kkskkkoeekoeeko.',
    '....kskkhHccHhunk.',
    '...kkooshhhhhhuuk.',
    '...koosooooHooowk.',
    '...kffkoooooofffk.',
    '...kkkkwwwwwwkkkk.',
    '......kkkkkkkk....',
    '..................',
  ],
  fly: [
    '..................',
    '...........kk..kk.',
    '..........ktpkktpk',
    '..........ksollook',
    '.kkk......koolleek',
    'kTkokkkk..kooolunk',
    '.kkksooshhHccHuuuk',
    '....kooshhhhhhhook',
    '.....ksoooHoooook.',
    '....kffkkkkkkooffk',
    '....kkkk....kkkkk.',
    '..................',
  ],
  icon: [
    '..kk....kk..',
    '.ktpk..ktpk.',
    '.kolskkslok.',
    'koollllloook',
    'koekloolkeok',
    'koollunllook',
    '.kkuuuuuukk.',
    '..khhccHhk..',
    '...kkkkkk...',
    '............',
  ],
};

// Supporting alley-cat grids (NO Stray harness — only a simple collar `r`/`R`).
const ALLY_GRIDS = {
  idle: [
    '.........kk...kk..',
    '........ktpk.ktpk.',
    '..kk....kolskolok.',
    '.kTk....koolllook.',
    '.kok....koekloeko.',
    '..ksk...koolunook.',
    '...kok..kkuuuuukk.',
    '...kskkkrrRrrRrrk.',
    '....koosooooooook.',
    '....koosoooooowwk.',
    '.....ksooooooowwk.',
    '.....kkoowwkkowwk.',
    '......kffkk..kffk.',
    '......kkkk...kkkk.',
  ],
  crouch: [
    '..................',
    '..................',
    '........kk...kk...',
    '.......ktpk.ktpk..',
    '..kkk..ksolslook..',
    '.kTkok.koolllook..',
    '..kkskkkoeekoeeko.',
    '....kskkrrRrrrunk.',
    '...kkoosoooooouuk.',
    '...koosoooooooowk.',
    '...kffkoooooofffk.',
    '...kkkkwwwwwwkkkk.',
    '......kkkkkkkk....',
    '..................',
  ],
  fly: [
    '..................',
    '...........kk..kk.',
    '..........ktpkktpk',
    '..........ksollook',
    '.kkk......koolleek',
    'kTkokkkk..kooolunk',
    '.kkksoosrrRrrRuuuk',
    '....koosooooooook.',
    '.....ksoooooooook.',
    '....kffkkkkkkooffk',
    '....kkkk....kkkkk.',
    '..................',
  ],
  chonkerIdle: [
    '........kk...kk...',
    '.......ktpk.ktpk..',
    '..kk...kolskolok..',
    '.kTk..koolllloook.',
    '.kok..koeekloeeko.',
    '..ksk.koollunlook.',
    '...kokkkuuuuuuukk.',
    '..kkskkrrRrrRrrrk.',
    '.kkoossoooooooook.',
    '.koosooooooooowwk.',
    '.koosooooooooowwk.',
    '..kkoooowwwwoowwk.',
    '...kkffkkkkkkffkk.',
    '....kkkk....kkkk..',
  ],
  chonkerFly: [
    '..................',
    '.........kk...kk..',
    '........ktpk.ktpk.',
    '..kk...ksolslolok.',
    '.kTkkk.koollleeko.',
    '..kkskkrrRrrrrunk.',
    '...koosooooooouuk.',
    '..kkoosooooooowwk.',
    '..koosoooooooowwk.',
    '...kkffkkkkkkffkk.',
    '....kkkk....kkkk..',
    '..................',
  ],
  icon: [
    '..kk....kk..',
    '.ktpk..ktpk.',
    '.kolskkslok.',
    'koollllloook',
    'koekloolkeok',
    'koollunllook',
    '.kkuuuuuukk.',
    '..krrRRrrk..',
    '...kkkkkk...',
    '............',
  ],
};

/**
 * Applies a coat pattern transform ('tabby' | 'tuxedo' | 'calico' | 'solid' | 'bicolor' | 'patches')
 * to a base pixel grid so Oscar's markings can be switched purely via OSCAR_APPEARANCE.coatPattern.
 */
export function applyCoatPattern(rows, pattern = 'tabby') {
  if (pattern === 'tabby') return rows;
  return rows.map((row, y) => {
    let out = '';
    for (let x = 0; x < row.length; x++) {
      let ch = row[x];
      if (pattern === 'solid') {
        if (ch === 's' || ch === 'l' || ch === 'w' || ch === 'u' || ch === 'f' || ch === 't' || ch === 'T') {
          ch = 'o';
        }
      } else if (pattern === 'tuxedo') {
        // Dark primary coat, crisp white bib/muzzle/paws, no tabby stripes
        if (ch === 's' || ch === 'l' || ch === 't') ch = 'o';
      } else if (pattern === 'bicolor') {
        // Half primary, half white lower/chest + mask
        if (ch === 's') ch = 'o';
        else if (ch === 'o' && y >= 9) ch = 'w';
        else if (ch === 'l' && x >= 11) ch = 'w';
      } else if (pattern === 'calico') {
        // Tri-color patches: white base with primary + stripe patches
        if (ch === 'o') {
          const patch = ((x + y * 2) % 7);
          ch = patch < 2 ? 'w' : patch < 5 ? 'o' : 's';
        } else if (ch === 'l') {
          ch = (x + y) % 2 === 0 ? 'w' : 'l';
        }
      } else if (pattern === 'patches') {
        // Bold organic spots/patches of secondary & stripe over primary
        if (ch === 'o' && ((x * 3 + y * 5) % 11 < 3)) ch = 's';
        else if (ch === 's' && ((x + y) % 2 === 0)) ch = 'l';
      }
      out += ch;
    }
    return out;
  });
}

export function resolvePalette(typeId, appearance = OSCAR_APPEARANCE) {
  const p = typeId === 'oscar' ? appearance.palette : (CAT_TYPES[typeId]?.palette || appearance.palette);
  return {
    k: p.outline,
    o: p.primary,
    l: p.secondary,
    s: p.stripe,
    w: p.belly,
    u: p.muzzle,
    f: p.paws,
    t: p.earTips,
    p: p.earInner,
    n: p.nose,
    e: p.eyes,
    T: p.tailTip,
    h: p.harness || p.collar || '#4b5575',
    H: p.harnessHi || p.collarHi || '#7e8bb3',
    c: p.led || p.collarHi || '#5cf2ff',
    r: p.collar || '#4b5575',
    R: p.collarHi || '#7e8bb3',
  };
}

// B-12 hovering companion drone (9x8) — exclusively shadows Oscar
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

export function buildCatSprites(appearance = OSCAR_APPEARANCE) {
  const sprites = {};
  for (const id of Object.keys(CAT_TYPES)) {
    const pal = resolvePalette(id, appearance);
    if (id === 'oscar') {
      const pat = appearance.coatPattern || 'tabby';
      sprites.oscar = {
        idle: makeCanvas(applyCoatPattern(OSCAR_GRIDS.idle, pat), pal),
        blink: makeCanvas(applyCoatPattern(OSCAR_GRIDS.blink, pat), pal),
        crouch: makeCanvas(applyCoatPattern(OSCAR_GRIDS.crouch, pat), pal),
        fly: makeCanvas(applyCoatPattern(OSCAR_GRIDS.fly, pat), pal),
        icon: makeCanvas(applyCoatPattern(OSCAR_GRIDS.icon, pat), pal),
      };
    } else {
      const isChonker = id === 'chonker';
      sprites[id] = {
        idle: makeCanvas(isChonker ? ALLY_GRIDS.chonkerIdle : ALLY_GRIDS.idle, pal),
        blink: makeCanvas(isChonker ? ALLY_GRIDS.chonkerIdle : ALLY_GRIDS.idle, pal),
        crouch: makeCanvas(ALLY_GRIDS.crouch, pal),
        fly: makeCanvas(isChonker ? ALLY_GRIDS.chonkerFly : ALLY_GRIDS.fly, pal),
        icon: makeCanvas(ALLY_GRIDS.icon, pal),
      };
    }
  }
  sprites.b12 = makeCanvas(B12_GRID, B12_PAL);
  return sprites;
}
