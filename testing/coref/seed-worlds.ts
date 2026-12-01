// The seed play's script per bundled world: actions that draw several cast members into talk, so the narration
// carries dialogue, same-gender pairs, descriptors and pronouns. Actions are in the player voice the app sends.

export interface SeedScript {
  /** Runs per world in a default batch, sized so a batch yields about 100 passages. */
  runs: number;
  actions: string[];
  /** The bundled world to play when the key is not its id. Such a script plays only when named, never in `all`. */
  world?: string;
}

export const SEED_SCRIPTS: Record<string, SeedScript> = {
  emberwatch: {
    runs: 4,
    actions: [
      'I read the call for hands on the gate post, then ask the nearest soldier who is in charge here.',
      'I find Captain Blackwell and ask what the job pays and what killed the last people who took it.',
      'I sit down with the other hires by the fire and ask each of them why they signed on.',
      'I ask Sylvie and Sergeant Marr whether they have worked together before, and watch how they answer.',
      'I ask the smith what he makes of the two women arguing by the stables.',
      'I tell the group we leave at dawn and ask who wants to walk at the front.',
    ],
  },
  valentines: {
    runs: 4,
    actions: [
      'I stay in my seat and quietly ask the girl next to me why everyone is staring at the door.',
      'I ask Mei and Rin which of them is giving chocolate to Kenta, and try not to laugh.',
      'I slip out to the hallway and ask the first two boys I see to hide me from Hana.',
      'Ms. Fujimura catches me in the hall. I explain myself while Haruto and Ren watch.',
      'In the courtyard I ask Sora what she thinks Hana will do when she finds me.',
      'I hand my own small box of chocolates to the quietest person in the courtyard and ask their name.',
    ],
  },
  slime: {
    runs: 4,
    actions: [
      'I knock on the nearest neighbor\'s door and ask who else is still living on the street.',
      'I ask the neighbor what the quarantine soldiers said the last time they came through.',
      'I go find the doctor and ask her whether the rash on my arm is the start of it.',
      'I bring the doctor and the sergeant together and ask them to tell me the truth about the checkpoint.',
      'I ask the priest why he stayed behind when everyone else left.',
    ],
  },
  drone: {
    runs: 3,
    actions: [
      'I roll toward the nearest group of people and chirp to get their attention.',
      'I follow the knight and the squire at a distance and record what they say to each other.',
      'I project a small map onto the ground and point at where the stranger and the old man should go.',
      'I nudge the scavenger girl with my turret and beep at the two men arguing behind her.',
    ],
  },
  rampage: {
    runs: 2,
    actions: [
      'I stop at the edge of the harbor and stare down at the general\'s command post until someone answers.',
      'I lower my head toward the scientist and the captain and growl softly, waiting to see what they do.',
      'I step over the stranded commuters and let the news chopper film me carrying the ferry to safety.',
    ],
  },
  veilwood: {
    runs: 1,
    actions: [
      'I call out into the trees to ask if anyone else is lost out here.',
      'I follow the sound of a voice deeper into the wood and ask whoever it is for directions.',
      'I tell the stranger about the mushrooms I ate and ask what they will do to me.',
    ],
  },
  sugarscape: {
    runs: 1,
    actions: [
      'I shout to anyone nearby that I need help with the curse.',
      'I follow the fudge otters along the bank and watch how the bigger one leads the others.',
      'I sit by the gingerbread waypost and talk to myself about the people I left behind.',
    ],
  },
  // Creature scripts: one beast in view for several turns, so the narration carries an "it" chain.
  'sugarscape-creatures': {
    world: 'sugarscape',
    runs: 1,
    actions: [
      'I creep toward the gummy bear pools and watch the big gummy bear from behind a wafer tree.',
      'I toss a gumdrop at the gummy bear and see what it does.',
      'I back away as the gummy bear lumbers after me, and look for somewhere it cannot follow.',
      'I wade into the Marshmallow Marsh toward the booming puffmallow toad.',
      'I poke the puffmallow toad with a licorice stick and watch how it reacts.',
    ],
  },
  'emberwatch-creatures': {
    world: 'emberwatch',
    runs: 1,
    actions: [
      'I walk out along the frontier road at dusk and watch the heath for anything moving.',
      'One grave hound has strayed from its pack. I keep still and watch where the lone hound goes.',
      'I throw my torch toward the hound and see whether it flinches from the fire.',
      'I climb onto the mossy waystone and wait to see if the hound circles back.',
      'I follow the hound\'s tracks across the heath toward the barrow.',
    ],
  },
  'drone-creatures': {
    world: 'drone',
    runs: 1,
    actions: [
      'I fly toward the Blightcrown Peaks and scan the crags for a blight drake.',
      'I hover at a distance from the blight drake and record how it moves.',
      'I flash my brightest light at the drake and watch whether it flees.',
      'I drop down to the dunes and wait for a glassback burrower to surface.',
      'I roll in slow circles to lure the burrower out and track where it surfaces next.',
    ],
  },
  // A pack plus one lead beast, so the narration carries a singular "it" beside a plural "they".
  'emberwatch-pack': {
    world: 'emberwatch',
    runs: 1,
    actions: [
      'I walk the frontier road at night and watch a pack of grave hounds gather around the biggest hound.',
      'I watch how the scarred lead hound keeps the rest of the pack in line.',
      'I wave my torch at the pack and see whether the lead hound holds its ground.',
      'The pack spreads out around me. I keep my eyes on the lead hound and back toward the waystone.',
      'I throw a strip of salted meat past the pack to see which of them goes for it first.',
    ],
  },
  // Characters named by title and surname, then by first name or a title alone, in one scene.
  'emberwatch-names': {
    world: 'emberwatch',
    runs: 1,
    actions: [
      'I find Captain Blackwell and Sergeant Marr in the Captain\'s Hall and ask them both for their first names.',
      'I ask Sergeant Marr how long she has served under the captain, and whether she ever calls him Orrin.',
      'I go to the Chapel of the Ember and ask Mother Hesk what the captain and the sergeant say about her.',
      'I bring Mother Hesk to the Captain\'s Hall and listen while she and Blackwell argue about the barrow.',
      'I ask Ilsa, away from the others, what she really thinks of Mother Hesk\'s rites.',
    ],
  },
  // Check-set scripts: fresh worlds for the gold checks, never used for training data.
  'sugarscape-pack': {
    world: 'sugarscape',
    runs: 1,
    actions: [
      'I follow the fudge otters along the bank and watch the biggest otter lead the others to the water.',
      'I toss a gumdrop near the lead otter and see whether the rest of the otters follow it.',
      'The otters circle me. I keep my eyes on the big otter and ask it, out loud, where the Daylight Seam is.',
      'A cloud of sprinkle swarmers rises off the frosting. I watch the largest swarmer steer the rest.',
      'I wave my hat at the lead swarmer and see whether the swarmers scatter or turn on me.',
    ],
  },
  'veilwood-pack': {
    world: 'veilwood',
    runs: 1,
    actions: [
      'I follow a drift of lantern moths and watch one big moth glowing brighter than the rest.',
      'I hold still and see whether the other moths follow the big moth when it moves.',
      'I hear bark frogs croaking in a chorus, led by one deep-voiced frog on a stump. I creep closer.',
      'I toss a pebble beside the lead frog and watch what it and the other frogs do.',
      'I follow the big moth into the dark, and keep an eye on whether the other moths come too.',
    ],
  },
  'drone-pack': {
    world: 'drone',
    runs: 1,
    actions: [
      'I fly toward the Blightcrown Peaks and scan for blightspawn gathering around a blight drake.',
      'I hover at a distance and record how the drake keeps the blightspawn together.',
      'I flash my light at the drake and watch whether the blightspawn scatter or hold.',
      'The blightspawn spread out below me. I track the drake and climb out of reach.',
      'I drop a flare away from the pack to see whether the drake or the blightspawn go for it first.',
    ],
  },
  'rampage-names': {
    world: 'rampage',
    runs: 1,
    actions: [
      'I find Captain Theo Ward and Dr. Lena Sorensen at the harbor and wait to see who speaks to me first.',
      'I growl softly at Dr. Sorensen and watch whether Theo steps in front of her.',
      'I turn toward the General\'s command post and wait for General Vasquez to give an order.',
      'I lower my head toward Lena and the captain while the General shouts at them both over the radio.',
      'I step back from the harbor and watch Captain Ward and Lena argue about what to do with me.',
    ],
  },
  'valentines-names': {
    world: 'valentines',
    runs: 1,
    actions: [
      'I duck into the library. Ms. Fujimura looks up, and I ask her first name while I catch my breath.',
      'I ask Mr. Kuroda in the hallway what his first name is, and whether he ever goes by it.',
      'Hana catches me by the stairs. I ask why everyone calls her the President, and what the President wants.',
      'I bring Ms. Fujimura and Mr. Kuroda together and ask what they really think of the chocolate rule.',
      'I ask the President to call off the swarm, while Kuroda and Fujimura watch.',
    ],
  },
  'drone-names': {
    world: 'drone',
    runs: 1,
    actions: [
      'I roll up to Ser Halden and Squire Wren and beep until they tell me their full names.',
      'I record what Lady Morrow says about Halden, and whether she ever calls him by his first name.',
      'I follow Wren to the Archon\'s hall and project a question mark at Archon Vael.',
      'I wait while the Archon and the captain argue, and record what each calls the other.',
      'I nudge Lady Morrow with my turret and ask, with a picture, what the Archon wants from Halden.',
    ],
  },
  'slime-names': {
    world: 'slime',
    runs: 1,
    actions: [
      'I find Dr. Varga in the emergency room and ask her first name and how long she has worked here.',
      'I ask Sergeant Okonjo whether she trusts the doctor, and whether she calls her Ines.',
      'I go to the church and ask Father Reyes what Dr. Varga and the sergeant think of him.',
      'I bring the doctor and Father Tomas together and ask what they each hide from Okonjo.',
      'I ask Abena, once the others have gone, whether she will report the changed patients.',
    ],
  },
};
