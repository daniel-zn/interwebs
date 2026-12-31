// What's said later on, and when. Nobody on it has ever met you, but they've had some time to think about it.

/** Each go of the lever: how long it is, what time of day you get there, and how settled the rest of the place is
 * (lights at night, and how much of it's been dug). */
export const ERAS = [
  { id: 'new', years: 0, title: 'Day one', folk: [0, 0, 0] },
  { id: 'stones', years: 9000, title: 'Nine thousand years later', note: 'Somebody’s been moving rocks.', at: 0.224, folk: [0, 0, 0] },
  { id: 'roofs', years: 1200, title: 'Twelve hundred years after that', note: 'They’ve got the hang of roofs.', at: 0.738, folk: [0.30, 0, 0.75] },
  { id: 'buttons', years: 400, title: 'Four hundred years after that', note: 'They’ve found out about buttons.', at: 0.905, folk: [0.9, 0, 1] },
  { id: 'yard', years: 106, title: 'A hundred and six years after that', note: 'You’ll want to look up.', at: 0.768, folk: [1, 0, 1] },
];
/** How old it is by then. */
export const age = (n) => ERAS.slice(0, n + 1).reduce((a, e) => a + e.years, 0);
export const comma = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, ',');

export const LEVER = {
  say: 'Pull for LATER',
  last: ['A brass plate on the lever', '“THAT’S ALL THE LATER THERE IS. Any more is up to them.”'],
  sign: 'AFTERCARE\nPULL FOR LATER',
};

const SEA = ['blue', 'green', 'purple'];
const MOON = [
  'The moon’s very plain. We’ve looked into it, and it’s meant to be.',
  'There’s a bit out of the moon. We didn’t do it. We’d like that written down.',
  'We always thought the moon was orange because it was embarrassed.',
  'There’s two of them up there. We had a war about which was the first one. They’d swapped over by the end.',
  'We’ve only got half a moon. We leave a light on, in case the other half comes back.',
];
/** What they've made of whatever Odds fitted, by number. */
const ODD = [
  'Everywhere else has got something strange on it. We’ve looked. We’ve got a nice pond.',
  'The rocks that float. We’ve never once stood under them. We’ve never once said why.',
  'The rain here goes up. Our umbrellas have a hole in the top and a handle at both ends.',
  'We’ve kept the lighthouse going. No ships yet. That’s how well it works.',
  'The door in the field goes to the other field. It’s saved us hours.',
  'We’re still waiting for that bus. My grandmother was fourth in the queue.',
  'Nobody can play the piano. We take it in turns to nearly.',
  'We’ve all got a theory about who the chair’s for. We’ve stopped discussing it after dark.',
];
const ANIMAL = [
  ['', 'We did try antlers. They’re only horns with committees.'],
  ['', 'We heard you coming. With these, we heard you leaving, the first time.'],
  ['', 'We shake noses. Yours is hardly out of the box.'],
  ['', 'The crest goes up when we’re pleased, and when we’re frightened. It’s been a confusing morning.'],
];

/** Who's about in each age: what they're called, what they've got on, where they are, and what they've got to say for
 * themselves. `spot` is worked out in later.js. Each set of lines is one go of saying hello. */
