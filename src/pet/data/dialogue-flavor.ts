// Dialogue data: situational line tables (favourite game, teen flicker, attention calls, illness, dying, weather/season, farm, retirement, memorial).

import type { AdultForm, AttentionWant, Stage } from "../types";

// --- Favorite-game excitement -------------------------------------------------
// Said when the player picks THIS form's preferred game (roster.ts) — the little
// "yes, this one, this is mine" payoff, fired on game start (see menus.ts). Only
// forms with something distinctive to say are listed; a form with no bank stays
// quiet, and the game just begins.
export const FORM_FAVGAME: Partial<Record<AdultForm, string[]>> = {
  dog: [
    "FETCH. We're doing FETCH. Best game. Best one.",
    "The ball. Throw the ball. I was born for this.",
    "Yes yes yes throw it throw it THROW IT.",
  ],
  blob: [
    "Higher or lower. The cruelest of fates, and my favorite.",
    "A game of chance. My life is already one. Deal.",
    "Higher? Lower? The suspense may finish me. Begin.",
  ],
  gremlin: [
    "Fetch. I throw the rules, you fetch them back. That's the game, right?",
    "Oh, we're playing fetch? I've already hidden the ball. Hehehe.",
  ],
  scholar: [
    "Higher or Lower. A probability exercise. I have a model.",
    "Ah, my favorite. I've been meaning to test my priors.",
  ],
  office: [
    "Would You Rather. The only meeting I enjoy. Icebreaker time.",
    "Ah, a hypothetical. Finally, a use for my strategic thinking.",
  ],
  menace: [
    "Higher or Lower. A gentleman's wager. Do keep up.",
    "Cards? How quaint. I accept. I always win regardless.",
  ],
  ghost: [
    "Hide and seek. ... I never really stopped.",
    "You'll seek. You may not find me. It's alright.",
  ],
  humcube: [
    "The Hum. At last. We resonate together.",
    "You'll hum with me?!",
  ],
  carrot: [
    "Hide and seek. I go underground. It's in my nature.",
    "Seek me in the soil. Where I'm happiest.",
  ],
  cosmos: [
    "Hide and seek. I am always half-hidden anyway.",
    "Seek me. I may be several places. I usually am.",
  ],
  mole: [
    "Higher or Lower. It's a binary search. I do this professionally.",
    "Ah, binary search with extra steps. My specialty.",
  ],
};

// "The Audition": during Teen the leaning adult personality flickers through.
// These are teen-voiced *hints* of each form — the kid trying the coat on and
// finding it doesn't fit yet — never the adult's own lines verbatim, so the
// grown personality still lands as new when it finally arrives.
export const TEEN_FLICKER: Record<AdultForm, string[]> = {
  dog: [
    "I keep wanting to chase things. It's concerning.",
    "You came ba-- I mean. Oh. It's you.",
    "I wagged. Internally. Don't ask.",
    "Lately I just... like everyone? Ugh.",
  ],
  blob: [
    "I felt a draft and wrote a farewell note. Overreaction? Unclear.",
    "Everything is a tragedy lately. Especially snack delays.",
    "I rehearsed fainting today. Nailed it.",
    "If I suffer, I want it witnessed.",
  ],
  gremlin: [
    "I hid something today. Felt amazing. Worrying.",
    "Rules keep looking more like suggestions.",
    "I laughed at nothing for a while. It felt right.",
    "Don't check under anything.",
  ],
  scholar: [
    "I started a chart about my feelings. It has an appendix.",
    "I fact-checked my own thoughts today. Three were wrong.",
    "Lately I cite sources in arguments with myself.",
    "Knowledge is power. I'm stockpiling.",
  ],
  office: [
    "I've started scheduling my moods.",
    "Today had too many meetings. With myself. About nothing.",
    "I sighed at a cloud today. It felt professional.",
    "I keep saying 'circle back' and I don't know where I learned it.",
  ],
  menace: [
    "I judged everything today. Everything was beneath me. It felt right.",
    "I've developed standards. Nothing meets them.",
    "Lately I want everything fetched. By someone else.",
    "This meadow is beneath my future self.",
  ],
  ghost: [
    "The dark feels less like a problem lately.",
    "Sometimes I'm quiet for hours and it's... nice?",
    "I stood where you couldn't see me. For practice.",
    "Night is just day with better manners.",
  ],
  humcube: [
    "I hummed one note for an hour. Lost track of time. And edges.",
    "Corners make sense to me lately. More than faces do.",
    "The cube and I have an understanding. Don't ask what.",
    "Six is a good number. The best, arguably.",
  ],
  carrot: [
    "I've been thinking about purity. Dietarily.",
    "Every carrot feels like a promise lately.",
    "I looked at a burger today and felt nothing. Growth.",
    "Roots. I keep thinking about roots.",
  ],
  cosmos: [
    "I dreamed I was very far away. It was fine. I was fine.",
    "The night sky keeps making eye contact.",
    "Sometimes I feel enormous and also not here.",
    "I counted the stars. One of them counted back.",
  ],
  mole: [
    "I dug a hole today. Then I sat in it. Then I improved it.",
    "I keep wanting to take things apart to see how they work. Sorry about the fence.",
    "I don't want to go outside. I want to go *further in*.",
    "I read a book that ended sadly and I've decided that's fine, actually.",
    "I've been thinking four moves ahead. About everything. It's exhausting.",
  ],
};

