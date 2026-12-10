// 9 handcrafted Stray-inspired levels across 5 walled-city districts.
// Every block is placed flush from GROUND_Y (198) upward using exact heights
// so structures stand rock-solid with zero overlap or jitter at level start.

export const GROUND_Y = 198;
export const WORLD_W = 620;
export const SLING_X = 88;
export const SLING_Y = 160;

// Helper: creates a block whose bottom rests cleanly at `bottomY`.
function box(cx, bottomY, w, h, material, extra = {}) {
  return { x: cx, y: bottomY - h / 2, w, h, material, ...extra };
}

// Helper: creates a target whose bottom rests cleanly at `bottomY`.
function zurk(cx, bottomY) {
  return { kind: 'zurk', x: cx, y: bottomY - 6.5 };
}
function relay(cx, bottomY) {
  return { kind: 'relay', x: cx, y: bottomY - 7 };
}
function sentinel(cx, cy, sweep = 0.5) {
  return { kind: 'sentinel', x: cx, y: cy, hover: true, sweep };
}

export const LEVELS = [
  {
    id: 'slums-1',
    number: 1,
    district: 'THE SLUMS',
    name: 'ALLEY WARMUP',
    palette: 'slums',
    cats: ['oscar', 'oscar', 'oscar'],
    stars: [1200, 2600, 3400],
    tip: 'DRAG OSCAR TO AIM. TAP MID-AIR FOR POUNCE DASH!',
    blocks: [
      // Simple wood + neon glass shack
      box(350, GROUND_Y, 10, 34, 'wood'),
      box(406, GROUND_Y, 10, 34, 'wood'),
      box(378, GROUND_Y - 34, 70, 8, 'wood'),
      box(360, GROUND_Y - 42, 8, 26, 'glass'),
      box(396, GROUND_Y - 42, 8, 26, 'glass'),
      box(378, GROUND_Y - 68, 50, 7, 'glass'),
    ],
    targets: [
      zurk(378, GROUND_Y),
      zurk(378, GROUND_Y - 42),
    ],
  },
  {
    id: 'slums-2',
    number: 2,
    district: 'THE SLUMS',
    name: 'NEON NOODLE',
    palette: 'slums',
    cats: ['oscar', 'oscar', 'trio'],
    stars: [2000, 3400, 4400],
    tip: 'AIM FOR THE GLOWING COOLANT CANISTER!',
    blocks: [
      // Two-bay noodle stall with explosive coolant canister inside
      box(328, GROUND_Y, 10, 36, 'wood'),
      box(378, GROUND_Y, 10, 36, 'wood'),
      box(428, GROUND_Y, 10, 36, 'wood'),
      box(353, GROUND_Y - 36, 62, 8, 'wood'),
      box(403, GROUND_Y - 36, 62, 8, 'wood'),
      // Coolant canister in left bay
      box(353, GROUND_Y, 12, 16, 'canister'),
      // Upper neon sign frame
      box(352, GROUND_Y - 44, 8, 28, 'glass'),
      box(404, GROUND_Y - 44, 8, 28, 'glass'),
      box(378, GROUND_Y - 72, 66, 8, 'glass'),
    ],
    targets: [
      zurk(403, GROUND_Y),
      zurk(378, GROUND_Y - 44),
      zurk(378, GROUND_Y - 80),
    ],
  },
  {
    id: 'neon-1',
    number: 3,
    district: 'NEON ALLEY',
    name: 'SENTINEL WATCH',
    palette: 'neon',
    cats: ['defluxor', 'oscar', 'oscar'],
    stars: [2200, 3600, 4600],
    tip: 'DEFLUXOR: TAP MID-AIR TO FIRE UV EMP PULSE!',
    blocks: [
      // Shelter protecting a Zurk and Relay
      box(340, GROUND_Y, 10, 38, 'metal'),
      box(400, GROUND_Y, 10, 38, 'metal'),
      box(370, GROUND_Y - 38, 74, 8, 'wood'),
      box(352, GROUND_Y - 46, 8, 24, 'glass'),
      box(388, GROUND_Y - 46, 8, 24, 'glass'),
      box(370, GROUND_Y - 70, 48, 7, 'wood'),
    ],
    targets: [
      zurk(370, GROUND_Y),
      relay(370, GROUND_Y - 46),
      sentinel(315, 114, 0.55),
    ],
  },
  {
    id: 'neon-2',
    number: 4,
    district: 'NEON ALLEY',
    name: 'COOLANT STACK',
    palette: 'neon',
    cats: ['oscar', 'defluxor', 'oscar'],
    stars: [2600, 4000, 5200],
    tip: 'CHAIN-REACT THE CANISTERS ACROSS THE BRIDGE!',
    blocks: [
      // Left tower
      box(320, GROUND_Y, 10, 36, 'wood'),
      box(366, GROUND_Y, 10, 36, 'wood'),
      box(343, GROUND_Y - 36, 58, 8, 'wood'),
      box(343, GROUND_Y, 12, 16, 'canister'),
      // Right tower
      box(420, GROUND_Y, 10, 36, 'wood'),
      box(466, GROUND_Y, 10, 36, 'wood'),
      box(443, GROUND_Y - 36, 58, 8, 'wood'),
      box(443, GROUND_Y, 12, 16, 'canister'),
      // High glass bridge
      box(343, GROUND_Y - 44, 8, 28, 'glass'),
      box(443, GROUND_Y - 44, 8, 28, 'glass'),
      box(393, GROUND_Y - 72, 116, 8, 'glass'),
    ],
    targets: [
      zurk(343, GROUND_Y - 44),
      zurk(443, GROUND_Y - 44),
      relay(393, GROUND_Y - 80),
      sentinel(393, 152, 0.4),
    ],
  },
  {
    id: 'midtown-1',
    number: 5,
    district: 'MIDTOWN ROOFTOPS',
    name: 'AC BUNKER',
    palette: 'midtown',
    cats: ['chonker', 'oscar', 'defluxor'],
    stars: [2400, 3800, 4800],
    tip: 'CHONKER: TAP ABOVE THE METAL ROOF TO SLAM DOWN!',
    blocks: [
      // Heavy corrugated metal bunker
      box(342, GROUND_Y, 12, 42, 'concrete'),
      box(422, GROUND_Y, 12, 42, 'concrete'),
      box(382, GROUND_Y - 42, 96, 10, 'metal'),
      // AC unit penthouse on top
      box(358, GROUND_Y - 52, 10, 26, 'metal'),
      box(406, GROUND_Y - 52, 10, 26, 'metal'),
      box(382, GROUND_Y - 78, 62, 9, 'metal'),
      // Canister tucked inside lower bunker
      box(366, GROUND_Y, 12, 16, 'canister'),
    ],
    targets: [
      zurk(396, GROUND_Y),
      zurk(382, GROUND_Y - 52),
      relay(382, GROUND_Y - 87),
    ],
  },
  {
    id: 'midtown-2',
    number: 6,
    district: 'MIDTOWN ROOFTOPS',
    name: 'SPLIT SHIFT',
    palette: 'midtown',
    cats: ['trio', 'trio', 'oscar'],
    stars: [2500, 4100, 5200],
    tip: 'ALLEY TRIO: TAP EARLY TO SPLIT INTO 3 KITTENS!',
    blocks: [
      // Booth 1
      box(306, GROUND_Y, 8, 30, 'glass'),
      box(342, GROUND_Y, 8, 30, 'glass'),
      box(324, GROUND_Y - 30, 46, 7, 'glass'),
      // Booth 2
      box(378, GROUND_Y, 8, 36, 'wood'),
      box(414, GROUND_Y, 8, 36, 'wood'),
      box(396, GROUND_Y - 36, 46, 7, 'glass'),
      // Booth 3
      box(448, GROUND_Y, 8, 30, 'glass'),
      box(484, GROUND_Y, 8, 30, 'glass'),
      box(466, GROUND_Y - 30, 46, 7, 'glass'),
    ],
    targets: [
      zurk(324, GROUND_Y),
      zurk(396, GROUND_Y),
      zurk(466, GROUND_Y),
      sentinel(358, 118, 0.5),
      sentinel(432, 110, 0.5),
    ],
  },
  {
    id: 'deadend-1',
    number: 7,
    district: 'DEAD END',
    name: 'SEWER GATE',
    palette: 'deadend',
    cats: ['oscar', 'chonker', 'defluxor', 'oscar'],
    stars: [2800, 4400, 5600],
    tip: 'SHATTER THE SKYLIGHT OR SLAM THROUGH THE ROOF!',
    blocks: [
      // Outer concrete walls
      box(330, GROUND_Y, 14, 48, 'concrete'),
      box(446, GROUND_Y, 14, 48, 'concrete'),
      // Inner wood pillars
      box(366, GROUND_Y, 9, 48, 'wood'),
      box(410, GROUND_Y, 9, 48, 'wood'),
      // Metal roof wings + glass skylight center (flush, zero overlap)
      box(345, GROUND_Y - 48, 44, 9, 'metal'),
      box(431, GROUND_Y - 48, 44, 9, 'metal'),
      box(388, GROUND_Y - 48, 38, 7, 'glass'),
      // Canister in the heart of the gate
      box(388, GROUND_Y, 12, 16, 'canister'),
      // Upper guard turret
      box(358, GROUND_Y - 57, 9, 24, 'wood'),
      box(418, GROUND_Y - 57, 9, 24, 'wood'),
      box(388, GROUND_Y - 81, 70, 8, 'metal'),
    ],
    targets: [
      zurk(348, GROUND_Y),
      zurk(428, GROUND_Y),
      relay(388, GROUND_Y - 55),
      sentinel(388, 92, 0.6),
    ],
  },
  {
    id: 'deadend-2',
    number: 8,
    district: 'DEAD END',
    name: 'ZURK NEST',
    palette: 'deadend',
    cats: ['trio', 'defluxor', 'chonker', 'oscar'],
    stars: [3200, 4800, 6200],
    tip: 'MULTI-TIER ZURK NEST — TRIGGER CHAIN REACTIONS!',
    blocks: [
      // Ground floor scaffolding (3 bays)
      box(314, GROUND_Y, 10, 34, 'wood'),
      box(364, GROUND_Y, 10, 34, 'wood'),
      box(414, GROUND_Y, 10, 34, 'wood'),
      box(464, GROUND_Y, 10, 34, 'wood'),
      box(339, GROUND_Y - 34, 60, 8, 'wood'),
      box(389, GROUND_Y - 34, 60, 8, 'wood'),
      box(439, GROUND_Y - 34, 60, 8, 'wood'),
      // Second floor
      box(339, GROUND_Y - 42, 9, 30, 'glass'),
      box(389, GROUND_Y - 42, 9, 30, 'metal'),
      box(439, GROUND_Y - 42, 9, 30, 'glass'),
      box(364, GROUND_Y - 72, 60, 8, 'wood'),
      box(414, GROUND_Y - 72, 60, 8, 'wood'),
      // Canisters
      box(389, GROUND_Y, 12, 16, 'canister'),
      box(389, GROUND_Y - 80, 12, 16, 'canister'),
    ],
    targets: [
      zurk(339, GROUND_Y),
      zurk(439, GROUND_Y),
      zurk(364, GROUND_Y - 42),
      zurk(414, GROUND_Y - 42),
      sentinel(310, 112, 0.5),
      sentinel(470, 116, 0.5),
    ],
  },
  {
    id: 'control-1',
    number: 9,
    district: 'CONTROL ROOM',
    name: 'MAINFRAME CORE',
    palette: 'control',
    cats: ['oscar', 'defluxor', 'chonker', 'trio'],
    stars: [3600, 5400, 6800],
    tip: 'SHUT DOWN ALL CORRUPT RELAYS TO FREE THE CITY!',
    blocks: [
      // Left concrete pylon
      box(318, GROUND_Y, 14, 44, 'concrete'),
      box(364, GROUND_Y, 10, 44, 'metal'),
      box(341, GROUND_Y - 44, 60, 9, 'metal'),
      // Center core chamber
      box(418, GROUND_Y, 10, 44, 'metal'),
      box(391, GROUND_Y - 44, 52, 8, 'glass'),
      box(391, GROUND_Y, 12, 16, 'canister'),
      // Right concrete pylon
      box(464, GROUND_Y, 14, 44, 'concrete'),
      box(441, GROUND_Y - 44, 60, 9, 'metal'),
      // Upper mainframe crown
      box(341, GROUND_Y - 53, 9, 30, 'glass'),
      box(441, GROUND_Y - 53, 9, 30, 'glass'),
      box(391, GROUND_Y - 83, 112, 9, 'metal'),
      box(391, GROUND_Y - 92, 12, 16, 'canister'),
    ],
    targets: [
      relay(341, GROUND_Y),
      relay(441, GROUND_Y),
      relay(391, GROUND_Y - 52),
      sentinel(341, 100, 0.55),
      sentinel(441, 100, 0.55),
    ],
  },
];
