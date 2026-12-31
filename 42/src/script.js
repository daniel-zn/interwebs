// Everything anybody says, and everything written on a wall.

export const STAFF = {
  dunnock: { name: 'Dunnock', job: 'Foreman, Slip 42', pitch: 105 },
  twite: { name: 'Twite', job: 'Heights', pitch: 250 },
  smew: { name: 'Smew', job: 'Seas', pitch: 82 },
  knot: { name: 'Knot', job: 'Highs', pitch: 190 },
  ruff: { name: 'Ruff', job: 'Lows', pitch: 92 },
  pipit: { name: 'Pipit', job: 'Growing Things', pitch: 165 },
  whinchat: { name: 'Whinchat', job: 'Night & Moons', pitch: 140, whisper: true },
  stint: { name: 'Stint', job: 'Gravity', pitch: 120 },
  dotterel: { name: 'Dotterel', job: 'Accounts', pitch: 150 },
  wheatear: { name: 'Wheatear', job: 'Moving Things', pitch: 98 },
  siskin: { name: 'Siskin', job: 'Apprentice', pitch: 285 },
  niece: { name: 'The Niece', job: 'Proprietor', pitch: 175 },
  tannoy: { name: 'Tannoy', job: '', pitch: 200, tannoy: true },
  lift: { name: 'Lift', job: '', pitch: 215, tannoy: true, ding: true },
  odds: { name: 'Odds', job: 'Machine', pitch: 0, bell: true },
  companion: { name: 'The Companion', job: 'Book', pitch: 132 },
  folk: { name: 'Somebody', job: '', pitch: 0, cry: true },
};