// --- Attention calls ----------------------------------------------------------
// Every call asks for something specific. Fake calls use the exact same lines —
// the whole con depends on sounding sincere.
export const CALL_WANT_LINES: Record<AttentionWant, string[]> = {
  pat: [
    "One pat. I require exactly one pat.",
    "The head. It needs patting. Yours are the only hands here.",
    "Affection. Now. Briefly.",
    "A pat, please. This is time-sensitive.",
    "Pat me and we never speak of this request.",
  ],
  play: [
    "I demand entertainment.",
    "A game. Any game. Now-ish.",
    "Play with me or I begin a one-creature theatre production.",
    "I am so bored my thoughts have echoes.",
    "Entertain me. It's in your contract. I wrote it in.",
  ],
  snack: [
    "A snack. Urgently. Casually.",
    "The bowl situation is dire. Emotionally.",
    "Feed me and nobody gets dramatized.",
    "I require a small something. Food-shaped.",
    "Snack. This is a snack-based summons.",
  ],
};

// The cute payoff for actually giving it what it asked for.
export const CALL_SATISFIED_LINES: Record<AttentionWant, string[]> = {
  pat: [
    "*melts slightly*",
    "Worth it. You're kept.",
    "*leans into it* Okay. Okay okay okay.",
    "Precisely the pat I ordered. Five stars.",
  ],
  play: [
    "YES. That's the stuff.",
    "*delighted wiggle* We should do everything together.",
    "My boredom has been defeated. You may bow.",
    "That was it. That was the thing I wanted.",
  ],
  snack: [
    "*happy crumbs*",
    "You DO listen.",
    "Exactly what the summons specified. Excellent work.",
    "*vibrating contentedly* Snack acquired.",
  ],
};

// You placated a demand it didn't need (a fake call, or food/play while it was
// already fed/content) instead of holding the line. It gloats.
export const CALL_SPOILED_LINES = [
  "Hehehe. Worked.",
  "You fell for the oldest trick in the meadow.",
  "Sucker. Beloved sucker.",
  "I wasn't even upset. Incredible.",
  "*smug beyond description*",
];

// Poked when the call wants something a poke isn't. A pat now belongs here too:
// it asked to be held, and got jabbed. The distinction is the point.
export const CALL_WRONG_LINES: Record<AttentionWant, string[]> = {
  pat: [
    "That was a poke. I asked for a PAT.",
    "Close. Now do it slower, and mean it.",
    "A pat has a duration. Look it up.",
    "Wrong verb. Try again with your whole hand.",
  ],
  play: [
    "A poke is not a game. A GAME is a game.",
    "Nice tap. Now entertain me properly.",
    "That's not playing. That's inventory-checking.",
  ],
  snack: [
    "I cannot eat a poke.",
    "That was not food. Try again with food.",
    "Your finger is not a snack. Probably.",
  ],
};

