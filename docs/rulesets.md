# Base Rulesets and Interface Templates

The engine ships two base rulesets under [`engine/rulesets/`](../engine/rulesets)
and two matching browser interface templates under
[`engine/interface/`](../engine/interface). Both rulesets are written in `core`'s
`format: 2` YAML and mark `tables`, `globals.+`, `signals.+`, `reactions.+`,
`procedures.+`, and `intents.+` open for project extensions.

---

## `hand` (`sdc-hand`)

- **Base ruleset**: [`engine/rulesets/hand/ruleset.yaml`](../engine/rulesets/hand/ruleset.yaml)
- **Interface template**: [`engine/interface/hand.html`](../engine/interface/hand.html),
  [`engine/interface/hand.js`](../engine/interface/hand.js)
- **Fixture project**: [`projects/throughline/`](../projects/throughline)

### Ruleset summary

A single seat (`player`) holds a hand of passages and plays one per turn via
`play(slot)`. The played passages form `game.trail`; each play moves
`game.meter` according to the passage's weighted similarity to recent trail
cards, amplified by consecutive positive plays (`game.streak`). Dealt passages
set `cell.dealt = true` (`blocksMove: "cell.dealt"`), so no passage is dealt
twice. Every play emits `played { card, worth }`.

### Extension tables

| Table | Set by | Meaning |
|---|---|---|
| `bands` | project (required) | `[from, to)` slices of open passages ranked by distance from the last played card. One card is dealt per band, so `bands.length` is the hand size. |
| `weights` | project (required) | Weights for the most recently played passages (latest first) when computing thread similarity. |
| `goal` | default `100` | Target meter value for the scenario's win condition. |
| `pivot`, `gain` | defaults `420`, `60` | Similarity (out of `1000`) worth `0`, and points per `1000` above or below it. |
| `streakStep`, `streakCap` | defaults `25`, `4` | Percent bonus per consecutive good move, up to `streakCap`. |
| `maxGain`, `maxLoss` | defaults `20`, `-20` | Clamp bounds for a single move. |

The list-valued tables (`bands`, `weights`) are omitted in the base because
`core` layering appends to lists rather than replacing them.

### `hand` interface config

| Key | Sets |
|---|---|
| `title`, `fonts` | Page `<title>` and optional stylesheet URL. |
| `theme` | CSS custom properties (`ink`, `ink-raised`, `bone`, `accent`, `up`, `down`, `display`, `ui`, …). |
| `groups` | `{ <group>: { label, color } }` for card badges and the 2D surface map legend. |
| `copy` | Player-facing strings and verdict labels (defaults at the top of [`hand.js`](../engine/interface/hand.js)). |

---

## `crawler` (`sdc-crawler`)

- **Base ruleset**: [`engine/rulesets/crawler/ruleset.yaml`](../engine/rulesets/crawler/ruleset.yaml)
- **Interface template**: [`engine/interface/crawler.html`](../engine/interface/crawler.html),
  [`engine/interface/crawler.js`](../engine/interface/crawler.js)
- **Fixture project**: [`projects/library-district/`](../projects/library-district)

### Ruleset summary

A single seat (`player`) explores a procedural stone city of 7×7 grid rooms
anchored to passages on the embedding surface (`cell.claimed` prevents anchor
reuse). One deep room is designated **The Index** (`indexRoom: true`,
`sealed: true`). Its location (`game.indexRoomIdx`, `game.indexThesis`,
`room.anchor`, `room.indexRoom`, `room.sealed`) is protected by `core`'s
`visible:` hidden-information rules until discovered or adjacent.

The player maintains:
- **Lucidity** (`game.lucidity` / `game.lucidityMax`) — health/sanity meter.
- **A 7-card replenishing hand** (`card` entities in slots `0..6`) with three
  power tiers (`1` Cantrip, `2` Found, `3` Illuminated) and charges equal to
  tier. Spending the last charge replenishes a fresh Tier-1 passage so the hand
  never runs dry.
- **Echo Chain & Paradox Surge** — speaking words with similarity `>= midSim`
  to `game.lastWord` builds `game.chain` (up to `5`, adding power bonus).
  Breaking a chain of `>= 2` with an opposite (`<= antiSim`) triggers a
  **Paradox Surge**: bonus damage, `+2` Lucidity, a card recharge, and an
  Escher Shift.
- **Escher Shifts** — stepping accumulates `game.shiftTension`; reaching
  `shiftThreshold` cycles every room's masonry `phase` (`0..2`), toggles
  phase-gated tiles and hidden relics, rotates side archways, and emits
  `city.shifted`.