export const FOLK = {
  1: (w) => [
    { id: 'stones', name: 'Keeper of the stones', spot: 'stones', hat: 'flowers', neck: 'beads', lines: [
      ['You’re it. You’re the one who went to get something.', 'We’ve put stones round your box, so that it’d know we’d noticed.'],
      ['The sun comes up through the gap. It took four hundred years to get it right.', 'Then somebody pointed out we could move the gap.'],
      ['That one’s out of line. We don’t talk about it. It was extremely heavy.'],
    ] },
    { id: 'fire', name: 'Friend of the fire', spot: 'fire', neck: 'beads', lines: [
      ['We found out about fire on a Tuesday.', 'We found out about Tuesdays as well. It was a big week.'],
      ['It’s warm if you’re over here, and it’s dark if you’re over there. We’re writing that down as soon as there’s writing.'],
      [ANIMAL[w.beast?.head ?? 1][1]],
    ] },
    { id: 'grass', name: 'Speaker to the grass', spot: 'grass', hat: 'leaf', lines: [
      ['Good morning, grass. I’m somebody else. It’s been very nice standing next to you.', 'The sign says to keep off it until it knows us. We’ve been introducing ourselves for nine thousand years.'],
      ['It’s shy. That blade there nodded once, but it was windy.'],
    ] },
    { id: 'painter', name: 'Painter', spot: 'slab', neck: 'scarf', lines: [
      ['That’s your box. That’s you. That’s the small wet one who follows you about.', 'I’ve done your best side. I had to guess which.'],
      ['It’s not finished. I’ve run out of the brown. It’s all brown.'],
    ] },
    { id: 'one', name: 'Somebody', spot: 'walk', neck: 'beads', lines: [[MOON[w.moon] ?? MOON[0]], ['I’m on my way to the other side of the pond. Then I’m on my way back. It’s that or invent something.']] },
    { id: 'two', name: 'Somebody else', spot: 'walk', hat: 'leaf', lines: [[ODD[w.odd ?? 0]], ['We haven’t got names yet. We’re waiting to see which ones are left.']] },
    { id: 'three', name: 'Somebody small', spot: 'walk', small: true, lines: [['Are you the sky?'], ['I moved a rock. It was this big. It was here, and now it’s here.']] },
  ],
  2: (w) => [
    { id: 'mayor', name: 'The Mayor', spot: 'hall', hat: 'tricorn', neck: 'chain', lines: [
      [`Welcome to ${w.name}. We found the name on the bottom.`, 'We’ve got a hall, a pond, and four clocks. The clocks don’t agree, but they’re very civil about it.'],
      ['You’ll be wanting your space back. We’ve kept it free. It’s been difficult, on market days.'],
      ['We hold a festival for you. One of us goes away, and the rest wait nine thousand years.', 'We’ve cut it down to lunch.'],
    ] },
    { id: 'rota', name: 'On the rota', spot: 'crown', hat: 'bobble', neck: 'scarf', lines: [
      ['This is the lever. Nobody pulls it. There’s a rota for not pulling it.', 'I’m on till six. Then it’s Edith.'],
      ['You’re allowed. It says so in the rules. The rules are mostly a drawing of you being allowed.'],
    ] },
    { id: 'stall', name: 'Souvenirs', spot: 'stall', hat: 'straw', neck: 'apron', lines: [
      ['Little boxes! Get your little box, same as the one that’s never moved!', 'They don’t move either. That’s the craftsmanship.'],
      ['Grass, in a jar. It’s been introduced to you already, so you can skip that part.'],
    ] },
    { id: 'lamps', name: 'Lamplighter', spot: 'walk', hat: 'bowler', neck: 'scarf', lines: [
      ['I light them at dusk and put them out at dawn. In between I walk round, checking it’s still dark.'],
      [MOON[w.moon] ?? MOON[0]],
    ] },
    { id: 'washing', name: 'Neighbour', spot: 'walk', hat: 'straw', neck: 'apron', lines: [
      [`It’s a lovely ${SEA[w.dye] ?? 'blue'}, the sea. We’d have gone for something that didn’t show the dirt.`],
      [`You put ${w.hand?.length > 3 ? 'a lot of' : 'some'} hills in. We’re not complaining. My knees are complaining.`],
    ] },
    { id: 'child', name: 'Somebody small', spot: 'walk', small: true, hat: 'bobble', lines: [['Did you do the wasps?'], ['I’m going to be a hill when I grow up.']] },
    { id: 'miller', name: 'Miller', spot: 'mill', hat: 'straw', neck: 'scarf', lines: [[ODD[w.odd ?? 0]], ['It goes round when it’s windy. It took us ages to find out which one was doing it.']] },
    { id: 'gossip', name: 'Neighbour', spot: 'walk', neck: 'scarf', hat: 'bowler', lines: [['That small cloud of yours has come up lovely. We put it on the roof, in copper. It’s the only thing up there that knows where it’s going.']] },
  ],
  3: (w) => [
    { id: 'warden', name: 'Traffic warden', spot: 'car', hat: 'cap', neck: 'tie', lines: [
      ['Is this your vehicle? Only it’s been here ten thousand six hundred years, and it’s an hour maximum.', 'I’ve let it go so far. I’m a reasonable person.'],
      ['I’ve put a ticket on it. You can appeal. You’d have to appeal to you.'],
    ] },
    { id: 'guide', name: 'Museum guide', spot: 'museum', hat: 'straw', neck: 'tie', lines: [
      ['Welcome to the Museum of You. Everything in it’s been worked out from one footprint and a bun.', 'You were eleven feet tall, and you ate standing up.'],
      ['Children half price. Original creators full price, I’m afraid. Everybody says it.'],
      [ODD[w.odd ?? 0]],
    ] },
    { id: 'doubt', name: 'Sceptic', spot: 'statue', hat: 'bowler', neck: 'scarf', lines: [
      ['I don’t believe in you. It’s nothing personal.'],
      ['I’ve written a book about how you’re not here. You’re welcome to a copy.', 'I’d sign it, but who to?'],
    ] },
    { id: 'paper', name: 'News kiosk', spot: 'kiosk', hat: 'cap', neck: 'apron', lines: [
      ['Late edition! “Somebody On Hill”! Read all about it! It’s mostly the headline!'],
      ['We’ve got seventeen channels now. Fifteen of them are the pond.'],
    ] },
    { id: 'late', name: 'Passer-by', spot: 'walk', hat: 'bowler', neck: 'tie', lines: [
      ['Can’t stop. I’ve got a machine at home that does everything for me, and I’m late for it.'],
      [MOON[w.moon] ?? MOON[0]],
    ] },
    { id: 'couple', name: 'Passer-by', spot: 'walk', hat: 'cloche', neck: 'scarf', lines: [['It’s romantic, isn’t it? All those windows. And behind every one of them, somebody looking for the other sock.']] },
    { id: 'small', name: 'Somebody small', spot: 'walk', small: true, hat: 'cap', lines: [['My teacher says you’re a metaphor.', 'Can I have your autograph, metaphor?']] },
    { id: 'night', name: 'Night shift', spot: 'walk', hat: 'hard', neck: 'scarf', lines: [['I’m on the new project. I’m not allowed to say what it is.', 'It’s round.']] },
  ],
  4: (w) => [
    { id: 'chief', name: 'Forewoman, Slip One', spot: 'desk', hat: 'hard', neck: 'tie', lines: [
      ['There she is. Slip One. We thought we’d have a go at one ourselves.', 'We found all your notes in the car. We couldn’t read any of them, so we started from the bun.'],
      ['How did you do the middles? Ours keeps coming out as an outside.'],
      ['We put a sea in on Monday. It’s gone. If you see a sea, it’s ours.'],
    ] },
    { id: 'clerk', name: 'Aftercare clerk', spot: 'desk2', hat: 'bowler', neck: 'tie', lines: [
      ['There’s a form. It was in the glove box. “To be completed by the inhabitants.”', 'It’s taken us a hundred and six years. We wanted to be fair.'],
    ] },
    { id: 'appr', name: 'Apprentice, Slip One', spot: 'desk3', small: true, hat: 'hard', lines: [
      ['I asked if I could do a hill.', 'They said to start with a bump.'],
    ] },
    { id: 'warden', name: 'Traffic warden', spot: 'car', hat: 'cap', neck: 'tie', lines: [
      ['My great-great-grandmother gave you that ticket. It’s in the family. We’re up to the interest.'],
    ] },
    { id: 'doubt', name: 'Sceptic', spot: 'statue', hat: 'bowler', neck: 'scarf', lines: [
      ['Fourth edition. I’ve added a chapter on you standing there.'],
    ] },
    { id: 'fan', name: 'Well-wisher', spot: 'walk', hat: 'cloche', neck: 'scarf', lines: [['I’m so glad I caught you. I’ve got a list. It’s mostly about slugs.'], [MOON[w.moon] ?? MOON[0]]] },
    { id: 'fan2', name: 'Well-wisher', spot: 'walk', hat: 'straw', neck: 'scarf', lines: [[`Everybody’s painted their door ${SEA[w.dye] ?? 'blue'} for you. It’s the only colour we’ve got a lot of.`]] },
  ],
};