// --- Illness announcements (the joy of OG Oregon Trail) ----------------------
export const ILLNESS_TEMPLATES = [
  (n: string, ill: string) => `${n} has ${ill}.`,
  (n: string, ill: string) => `${n} has come down with ${ill}.`,
  (n: string, ill: string) => `Bad news. ${n} has ${ill}.`,
];

// --- Dying dialogue ------------------------------------------------------------
// When the end is close, the pet's chatter turns to the matter at hand — and it
// names the circumstance. Ordered by narrative priority: illness trumps hunger
// trumps loneliness trumps generic doom.
export const DYING_SICK = [
  "The end is near.",
  "Tell my story. The dramatic version.",
  "I see a light. It is shaped like a pill.",
  "Send... medicine... or a eulogist...",
];
export const DYING_HUNGRY = [
  "So... hungry...",
  "The bowl. Remember the bowl?",
  "I would eat the carrot. That's how bad it is.",
  "Food... any food... even a stick...",
];
export const DYING_LONELY = [
  "It's so quiet...",
  "Did we have fun once? I forget.",
  "Play with me. One last game. Any game.",
];
export const DYING_GENERIC = [
  "The end is near.",
  "I'm cold. Emotionally. Also literally.",
  "Remember me beautifully.",
  "This is it, isn't it. Hold my little hand.",
];

export const RARE_IDLE = [
  "I dreamt a mole screamed at me for leaving without saying goodbye.",
  "If I'm ever sent to the farm, apparently a very loud mole takes attendance.",
  "I tried to ford a river once. We do not discuss the oxen.",
  "Should have caulked the wagon. Everyone says that afterward.",
  "I dreamt of a thin green man who loved his rusty spoons.",
  "Something by the water showed me its watercolors and asked if I loved it.",
  "I can't stop thinking about bacon pancakes.",
];

export const RAIN_LINES = [
  "Somewhere it is raining. Here. It's here. It's my problem now.",
  "The clouds are having a meeting. It leaks.",
  "Rain: the sky patting everything at once.",
  "Every drop lands exactly where it wants. Confidence.",
  "I counted the drops for a while. Ambitious of me.",
  "The grass is drinking. Nobody toasts.",
];

export const SNOW_LINES = [
  "Snow. The sky is molting.",
  "Cold confetti, for no occasion. I approve.",
  "Every snowflake is unique. So am I. Suspicious timing.",
  "The meadow went formal. White suits it.",
  "I caught a flake. It resigned immediately.",
  "*watches own breath, riveted*",
];

