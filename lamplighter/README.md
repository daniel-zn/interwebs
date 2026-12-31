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
libraries, no build step, no image or sound files. Everything you see and hear
is made when the page loads.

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
npm test               # the world and a whole walk, without a screen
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
| `src/meshes.js` | Builds the bridges, grass, lanterns and people in code |
| `src/props.js` | The same for the furniture, the boat and the animals |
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

## Looking at one spot

Add to the address:

- `?s=436` starts at that many metres along the bridge (0 to 1116). The places
  begin at 0, 160, 292, 394, 554, 712 and 950.
- `?quality=low`, `medium` or `high` sets the starting detail level.
- `?manual` stops the clock. In the console, `lamplighter.step(2)` lets two
  seconds pass, `lamplighter.draw()` draws, and `lamplighter.run()` starts the
  clock again.
