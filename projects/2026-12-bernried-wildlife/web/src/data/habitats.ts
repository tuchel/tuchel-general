export interface Habitat {
  id: 'lake' | 'reed' | 'park' | 'forest' | 'meadow';
  name: string;
  de: string;
  deLiteral?: string;
  dePronunciation: string;
  tagline: string;
  intro: string[];
  /** Region of the landing plate (viewBox 0 0 1600 900) shown as the chapter's header detail. */
  focus: [number, number, number, number];
  /** Label anchor on the landing plate. */
  anchor: [number, number];
  plate: string;
}

export const habitats: Habitat[] = [
  {
    id: 'lake',
    name: 'The Lake',
    de: 'Der See',
    dePronunciation: 'dair ZAY',
    tagline: 'Open water, winter rafts of ducks and divers',
    intro: [
      'The Starnberger See is deep, clear and slow to freeze. From October, when northern waters close, it fills with diving ducks, grebes, cormorants and a few loons from the Arctic; by April most have left and the lake belongs to the grebes and swans that nest along its edge.',
      'The steamer jetty and the park shore give a wide view over open water. Calm, overcast winter mornings are best: no glare, no waves, and every bird on the surface stands out.',
      'Below the surface live the lake\'s fish: shoals of perch and roach under the jetties, pike along the weed edge, and out in the cold deep water the whitefish and char that the lake\'s fishermen have caught for centuries. On summer evenings Daubenton\'s bats skim the calm water for insects.',
    ],
    focus: [560, 420, 620, 372],
    anchor: [770, 545],
    plate: 'II',
  },
  {
    id: 'reed',
    name: 'The Reed Bed',
    de: 'Der Schilfgürtel',
    deLiteral: 'the reed belt',
    dePronunciation: 'dair SHILF-guer-tel',
    tagline: 'A narrow belt of stems where most of the secrets are kept',
    intro: [
      'Common reed fringes the sheltered bays on this shore. It is a thin habitat, a few meters deep in places, and a busy one: warblers sling their nests between the stems, coots and grebes anchor theirs at the water line, and herons stand at the edge waiting for fish.',
      'Reed birds are heard long before they are seen. Stand still at the edge of a bay in May and let the stems do the talking. The reed belts are protected and fragile, so watch from paths and jetties.',
      'The reed\'s edge is also where dragonflies and damselflies hunt and lay their eggs, grass snakes swim, and toads gather to spawn in spring. In the fens of the Osterseen it opens into bog pools full of rare whitefaces and damselflies.',
    ],
    focus: [0, 500, 640, 400],
    anchor: [215, 720],
    plate: 'III',
  },
  {
    id: 'park',
    name: 'Park & Old Trees',
    de: 'Park und alte Bäume',
    deLiteral: 'park and old trees',
    dePronunciation: 'park oont AL-teh BOY-meh',
    tagline: 'Veteran oaks and beeches, full of holes and the birds that need them',
    intro: [
      'Bernried\'s lakeside park is a landscape of old solitary oaks, beeches and limes over open meadow. Old trees mean dead limbs, loose bark and cavities, and those mean woodpeckers, nuthatches, treecreepers, tits and owls.',
      'Late winter is the time to learn this community: the branches are bare, the woodpeckers drum, and the resident songbirds start singing weeks before the migrants return.',
      'Squirrels, hedgehogs and dormice share the old trees and hedges with the birds, bats roost in the hollows and hunt along the lake front at dusk, and on sunny days brimstones and peacocks drift along the woodland edge.',
    ],
    focus: [980, 150, 620, 430],
    anchor: [1420, 300],
    plate: 'IV',
  },
  {
    id: 'forest',
    name: 'The Forest',
    de: 'Der Wald',
    dePronunciation: 'dair VALT',
    tagline: 'Spruce and beech on the moraine hills behind the shore',
    intro: [
      'Behind the village the ground rises into mixed forest of spruce and beech on the old glacial moraines. It is darker and quieter than the park, and it holds the birds that want room: the crow-sized black woodpecker, jays planting acorns, and the tiny goldcrest high in the spruces.',
      'Forest birding is mostly listening. Walk slowly, stop often, and follow up every unfamiliar sound.',
      'Roe deer, foxes and badgers live here too, mostly out of sight. Sunny rides bring out silver-washed fritillaries and purple emperors in July, and the puddles on forest tracks hold yellow-bellied toads.',
    ],
    focus: [0, 170, 600, 360],
    anchor: [200, 345],
    plate: 'V',
  },
  {
    id: 'meadow',
    name: 'Meadow & Farmland',
    de: 'Wiese und Feld',
    deLiteral: 'meadow and field',
    dePronunciation: 'VEE-zeh oont FELT',
    tagline: 'Open country under a wide sky, hunted from above',
    intro: [
      'West of the railway the land opens into pasture, hay meadow and small fields edged with hedges. This is where to look up: buzzards and red kites circle over the mown grass, kestrels hover above the verges, and swallows hawk insects low over the cattle.',
      'After the first hay cut in early summer the raptors gather over the fresh stubble, where voles have nowhere left to hide.',
      'The wet litter meadows, mown once a year in autumn, are the best places for butterflies around the lake: marsh fritillaries, dryads and large blues fly here in summer, with brown hares and sand lizards on the drier ground.',
    ],
    focus: [800, 224, 520, 312],
    anchor: [1150, 452],
    plate: 'VI',
  },
];

export const habitatById = Object.fromEntries(habitats.map((h) => [h.id, h])) as Record<Habitat['id'], Habitat>;

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const MONTHS_DE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