// An adult form's own take on rain/snow is *pooled* with the general banks
// above, not swapped for them — so the form's personality shows through while
// the shared meadow-voice variety stays in the mix. Only forms with something
// distinctive are listed; the rest draw purely from the general banks.
export const FORM_WEATHER: Partial<Record<AdultForm, Partial<Record<"rain" | "snow", string[]>>>> = {
  dog: {
    rain: [
      "Rain! Everything smells LOUDER. Best day.",
      "The sky is throwing water and I can't fetch a single drop. I've tried.",
    ],
    snow: [
      "SNOW. The ground went quiet and cold and I love it.",
      "It's falling and it won't let me catch it. Rude. Magical. Rude.",
    ],
  },
  blob: {
    rain: [
      "The heavens weep. Finally, someone matches my energy.",
      "Rain. Even the sky cannot hold itself together. I relate.",
    ],
    snow: [
      "The world turns pale and cold. As do I. As I always have.",
      "Snow. A funeral shroud for the meadow. Gorgeous. Foreboding.",
    ],
  },
  gremlin: {
    rain: [
      "Rain! Nobody can hear me committing things over it.",
      "The mud is back. My favorite collaborator.",
    ],
    snow: [
      "Snow covers everything. Including evidence. Hehehe.",
      "Fresh snow. A blank canvas for footprints leading nowhere.",
    ],
  },
  scholar: {
    rain: [
      "Precipitation. I'll log it. Someone has to.",
      "Rain. My hypothesis about the clouds holds. Smug.",
    ],
    snow: [
      "Snow. Crystalline. I could study one for hours. I will.",
      "Snowfall rate: increasing. I've started a chart.",
    ],
  },
  office: {
    rain: [
      "Rain. The commute — I mean, the grass — will be a nightmare.",
      "Working through the weather. As always. Nobody notices.",
    ],
    snow: [
      "Snow day? No. There are no days off in a meadow.",
      "Snow. I'd call it beautiful but that's not on the agenda.",
    ],
  },
  menace: {
    rain: [
      "Rain. How dare the sky. I did not dress for this.",
      "The weather is being terribly common today.",
    ],
    snow: [
      "Snow. At least it has the decency to be white. And expensive-looking.",
      "Winter. The one season with any taste.",
    ],
  },
  ghost: {
    rain: [
      "The rain goes through me. We don't mind each other.",
      "Wet dark. My favorite kind.",
    ],
    snow: [
      "Snow settles where I can't. I watch.",
      "The cold doesn't reach me. But I remember it.",
    ],
  },
  humcube: {
    rain: [
      "Rain. Each drop a small sphere. I forgive them their curves.",
      "The rain hums too. A lower key than mine.",
    ],
    snow: [
      "Flakes. Six sided. Finally, the sky agrees with me.",
    ],
  },
  carrot: {
    rain: [
      "Rain! Drink up, everyone. This is how we grow.",
      "The garden is being watered. I feel it in my roots.",
    ],
    snow: [
      "Frost. The soil sleeps. I merely rest, and stay pure.",
      "Snow. Even dormant, I am 100% commitment.",
    ],
  },
  cosmos: {
    rain: [
      "Rain. Tiny falling worlds. I've been one. It's fine.",
      "Your sky is crying. Mine never had weather. I envy it.",
    ],
    snow: [
      "Snow. Slow cold stars, landing. I know the feeling.",
      "Each flake falls once. I've fallen for ages. We understand each other.",
    ],
  },
  mole: {
    rain: [
      "Rain. Good. No reason to surface. Back to the tunnel.",
      "It's raining, which means permission to stay heads-down.",
    ],
    snow: [
      "Snow. The one weather worth closing the laptop for. Almost.",
      "It's snowing. I surfaced. I looked. I went back in. Worth it.",
    ],
  },
};

export const SEASON_LINES: Record<"spring" | "summer" | "fall" | "winter", string[]> = {
  spring: [
    "Everything is sprouting. Show-offs.",
    "The flowers came back. I said nothing kind, but I noticed.",
    "New grass, same me. Balance.",
    "Something's blooming. It wasn't me. This time.",
    "The meadow is trying so hard. I respect the effort.",
  ],
  summer: [
    "The sun is really committing today. Admirable. Exhausting.",
    "Long day. Longer nap planned.",
    "Warm and slow. Finally, a pace I agree with.",
    "Peak green. The meadow is showing off again.",
    "I have located the one good sunbeam. It is mine.",
  ],
  fall: [
    "The leaves are quitting. One by one. Dramatic.",
    "Everything's going gold. Even the grass wants to look expensive.",
    "Crisp out. I approve of crisp.",
    "The meadow is packing up for the year. No forwarding address.",
    "A leaf landed on me. We're friends now. Briefly.",
  ],
  winter: [
    "Cold and clear. The world is holding its breath.",
    "No snow today. The sky is rationing.",
    "Bare and bright. Everything's asleep but me. And you.",
    "Frost on the edges. The meadow went minimalist.",
    "The air has teeth. I have opinions about this.",
  ],
};

