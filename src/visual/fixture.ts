// The map every visual test starts from: as full as a real one, and the same on every run.
// Loaded only by the build made with `--mode visual` (see main.tsx).

import type { Adversary, Background, Corridor, EventTable, Level, MapDoc, Pt, Room, Scribble, Stamp, StampKind } from '../model/types';
import { DEFAULT_SETTINGS } from '../model/types';

const rect = (id: string, name: string, x: number, y: number, w: number, h: number, description = '', adversaries: Adversary[] = []): Room => ({
  id,
  name,
  description,
  adversaries,
  shape: 'rect',
  x,
  y,
  w,
  h,
});

const poly = (id: string, name: string, points: [number, number][], description = '', adversaries: Adversary[] = []): Room => ({
  id,
  name,
  description,
  adversaries,
  shape: 'polygon',
  points: points.map(([x, y]) => ({ x, y })),
});

const corridor = (id: string, from: string, to: string, more: Partial<Corridor> = {}): Corridor => ({
  id,
  from,
  to,
  width: 28,
  fromAnchor: null,
  toAnchor: null,
  waypoints: [],
  label: '',
  doors: [],
  lockedDoors: [],
  stairsTop: null,
  oneWayTo: null,
  ...more,
});

const stamp = (id: string, kind: StampKind, x: number, y: number, rotation = 0, scale = 1): Stamp => ({ id, kind, x, y, rotation, scale });

/** A wavy ink line through the points, with a little pressure change along it. */
function scribble(id: string, points: Pt[], size = 4, color = DEFAULT_SETTINGS.inkColor): Scribble {
  const out: [number, number, number][] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    for (let t = 0; t < 1; t += 0.1) {
      const wobble = Math.sin((i + t) * 5) * 3;
      out.push([a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t + wobble, 0.4 + 0.2 * Math.sin((i + t) * 2)]);
    }
  }
  const last = points[points.length - 1];
  out.push([last.x, last.y, 0.4]);
  return { id, points: out, size, color };
}

const adversary = (id: string, name: string, stats: string, description: string, abilities: string): Adversary => ({
  id,
  name,
  stats,
  description,
  abilities,
});

