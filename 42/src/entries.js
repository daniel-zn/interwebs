// The Inspector's Companion, nineteenth edition: what it says when you point it at something. No drawing in here;
// `art` names the diagram that goes with an entry, and the diagram moves on a step with every sentence.

const done = (g, id) => g.shift.done(id);
/** How far along the world on the slip is, in one breath. */
const stage = (g) =>
  g.launchT >= 0 ? 'At the moment it’s leaving. This is what it’s for, so try to look pleased.'
  : done(g, 'gravity') ? 'At the moment it’s holding everything down very firmly, like somebody with a picnic in a wind.'
  : done(g, 'moving') ? 'At the moment it’s got somebody living on it, who hasn’t been told.'
  : done(g, 'growing') ? 'At the moment it’s started growing things, and from here on nobody’s really in charge of it.'
  : done(g, 'air') ? 'At the moment it’s got weather, and so it’s got moods.'
  : done(g, 'seas') ? 'At the moment it’s wet, and there’s nobody to be surprised by it.'
  : done(g, 'heights') ? 'At the moment it’s got plenty of places to fall off, and nothing yet to make you fall.'
  : done(g, 'middles') ? 'At the moment it’s got a middle and no outside to speak of. That’s wrong for a pie, and right for this.'
  : 'At the moment it’s stone cold, and should be spoken to gently.';

const LEGS = ['It stands on two legs, which leaves two over for something else. It hasn’t decided what.', 'It stands on four legs, in the traditional places.', 'It stands on six legs, and starts each morning with a short meeting about them.', 'It stands on four legs, short ones, and is lower down than it thinks.'];
const NECK = ['There’s hardly any neck. It turns up at things all at once.', 'The neck’s a sensible length. Nobody’s going to write in about the neck.', 'The neck’s long enough to see over a hedge, and it’s the reason there’s no point in having one.', 'The neck’s unreasonable. News from the head takes a moment to arrive, and it’s usually about leaves.'];
const COAT = ['short fur', 'a great deal of hair', 'scales', 'feathers'], MARK = ['nothing on it', 'spots', 'stripes', 'patches'];
const HEAD = ['The horns are for arguments, and cause most of them.', 'The ears are big enough to hear you thinking about it.', 'The trunk’s a nose that got interested in things.', 'The crest does nothing at all. It’s how you can tell it’s doing well.'];
const animal = (g) => g.herds?.recipe ?? g.shift.world.beast ?? g.beast?.recipe ?? {};

/** The one thing on it that's got no business being there: what it's called, and what there is to say about that. By number, like the certificate. */
const ODD = [
  ['Oddities', (g) => (done(g, 'launch') || g.out?.on ? 'This one went without. It’ll always wonder what it was going to be.' : 'This one hasn’t got one yet. There’s a lever along the gallery that’d see to it.'), 'If you’re ever somewhere that hasn’t got one, look behind you. It does like to be the last to know.'],
  ['Stones that stay up', 'Stones come down. It’s most of what they do.', 'These haven’t been told. They’ve been going round for a while now, and nobody’s liked to say anything, in case that’s what does it.'],
  ['Rain, going home', 'Rain falls out of the sky, and nobody ever asks how it got up there.', 'This is how. Most places do it at night, so as not to upset people.'],
  ['The lighthouse', 'A lighthouse is for telling you where not to put a ship. This one’s forty metres from a pond, and it’s been a complete success.', 'The boat’s for emergencies. One of them would be the sea.'],
  ['The door', 'A door’s for getting to the other side of a wall. It was found that you could leave out the wall.', 'There are two of them, with one doorway between the pair. It came out a good deal cheaper.'],
  ['The bus stop', 'This is the only bus stop on the whole world. That means it’s always the next one.', 'If somebody’s waiting when you get there, ask them how long it’s been. They’ll have been hoping you would.'],
  ['The piano', 'Nobody carries a piano up a hill on purpose. It’s done by people who said they’d manage.', 'This one’s perfectly in tune. It’s the hill that’s slightly flat.'],
  ['The deckchair', 'It’s a perfectly ordinary deckchair. It’s everything else that’s been made too small.', 'The canvas has been tested with four elephants. That was felt to be about one leg.'],
];
const odd = (g) => ODD[g.shift.world.odd ?? 0] ?? ODD[0], told = (g, i) => ((s) => (typeof s === 'function' ? s(g) : s))(odd(g)[i]);

/** Who's talking. */
export const VOICE = { name: 'The Companion', pitch: 132 };