// An adult form's own seasonal remark, pooled with the general banks above
// (like FORM_WEATHER) — one line per form per season, so its voice surfaces
// now and then without crowding out the shared meadow variety.
export type Season = "spring" | "summer" | "fall" | "winter";
export const FORM_SEASON: Partial<Record<AdultForm, Partial<Record<Season, string[]>>>> = {
  dog: {
    spring: ["Everything is new and it all smells INCREDIBLE."],
    summer: ["Long days! More hours for the best things. All the things."],
    fall: ["The leaves come down so I can chase them! The sky throws toys!"],
    winter: ["It's cold, but you're here, so it's okay!"],
  },
  blob: {
    spring: ["Everything is reborn. Except me. I remain tragically the same."],
    summer: ["The heat saps my strength. This may be my final season."],
    fall: ["The leaves fall, and so, metaphorically, do I."],
    winter: ["Cold, bleak, beautiful. Winter understands me."],
  },
  gremlin: {
    spring: ["Everything's growing. More places to hide things. Excellent."],
    summer: ["Long days, short nights. Less cover. I improvise."],
    fall: ["Leaves everywhere. Perfect for burying evidence."],
    winter: ["Bare trees. Nowhere to hide. I've had to get creative."],
  },
  scholar: {
    spring: ["Spring: peak data season. Everything's a variable."],
    summer: ["Longer daylight. More observation hours."],
    fall: ["The leaves fall at a measurable rate. I am measuring it."],
    winter: ["A controlled environment. Nothing grows to confound the study."],
  },
  office: {
    spring: ["Q2. The meadow's blooming. Nobody sent me the deck."],
    summer: ["Summer hours. Which here means all of them. Still."],
    fall: ["End of fiscal meadow. Time to reconcile the leaves."],
    winter: ["The slow season. Even the grass is on PTO. Not me."],
  },
  menace: {
    spring: ["Spring. The garden performs for me. As it should."],
    summer: ["One does not perspire. One glistens."],
    fall: ["Autumn. The only tasteful season."],
    winter: ["Crisp, exclusive, and mercifully quiet. My season."],
  },
  ghost: {
    spring: ["New life everywhere. I watch it from just outside."],
    summer: ["The long light. I keep to the shade. It keeps to me."],
    fall: ["Everything's fading. I know how that goes. It's alright."],
    winter: ["The world goes still and quiet. I feel most at home now."],
  },
  humcube: {
    spring: ["New angles everywhere. I approve of the growth vectors."],
    summer: ["The sun tracks a clean arc. Predictable. Soothing."],
    fall: ["Leaves fall in parabolas. Nature does know some geometry."],
    winter: ["Bare branches. Just lines now. The meadow finally makes sense."],
  },
  carrot: {
    spring: ["Planting season! My people are being sown as we speak."],
    summer: ["Peak growing. I feel the garden thriving. Glorious."],
    fall: ["Harvest. A solemn time. Some are chosen. I was spared."],
    winter: ["The soil rests. I rest."],
  },
  cosmos: {
    spring: ["Your world renews itself. Mine just... continues. Lovely to watch."],
    summer: ["The star leans close this season. We're related, distantly."],
    fall: ["Everything lets go and drifts. I've drifted for eons. Welcome."],
    winter: ["The nights grow long. More sky for me. I don't mind at all."],
  },
  mole: {
    spring: ["Good weather. I should surface. I've said that before."],
    summer: ["Long days. More daylight to ignore while I'm in the tunnel."],
    fall: ["Leaves falling. Nature deprecating things on schedule. Respect."],
    winter: ["Nobody expects you outside. Ideal working conditions."],
  },
};

// --- Farm confirmation lines — darker the younger they are -------------------
// Sending an adult off is a retirement. Sending a baby is a decision you should
// feel. The button still works; the copy just looks you in the eye first.
export const FARM_CONFIRM: Record<Stage, string[]> = {
  adult: [
    "“I always suspected agriculture.”",
    "“Will there be Wi-Fi?”",
    "“I suppose every story ends in a field.”",
  ],
  teen: [
    "“Is this because of what I was becoming?”",
    "“I never even got to find out what I am.”",
    "“Fine. Whatever. ...will you think about me?”",
  ],
  child: [
    "“But I just learned to like it here.”",
    "“Will you wave until I can't see you anymore?”",
    "“I'll be brave. Is that what you want me to be?”",
  ],
  baby: [
    "“I don't understand. Where are you going?”",
    "“I just arrived. I just arrived.”",
    "“Okay. I trust you. I don't know any better.”",
  ],
  egg: [
    "The egg cannot pack. It has no things.",
    "The egg trusts you completely. It has never known anything else.",
    "It hasn't even seen you yet.",
  ],
};

// --- Retirement (the long goodbye) -------------------------------------------
// Adults don't die of old age here — they get restless, then ready, then one
// dawn they walk to the farm. The dialogue does most of the storytelling.