### Intents

| Intent | Parameters | Effect |
|---|---|---|
| `turn` | `delta` (`-1` or `1`) | Rotate 90° left or right. |
| `step` | `dir` (`0` forward, `1` back, `2` strafe left, `3` strafe right) | Move one tile or cross an open archway into an adjacent room; auto-collects relics on the tile and advances `shiftTension`. Gated against walls, solid features, and sealed Index arches. |
| `examine` | *(none)* | Inspect the tile directly ahead; collects dropped relics or free bookshelf clues. |
| `speak` | `slot` (`0..6`) | Speak the card in `slot` at the feature directly ahead (or at the street/sealed arch if no feature stands ahead), evaluate Echo/Paradox, spend a charge, and emit `word.spoken`. |
| `conclude` | *(none)* | Complete the expedition once `game.indexFound` is true. |

### Interactive features (`ftype`)

| Feature | Behavior when spoken to (or examined) |
|---|---|
| `wayshrine` | Warps to the room whose anchor is closest in meaning to the spoken word, or performs an Inversion Leap to the farthest room on an opposite (`<= antiSim`). Unlocks warping to The Index once clues or an Index-aligned card qualify. |
| `guardian` | Semantic combat encounter with one of four stances: `antithesis` (weak to opposites), `harmony` (soothed/befriended by resonant words), `polarity` (flips between harmony and antithesis each hit), and `collector` (cracked by same-wing cards, active chains, or Tier 2+ cards). Drops upgraded cards and clues when cleared. |
| `scales` | Single-anchor semantic balance trial (`harmony` or `antithesis`); heals Lucidity and awards a high-tier card and clue on success. |
| `lectern` | Dual-anchor Missing Verse trial (`anchor`, `anchor2`); rewards midpoint synthesis with a Tier-3 card, Lucidity, and a clue, or grants a Tier-2 bridging card on a partial match. |
| `gargoyle` | Riddle fixture: resonant words bless with a card and clue; opposites provoke a laugh that heals Lucidity and triggers an Escher Shift; neutral words barter a Tier-2 card drifting toward The Index. |
| `brazier` | Forges a card at the semantic midpoint of the spoken card and the brazier's anchor, heals Lucidity, and clears `shiftTension`. |
| `mirror` | Resonant words elevate into a nearby higher-tier card; discordant words invert into a Tier-2 antithesis card from the opposite side of the surface. |
| `bookshelf` | `examine` records a linked clue; speaking queries the midpoint for a card, or speaking an opposite shakes the stacks for a Tier-3 relic at the cost of Lucidity and an Escher Shift. |
| `relic` | Collectible Tier-2/3 card lying on the floor (some visible only during a specific `visiblePhase`). |
| `index_gate` | Altar inside The Index rotunda. |

### Extension tables

| Table | Set by | Meaning |
|---|---|---|
| `layouts` | project (required) | List of 7×7 tile grids (`0` wall, `1` cobble, `2`/`3`/`4` phase-shifting Escher tiles, `5`/`6`/`7`/`8` N/E/S/W arches). |
| `wingSources` | project (required) | Maps each source index (`0..sources.length - 1`) to a Wing index. |
| `roomCount`, `handSize`, `lucidityMax` | defaults `12`, `7`, `24` | City size, hand size, and starting/max Lucidity. |
| `shiftThreshold` | default `7` | Tension needed to trigger an Escher Shift (can be overridden per scenario via `game.shiftThreshold`). |
| `highSim`, `midSim`, `antiSim`, `paradoxSim` | defaults `165`, `55`, `-105`, `-165` | Semantic similarity thresholds calibrated to the project's embedding surface. |
| `tierMult` | default `[100, 160, 230]` | Power multipliers (%) for Tier 1, 2, and 3 cards. |

### `crawler` interface config

| Key | Sets |
|---|---|
| `title`, `fonts` | Page `<title>` and optional stylesheet URL. |
| `theme` | CSS custom properties (`bg-abyss`, `bg-slate`, `bg-stone`, `bg-raised`, `line-dark`, `line-mid`, `line-hi`, `ink-bright`, `ink-mid`, `ink-dim`, `cyan-glow`, `amber-glow`, `rust-warn`, `moss-ok`). |
| `groups` | `{ <group>: { label, color } }` for Wings, card borders, and the Semantic Index Map. |
| `districts` | Array of room names indexed by `room.idx`. |
| `indexName` | Display title for The Index (default `"THE INDEX"`). |
