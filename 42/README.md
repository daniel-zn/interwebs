# Slip 42

A first-person shift at a yard where worlds are built. It's your first day as
relief inspector at Oke & Niece, Worldwrights. The world on Slip 42 goes out
tonight, and it isn't finished: light its middle, wind up some mountains, fill
the seas, pump in the air, sow it, hang a moon, switch on the gravity, and then
take the car down and walk on it. What you choose is what gets launched.

The bus drops you on a moor at dusk, by a shed with STAFF on the door. The yard is
under it, a long way down, by lift. That takes about a minute and a half, once per
visit; "Take the stairs" (X, or B on a gamepad) skips it.

It's full size. The world is 6,371 km from the middle to the sea, the gallery hangs
a thousand kilometres above it, and all of it is there: you can put the car down
anywhere that's dry and get out. The car is geared to the view. Among the trees
it goes at about the speed of a bicycle, and a thousand kilometres up it crosses
a continent in a few seconds, so the far side of the world is about a minute
away and it still takes a minute to get to the top of a hill.

A shift takes about fifteen minutes, with sound. There are thirteen things
along the gallery to stop and look at. One of them is Odds, the department
that fits coincidences: there's nobody in, and there's a lever. It does one of
thirteen very unlikely things to the yard, puts everything back, and gives you
a ticket. The first time, it also fits something odd to the world you're
making, and it's still there when you go down, and in the link. The last six
worlds you sent off hang on the wall by Growing Things (kept in this browser
only).

Once it's finished you can go out and stand on it, by its code or from the front
page, and there's a lever on the hill for Aftercare. It only does later. Pull it and
the sun draws out into a streak while the place builds itself round you: nine
thousand years, then twelve hundred, then four hundred, then a hundred and six. The
locals are whichever animal you made, the houses are built to fit it, and everybody
you meet has something to say about how you did. At the end there's a form.

Dunnock lends you the Inspector's Companion: a book, in your left hand, that looks
up whatever you're looking at, draws you a diagram and wanders off the subject.
There are about a hundred entries, and there's usually one more it would like to
mention. It stops talking when somebody else starts.

This is an original place with its own people and jokes. It's fond of comic
science fiction about planets being made to order, but none of its characters,
names, plot or words come from anybody's book.

## Controls

| | Walk, or fly the car | Look | Use, talk, move talk along | Hurry | Job card | Pause |
| --- | --- | --- | --- | --- | --- | --- |
| Keyboard and mouse | WASD | Mouse (or left and right arrows) | E or click | Shift | Tab | Esc or P |
| Phone | Drag on the left | Drag on the right | The button | Drag further | Tap the job, top left | Button, top right |
| Gamepad | Left stick | Right stick | A or right trigger | Bumper or left trigger | Y | Start |

In the car, forward is wherever you're looking. Nearer the ground is slower. E puts
you down, or has it take you where the job is.

G (X on a gamepad, the round button on a phone) gets the Companion out and puts it
away. While it's out, E goes on to the next bit, or looks up what's in front of
you, and the mouse wheel (or the cross) goes on and back. It mumbles; to have the
browser read it aloud, there's a switch on the pause sheet.

Out on a finished world, T hurries the sun and L goes to the next age (there are
buttons for both on a phone, and Y does the second on a gamepad).

M mutes. Machines are turned with A and D (or the left stick, or a drag on the left).

## Running it

```sh
npm start              # serves it on a local port
npm install            # only the browser check needs it
npm test               # the gallery, the car, the world's shape, the job card and the script, without a screen
npm run play           # a whole shift with real input in headless Chromium (CHROMIUM_PATH to choose one)
npm run check          # both
```

Add `?quality=low`, `medium` or `high` to choose how much is drawn, and
`?job=launch` (or any id in `JOBS`) to start partway through.

## How it's put together

No build step. three.js is the only library. The shapes and the sounds are made
in code when the page loads, apart from the staff, some rocks and some
undergrowth. What things are made *of* comes from scans of real things: the deck is
a telegraph pole, sawn up. The light in the yard is photographed from where you're
standing, one side at a time, and used for the reflections.

