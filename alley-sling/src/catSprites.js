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
  // Supported patterns: 'sealpoint' | 'tabby' | 'tuxedo' | 'calico' | 'solid' | 'bicolor' | 'patches'
  // Styled after the real Oscar: fluffy seal-point Balinese/Ragdoll with dark espresso mask,
  // dark ears with pale inner fluff, cream ruff & toasted-fawn body, dark boots, bushy dark tail,
  // and piercing icy sky-blue eyes.
  coatPattern: 'sealpoint',
  palette: {
    outline: '#09070d',    // k - crisp dark ink outline
    primary: '#cbb292',    // o - warm latte-cream fluffy body fur
    secondary: '#ecdcc2',  // l - bright cream cheek & chest ruff highlight
    stripe: '#7a5e49',     // s - toasted-mocha back/flank & tail shading
    belly: '#f2e4cc',      // w - lush pale cream ruff & belly fluff
    muzzle: '#34241c',     // u - dark seal-brown face mask & muzzle
    paws: '#261a14',       // f - dark espresso seal-point boots & paws
    earTips: '#281b15',    // t - dark seal-brown ears
    earInner: '#dfd5c7',   // p - pale cream-silver fluffy ear interior
    nose: '#19110e',       // n - dark seal-brown nose
    eyes: '#8be6ff',       // e - piercing icy sky-blue eyes
    tailTip: '#33231b',    // T - bushy dark espresso tail plume
    harness: '#3d4d6e',    // h - Oscar's signature Stray cyberpunk harness
    harnessHi: '#8da4d6',  // H - harness buckle & strap highlight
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
    accent: '#8be6ff',
    trailColors: ['#ffd15c', '#8be6ff'],
    radius: 7.5,
    mass: 1.2,
  },
  defluxor: {
    id: 'defluxor',
    name: 'DEFLUXOR',
    isHero: false,
    hasHarness: false,
    hasB12: false,
    coatPattern: 'tuxedo',
    ability: 'UV EMP PULSE',
    hint: 'TAP MID-AIR: UV SHOCKWAVE BLAST',
    accent: '#5cf2ff',
    trailColors: ['#5cf2ff', '#aafaff'],
    radius: 7.5,
    mass: 1.1,
    // Sleek charcoal / midnight-blue tuxedo cat with bright cyan eyes & glowing cyan collar tag
    palette: {
      outline: '#07081a',
      primary: '#222a42',
      secondary: '#374469',
      stripe: '#181e30',
      belly: '#eef4ff',
      muzzle: '#ffffff',
      paws: '#ffffff',
      earTips: '#181e30',
      earInner: '#8a7ca8',
      nose: '#c7a4d6',
      eyes: '#5cf2ff',
      tailTip: '#eef4ff',
      collar: '#163854',
      collarHi: '#5cf2ff',
    },
  },
  chonker: {
    id: 'chonker',
    name: 'CHONKER',
    isHero: false,
    hasHarness: false,
    hasB12: false,
    coatPattern: 'tabby',
    ability: 'ROOFTOP SLAM',
    hint: 'TAP MID-AIR: HEAVY DIVE SLAM',
    accent: '#ffd15c',
    trailColors: ['#ffd15c', '#ff9b54'],
    radius: 9.2,
    mass: 2.05,
    // Hefty smoky-grey / silver tabby with warm amber eyes & small amber bandana
    palette: {
      outline: '#07081a',
      primary: '#7b8496',
      secondary: '#b0b9c9',
      stripe: '#454d5e',
      belly: '#e6ebf5',
      muzzle: '#eff3fa',
      paws: '#e6ebf5',
      earTips: '#454d5e',
      earInner: '#d99aa8',
      nose: '#cf8292',
      eyes: '#ffd15c',
      tailTip: '#454d5e',
      collar: '#a6651c',
      collarHi: '#ffd15c',
    },
  },
  trio: {
    id: 'trio',
    name: 'ALLEY TRIO',
    isHero: false,
    hasHarness: false,
    hasB12: false,
    coatPattern: 'tabby',
    ability: 'ZOOMIES SPLIT',
    hint: 'TAP MID-AIR: SPLIT INTO 3 KITTENS',
    accent: '#ff6ad5',
    trailColors: ['#ff6ad5', '#ffd0f0'],
    radius: 6.4,
    mass: 0.88,
    // Snowy-cream / lilac-tipped alley kittens with bright magenta-pink collars & eyes
    palette: {
      outline: '#07081a',
      primary: '#f2ebf7',
      secondary: '#ffffff',
      stripe: '#b294cf',
      belly: '#ffffff',
      muzzle: '#ffffff',
      paws: '#ffffff',
      earTips: '#9a78bd',
      earInner: '#ffa6d8',
      nose: '#ff70b8',
      eyes: '#ff52c8',
      tailTip: '#9a78bd',
      collar: '#9e247d',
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
    '..kkk...ktpk.ktpk.',
    '.kTTTk..kluuuluok.',
    '.kTsTk..kluuuulok.',
    '..kTTk..kueulueuk.',
    '..kTsk..kluunuulk.',
    '...ksk..kllwwwllk.',
    '...kskkkhhHccHhhk.',
    '....kssshhhhhhhwk.',
    '....ksssooHooowwk.',
    '.....ksooooooowwk.',
    '.....kkffwwkkffwk.',
    '......kffkk..kffk.',
    '......kkkk...kkkk.',
  ],
  blink: [
    '.........kk...kk..',
    '..kkk...ktpk.ktpk.',
    '.kTTTk..kluuuluok.',
    '.kTsTk..kluuuulok.',
    '..kTTk..kukklukuk.',
    '..kTsk..kluunuulk.',
    '...ksk..kllwwwllk.',
    '...kskkkhhHccHhhk.',
    '....kssshhhhhhhwk.',
    '....ksssooHooowwk.',
    '.....ksooooooowwk.',
    '.....kkffwwkkffwk.',
    '......kffkk..kffk.',
    '......kkkk...kkkk.',
  ],
  crouch: [
    '..................',
    '..................',
    '........kk...kk...',
    '.kkk...ktpk.ktpk..',
    'kTTTk..kluuuluok..',
    'kTsTkk.kluuuulok..',
    '.kkTskkkkueulueuk.',
    '...kskkkhHccHuunk.',
    '...kkssshhhhhwllk.',
    '...ksssooooHooowk.',
    '...kffkoooooofffk.',
    '...kkkkwwwwwwkkkk.',
    '......kkkkkkkk....',
    '..................',
  ],
  fly: [
    '..................',
    '...........kk..kk.',
    '..........ktpkktpk',
    '.kkkk.....kluuulok',
    'kTTTTkk...kluueeuk',
    'kTsTTskk..kluuulnk',
    '.kkkssoshhHccHwllk',
    '....kssshhhhhhhwwk',
    '.....ksoooHoooowk.',
    '....kffkkkkkkofffk',
    '....kkkk....kkkkk.',
    '..................',
  ],
  icon: [
    '..kk....kk..',
    '.ktpk..ktpk.',
    '.kluukkulk..',
    'kluuuuuuulok',
    'klueuuuueulk',
    'kluuunnuuulk',
    '.kllwwwwllk.',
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
 * Applies a coat pattern transform ('sealpoint' | 'tabby' | 'tuxedo' | 'calico' | 'solid' | 'bicolor' | 'patches')
 * to a base pixel grid so Oscar's markings can be switched purely via OSCAR_APPEARANCE.coatPattern.
 */
export function applyCoatPattern(rows, pattern = 'sealpoint') {
  if (pattern === 'sealpoint') return rows;
  return rows.map((row, y) => {
    let out = '';
    for (let x = 0; x < row.length; x++) {
      let ch = row[x];
      if (pattern === 'tabby') {
        // Classic striped tabby: convert seal mask to primary and stripe back/flanks
        if (ch === 'u') ch = 'o';
        else if (ch === 'o' && ((x + y) % 3 === 0)) ch = 's';
      } else if (pattern === 'solid') {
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
      const pat = CAT_TYPES[id]?.coatPattern || 'tabby';
      sprites[id] = {
        idle: makeCanvas(applyCoatPattern(isChonker ? ALLY_GRIDS.chonkerIdle : ALLY_GRIDS.idle, pat), pal),
        blink: makeCanvas(applyCoatPattern(isChonker ? ALLY_GRIDS.chonkerIdle : ALLY_GRIDS.idle, pat), pal),
        crouch: makeCanvas(applyCoatPattern(ALLY_GRIDS.crouch, pat), pal),
        fly: makeCanvas(applyCoatPattern(isChonker ? ALLY_GRIDS.chonkerFly : ALLY_GRIDS.fly, pat), pal),
        icon: makeCanvas(applyCoatPattern(ALLY_GRIDS.icon, pat), pal),
      };
    }
  }
  sprites.b12 = makeCanvas(B12_GRID, B12_PAL);
  return sprites;
}