export const ENTRIES = {
  // ---------------------------------------------------------------- the book itself
  companion: { name: 'This book', art: 'book', see: ['here', 'inspectors'], say: [
    'Welcome to the Inspector’s Companion, nineteenth edition. It contains everything anybody knows about worlds, and a recipe for soup.',
    'The first eighteen editions also contained everything anybody knows about worlds. They were different things.',
    'Point it at whatever’s bothering you. It’ll tell you what it is, what it was supposed to be, and which department says it was the other one.',
    'The motto on the cover is the result of a nine-year inquiry, and it’s never once been accepted in evidence.',
  ] },
  here: { name: 'Where you are', art: 'here', see: ['yard', 'ends', 'moor'], say: [
    'This is you. You’re the upright one.',
    'This is the gallery you’re standing on. It’s about six hundred metres long, and it took a weekend, if you count the rest of the week.',
    'This is the world it’s for. The gallery’s still in the picture. It’s about as big as the full stop on the invoice.',
    'This is the yard. There’s room for four worlds, and a great deal of room left over, which is charged at the same rate.',
    'This is what the yard’s inside. From outside it’s a moor. It’s been voted the dullest moor in its class, and we’d like to thank everybody who voted.',
    'This is its sun, that’s the next sun, and that’s the bus that goes between them. It isn’t due.',
    'And this is everything. You’re still in it, if that helps.',
    'It’s best not to look this one up on a Friday.',
  ] },

  // ---------------------------------------------------------------- the work
  world: { name: 'Slip 42', art: 'world', see: ['fortytwo', 'size', 'people'], say: [
    'This is a world. It’s twelve thousand seven hundred and forty-two kilometres across, which is what the client asked for, give or take a hill.',
    stage,
    'If you’re wondering what it’s standing on, it’s chocks. If you’re wondering what the chocks are standing on, you’ll do well in this job, and you won’t enjoy it.',
  ] },
  size: { name: 'Why they’re so big', art: 'size', see: ['moon', 'here'], say: [
    'Every so often somebody asks whether worlds could be made smaller.',
    'They could. It’s called a moon, and all anybody ever does with it is sing.',
    'The trouble with a small world is that you can always see where you left things.',
    'The trouble with a big one is the edges, so they fold them underneath.',
  ] },
  fortytwo: { name: 'Forty-two', art: 'number', see: ['purpose', 'towels'], say: [
    'The slips are numbered in the order they were dug. This one’s forty-two.',
    'People come a long way to ask what the number means. It means it’s after forty-one.',
    'It’s surprising how many of them go home happy.',
  ] },
  middles: { name: 'Middles', art: 'middle', see: ['paperweight', 'mountains'], say: [
    'A world’s middle is iron, mostly, because iron was going cheap and nobody was going to look.',
    'It’s kept at about five and a half thousand degrees. That’s the temperature at which iron melts, rock runs, and the lagging contractor asks to be paid in advance.',
    'A hot middle gives you volcanoes, compasses, and a general feeling that something’s going on. A cold one gives you Slip 17.',
    'Slip 17’s a paperweight now. It’s a very good one.',
  ] },
  paperweight: { name: 'Slip 17', art: 'weight', see: ['returns', 'middles'], say: [
    'Slip 17 went out with its middle unlit, and has been holding down some papers ever since.',
    'The papers are the report on what went wrong with Slip 17. Nobody can get at them.',
  ] },
  mountains: { name: 'Mountains', art: 'mountain', see: ['reviews', 'size'], say: [
    'A mountain’s made by pushing two pieces of ground together until neither of them will admit it was wrong.',
    'This takes forty million years, or eleven minutes with the big crank. Geologists can’t tell the difference, and they don’t like you to help.',
    'If you find one you’re fond of, don’t climb it. From the top, it’s the only one you can’t see.',
  ] },
  seas: { name: 'Seas', art: 'sea', see: ['soup', 'waves'], say: [
    'The sea was brought in to cover up the joins.',
    'A standard one’s about one and a third billion cubic kilometres, and it’s all put in from the same tap. There’s a rota for the tap.',
    'It’s salted afterwards, to taste. Nobody’s ever found out whose.',
  ] },
  shaping: { name: 'The long arm', art: 'arm', see: ['mountains', 'maps'], say: [
    'The long arm’s eleven hundred kilometres of steel with a thumb on the end.',
    'It was built so that one person could do a whole coastline in an afternoon. The first person to try it did a very small one, and then said sorry to it.',
    'Nothing you do with it can be wrong. Some of it’s going to be on a stamp, though.',
  ] },
  air: { name: 'Weather', art: 'weather', see: ['cloud', 'snow'], say: [
    'Air goes on in one coat, a hundred kilometres thick, and then nearly all of it goes and stands in the bottom ten, like guests who’ve found the kitchen.',
    'Weather’s what happens when some of it’s warm and some of it isn’t, and they’ve heard about each other.',
    'You can say what it’ll do for about five days. After that it finds out.',
  ] },
  growing: { name: 'Growing things', art: 'grow', see: ['moss', 'tree', 'soup'], say: [
    'Nobody’s ever made a tree. What you can do is make a mess, put a light on it, and leave the room.',
    'When you come back it’s a forest, and it wants to know where you’ve been.',
    'This is the only department that’s never been given a deadline. It was given one once. It grew over it.',
  ] },
  moving: { name: 'Animals', art: 'animal', see: ['growing', 'people'], say: [
    'An animal’s a way for a forest to get about.',
    'Legs come in twos. Threes were tried. The report calls it “a great deal of standing in circles”.',
    'All of them want the same three things, and there’s never enough of the third one.',
    'What the third one is varies. That’s the whole of biology. The other nine hundred pages are pictures.',
  ] },
  moons: { name: 'Night', art: 'night', see: ['moon', 'stars'], say: [
    'The dark in between things is the most expensive part, because there’s such a lot of it and it shows every mark.',
    'It’s put on in very thin coats, by somebody with a soft brush and no plans for the evening.',
    'If you look up and see something written there, it isn’t a message. It’s where somebody leaned.',
  ] },
  gravity: { name: 'Gravity', art: 'gravity', see: ['falling', 'moon'], say: [
    'Gravity’s the tendency of large things to assume you were coming to see them.',
    'It’s the weakest force there is. A fridge magnet can beat an entire planet at it, all day long, while holding up a drawing of a cat.',
    'What it’s got is reach. It goes all the way to the edge of everything, and pulls, very slightly, on the edge.',
    'At this moment it’s pulling you towards this book. You’ll have thought that was the writing.',
  ] },
  dock: { name: 'The surface car', art: 'car', see: ['wire', 'here'], say: [
    'The surface car has one lever, one window and no brake. It was felt that a brake would only start a conversation.',
    'It’s geared to the view. Near the ground it goes at a walk. Near the top it does a number with a lot of noughts after it, and you’re asked not to lean out.',
    'The floor’s glass so that you can see where you’re going. That was a mistake, but it was an expensive one, so it stays.',
  ] },
  wire: { name: 'The wire', art: 'wire', see: ['dock', 'falling'], say: [
    'There’s a wire from the gallery to the ground, to stop the car getting ideas.',
    'It’s a thousand kilometres long and as thick as your thumb. It was put up by twins, one at each end, who’ve never agreed which of them was at the top.',
  ] },
  launch: { name: 'Launching', art: 'launch', see: ['ends', 'portraits'], say: [
    'A world’s launched by knocking out the chocks and looking confident.',
    'There are forty chocks. It’s been done with three, and once with somebody’s lunch.',
    'Hats come off as it goes by. Nobody ordered it. The first time, it was the draught.',
  ] },

  // ---------------------------------------------------------------- along the gallery
  clock: { name: 'Time', art: 'clock', see: ['tuesday', 'tea'], say: [
    'Time’s given out at the door, in eight-hour lengths.',
    'What’s done with the other sixteen hours is the subject of a long letter from the night shift.',
  ] },
  returns: { name: 'Returns', art: 'returns', see: ['paperweight', 'people'], say: [
    'About one world in nine comes back.',
    'The commonest reason given is “changed our minds”. The commonest real reason is that it was delivered face down.',
    'They’re rubbed down, turned round and sent out again as somewhere else.',
    'If you’ve ever been somewhere for the first time and known where the kitchen was, that’s why.',
  ] },
  odds: { name: 'Coincidence', art: 'dice', see: ['oddity', 'queues', 'purpose'], say: [
    'Most things don’t happen. It’s easily the commonest thing there is, and nobody’s ever thanked it.',
    'What’s left goes to Odds. It does the unlikely ones: two strangers in the same hat, toast landing the right way up, and you, if you count back far enough.',
    'It’s all done by machine. There was somebody on the counter, but they went out for five minutes and met an old school friend, and so did the old school friend.',
    'Afterwards it puts everything back where it was. Nobody’s ever caught it out. That’s the least likely thing it does.',
  ] },
  buns: { name: 'Buns', art: 'bun', see: ['queues', 'tea', 'purpose'], say: [
    'The bun’s been invented separately on every world with people on it, usually in the same week as the queue.',
    'There are those who take this as proof that everything has a purpose. To everybody else it’s proof that it’s about eleven o’clock.',
    'The ones here are made by an apprentice, and aren’t to be used for anything structural. One has been. It’s holding.',
  ] },
  museum: { name: 'The first one', art: 'plum', see: ['plate', 'size'], say: [
    'The first world made here is kept under glass. When it wasn’t, people put it in their mouths.',
    'It took nineteen years, and it’s the size of a plum. When it was finished they found a newt asleep on it.',
    'That’s still the best review we’ve ever had.',
  ] },
  accounts: { name: 'What it costs', art: 'bill', see: ['client', 'ends'], say: [
    'A world costs exactly as much as you’ve got. Accounts worked this out, after working out what you’d got.',
    'Slip 42’s been paid for in full, in advance, in coins that were still wet.',
    'Where it says “Signature”, there’s a ring on the paper, as if somebody had stood a cold glass on it. Nobody’s owned up to the glass.',
  ] },
  client: { name: 'The client', art: 'client', see: ['cloud', 'accounts'], say: [
    (g) => (done(g, 'launch') ? 'The client for Slip 42 was one small cloud. It’s perfectly in order. There’s nowhere on the form that says you can’t be.' : 'Nobody’s met the client for Slip 42. It’s all been done by post, and the post keeps arriving damp.'),
    (g) => (done(g, 'launch') ? 'It wanted somewhere to rain where nobody’d mind.' : 'Under “What do you want?” it says “Surprise us”. Under “How many of you are there?” it says “That depends on the wind”.'),
  ] },
  portraits: { name: 'Sent off', art: 'frames', see: ['launch', 'people'], say: [
    'These are the ones that got away.',
    'Each of them was somebody’s last job of the day, and it’s several billion other people’s first one of the morning.',
  ] },
  lost: { name: 'Lost property', art: 'shelf', see: ['towels', 'holes', 'odds'], say: [
    'Everything that’s ever been lost is somewhere. That’s the whole of the method.',
    'There’s gloves, there’s coastlines, and there’s a bath towel, handed in by the bus. The owner rang up about it, and seemed very calm.',
    'Umbrellas aren’t kept. They were never really anybody’s.',
  ] },
  incident: { name: 'Incidents', art: 'counter', see: ['forms', 'reviews'], say: [
    'An incident’s something that goes wrong while somebody’s holding the form.',
    'If nobody’s holding the form, it’s an occurrence. If it goes on for more than a week, it’s a tradition.',
  ] },
  telescope: { name: 'Telescopes', art: 'scope', see: ['next43', 'stars'], say: [
    'A telescope’s a tube for making other people’s problems bigger.',
    'This one’s kept pointing at Slip 43. When it pointed anywhere else, people came in late, looking thoughtful.',
  ] },
  plate: { name: 'O. Oke', art: 'oke', see: ['museum', 'niece'], say: [
    'O. Oke made the first world on a kitchen table, and was asked to move it before tea.',
    'The second one was full size. Nobody’s seen Oke since. They did find the kitchen.',
    'Opinion’s divided on where Oke went. The Niece says “in”.',
  ] },
  board: { name: 'The noticeboard', art: 'notices', see: ['tuesday', 'queues'], say: [
    'The works noticeboard’s the oldest writing in the yard, and nearly all of it’s about a bicycle.',
    'Scholars have followed the bicycle through four hundred years of notices. It was last seen being swapped for a choir.',
  ] },
  airnotice: { name: 'Air, indoors', art: 'weather', see: ['air', 'tuesday'], say: [
    'The air in the yard’s kept in by asking.',
    'It’s worked every day since the beginning, except for one Tuesday, which we’ve still got somewhere.',
  ] },
  peg: { name: 'A hat on a peg', art: 'hat', see: ['plate', 'niece'], say: [
    'A hat left on a peg is the shortest way there is of saying “back soon”.',
    'It’s also the longest.',
  ] },

  // ---------------------------------------------------------------- who's who
  dunnock: { name: 'Foremen', art: 'person', see: ['launch', 'tea'], say: [
    'Foremen are grown from ordinary staff, in the dark, on tea.',
    'Dunnock’s seen off two hundred and six worlds, and only ever looked back at one.',
    'If you ask which, you’ll be told about a valve.',
  ] },
  twite: { name: 'Twite', art: 'person', see: ['mountains'], say: [
    'Twite runs Heights, and has the voice for it.',
    'Twite once called a meeting from the top of a range on Slip 31. People are still arriving.',
  ] },
  smew: { name: 'Smew', art: 'person', see: ['seas'], say: [
    'Smew’s been in Seas for forty years and has never learned to swim. It’d look like giving in.',
    'It’s known as the wet department. This isn’t about the water.',
  ] },
  knot: { name: 'Knot', art: 'person', see: ['ruff', 'air'], say: [
    'Knot does the highs: blue skies, first light, the smell of a road after rain.',
    'Knot’s never had a bad day. Attempts have been made.',
  ] },
  ruff: { name: 'Ruff', art: 'person', see: ['knot', 'cloud'], say: [
    'Ruff does the lows: drizzle, sleet, and that wind that’s always exactly in front of you.',
    'On the works suggestion form, under “How could we improve?”, Ruff wrote “No”.',
    'Ruff and Knot have shared a bench for twenty-six years. The weather’s been excellent.',
  ] },
  pipit: { name: 'Pipit', art: 'person', see: ['growing', 'moss'], say: [
    'Pipit talks to the plants. That’s quite usual. What bothers people is the pauses.',
    'The landing place on this one was done by hand, every blade. Pipit’ll tell you it was no trouble. It was four months.',
  ] },
  wheatear: { name: 'Wheatear', art: 'person', see: ['moving'], say: [
    'Wheatear’s made eleven thousand animals, and been bitten by about half. It’s put down to good workmanship.',
    'The finger’s still out there. By all accounts it’s doing well.',
  ] },
  whinchat: { name: 'Whinchat', art: 'person', see: ['moons', 'moon'], say: [
    'Whinchat works nights, including during the day.',
    'Nobody’s ever seen Whinchat arrive or leave. The moons are always turned, the lamps are always trimmed, and now and then there’s a second cup.',
  ] },
  stint: { name: 'Stint', art: 'person', see: ['gravity', 'falling'], say: [
    'Stint’s in charge of Gravity. Until it’s switched on, nobody’s in charge of Stint.',
    'There’s a worn patch on the ceiling, where Stint does the thinking.',
  ] },
  siskin: { name: 'The apprentice', art: 'person', see: ['buns', 'purpose'], say: [
    'The apprentice is allowed to do the buns, hold the ladder, and ask one question a day.',
    'Yesterday’s was “Who made this one?” It was about the one we’re in.',
    'Nobody spoke for a bit, and then there was a fire drill.',
  ] },
  dotterel: { name: 'Dotterel', art: 'person', see: ['accounts', 'client'], say: [
    'Dotterel’s costed everything, and can tell you what it came to.',
    'There was once a penny missing from the sky. Dotterel had it taken down to look behind it.',
  ] },
  niece: { name: 'The Niece', art: 'person', see: ['plate', 'launch'], say: [
    'The Niece took over the yard at nineteen, for the afternoon.',
    'Nobody’s ever been told her first name. Nobody’s ever asked twice.',
  ] },
  hands: { name: 'The hands', art: 'crowd', see: ['tea', 'purpose'], say: [
    'The people on the deck are called hands. There are four thousand of them, and one kettle.',
    'If you ask any of them what it’s all for, they’ll tell you it’s for Friday.',
  ] },

  // ---------------------------------------------------------------- the yard
  gallery: { name: 'The gallery', art: 'gallery', see: ['falling', 'line'], say: [
    'The gallery hangs a thousand kilometres above the work. That was thought to be a safe distance, and then somebody dropped a spanner.',
    'It’s still falling. There’s a small party every year.',
  ] },
  falling: { name: 'The drop', art: 'drop', see: ['gravity', 'gallery'], say: [
    'There’s a rail along the edge. It’s for leaning on, while you have the thought.',
    'Everybody has the thought. It’s “If I let go of a bun, how long would it take?”',
    'With gravity on, it’s a little over eight minutes. That’s long enough to feel bad about it.',
  ] },
  line: { name: 'The yellow line', art: 'line', see: ['inspectors', 'gallery'], say: [
    'The yellow line goes round the departments in order. It was painted in one go, by somebody who then found they’d nowhere to stand.',
    'They were very good about it. They’re in Accounts now.',
  ] },
  yard: { name: 'The yard', art: 'yard', see: ['here', 'holes', 'lift'], say: [
    'The yard was dug from the inside, which saved having to go and find a hole.',
    'It’s so big that the far end has its own accent.',
    'There’s a bulb gone in the roof. Somebody’s been sent up with a ladder. They set out in the spring.',
  ] },
  cranes: { name: 'Cranes', art: 'crane', see: ['mountains', 'yard'], say: [
    'The cranes can lift a continent. They can’t put one down gently. That’s a different department, and it’s gone home.',
  ] },
  next43: { name: 'Slip 43', art: 'frame43', see: ['tuesday', 'telescope'], say: [
    'Slip 43’s been in the yard for nine hundred years, and is expected to be finished by the weekend.',
    'It’s been held up by a disagreement about which way’s out.',
  ] },
  next41: { name: 'Slip 41', art: 'ringed', see: ['forms', 'accounts'], say: [
    'Slip 41’s finished. It’s waiting for its paperwork.',
    'The ring round it was never ordered. It’s the paperwork, arriving.',
  ] },
  next40: { name: 'Slip 40', art: 'lodgers', see: ['people', 'returns'], say: [
    'Slip 40’s finished, and it’s inhabited. It isn’t supposed to be. Somebody left it out overnight.',
    'They’ve been asked to leave. They’ve asked who’s asking.',
  ] },
  next44: { name: 'Slip 44', art: 'cube', see: ['size', 'returns'], say: [
    'Slip 44 was for a client who’d heard that the round ones roll.',
    'It’s very well made. People who live near an edge say the evenings are sudden.',
  ] },

  // ---------------------------------------------------------------- out on the ground
  ground: { name: 'Ground', art: 'layers', see: ['moss', 'middles'], say: [
    'Ground’s what’s left of everything that’s ever been put down.',
    'You’re the first person who’s ever stood on this bit. It’ll remember you, in its way. It’ll go slightly flatter there.',
  ] },
  tree: { name: 'Trees', art: 'tree', see: ['growing', 'moss'], say: [
    'A tree’s made of air, mostly. It takes it in through the leaves, keeps the part it likes, and stands there looking like wood.',
    'It breathes in what you breathe out, and it breathes out what you breathe in, and it’s never once mentioned it.',
  ] },
  moss: { name: 'Moss', art: 'moss', see: ['tree', 'soup'], say: [
    'Moss was here first.',
    'It doesn’t go on about it. That’s the main thing to know about moss.',
  ] },
  waves: { name: 'Waves', art: 'wave', see: ['seas', 'horizon'], say: [
    'Every wave’s come a very long way to get here.',
    'And then this is all it does.',
    'You’ll notice nobody ever asks for their money back.',
  ] },
  sky: { name: 'Blue', art: 'sky', see: ['air', 'stars', 'birds'], say: [
    'Blue was left over.',
    'There was a great deal of it, so they put it on top, where it’d be out of the way.',
  ] },
  sun: { name: 'The sun', art: 'sun', see: ['ends', 'morning'], say: [
    'It’s a hundred and fifty million kilometres off, because that’s where it’s stopped being a fire and started being a nice day.',
    'It loses four million tonnes a second doing this. Nobody’s asked it to stop.',
    'You’re advised not to look straight at it. This is just manners.',
  ] },
  morning: { name: 'Mornings', art: 'dawn', see: ['sun', 'tea'], say: [
    'It’s always morning somewhere. It goes round and round the outside, at about sixteen hundred kilometres an hour, and it’s never once been early.',
    'This is why they’re made round. The flat ones had the one morning, all at once, and then the noise was dreadful.',
  ] },
  stars: { name: 'Stars', art: 'stars', see: ['moons', 'here'], say: [
    'The stars are other people’s lamps, left on.',
    'Some of them went out ages ago, and it’s only the light that’s still getting here.',
    'The bill’s coming at the same speed.',
  ] },
  moon: { name: 'Moons', art: 'moon', see: ['moons', 'waves'], say: [
    'A moon’s a small world that didn’t get the part, and turned out to be better at the other thing.',
    'It pulls the sea about, it gives dogs something to aim at, and it shows people you can go round in circles your whole life and still be looked up to.',
  ] },
  horizon: { name: 'The horizon', art: 'horizon', see: ['maps', 'lost'], say: [
    'The horizon’s about five kilometres off, and it keeps up.',
    'It was put in so that people would have something to go towards. It moves so that they won’t be let down when they get there.',
  ] },
  snow: { name: 'Snow', art: 'snow', see: ['air', 'mountains'], say: [
    'Snow’s rain that’s been given time to finish.',
    'No two flakes are the same. There’s no rule about it. Nobody kept the drawings.',
  ] },
  cloud: { name: 'Clouds', art: 'cloud', see: ['client', 'air'], say: [
    'A decent cloud weighs as much as a hundred elephants, and stays up for the same reason the elephants don’t: nobody’s had a word with it.',
    'A small one weighs about the same as a good dinner.',
    'They’re not supposed to follow people. This one hasn’t got to that page.',
    (g) => (done(g, 'launch') || g.out?.on ? 'Under “Owner”, this edition says: “It’s the other way round.”' : 'Under “Owner”, there’s only a damp patch.'),
  ] },
  beast: { name: (g) => (g.shift.world.name ? `Animals of ${g.shift.world.name}` : 'The one you made'), art: 'animal', see: ['moving', 'people', 'birds'], say: [
    (g) => {
      const a = animal(g);
      return `This one’s new. It’s about the size of ${['a hare', 'a sheep', 'a horse', 'an elephant'][a.size ?? 1]}, in ${COAT[a.coat ?? 0]}, with ${MARK[a.mark ?? 0]}. The Companion’s putting it down as “you’ll see”.`;
    },
    (g) => LEGS[animal(g).legs ?? 1],
    (g) => NECK[animal(g).neck ?? 1],
    (g) => HEAD[animal(g).head ?? 1],
    'It doesn’t know there’s ever been anything else. Nor did you, for a while.',
  ] },
  birds: { name: 'Birds', art: 'birds', see: ['beast', 'sky'], say: [
    'Nobody makes the birds. You leave a sky out overnight, and in the morning it’s got some.',
    'They always go about in a crowd, because they’ve all been told that one of the others knows the way.',
  ] },
  snag: { name: 'Snags', art: 'snag', see: ['holes', 'inspectors', 'oddity'], say: [
    'A snag’s something that somebody put down for a minute.',
    'Worlds are full of them. If you’ve ever found one shoe by the side of a road, it was put there at the works, and it was missed.',
  ] },
  crown: { name: 'The one thing by hand', art: 'hill', see: ['cloud', 'purpose'], say: [
    'The Companion knows what this is, and it isn’t going to say.',
  ] },
  oddity: { name: (g) => odd(g)[0], art: 'oddity', see: ['odds', 'yourworld', 'snag'], say: [
    'Every world’s got one thing on it that has no business being there. It’s how you can tell that somebody was enjoying themselves.',
    (g) => told(g, 1),
    (g) => told(g, 2),
  ] },
  yourworld: { name: (g) => g.shift.world.name || 'This one', art: 'world', see: ['people', 'here', 'soup', 'oddity'], say: [
    (g) => `${g.shift.world.name || 'This world'} is a world. It’s got its own sun, its own moon if you hung one, and nobody on it but you.`,
    'The Companion hasn’t got an entry for it. You’re writing it.',
    'So far it’s mostly footprints.',
  ] },

  // ---------------------------------------------------------------- and another thing
  soup: { name: 'Soup', art: 'soup', more: 1, see: ['growing', 'people'], say: [
    'Soup. Take one sea, warm, not too deep, and stand it in the light for about a billion years.',
    'Stir now and then. Lightning’s traditional.',
    'When it tries to get out of the pan, it’s done.',
    'Serves everybody, eventually.',
  ] },
  ends: { name: 'How they end', art: 'ends', more: 1, see: ['sun', 'forms'], say: [
    'A world’s guaranteed for ten billion years, or until the sun goes out, whichever’s the sooner.',
    'After that you’ve to bring it back, with the box.',
    'Nobody’s ever kept the box.',
  ] },
  maps: { name: 'Maps', art: 'map', more: 1, see: ['horizon', 'shaping'], say: [
    'A map’s a drawing of a place with the difficult parts left out.',
    'There was a complete one, once. It was the same size as the place, and showed everything.',
    'It’s the place now. It was easier than folding it.',
  ] },
  people: { name: 'People', art: 'house', more: 1, see: ['buns', 'queues', 'purpose'], say: [
    'People aren’t on the price list. They turn up.',
    'There’s no way of keeping them out. It’s been tried. It was done with ice.',
    'After a while you find you’ve left a light on for them.',
  ] },
  reviews: { name: 'Large rocks', art: 'rock', more: 1, see: ['returns', 'incident'], say: [
    'Every so often a very large rock comes out of nowhere, and everything’s got to be started again.',
    'In the trade this is called a review.',
  ] },
  queues: { name: 'Queues', art: 'queue', more: 1, see: ['buns', 'tea', 'odds'], say: [
    'Stand any two people one behind the other, and a third’ll join them.',
    'The longest queue there’s ever been was on Slip 22. It went the whole way round, and nobody noticed until the front of it tapped the back of it on the shoulder.',
  ] },
  inspectors: { name: 'Inspectors', art: 'inspector', more: 1, see: ['line', 'forms'], say: [
    'The last inspector passed a world with no back on it, and was promoted.',
    'The one before that wanted to know where the yellow line went, and followed it. There’ve been two postcards.',
    'You’re the relief. It’s not clear whose.',
  ] },
  towels: { name: 'Towels', art: 'towel', more: 1, see: ['lost', 'fortytwo'], say: [
    'There’s nothing in this edition about towels. It was felt that they’d been done, and done properly, by somebody else.',
  ] },
  tuesday: { name: 'Tuesday', art: 'week', more: 1, see: ['clock', 'board'], say: [
    'Tuesday was the last of the days to be put in. It’s there to stop Monday rubbing against Wednesday.',
    'There’s always one spare. It’s on the noticeboard.',
  ] },
  tea: { name: 'Tea', art: 'tea', more: 1, see: ['buns', 'queues'], say: [
    'Tea’s a leaf that’s been shown some hot water. It isn’t clear why this helps.',
    'The kettle on Level Two’s been boiling since the yard was opened. It turned out to be one of the smaller stars, and it seemed rude to say.',
  ] },
  holes: { name: 'Holes', art: 'hole', more: 1, see: ['yard', 'lost', 'moor'], say: [
    'A hole’s the only thing you can put in a bucket to make it lighter.',
    'The yard gets through a great many. They come on a lorry, and if it hits a bump, they’ve to go back for the road.',
  ] },
  moor: { name: 'The moor', art: 'moor', more: 1, see: ['lift', 'here'], say: [
    'The moor’s what the yard’s kept under. It’s four hundred miles of wet, with a slightly drier bit for visitors.',
    'It was looked over for mines, for farms and for holidays, and turned down for all three. That’s how the yard knew it had found the place.',
    'Officially there’s nothing there. Somebody goes out on the first of the month to make sure, and signs for it.',
    'There’s one bus a day to it, and none back. The company’s got a lot of buses up there by now, and is trying to remember why.',
  ] },
  lift: { name: 'The lift', art: 'lift', more: 1, see: ['moor', 'falling'], say: [
    'The lift gets you from the moor to the yard in a minute and a half. The stairs take nineteen years, and there’s nowhere to put your bag.',
    'On the way it goes past coal, a station, something very old and the undersides of some mountains. It doesn’t stop. It’d only encourage them.',
    'There are nine buttons in it, and one of them’s connected. The rest are for people who like to be asked.',
    'The voice belongs to somebody who came to read the meter. They said one or two things on the way down, and it was felt they couldn’t be improved.',
  ] },
  purpose: { name: 'What it’s all for', art: 'purpose', more: 1, see: ['buns', 'fortytwo'], say: [
    'This entry was taken out for being too long, and then put back for being too short.',
    'The eighteenth edition says: “See Buns.”',
    'The seventeenth just had a drawing of somebody waving.',
  ] },
  forms: { name: 'Forms', art: 'form', more: 1, see: ['incident', 'accounts'], say: [
    'Nothing leaves the yard without a form. The form’s the heavy part.',
    'There’s a form for a new form. It’s out of print.',
  ] },
  spoons: { name: 'Spoons', art: 'spoon', more: 1, see: ['soup', 'tea'], say: [
    'The first thing people make, on every world, is a spoon.',
    'The second thing’s a smaller spoon. After that it’s only a matter of time before there’s a drawer that won’t shut.',
  ] },

  // ---------------------------------------------------------------- later on
  aftercare: { name: 'Aftercare', art: 'lever', more: 1, see: ['purpose', 'forms', 'returns'], say: [
    'Nobody used to go back. A world was sent off with a wave and a receipt, and that was the last anybody thought about it.',
    'Then somebody went back for an umbrella. It’d been nine thousand years. There were candles round it.',
    'So now there’s a lever, and it’s in the price. It’s stiff, because it’s got a lot to do.',
  ] },
  folk: { name: 'The locals', art: 'locals', see: ['aftercare', 'people', 'stones'], say: [
    'These are the animals you put down here, give or take a few hundred generations and a hat.',
    'They’ve wondered how they got here. They’ve narrowed it down to you, or an extremely large bean.',
    'They’re always pleased to be asked. It hardly matters what.',
  ] },
  stones: { name: 'Standing stones', art: 'stones', see: ['folk', 'morning', 'roofs'], say: [
    'Every world gets a ring of stones in the end. It’s what there is to do in the evenings, before there are lamps.',
    'The sun comes up through the gap. You could also tell it was morning by its being light.',
    'One of them’s always out of line. Whole careers have gone into finding out why. It was late, and they were tired.',
  ] },
  roofs: { name: 'Roofs', art: 'roofs', see: ['folk', 'soup', 'museum_you'], say: [
    'The roof’s the second thing anybody invents. The first is saying that it looks like rain.',
    'Two roofs is a village. Three, and somebody’s moving away because it isn’t what it was.',
    'The doors fit whoever lives there. If you’ve hit your head on one, it wasn’t meant for you.',
  ] },
  museum_you: { name: 'The Museum of You', art: 'museum', see: ['folk', 'inspectors', 'town'], say: [
    'It’s open every day but this one.',
    'There are eleven rooms. Ten of them are about your hat, and there’s some doubt about the hat.',
    'The last room’s got nothing in it but a chair. It’s in case you come back. Somebody dusts it.',
  ] },
  town: { name: 'The rest of town', art: 'town', see: ['folk', 'queues', 'museum_you'], say: [
    'A building gets taller whenever one person’s got a view and somebody else would like it.',
    'Every lit window’s somebody who said that they’d have an early night.',
  ] },
  slipone: { name: 'Slip One', art: 'slipone', see: ['folk', 'yard', 'purpose'], say: [
    'This one’s theirs. It’s five hundred kilometres long, and it was put up by people whose grandparents thought the moon was a plate.',
    'That’s a world in the middle of it. It isn’t finished. Nobody’s told them that it never is.',
    'They’ll want somebody to come and look it over before it goes. Try to say something nice about the hills.',
  ] },
};

/** The ones that don't mean anything until it's late enough: the age each belongs to. */
export const LATER = { folk: 1, stones: 1, roofs: 2, museum_you: 3, town: 3, slipone: 4 };

/** The ones that aren't about anything you can point at. */
export const ASIDES = Object.keys(ENTRIES).filter((k) => ENTRIES[k].more);

/** What it offers when a job's been stamped. */
export const AFTER = { clock: 'here', middles: 'paperweight', heights: 'reviews', seas: 'soup', shaping: 'maps', air: 'cloud', growing: 'moss', moving: 'beast', moons: 'moon', gravity: 'falling', snags: 'snag', byhand: 'client' };

/** An entry's words, as they stand just now. */
export function words(id, game) {
  const e = ENTRIES[id], say = (x) => (typeof x === 'function' ? x(game) : x);
  return { name: say(e.name), lines: e.say.map(say) };
}
