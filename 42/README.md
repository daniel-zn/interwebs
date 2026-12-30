# Slip 42

A first-person shift at a yard where worlds are built. It's your first day as
relief inspector at Oke & Niece, Worldwrights. The world on Slip 42 goes out
tonight, and it isn't finished: light its middle, wind up some mountains, fill
the seas, pump in the air, sow it, hang a moon, switch on the gravity, and then
take the car down and walk on it. What you choose is what gets launched.

It's full size. The world is 6,371 km from the middle to the sea, the gallery hangs
a thousand kilometres above it, and all of it is there: you can put the car down
anywhere that's dry and get out. The car is geared to the view. Among the trees
it goes at about the speed of a bicycle, and a thousand kilometres up it crosses
a continent in a few seconds, so the far side of the world is about a minute
away and it still takes a minute to get to the top of a hill.

A shift takes about fifteen minutes, with sound. There are twelve things along
the gallery to stop and look at. The last six worlds you sent off hang on the
wall by Growing Things (kept in this browser only).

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

No build step. three.js is the only library. Everything seen and heard is made
in code when the page loads, apart from two typefaces and the staff.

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
| `src/yard.js`, `src/points.js` | The hall, the doors, the cradle, the cranes, and the worlds next door |
| `src/gallery.js` | The deck, the shops, their machines, and the curiosities |
| `src/top.js` | The landing place, and what the fitters left there |
| `src/people.js`, `src/bodies.js`, `people/` | The staff: how they walk, talk and look at you; their skin, hair and cloth; and the bodies themselves |
| `src/line.js` | The car's line, with a hoop every hundred kilometres so you can tell how fast you're going |
| `src/cloud.js` | The small one that got out |
| `src/gfx.js`, `src/glsl.js`, `src/kit.js`, `src/signs.js` | Materials, haze, bloom, a box of parts, and one big sheet of signs |
| `src/audio.js` | The yard, the machines, the voices and the tunes |
| `src/input.js`, `src/ui.js`, `src/bleed.js` | Input, the words on screen, colour behind Safari's bars |

The staff were made ahead of time by `tools/people.py` from MakeHuman's body,
clothes, hair and skins, which its makers have put in the public domain (CC0; see
`people/LICENSE.md`). They're nobody in particular.

`vendor/three.js` is three.js r188 with only the parts used here, minified with
esbuild. Its licence is in `vendor/`, and the typefaces' (Hammersmith One and
Courier Prime, both OFL) is in `fonts/`.
