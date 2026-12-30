# Slip 42

A first-person shift at a yard where worlds are built. It's your first day as
relief inspector at Oke & Niece, Worldwrights. The world on Slip 42 goes out
tonight, and it isn't finished: light its middle, wind up some mountains, fill
the seas, pump in the air, sow it, hang a moon, switch on the gravity, and then
ride over the top and walk on it. What you choose is what gets launched.

A shift takes about fifteen minutes, with sound. There are twelve things along
the gallery to stop and look at. The last six worlds you sent off hang on the
wall by Growing Things (kept in this browser only).

This is an original place with its own people and jokes. It's fond of comic
science fiction about planets being made to order, but none of its characters,
names, plot or words come from anybody's book.

## Controls

| | Walk | Look | Use, talk, move talk along | Hurry | Job card | Pause |
| --- | --- | --- | --- | --- | --- | --- |
| Keyboard and mouse | WASD | Mouse (or left and right arrows) | E or click | Shift | Tab | Esc or P |
| Phone | Drag on the left | Drag on the right | The button | Drag further | Tap the job, top left | Button, top right |
| Gamepad | Left stick | Right stick | A or right trigger | Bumper or left trigger | Y | Start |

M mutes. Machines are turned with A and D (or the left stick, or a drag on the left).

## Running it

```sh
npm start              # serves it on a local port
npm install            # only the browser check needs it
npm test               # the gallery, the pole, the ride, the job card and the script, without a screen
npm run play           # a whole shift with real input in headless Chromium (CHROMIUM_PATH to choose one)
npm run check          # both
```

Add `?quality=low`, `medium` or `high` to choose how much is drawn, and
`?job=launch` (or any id in `JOBS`) to start partway through.

## How it's put together

No build step. three.js is the only library; everything seen and heard is made
in code when the page loads, apart from two typefaces.

| File | What it does |
| --- | --- |
| `src/layout.js` | Where everything is, and where you can walk |
| `src/state.js` | The job card and the world as you've made it so far |
| `src/script.js` | Everything anybody says and everything written on a wall |
| `src/game.js` | The shift itself: hands, talk, jobs, the launch, what each job does to the world |
| `src/planet.js` | A world at every stage of being built, as one shader with a dial for each job |
| `src/yard.js` | The hall, the doors, the cradle, the cranes, and the worlds next door |
| `src/gallery.js` | The deck, the shops, their machines, and the curiosities |
| `src/top.js`, `src/ride.js` | The pole you can walk on, and the car that takes you there |
| `src/people.js`, `src/cloud.js` | The staff, and the small one that got out |
| `src/gfx.js`, `src/glsl.js`, `src/kit.js`, `src/signs.js` | Materials, haze, bloom, a box of parts, and one big sheet of signs |
| `src/audio.js` | The yard, the machines, the voices and the tunes |
| `src/input.js`, `src/ui.js`, `src/bleed.js` | Input, the words on screen, colour behind Safari's bars |

`vendor/three.js` is three.js r188 with only the parts used here, minified with
esbuild. Its licence is in `vendor/`, and the typefaces' (Hammersmith One and
Courier Prime, both OFL) is in `fonts/`.