| File | What it does |
| --- | --- |
| `src/layout.js` | Where everything is, and where you can walk |
| `src/state.js` | The job card and the world as you've made it so far |
| `src/script.js` | Everything anybody says and everything written on a wall |
| `src/game.js` | The shift itself: hands, talk, jobs, the launch, what each job does to the world |
| `src/sphere.js` | The shape of a world: one recipe, worked out the same way in JavaScript (to stand on) and on the graphics card (to look at) |
| `src/planet.js`, `src/air.js` | Drawing it at any distance and at every stage of being built, with its clouds and its air |
| `src/meadow.js`, `src/trees.js` | Whatever's growing where you are. Every square of the world always grows the same thing |
| `src/frame.js` | Keeping track of where you are to the millimetre, on something that size |
| `src/car.js` | The car, its gearing, and how it drives itself |
| `src/down.js` | The way in: the moor, the hut, the lift, what the lift goes past, and the drop from the roof to the clock room. Built while the title's up, thrown away after. |
| `src/outing.js`, `src/heavens.js` | Going out to a finished one: its sun, its moon, and its nights |
| `src/later.js`, `src/aftercare.js` | Aftercare: where everything gets built, the years going by, and what's said when you get there |
| `src/homes.js`, `src/folk.js`, `src/glows.js` | What they build, who lives in it (and their hats), and the fire, smoke, skyline and sunstreak |
| `src/yard.js`, `src/points.js` | The hall, the doors, the cradle, the cranes, and the worlds next door |
| `src/gallery.js` | The deck, the shops, their machines, and the curiosities |
| `src/top.js` | The landing place, and what the fitters left there |
| `src/odds.js`, `src/chances.js` | Odds: its shop, its machine, and each of the very unlikely things, made when it's called for and thrown away after |
| `src/oddities.js` | The one odd thing a world can have on it |
| `src/shapes.js` | Outlines with a thickness, and a skin for anything you can say how far you are from (ducks) |
| `src/people.js`, `src/bodies.js`, `people/` | The staff: how they walk, talk and look at you; their skin, hair and cloth; and the bodies themselves |
| `src/line.js` | The car's line, with a hoop every hundred kilometres so you can tell how fast you're going |
| `src/cloud.js` | The small one that got out |
| `src/companion.js` | The Companion: the thing itself, what it thinks you're looking at, and when it talks |
| `src/entries.js`, `src/drawings.js`, `src/pen.js` | What it says, what it draws, and what it draws with |
| `src/arm.js`, `src/hand.js` | The arm that shapes a world by hand, and the strokes it's made |
| `src/beasts.js`, `src/birds.js` | Animals, made to order, and everything overhead |
| `src/extras.js` | Everybody else on the deck |
| `src/outing.js`, `src/heavens.js`, `src/code.js` | Going back to a world you've launched, what it hangs in, and the link that holds one |
| `src/gfx.js`, `src/glsl.js`, `src/kit.js`, `src/signs.js` | Materials, haze, the picture (corner shade, bloom, exposure, film), a box of parts, and one big sheet of signs |
| `src/scans.js`, `src/skins.js`, `stuff/` | The scans, fetching them, and wearing them: paint that's chipped, rusted and dusty where it would be |
| `src/things.js` | A hydrant, a generator, lids, and other objects that were really somewhere once |
| `src/surround.js` | The room as it looks from where you are, for things to reflect |
| `src/audio.js` | The yard, the machines, the voices and the tunes |
| `src/input.js`, `src/ui.js`, `src/bleed.js` | Input, the words on screen, colour behind Safari's bars |

The staff were made ahead of time by `tools/people.py` from MakeHuman's body,
clothes, hair and skins, which its makers have put in the public domain (CC0; see
`people/LICENSE.md`). They're nobody in particular. The hand holding the Companion
is yours, and was made the same way by `tools/hand.py`.

The surfaces were cut out of Poly Haven's scans by `tools/surfaces.py`, the
rocks, ground and leaves by `tools/land.py`, and the odds and ends by
`tools/things.py`. The scans are in the public domain too
(CC0; see `stuff/LICENSE.md`).

`vendor/three.js` is three.js r188 with only the parts used here, minified with
esbuild. Its licence is in `vendor/`, and the typefaces' (Hammersmith One and
Courier Prime, both OFL) is in `fonts/`.