// [speaker, line]
export const TALK = {
  hello: [
    ['dunnock', 'You’ll be the relief inspector. Dunnock. Slip 42’s mine.'],
    ['dunnock', 'The last inspector passed a world with no back on it. Lovely front. So look behind things.'],
    ['dunnock', 'It goes out tonight. Twelve jobs left on the card. Each one wants doing, and then it wants your stamp.'],
    ['dunnock', 'You’ll need one of these. The Inspector’s Companion. It knows everything, and some of it’s right.'],
    ['dunnock', 'The lever on the pulpit lights the middle. Go on. It’s only the middle.'],
  ],
  dunnock: [
    [['dunnock', 'It’s full size, yes. We tried making them small and letting them out, like trousers. You could see the seams.']],
    [['dunnock', 'That other one’s Slip 43. They’ve been on that since before there was a Tuesday.']],
    [['dunnock', 'You can’t prove a world indoors. Somebody tried, on Slip 9. That’s why the numbers start at ten.']],
    [['dunnock', 'A warm middle sells a place. People move in and say it has a nice feel. That’s the iron.']],
    [['dunnock', 'Follow the yellow line. It’s the only thing in this building that goes where it says.']],
  ],
  middles_done: [
    ['dunnock', 'There she goes. That’ll stay in for five billion years if nobody opens the oven.'],
    ['dunnock', 'Heights next. Follow the yellow line. Mind Twite, you can trip over Twite.'],
  ],
  twite_hello: [
    ['twite', 'MOUNTAINS! You’ll be wanting mountains. Everybody does, till they have to walk up one.'],
    ['twite', 'Three patterns on the bench. Pick one and I’ll load the press.'],
  ],
  twite_picked: [['twite', 'Oh, NICE. Now get on that crank and wind her up. Stop when it looks like a view.']],
  heights_done: [
    ['twite', 'LOOK at that. A mountain is only ground with confidence.'],
    ['twite', 'Take it to Smew. Tell Smew I left room at the bottom for the wet.'],
  ],
  twite: [
    [['twite', 'You pay extra for the pointed ones. What you’re paying for is the bit that isn’t there.']],
    [['twite', 'I’ve climbed all of mine. They’re much easier before we stand them up.']],
    [['twite', 'Valleys? I don’t DO valleys. Valleys are what’s left over. Nobody thanks you for valleys.']],
  ],
  smew_hello: [
    ['smew', 'Careful. It’s all wet in here. It’s that sort of department.'],
    ['smew', 'Three dyes. The client never asks about the colour and always writes in about it. Pick one.'],
  ],
  smew_picked: [['smew', 'Good. Now the big wheel. Fill it until it looks like somewhere you’d buy a chair and look at.']],
  seas_done: [
    ['smew', 'That’s the plug in. It’ll slosh a bit until it gets the hang of being level.'],
    ['smew', 'Now it’s wet you can see where the edges are. Whether you like them is next door’s business.'],
    ['dunnock', 'That’s you, Inspector. I’ll meet you there.'],
  ],
  shaping_hello: [
    ['dunnock', 'So far it’s off the peg. This is where it gets to be yours.'],
    ['dunnock', 'The long arm. Point it at the ground and hold on. It pulls mountains up, and it pushes seas down.'],
    ['dunnock', 'It’ll smooth, if you’ve been heavy-handed. And there’s a rock, if you’re in that sort of mood.'],
    ['dunnock', 'There’s nobody to say what’s right. The chap who ran this counter went for lunch in the last ice age.'],
  ],
  shaping_done: [
    ['dunnock', 'Well. There’s nowhere else like it. There’s a very good reason for that, and it’s you.'],
    ['dunnock', 'If you change your mind, the arm’s here all night. Weather next. You’ll hear them before you see them.'],
  ],
  wheatear_hello: [
    ['wheatear', 'Shut the door. There isn’t a door. Stand where the door would be, then.'],
    ['wheatear', 'Everything on that world stays where it’s put. That’s my idea of a photograph.'],
    ['wheatear', 'Come and make something on the turntable. Turn a wheel, see what it does. It won’t mind. It isn’t anybody yet.'],
  ],
  wheatear_picked: [['wheatear', 'Now that’s an animal. There’s a crate on the pulpit. Send one down, and it’ll see to the rest.']],
  moving_done: [
    ['wheatear', 'Down it goes. Never look back, they don’t. It’s us that stand here waving.'],
    ['wheatear', 'You’ll meet them when you’re down there. Stand still and let them do the walking.'],
  ],
  wheatear: [
    [['wheatear', 'Four legs is traditional. The fourth one’s mostly for confidence.']],
    [['wheatear', 'I don’t do teeth on commission. I did, once. That’s what the finger’s about.']],
    [['wheatear', 'People ask what noise it makes. It’ll tell you what noise it makes. Generally about four in the morning.']],
  ],
  smew: [
    [['smew', 'There’s only ever the one sea. It goes round the back and comes in again as a different one.']],
    [['smew', 'We salt it last. Salt it first and it tastes of buckets.']],
    [['smew', 'Nobody’s ever sent back a sea. They’ve sent back the edges.']],
  ],
  air_hello: [
    ['knot', 'Good morning! Isn’t it?'],
    ['ruff', 'It won’t last.'],
    ['knot', 'Ruff does the lows and I do the highs, and between us it comes out as weather.'],
    ['ruff', 'Pump the air in first. Then lean on the beam until we stop arguing.'],
    ['knot', 'We won’t stop arguing.'],
  ],
  air_pumped: [['ruff', 'That’s breathable. That’s the most you can say for it. Now the beam.']],
  air_done: [
    ['knot', 'Oh, that’s lovely. Set fair.'],
    ['ruff', 'Set fair. With my knees.'],
    ['ruff', 'Inspector. There’s a small one got out. It’s been under the bench since Tuesday. It isn’t on the order.'],
    ['knot', 'It’s taken to you!'],
    ['ruff', 'It takes to everyone. It’s a cloud. It’s got no judgement.'],
  ],
  knot: [
    [['knot', 'If you stand still it’ll rain on you. It’s only being friendly.'], ['ruff', 'It’s only being rain.']],
    [['ruff', 'We don’t give them names. Give one a name and it wants to be a climate.']],
    [['ruff', 'That small one’s been at the plans. I found it on Heights, reading. It’d got them soaked.'], ['knot', 'It’s taking an interest!']],
    [['knot', 'I did a whole fortnight of sunshine once.'], ['ruff', 'They evacuated.']],
  ],
  pipit_hello: [
    ['pipit', 'You’re not allergic to anything, are you? Never mind. Too late.'],
    ['pipit', 'You don’t plant a forest. You annoy the ground until it retaliates.'],
    ['pipit', 'There’s shells on the bench and a seed gun on the pulpit. Aim for land. The sea just eats them.'],
  ],
  pipit_picked: [['pipit', 'Six shots. Come back and swap shells if you like. They’ll sort it out among themselves in a hundred million years.']],
  growing_done: [
    ['pipit', 'That’s taken. Give it a minute. Well. Give it an era.'],
    ['pipit', 'I did the landing place myself, before you came. So you’d have something to stand on.'],
  ],
  pipit: [
    [['pipit', 'Grass was an accident. We were trying for a carpet.']],
    [['pipit', 'Some of that will get legs, eventually. We don’t bring it up with the client.']],
    [['pipit', 'I talk to all of them. This one asked for a lawyer. It’s only a hedge.']],
  ],
  whinchat_hello: [
    ['whinchat', 'Shh. The night’s still wet.'],
    ['whinchat', 'Moons want a cellar. Cool, dark, and turned once a week. Give one a tap. If it rings, it’s ripe.'],
    ['whinchat', 'If it answers, put it back.'],
  ],
  moons_done: [
    ['whinchat', 'There. Up it goes. Doesn’t do a thing all day, a moon.'],
    ['whinchat', 'Then one night somebody looks up, and that’s it. You’ve got poets.'],
  ],
  whinchat: [
    [['whinchat', 'Tides were a complaint, originally. We list them as a feature.']],
    [['whinchat', 'The dark’s the hard part. Any fool can put a light in. You try getting an even coat of nothing.']],
    [['whinchat', 'Don’t whistle at them. They remember the tune.']],
  ],
  stint_hello: [
    ['stint', 'Up here. Mind your head. Mind mine.'],
    ['stint', 'Gravity goes in late. Once it’s in, everything’s heavy and nobody wants to help.'],
    ['stint', 'It’s the red switch. Just let me drift over something soft.'],
    ['stint', 'No. There’s nothing soft. Go on.'],
  ],
  gravity_done: [
    ['stint', 'Ow. That’s it in. That’s good gravity, that.'],
    ['stint', 'You may notice a slight attraction. It isn’t personal.'],
    ['dunnock', 'Inspector! Dunnock, at the dock. Somebody has to walk on it before anybody lives on it.'],
  ],
  stint: [
    [['stint', 'They call it the weak one. They’ve never had a cabinet come down on them.']],
    [['stint', 'It never switches off, that’s the trouble. You’d think at weekends.']],
    [['stint', 'I miss the ceiling. You could think up there.']],
  ],
  dock_hello: [
    ['dunnock', 'It’s a thousand kilometres to the ground. Don’t fret.'],
    ['dunnock', 'The car’s geared to the view. The further off everything is, the faster it goes.'],
    ['dunnock', 'Look down if you want to. The floor’s glass. Everyone looks, and then they wish they’d been sensible.'],
  ],
  ride_down: [['dunnock', 'That’s the weather coming up. Keep your mouth shut or you’ll swallow some.']],
  landed: [
    ['dunnock', 'You’re the first one ever to stand there. Try not to make a thing of it. Everybody makes a thing of it.'],
    ['dunnock', 'Three snags round about. Things people put down and forgot. There’s always something.'],
    ['dunnock', 'And one job by hand. The card never says what. You’re meant to know it when you get there.'],
  ],
  snags_done: [['dunnock', 'That’s the three. Now the other one. Take your time. It’s got plenty.']],
  byhand_done: [
    ['dunnock', 'Oh. So that was it.'],
    ['dunnock', 'Come up when you’re ready. Or have a look round first. There’s a whole world down there and nobody’s using it.'],
    ['dunnock', 'The Niece is here, mind.'],
  ],
  niece_hello: [
    ['niece', 'So you’re the relief. I’m the Niece. Oke’s my uncle.'],
    ['niece', 'Nobody’s seen him since the second one. We keep his hat on the peg, in case.'],
    ['niece', 'It wants a name. The client won’t thank you for it. Name it anyway.'],
  ],
  niece_named: [
    ['niece', '{name}. Well. I’ve launched worse.'],
    ['niece', 'People ask me what they’re for. All this, and they want to know what it’s for.'],
    ['niece', 'I tell them what he told me. It’s for whoever turns up.'],
    ['niece', 'The chocks are yours, Inspector. Whenever you’re ready.'],
  ],
  away: [['tannoy', 'Slip 42 is away. Slip 42 is away. Hats, please.']],
  watching: [
    ['twite', 'Those are MY mountains!'],
    ['smew', 'It’s hardly spilling at all.'],
    ['ruff', 'Bit of cloud on the left. That’s not one of ours.'],
    ['knot', 'It’s waving.'],
    ['ruff', 'Clouds don’t wave.'],
    ['ruff', '…Wave back, then. Don’t be rude.'],
  ],
  after: [
    ['niece', 'There. That’s somebody’s whole sky now, and they’ll never know it was you.'],
    ['dotterel', 'Inspector. I’ve found out who the client is. That ring on the order. It isn’t off a glass.'],
    ['dotterel', 'It’s a damp patch. It’s the same damp patch that’s under Ruff’s bench.'],
    ['ruff', '…I’ve been telling the client to get down off the shelves.'],
    ['knot', 'It only wanted somewhere to live, Ruff. It came to see it wasn’t any trouble.'],
    ['niece', '“Surprise us.” Well. I think we did. Same time tomorrow?'],
  ],
  out_morning: [
    ['dunnock', 'Hello? Is this tube working? Hello. That’s the car’s speaking tube. Don’t shout, it’s only light years.'],
    ['dunnock', 'That’s a morning, that is. First one it’s ever had. They come free with the sun.'],
  ],
  out_later: [
    ['dunnock', 'There’s a lever by you, on the hill. That’s Aftercare. You’re meant to go back, later on, and see how they’re managing.'],
    ['dunnock', 'It only does later. We did fit one that did earlier. We’d never have fitted it, if we’d known.'],
  ],
  out_car: [
    ['dunnock', 'The car’s yours. Its little arm still works, if there’s anything you want to move. Nobody’ll notice. There’s nobody.'],
  ],
  out_night: [
    ['dunnock', 'Dark, is it? Look up near the top of the sky. One of those isn’t a star. It’s a bit oblong.'],
    ['dunnock', 'That’s us. We’ve left the doors open.'],
  ],
  out_space: [
    ['dunnock', 'From there you can’t see a single join. I’d like it known that I looked.'],
  ],
  out_lights: [
    ['ruff', 'It’s on fire. The top’s on fire. I said it would be.'],
    ['knot', 'It’s only the lights, Ruff. It does that. Isn’t it lovely?'],
    ['ruff', '…It’s all right.'],
  ],
  dotterel: [
    [['dotterel', 'Client asked for a bit of everything. I’ve costed a bit of everything. It comes to everything.']],
    [['dotterel', 'It’s all paid for. In advance, in coins. The coins came wet. I’ve had them on the radiator since March.']],
    [['dotterel', 'I’ll need you to sign for the sky. Not all of it. Just where it says sky.']],
    [['dotterel', 'Weekends are extra. We put them in regardless. Nobody’s noticed they’re all at the same end.']],
  ],
  siskin: [
    [['siskin', 'Bun? They’re like the worlds. Round, and hot in the middle, and not quite done.']],
    [['siskin', 'I asked if I could do a hill. They said to start with a bump.']],
    [['siskin', 'I did a bump on this one. Don’t tell anybody which.']],
  ],
};