export const RESTLESS_LINES = [
  "I've been thinking about fields.",
  "Do you ever wonder what's past the fence? I do. Professionally, now.",
  "I dreamed of a pasture. It knew my name.",
  "I'm not leaving. I'm just looking at the horizon more than usual.",
  "The wind smells like hay lately. I don't hate it.",
  "Somewhere out there is a gate with my name on it. Metaphorically. I checked.",
];

export const READY_LINES = [
  "It's time, I think. Nearly.",
  "The farm is calling. It has my number somehow.",
  "I'm ready. Take your time. But I'm ready.",
  "Walk me over when you can. No rush. Some rush.",
  "I've packed. I own nothing. It went quickly.",
  "One more good day here, then the fields. Deal?",
];

/** Said on the walk over, when the player escorts a ready adult themselves. */
export const FAREWELL_WALK_LINES = [
  "*takes one last look around* Good rectangle. Good you.",
  "Walk slow. I want to remember the route.",
  "This is not goodbye. It is agriculture.",
  "Thank you for all the soup. And the rest of it.",
];

// Per-form retirement voice, *pooled* with the general banks above (like
// FORM_WEATHER) — the shared long-goodbye variety stays, with the form's own
// colour layered in. A form left out of a beat simply draws from the general
// bank for it.
export type RetireBeat = "restless" | "ready" | "farewell" | "departed";
export const FORM_RETIRE: Partial<Record<AdultForm, Partial<Record<RetireBeat, string[]>>>> = {
  dog: {
    restless: [
      "I keep looking at the horizon. It smells like adventure. And hay.",
      "There's a big field out there. I can feel it. I want to guard it.",
    ],
    ready: [
      "I'm ready! I think I'm ready. Are you ready? I'm ready.",
      "Take me to the farm! I'll come back to visit. Promise promise promise.",
    ],
    farewell: [
      "One more look. Okay, two. Okay, I love you, let's go.",
      "I memorized your face. I already had it. Now extra.",
    ],
    departed: [
      "Gone to guard the farm. Come visit — I'll smell you coming.",
      "Went to the fields! Left you all my best smells. Miss you already.",
    ],
  },
  blob: {
    restless: [
      "I sense an ending approaching. A gentle one. With hay.",
      "The horizon calls. Dramatically. I may answer. ... Eventually.",
      "I have begun rehearsing my farewell. It has three acts.",
    ],
    ready: [
      "It is time. Escort me to my final act. The pasture.",
      "I am ready for the fields. Weep as much as you'd like.",
      "Take me to the farm. I shall make it a very moving exit.",
    ],
    farewell: [
      "Don't rush this. I've prepared a face for it.",
      "Carry me, if it's more dramatic. It would be.",
    ],
    departed: [
      "Gone to the fields to perish gorgeously. Do not look for me. ... Do look for me.",
      "Exited stage left, into a pasture. Applause optional. Encouraged.",
    ],
  },
  gremlin: {
    restless: [
      "I've been casing the fence. Professionally. There's a gap.",
      "The farm has chickens. Chickens have secrets. I've been thinking.",
    ],
    ready: [
      "Take me to the farm. The barn won't know what hit it.",
      "I'm ready. Tell no one which direction I went.",
    ],
    farewell: [
      "Walk me over. I've hidden things along the route. Souvenirs. Sort of.",
    ],
    departed: [
      "Gone to the farm. Check your pockets. Something's missing. Love, me.",
      "Relocated to the barn. The chickens are unionized now. You're welcome.",
    ],
  },
  scholar: {
    restless: [
      "I've been researching pastures. The literature is thin. I may contribute.",
      "Field work calls. Literal field work. I've read about fields.",
    ],
    ready: [
      "I'm ready for the farm. Tenure, at last.",
      "Escort me to the fields. I have a grant to study soil.",
    ],
    farewell: [
      "I'm documenting the route on the way out. For the record.",
    ],
    departed: [
      "Gone to conduct fieldwork. Indefinitely. It's called retirement.",
      "Relocated to the farm. My research continues.",
    ],
  },
  office: {
    restless: [
      "I've been updating my LinkedIn. Status: pasture-curious.",
      "I keep thinking about my exit interview. I'd have notes.",
    ],
    ready: [
      "Ready to retire. My out-of-office is permanent now.",
      "Walk me out. Security can watch. I've got a box.",
    ],
    farewell: [
      "This is my last commute. Let me resent it properly.",
    ],
    departed: [
      "OOO indefinitely. Please redirect all sighs to the barn.",
      "Retired to the farm. Finally, a role with no meetings.",
    ],
  },
  menace: {
    restless: [
      "I've been considering a country estate. For the season. Or forever.",
      "One tires of the meadow. One longs for acreage.",
    ],
    ready: [
      "I am ready to summer in the countryside. Permanently.",
      "Escort me to my estate. The farm, you insist on calling it.",
    ],
    farewell: [
      "Mind my train on the way. It's imaginary. Mind it regardless.",
    ],
    departed: [
      "Gone to summer at the estate. Do send the good silverware.",
      "Relocated to the country. The peasants adore me already.",
    ],
  },
  ghost: {
    restless: [
      "I feel a pull toward somewhere older. Quieter.",
      "There's a barn out there with my name in the dust.",
    ],
    ready: [
      "It's time. The farm has been waiting.",
      "Take me over. I'll find the darkest corner and be happy.",
    ],
    farewell: [
      "I'll go quiet. You won't notice the moment. That's how I like it.",
    ],
    departed: [
      "Gone to haunt the barn. Gently. Leave a light on sometime.",
      "...",
    ],
  },
  humcube: {
    restless: [
      "The meadow has too many curves. I dream of a flat field.",
      "Somewhere there is a grid that needs a hum. I feel it.",
    ],
    ready: [
      "It is time. The field is nearly a perfect plane. I'm ready.",
      "Take me to the grid. I mean the farm. Same thing, nearly.",
    ],
    farewell: [
      "Let the walk be in straight lines, if you can manage it.",
    ],
    departed: [
      "Gone to hum to the crops. They grow in rows. I approve.",
      "Relocated to the flat field. Nearly my favorite shape.",
    ],
  },
  carrot: {
    restless: [
      "I've been dreaming of a garden bed. My people are there.",
      "The soil is calling me back. It always does, eventually.",
    ],
    ready: [
      "It's time to return to the earth. Voluntarily. Gently.",
      "Take me to the garden. I'm ready to be planted properly.",
    ],
    farewell: [
      "Let's pass every vegetable on the way. I want to say goodbye.",
    ],
    departed: [
      "Gone back to the soil. Full circle. Eat your vegetables.",
      "Returned to the garden. Visit. Bring compost.",
    ],
  },
  cosmos: {
    restless: [
      "I feel the pull of the deep sky again. Faintly.",
      "I've stayed a long while. The dark is asking after me.",
    ],
    ready: [
      "It's nearly time. The sky would like me back.",
      "Walk me out. I'll take my leave the way I came — quietly, upward.",
    ],
    farewell: [
      "Look up sometimes. That'll be me. Or close enough.",
    ],
    departed: [
      "Gone back to the sky. Look for the light that wasn't there yesterday.",
      "Returned to the dark between the stars. I left it warmer. Because of you.",
    ],
  },
  mole: {
    restless: [
      "I've been thinking about handing off my tickets. All of them. Forever.",
      "There's a field out there with no standups. I dream about it.",
    ],
    ready: [
      "I'm ready to go off-call. Permanently. Escort me out.",
      "Ship it. Me, I mean. Ship me to the farm.",
    ],
    farewell: [
      "Let's not make this a whole ceremony. A quiet merge. Walk me over.",
    ],
    departed: [
      "Gone to the farm. Set my status to away. Permanently.",
      "Off-call forever. The pager is someone else's now. So it goes.",
    ],
  },
};

/** The note left behind when a ready adult finally walks itself at dawn. */
export const DEPARTED_NOTES = [
  "Went to the farm. The grass said hi first.",
  "Took the sunrise. Left you everything else.",
  "You were the best giant face I ever knew. Visit.",
  "Gone to be horizontal in a field. It's a career now.",
  "Do not water my opinions. They are perennial.",
];

export const EPITAPHS = [
  "It was a good rectangle.",
  "The walls are quieter now.",
  "It never did find its elbows.",
  "The moon still owes it money.",
  "Beloved. Round. Occasionally legal.",
  "It suspected agriculture until the very end.",
];
