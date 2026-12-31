# The Lamplighter

A first-person walk into a red painting: a small figure with a lantern, on a
grass-covered viaduct, with more viaducts behind it for as far as the fog lets
you see. Walk along the bridge and light the seven lamps. Between them are seven
places, each stranger than the last: somebody's furniture, a door with nothing
around it, a tide, a crowd. You are not the only one out here, and there is a cat.

The lantern goes out, too. Without it the red is gone and it is a different
bridge, with different things on it, in every one of the seven places. Lamps can
only be lit with the lantern burning. There are two ways for the walk to end.

There are twenty-eight things to notice on the way, ten of them only in the dark.
The pause screen and the ending say which ones you have. That, and the way you
walked, are kept in this browser only. Most of them do something when you come
close, and some when you raise the lantern.

A walk takes about eight minutes, with sound. Plain WebGL 2 and WebAudio: no
libraries and no build step. The people, the animals and the furniture are model
files, made beforehand by the scripts in `tools/models`. The bridges, the grass,
the fog and every sound are made when the page loads.

## Controls

| | Walk | Look | Raise the lantern | Put it out, light it | Hurry | Pause |
| --- | --- | --- | --- | --- | --- | --- |
| Keyboard and mouse | WASD | Mouse (or left and right arrows) | Hold click or Space | F or right click | Shift | Esc or P |
| Phone | Drag on the left | Drag on the right | Hold the lantern | Tap the lantern | Drag further | Button, top right |
| Gamepad | Left stick | Right stick | A or right trigger | X or Y | Left trigger or bumper | Start |

M mutes. The bridge has no railings.

## Running it

```sh
npm start              # serves it on a local port
npm install            # only the browser check needs it
npm test               # the world, a whole walk and the model files, without a screen
npm run play           # real input in headless Chromium (CHROMIUM_PATH to choose one)
npm run check          # both
```

## How it's put together

| File | What it does |
| --- | --- |
| `src/world.js` | Where everything is: the path, the other bridges, the lamps |
| `src/game.js` | The walk itself: phases, events, camera, and a plain description of each frame |
| `src/curios.js` | Everything you come across on the way, what it does, and what is said about it |
| `src/dark.js` | The same for what is only there with the lantern out |
| `src/colossus.js` | The bridge that isn't a bridge |
| `src/render.js` | Draws that description; picks how much detail to draw |
| `src/shaders.js` | All the GLSL |
| `src/models.js` | Reads the model files |
| `src/inflate.js` | Unpacks them where the browser can't |
| `src/people.js` | Who is who: which body and which head each of them has |
| `src/meshes.js` | Builds the bridges, their overgrowth and the lilies in code |
| `src/props.js` | The same for what is behind the door, and where things sit on the furniture |
| `models/` | The models: a first part to start with, and a `-fine` part that follows |
| `tools/models/` | The scripts that made them. They aren't published |
| `src/audio.js` | Wind, drone, bells, one voice per lamp, and a sound for each thing you find |
| `src/input.js`, `src/ui.js`, `src/bleed.js` | Input, the few words on screen, colour behind Safari's bars |

One arched bay is drawn hundreds of times and bent along a curve in the vertex
shader, and that makes every bridge. The fog colour depends only on the
direction you look, so distant things fade into exactly the sky behind them.

The lantern throws real shadows. The scene around you is drawn six times from the
flame into a cube of depths, and that decides what the light reaches: the grass,
the furniture, the people, and the fog itself, which is lit in small steps along
each line of sight. The bars of the lantern are worked out rather than drawn. On
the lowest detail level a few simple shapes stand in for all of it.

The painting, the mirror and the reflections in the water are all the same
trick: a second, smaller picture of the world from another eye, drawn first and
used as a texture. Only one of them is ever drawn at a time.

The game starts at a detail level guessed from the device and then lowers the
resolution, and after that the density of grass, if frames take too long.

## When things go wrong

Phones lose their connection, their graphics memory and sometimes a number:

- One pixel that isn't a number used to be blurred into a white disc over a
  quarter of the screen. Every scene shader now ends in `sound()`, which turns
  such a pixel black, and `ramp()`, `sq()` and `way()` stand in for the parts of
  GLSL that are undefined at the edges.
- When the graphics card lets go, the walk stands still, everything is made
  again, and it goes on from the same spot.
- Downloads that break off are tried again. Without the fine models or the relief
  of skin the walk goes on without them.

`tests/play.mjs` makes each of these happen on purpose.

## The models

Nothing here was scanned or modelled by hand; it is all worked out by scripts.
Bodies, hands and faces start from the [MakeHuman](https://github.com/makehumancommunity/makehuman)
base mesh and its shape data, which are in the public domain (CC0). Each of the
six people has a skeleton, a face, an age and a coat of their own. The coats, the
tablecloth, the quilt and your own sleeve were cut flat and then dropped onto
what they lie on in a cloth simulation. The cat, the crow, the fish and the whale
are sculpted from their skeletons and measurements, with their fur, quills and
baleen put in one by one.

Every model comes in up to four levels of detail. About 4 MB loads before the
walk begins, and another 9 MB, the finest level and most of the hair, comes in
afterwards. The lowest detail level never asks for that part. Phones start on the
middle one, or on the lowest if they have little memory or are saving data.

To make them again you need Blender (4.0 or 5.2) on the path for the cloth, a checkout of
MakeHuman, and Python with `tools/models/requirements.txt`. From this folder:

```sh
export MAKEHUMAN=/path/to/makehuman
T=tools/models; mkdir -p /tmp/people /tmp/animals /tmp/things
python $T/skin.py models/skin.webp
python $T/hand.py models/hand.bin
python $T/lantern.py models/lantern.bin
python $T/people.py /tmp/people        # add names to make only some: head3 carry0
python $T/cat.py /tmp/animals
python $T/crow.py /tmp/animals
python $T/sea.py /tmp/animals
python $T/things.py /tmp/things        # the same here: chair clock
python $T/bundle.py models/people /tmp/people/*.bin
python $T/bundle.py models/animals /tmp/animals/*.bin
python $T/bundle.py models/things /tmp/things/*.bin
```

## Looking at one spot

Add to the address:

- `?s=436` starts at that many metres along the bridge (0 to 1116). The places
  begin at 0, 160, 292, 394, 554, 712 and 950.
- `?quality=low`, `medium` or `high` sets the starting detail level.
- `?manual` stops the clock. In the console, `lamplighter.step(2)` lets two
  seconds pass, `lamplighter.draw()` draws, and `lamplighter.run()` starts the
  clock again.