/** What the machine in ODDS can do, in no order at all: what comes up on the flaps, what it says, who else says something, and the ticket. */
export const CHANCES = {
  duck: { odds: '1 IN 8,204,336,119', name: 'DUCK, LARGE', out: true, says: 'One duck. Nine hundred kilometres, bill to tail. It isn’t one of ours.', stint: 'Somebody, somewhere, has run an enormous bath.', ticket: '“ADMIT ONE DUCK.” It doesn’t say to what. On the back, in pencil: “It got in.”' },
  orange: { odds: '1 IN 5,512,040,877', name: 'ORANGE', out: true, says: 'On your left, Slip 41 is an orange. It was going to be somebody’s home. It’s mostly juice.', stint: 'They’ve left the sticker on.', ticket: '“ORANGE, 1.” Slip 41 have asked for it in writing. They’ve been told it’s peel.' },
  wool: { odds: '1 IN 6,090,871,203', name: 'BALL OF WOOL', out: true, says: 'On your left, Slip 41 is a ball of wool. The continents have been put to one side.', stint: 'If you see a loose end, leave it.', ticket: '“WOOL, 1 BALL.” Enough for one hemisphere, or two if it’s stocking stitch.' },
  snooker: { odds: '1 IN 3,147,000,004', name: 'SNOOKER', out: true, says: 'On your left, Slip 41 is worth one point.', stint: 'I’d have gone for the blue.', ticket: '“RED, 1.” Slip 41 say it went in off the moon, and they’re claiming it.' },
  ducks: { odds: '1 IN 7,733,619,250', name: 'RAIN, RUBBER', out: true, says: 'Rain at first, rubber, heavy in places. Dying out later.', stint: 'It’s the same duck. It’s just the one duck, a lot.', ticket: '“DUCKS, SMALL, ASSORTED.” They were all the same. Where it says HOW MANY, it’s lost its place.' },
  cups: { odds: '1 IN 9,960,012,481', name: 'TEA', out: true, says: 'It’s raining tea. It has all landed the right way up, and nobody’s spilt any.', stint: 'No sugar. There’s always something.', ticket: '“TEA, IN CUPS. SPILT: NONE.” NONE has been underlined twice, by a machine with no pen.' },
  piano: { odds: '1 IN 4,018,552,636', name: 'GRAND PIANO', out: true, says: 'One grand piano, going down.', stint: 'It’ll have come from upstairs. We haven’t got an upstairs.', after: 'That was C major. It got there, then.', ticket: '“PIANO, 1. STOOL, 1. HAT, 1.” Where it says PIANIST there’s a question mark, and then a telephone number.' },
  umbrellas: { odds: '1 IN 8,888,120,973', name: 'UMBRELLAS', out: true, says: 'Every umbrella anybody ever left on a train, in the same place at the same time.', stint: 'Mine’s the black one.', ticket: '“UMBRELLAS, LOST: ALL.” Valid for one umbrella, to be collected in person, a moment ago.' },
  film: { odds: '1 IN 1,911,000,000', name: 'THE PAST', out: true, cards: [['SLIP 42', 'or, Nobody’s Day Out'], ['', 'Meanwhile, earlier.'], ['', '“Why is nobody saying anything?”'], ['', '“I am. You have to wait for the card.”'], ['THE END', 'It wasn’t.']], ticket: '“THE PAST, 1 REEL.” The ticket’s in black and white. You hold it up to the lamp. So’s your thumb, for a second.' },
  snow: { odds: '1 IN 2,512,250,113', name: 'SNOW, INDOOR', out: true, says: 'Snow, indoors. Nobody let it in.', stint: 'I haven’t the heart to tell it there’s a roof.', ticket: '“SNOW, INDOOR.” It’s gone soft at the corners.' },
  chord: { odds: '1 IN 9,400,700,218', name: 'HARMONY', out: true, says: '', ticket: '“CHORD, 1, D MAJOR.” Under COMPLAINTS: “None. That’s how we knew something was up.”' },
  moons: { odds: '1 IN 6,626,070,150', name: 'MOONS', out: true, says: 'Every lamp on the gallery is a small moon. They’re full. They’re all full. It’s a coincidence.', stint: 'Who’s got the bulbs, then?', ticket: '“LAMPS, BORROWED. MOONS, RETURNED.” All present. One’s been marked down as sulking.' },
  buses: { odds: '1 IN 3,333,333,333', name: 'THREE BUSES', out: true, says: 'Nothing for four hundred years, and then three at once.', stint: 'That was my bus.', ticket: '“VALID ON ANY ONE BUS.” You’d have had your pick.' },
};
/** What it fits to a world, by number, as the certificate has it. New ones go on the end: the number's in people's links. */
export const ODDITIES = ['None fitted', 'Boulders, hung', 'Rain, going home', 'A lighthouse. No sea', 'Two doors, one doorway', 'A bus stop', 'A piano, in tune', 'A deckchair, large'];
export const ODD_NOTES = {
  fitted: 'It’s fitted one to Slip 42 as well. You’ll know it when you see it.',
  busy: ['A brass plate on the lever', '“ONE AT A TIME.” Underneath: “That’s the whole trouble with it.”'],
  timetable: ['A timetable', '“SERVICE 42. First bus: see last bus. Last bus: see first bus. On Sundays the bus stop doesn’t stop here.”'],
  lighthouse: ['A card in the lighthouse window', '“To whom it may concern. I have kept it lit. There has been nothing to hit. I consider this a success.”'],
  piano: ['Inside the lid', '“DO NOT MOVE. It took this long to get it to stay in tune.” There’s no road up here, and there are no tyre marks.'],
  deckchair: ['A label, sewn in', '“ONE SIZE. If this is not your size, please wait.”'],
  door: ['A door', 'It’s the sort you’d have on a back kitchen. There isn’t a back kitchen. It’s on the latch.'],
  stones: ['A ring of boulders', 'Nothing’s holding them up. You check. Then you check who’s asking.'],
  rain: ['Rain, going up', 'It’s falling out of the water and into the sky. It’ll have remembered something.'],
};