/** The Companion's word on it, the first time anybody speaks, and when you've just turned up. */
export const COMPANION = {
  speaks: 'They’re speaking, by the way. That noise. The Companion will do its best with it, and apologises for the parts that are mostly breath.',
  1: ['The inhabitants call it “the place”. They’ve no plans to look into it further.', 'You’ll be stared at. Try to look as if you meant all this.'],
  2: ['The inhabitants have discovered indoors, and are being very normal about it.', 'If you’re offered soup, it’s an honour. If you’re offered a second soup, it’s a hint.'],
  3: ['The inhabitants have invented the queue, the button, and the queue for the button.', 'There’s a museum. It’s about you. It’s wrong, but it’s well lit.'],
  4: ['The inhabitants have started making one of their own. It’s up there, a bit to your left. It’s got the lights on.', 'They’ve put a table out on the hill. There’ll be a form.'],
};

/** Aftercare, as filled in by the inhabitants. */
export function form(w, seen = 0) {
  const tidy = (w.hand ?? []).length;
  return [
    ['Age', `${comma(age(4))} years and an afternoon`],
    ['Inhabited', 'Yes. We did that part'],
    ['Heights', ['“Restful.”', '“Bracing.”', '“Uncalled for.”'][w.heights] ?? '“Fine.”'],
    ['Seas', w.sea > 0.62 ? '“Plenty, thank you.”' : w.sea < 0.38 ? '“We’ve been sharing it.”' : '“Wet throughout.”'],
    ['Weather', w.cloud > 0.62 ? '“We’d like to see the sun, if there is one.”' : w.cloud < 0.34 ? '“Could we have some?”' : '“Never the same twice. Is that on purpose?”'],
    ['Nights', ['“Plain, but well cooked.”', '“There’s a bit missing. We’ve looked.”', '“Cosy.”', '“Twice as good as one.”', '“Half as good as we’ve heard.”'][w.moon] ?? '“Dark.”'],
    ['Work by hand', tidy > 5 ? '“You couldn’t leave it alone, could you?”' : tidy ? '“You can see where somebody’s cared.”' : '“None that we could find.”'],
    ['Complaints', w.odd ? ['', 'Rocks, hanging about', 'Rain, direction of', 'Lighthouse, lonely', 'Door, draughts', 'Bus, lateness of', 'Piano, nobody can', 'Deckchair, whose'][w.odd] ?? 'Slugs' : 'Slugs'],
    ['People met', `${seen}, all of whom are telling people`],
    ['Would you have it again?', '“We’ve started one of our own.”'],
  ];
}
