// The Library District: a 1990s first-person semantic dungeon crawler through
// an Escher-like medieval stone city built from nine bizarre, old, occult,
// folkloric, poetic, and metaphysical books.
export default {
  id: "library-district",
  compress: true,

  corpus: {
    sources: [
      { file: "corpus/kybalion.txt", title: "The Kybalion", author: "Three Initiates", group: "arcana" },
      { file: "corpus/borderland.txt", title: "The House on the Borderland", author: "W. H. Hodgson", group: "arcana" },
      { file: "corpus/king-in-yellow.txt", title: "The King in Yellow", author: "R. W. Chambers", group: "arcana" },
      { file: "corpus/curious-myths.txt", title: "Curious Myths of the Middle Ages", author: "S. Baring-Gould", group: "folklore" },
      { file: "corpus/celtic-tales.txt", title: "Celtic Fairy Tales", author: "Joseph Jacobs", group: "folklore" },
      { file: "corpus/blake.txt", title: "Songs of Experience & Marriage of Heaven and Hell", author: "William Blake", group: "poetry" },
      { file: "corpus/coleridge.txt", title: "Poems of Coleridge", author: "S. T. Coleridge", group: "poetry" },
      { file: "corpus/hydriotaphia.txt", title: "Religio Medici & Hydriotaphia", author: "Sir Thomas Browne", group: "metaphysics" },
      { file: "corpus/flatland.txt", title: "Flatland", author: "Edwin A. Abbott", group: "metaphysics" },
    ],
    passages: {
      minWords: 5,
      maxWords: 12,
      perSource: 45,
      seed: 1658,
      tokens: true,
      boost: `abyss aether alchemist alchemy altar amber anchor angel angle arcane arch ash astrolabe
        autumn azure balance beast bell bird black blind blood blue bone brass bridge bright candle
        castle cauldron cavern cave chain chalice charm chasm chimney cipher circle claw cliff clock
        cloud comet compass copper crimson crown crypt crystal cup curse dark darkness dawn dead
        deep demon depths devil diamond door dragon dream dusk dust echo eclipse edge elder ember
        emerald eternal eternity eye feather fire flame flood fog forest fountain frost garden gate
        ghost giant glass gloom gold golden grave green harp hearth heaven hell hermit hill hollow
        horizon horn hourglass hymn ice illusion infinite infinity ink iron island ivory key king
        labyrinth lake lamp lantern lead leaf light lightning lily line lion lock loom lunar magic
        mask masonry maze memory mercury midnight mirror mist moon moss moth mountain mystery myth
        needle night north oak oath obsidian ocean opal oracle orbit orb owl pale parchment pearl
        pendulum phantom pillar plane planet point polarity portal priest prince prism prophecy
        pyramid queen rain raven relic rhythm riddle ring river road root rose ruin rune rust salt
        scale scroll sea seal secret serpent shade shadow shadows ship shore shrine sigil silence
        silent silver skeleton skull sky sleep smoke snow song soul spark spectre spell sphere
        spider spindle spire spirit spring square star stars statue stone storm stream sulphur sun
        sword symbol tempest temple thorn thread throne thunder tide tomb tome torch tower triangle
        truth twilight under urn valley vault veil vessel vibration vigil vision void wall watchtower
        water wave wax well wheel whisper white wind wing winter wisdom witch wizard wolf wood worm
        wrath yellow`.split(/\s+/),
      avoid: `yacht yankee dollar railway railroad telephone cigar cigarette newspaper parliament
        congress republic american parisian frenchman german englishman gentleman madam monsieur
        breakfast dinner supper luncheon hotel cab omnibus station ticket office police policeman
        inspector doctor professor lawyer clerk banker merchant captain colonel major sergeant
        lieutenant committee society company business trade profit salary wage retarded idiot stupid
        nicknames copyright publisher edition preface footnote`.split(/\s+/),
    },
  },

  embeddings: { provider: "minilm", dim: 72 },

  rules: {
    base: "crawler",
    extensions: ["ruleset.yaml"],
    scenario: "scenario.yaml",
  },

  interface: {
    template: "crawler",
    title: "The Library District",
    theme: {
      "bg-abyss": "#0a0f18",
      "bg-slate": "#131c2b",
      "bg-stone": "#1c283b",
      "bg-raised": "#25344b",
      "line-dark": "#080c14",
      "line-mid": "#354966",
      "line-hi": "#5f7a9e",
      "ink-bright": "#d8e3ef",
      "ink-mid": "#9cb1c8",
      "ink-dim": "#6d839d",
      "cyan-glow": "#6fd8ec",
      "amber-glow": "#dfb46b",
      "rust-warn": "#cf6b6f",
      "moss-ok": "#7cc29d",
    },
    groups: {
      arcana: { label: "Arcana", color: "#66c8e0" },
      folklore: { label: "Folklore", color: "#7cc29d" },
      poetry: { label: "Poetry", color: "#dfb46b" },
      metaphysics: { label: "Metaphysics", color: "#9db0dd" },
    },
    districts: [
      "The Threshold Alley",
      "Cloister of Watchful Slate",
      "The Inverted Viaduct",
      "Archivist's Causeway",
      "Staircase of Nine Echoes",
      "Lantern-Makers' Arcade",
      "The Sunken Scriptorium",
      "Gargoyle Crossing",
      "Gallery of Shifting Plumb-Lines",
      "The Quincunx Walk",
      "Spire of the Astral Compass",
      "Belfry of Forgotten Glosses",
    ],
    indexName: "THE INDEX",
  },
};