/** What the lift says, and how many seconds after the button. It was recorded some time ago, by somebody who's since taken the stairs. */
export const LIFT = [
  [2.6, 'Going down. Please stand clear of the sky.'],
  [7.2, 'First lower. Topsoil, damp, and other people’s roots.'],
  [12.8, 'Ninth lower. Coal, candles, and somewhere quiet to put them out.'],
  [19.4, 'Lower Nothing. Change here for all trains. There are no trains.'],
  [27.4, 'Limestone. Limestone. More limestone. Limestone.'],
  [33.4, 'Extinct animals, large sizes. Please don’t lean on the past.'],
  [42.2, 'Mountains, undersides. Customers are asked not to pull.'],
  [51.2, 'Continents, spare. Trade only.'],
  [57.6, 'Next floor, the ceiling.'],
];
export const LIFT_LAST = 'Slip Forty-two. Worlds, weather, and lost property.';

/** What you're told if you try a machine before its turn. */
export const EARLY = 'It’s chalked: NOT YET. There’s an order to these things.';
export const LATE = 'Stamped and done. Best leave it.';

export const TANNOY = [
  'Good morning. This is the day shift. For anybody on the night shift, this is also the day shift. We’re sorry about that.',
  'Would whoever borrowed the north pole from Slip 39 please put it back. We won’t ask any questions. We don’t know what we’d ask.',
  'The small sun in Loading is not a heater. Please take your socks off it.',
  'Would the owner of a grey continent on Level Four please move it. It is moving, but only four centimetres a year.',
  'Staff are reminded that “ages” is not an accepted entry on a timesheet.',
  'Lunch has been brought forward to yesterday. If you missed it, you should have said.',
  'A horizon has been handed in. If you’ve lost one, come to Lost Property, and keep coming.',
  'The fire drill at three has been moved. There will be a fire at four.',
  'The world on Slip 40 is inhabited again. Would somebody please have a word.',
  'Would the client for Slip 42 please come to reception. Would reception please be mopped.',
  'This is a test. If you can hear this, you’ve passed.',
  'Whoever is counting the stars, please stop. We’ve been sent some more.',
  'Staff with a spare moment are asked to hand it in. Slip 38 is four minutes short.',
  'There’s a draught on somebody’s equator. Would the last person out of Level Nine please go back.',
  'The missing spoon has been found. Slip 31 may now be opened up and put back together.',
  'A small amount of forever has been spilled outside Goods In. Please go round it. Take sandwiches.',
];