/** A painted wash, as a scanned watercolour would give: SVG noise, so it is the same on every run. */
function painted(seed: number, tint: string, width = 1700, height = 1100): Background['dataUrl'] {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
<filter id="f"><feTurbulence type="fractalNoise" baseFrequency="0.0035" numOctaves="5" seed="${seed}"/>
<feColorMatrix values="0 0 0 0 0.55  0 0 0 0 0.6  0 0 0 0 0.55  0 0 0 -1.4 1.1"/></filter>
<rect width="100%" height="100%" fill="${tint}"/><rect width="100%" height="100%" filter="url(#f)" opacity="0.7"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

const background = (seed: number, tint: string): Background => ({
  dataUrl: painted(seed, tint),
  width: 1700,
  height: 1100,
  x: -150,
  y: -120,
  scale: 1,
  opacity: 0.85,
  locked: true,
});

const table = (id: string, title: string, trigger: string, entries: string[]): EventTable => ({ id, title, trigger, die: entries.length, entries });

const abbey: Level = {
  id: 'l1',
  name: 'The Drowned Abbey',
  intro: 'The tide fills the lower cloister twice a day. Between the tides the monks who never left walk their old rounds.',
  rooms: [
    rect(
      'r1',
      'Sea Gate',
      60,
      380,
      170,
      120,
      '- ⚡ Waves slap against a rusted portcullis, half raised and jammed with kelp.\n- **Portcullis** (STR save to lift it the rest of the way; noise roll on a fail)\n- Barnacled steps lead up to [[#r2]].',
    ),
    rect(
      'r2',
      'Gatehouse Guard Room',
      320,
      360,
      160,
      160,
      '- ⚡ A brazier still smoulders, though no one has fed it for a century.\n- **Weapon rack** with four rusted halberds\n- A narrow crawlway behind the rack leads to [[#r10]].',
      [
        adversary(
          'a1',
          'Gate Warden Skeleton',
          'STR 12, DEX 8, WIL 6, 4 hp, Armour 1',
          'Stands at its post and asks for the night’s password.',
          '**Halberd** (d10). **Unbroken watch:** cannot be surprised.',
        ),
      ],
    ),
    poly(
      'r3',
      'Cloister Garth',
      [
        [600, 300],
        [780, 300],
        [840, 360],
        [840, 540],
        [780, 600],
        [600, 600],
        [540, 540],
        [540, 360],
      ],
      '- ⚡ A square of drowned grass under knee-deep water, open to the grey sky.\n- **Well** in the middle, its rope still wet\n- Arcades open on every side. The refectory, [[#r6]], is down a short stair.',
    ),
    rect(
      'r4',
      'Chapter House',
      930,
      110,
      210,
      170,
      '- ⚡ Stone benches face an empty lectern. Salt crystals glitter on every seat.\n- **Altar** with a ledger of the monks’ names, the last page torn out\n- The bell tower stair, [[#r8]], can only be climbed from here.',
    ),
    rect(
      'r5',
      'Scriptorium of the Tide-Monks',
      930,
      360,
      230,
      150,
      '- ⚡ Desks in rows, each with a page still pinned under a shell.\n- **Inkwells** full of something that is not ink\n- The door to the abbot’s lodging is locked from this side.',
      [
        adversary(
          'a2',
          'Tide-Monk Revenant',
          'STR 10, DEX 10, WIL 14, 6 hp',
          'Copies the same psalm without end. Attacks whoever touches a page.',
          '**Drowning Chant:** all in the room make a STR save or take d6 damage as their lungs fill.',
        ),
        adversary('a3', 'Ink Leech Swarm', 'STR 4, DEX 14, WIL 4, 3 hp, Swarm', 'Hides in the inkwells.', '**Blind:** a hit leaves the target unable to read until washed.'),
      ],
    ),
    rect(
      'r6',
      'Refectory',
      560,
      680,
      280,
      150,
      '- ⚡ Long tables set for a meal no one ate. Crabs pick at the bowls.\n- **Pulpit** for the reader at the far end\n- Serving hatch to [[#r7]].',
    ),
    rect(
      'r7',
      'Flooded Kitchen',
      930,
      660,
      190,
      170,
      '- ⚡ Steam rises from water that is somehow warm.\n- **Ovens** big enough to crawl into, the last one hides a ladder down',
      [adversary('a4', 'Giant Kitchen Crab', 'STR 16, DEX 6, WIL 4, 8 hp, Armour 2', 'Lives in the largest oven.', '**Grab:** a hit holds the target until it makes a STR save.')],
    ),
    poly(
      'r8',
      'Bell Tower Stair',
      [
        [1230, 120],
        [1310, 120],
        [1340, 170],
        [1310, 220],
        [1230, 220],
        [1200, 170],
      ],
      '- ⚡ The stair winds down into darkness as well as up to the silent bell.\n- **Bell rope**, cut',
    ),
    rect('r9', 'Abbot’s Lodging', 1220, 370, 170, 160, '- ⚡ A narrow bed, a writing desk and a window bricked up from inside.\n- **Chest** under the bed (locked, holds the torn ledger page)'),
    rect(
      'r10',
      'Ossuary Niches',
      330,
      660,
      150,
      140,
      '- ⚡ Skulls in rows, each with a name scratched on its brow.\n- **Chute** in the floor drops to the undercroft',
    ),
    rect('r11', '', 1210, 660, 150, 130),
    poly(
      'r12',
      'Coral Choir',
      [
        [580, 40],
        [800, 40],
        [800, 200],
        [690, 240],
        [580, 200],
      ],
      '- ⚡ Coral has grown over the choir stalls in the shape of kneeling figures.\n- **Statue** of Saint Ondine, her hands full of pearls',
    ),
  ],
  corridors: [
    corridor('c1', 'r1', 'r2', { doors: ['r2'] }),
    corridor('c2', 'r2', 'r3'),
    corridor('c3', 'r3', 'r4', { waypoints: [{ x: 880, y: 200 }] }),
    corridor('c4', 'r3', 'r5', { doors: ['r5'], lockedDoors: ['r5'] }),
    corridor('c5', 'r3', 'r6', { stairsTop: 'r3' }),
    corridor('c6', 'r6', 'r7', { label: 'Serving hatch', width: 18 }),
    corridor('c7', 'r5', 'r9', { doors: ['r9'], lockedDoors: ['r9'] }),
    corridor('c8', 'r4', 'r8', { oneWayTo: 'r8' }),
    corridor('c9', 'r2', 'r10', { label: 'Crawlway', width: 14 }),
    corridor('c10', 'r7', 'r11'),
    corridor('c11', 'r3', 'r12', { doors: ['r12', 'r3'] }),
  ],
  scribbles: [
    scribble('s1', [
      { x: 90, y: 540 },
      { x: 180, y: 560 },
      { x: 260, y: 545 },
    ]),
    scribble('s2', [
      { x: 860, y: 860 },
      { x: 960, y: 880 },
      { x: 1080, y: 870 },
    ], 3),
  ],
  stamps: [
    stamp('t1', 'portcullis', 230, 440, 90),
    stamp('t2', 'well', 690, 450),
    stamp('t3', 'pillar', 590, 350),
    stamp('t4', 'pillar', 790, 350),
    stamp('t5', 'pillar', 590, 550),
    stamp('t6', 'pillar', 790, 550),
    stamp('t7', 'altar', 1035, 160),
    stamp('t8', 'chest', 1300, 480),
    stamp('t9', 'statue', 690, 120, 0, 1.3),
    stamp('t10', 'rubble', 1280, 720),
    stamp('t11', 'water', 650, 760),
    stamp('t12', 'hatch', 405, 740),
    stamp('t13', 'stairs', 1270, 170, 90),
  ],
  background: background(7, '#cfd8cf'),
  eventTables: [
    table('e1', 'Abbey wanderers', 'Entering a new room, loitering or making noise', [
      'A Tide-Monk Revenant on its rounds, chanting',
      '2d4 crabs fighting over a fish',
      'The tide turns: water rises a foot in every room on this level',
      'A gull that speaks with the abbot’s voice',
      'Distant bell, though the bell has no rope',
      'Nothing, but the water goes still',
    ]),
    table('e2', 'Tidal surges', 'Every hour in the lower rooms', ['A wave knocks everyone prone', 'Lanterns go out', '', 'A drowned pilgrim floats in, holding a key']),
  ],
};

const undercroft: Level = {
  id: 'l2',
  name: 'The Undercroft',
  intro: 'Vaulted cellars under the abbey, where the monks kept their wine and, later, their dead.',
  rooms: [
    rect('r13', 'Cellar', 80, 80, 200, 150, '- ⚡ Barrels stacked to the vault. Most are empty, a few slosh.\n- The spiral stair climbs to [[#r8]].'),
    rect('r14', 'Cistern of Saint Ondine', 380, 60, 260, 200, '- ⚡ Black water, perfectly still, with pale shapes far below.\n- **Steps** go down into the water'),
    rect('r15', 'Smugglers’ Crawlway Store', 740, 90, 190, 130, '- ⚡ Oilskin bundles and a ledger of names that are not monks’.'),
    rect('r16', 'Collapsed Crypt', 80, 330, 210, 160, '- ⚡ Half the vault has fallen in. Coffins stick out of the rubble.\n- **Rubble** (an hour to clear a way to [[#r17]])'),
    rect('r17', 'Eel Pool', 400, 360, 220, 170, '- ⚡ The floor is a pool of slick, moving water.', [
      adversary('a5', 'Pale Eels', 'STR 6, DEX 16, WIL 4, 2 hp each, d6 of them', 'Blind, and drawn to light.', '**Shock:** a hit makes the target drop what it holds.'),
    ]),
    rect('r18', 'Reliquary', 740, 330, 180, 160, '- ⚡ Glass cases of finger bones, each labelled in a careful hand.'),
    rect('r19', 'Bone Chute Landing', 400, 620, 170, 130, '- ⚡ A heap of old bones softens the landing from the ossuary above.'),
    rect('r20', 'Drainage Sluice', 740, 600, 200, 140, '- ⚡ The sea can be heard behind an iron gate.'),
  ],
  corridors: [
    corridor('c12', 'r13', 'r14', { doors: ['r14'] }),
    corridor('c13', 'r14', 'r15', { label: 'Crawlway', width: 14 }),
    corridor('c14', 'r13', 'r16', { stairsTop: 'r13' }),
    corridor('c15', 'r16', 'r17'),
    corridor('c16', 'r17', 'r18', { doors: ['r18'] }),
    corridor('c17', 'r17', 'r19'),
    corridor('c18', 'r19', 'r20', { oneWayTo: 'r20', waypoints: [{ x: 660, y: 700 }] }),
  ],
  scribbles: [],
  stamps: [stamp('t14', 'stairs', 180, 155), stamp('t15', 'water', 510, 160, 0, 1.5), stamp('t16', 'rubble', 185, 410), stamp('t17', 'portcullis', 940, 670, 90)],
  background: background(21, '#d8d2c4'),
  eventTables: [],
};

const vault: Level = {
  id: 'l3',
  name: 'The Sunken Vault',
  intro: '',
  rooms: [
    rect('r21', 'Vault Antechamber', 100, 100, 180, 140, '- ⚡ Air that tastes of metal, and a door with no handle.'),
    rect('r22', 'Pressure Lock', 380, 110, 140, 120, '- ⚡ Two doors, and a wheel between them.'),
    rect('r23', 'Hall of Drowned Kings', 620, 60, 260, 220, '- ⚡ Thrones in a ring, each holding a crowned skeleton in rusted mail.'),
    rect('r24', 'Treasury', 380, 340, 180, 140),
    rect('r25', 'Leviathan’s Rest', 660, 360, 240, 180, '- ⚡ Ribs as tall as the abbey arch over a floor of gold coins.'),
  ],
  corridors: [corridor('c19', 'r21', 'r22', { doors: ['r22'] }), corridor('c20', 'r22', 'r23', { doors: ['r22'] }), corridor('c21', 'r22', 'r24', { stairsTop: 'r22' }), corridor('c22', 'r23', 'r25')],
  scribbles: [],
  stamps: [],
  background: null,
  eventTables: [],
};

export const VISUAL_FIXTURE: MapDoc = {
  version: 2,
  title: 'The Drowned Abbey of Saint Ondine',
  levels: [abbey, undercroft, vault],
  levelLinks: [
    { id: 'k1', from: 'r10', to: 'r19', label: 'Chute' },
    { id: 'k2', from: 'r8', to: 'r13', label: 'Spiral stair' },
    { id: 'k3', from: 'r17', to: 'r21', label: 'Flooded shaft' },
  ],
  settings: { ...DEFAULT_SETTINGS },
};