/** Things to stop and look at: what you see when you do. */
export const NOTES = {
  timetable: ['Route 9', 'Buses to Nothing: one, at 1652. That was yours. Buses from Nothing are marked with a little cross, and at the bottom it says what the cross means. It means no.'],
  nothing: ['The sign', 'OFFICIALLY THERE IS NOTHING HERE. It’s been here so long that it’s in the guidebook, under Views.'],
  gauge: ['A rain gauge', 'Full. There’s a card tied to it that says EMPTY DAILY, and under that, in pencil: into what?'],
  moor: ['The moor', 'It’s all like this. You’ve seen the best of it from the bus.'],
  stairs: ['The stairs', 'One flight, 67,218,430 steps. Nine are loose. You’re late now, but you’ve got lovely calves.'],
  board: ['Noticeboard', '“FOUND: one Tuesday, slightly used.” “Works choir: basses wanted, also trebles, also a choir.” “Whoever is feeding the volcano, STOP.”'],
  peg: ['A hat on a peg', 'The peg says OKE. The hat has been dusted every morning for four hundred years. It’s still damp.'],
  returns: ['Returned worlds', '“Too loud.” “Client had pictured it flatter.” “Smells of goats; no goats fitted.” “Inhabited.” “Inhabited.” “Client says inhabited is fine now, please send it back.”'],
  museum: ['The first one', 'It’s the size of a plum, and you can see the thumbprints. The label says: PROTOTYPE. SLEEPS ONE NEWT.'],
  lost: ['Lost property', 'An echo, in a jar. The left half of a coastline. Eleven odd gloves and one odd hand. A horizon, folded, which seems to be further away than the shelf.'],
  airnotice: ['A notice', '“AIR: please remain in the yard when the doors are open. Thank you. The Management.” So far, it has.'],
  telescope: ['Works telescope', ''],
  plate: ['A brass plate', '“THIS GALLERY WAS OPENED by O. Oke, who then went back for the instructions.”'],
  incident: ['Safety record', '“DAYS SINCE LAST INCIDENT: 3.” In smaller writing: “Local days. Ask which local.”'],
  portraits: ['Sent off from this slip', ''],
  odds: ['A card on the counter', '“BACK IN FIVE MINUTES, OR POSSIBLY BEFORE.” The tea next to it is still hot. It’s been still hot since the gallery opened.'],
};
export const NO_PORTRAITS = 'A row of empty frames and a brass label: YOUR WORLDS HERE. Somebody has polished the glass.';

export const SNAG_NOTES = {
  ticket: ['A shop ticket on a tree', '“DISPLAY MODEL. TREE NOT INCLUDED WITH HILL.” You put it in your pocket.'],
  ladder: ['A ladder', 'It’s leaning on a cloud that has since moved on. You fold it up before it notices.'],
  level: ['A spirit level', 'It says the world is perfectly flat. It’s been out here on its own a long time. You take it home.'],
};

export const SIGNS = {
  clock: 'STAFF ENTRANCE',
  middles: 'MIDDLES',
  heights: 'HEIGHTS',
  seas: 'SEAS & SOAKAGE',
  air: 'AIR & ARGUMENTS',
  growing: 'GROWING THINGS',
  shaping: 'BY HAND',
  moving: 'MOVING THINGS',
  moons: 'NIGHT & MOONS',
  gravity: 'GRAVITY',
  odds: 'ODDS',
  dock: 'SURFACE CAR',
  launch: 'AWAY',
  returns: 'RETURNS',
  buns: 'BUNS',
  museum: 'WORKS MUSEUM',
  accounts: 'ACCOUNTS',
  portraits: 'SENT OFF',
  lost: 'LOST PROPERTY',
};
