// Draws one frame from a plain description of the scene (see `frame` in game.js).
import { buffer, compilePrograms, depthCube, depthTarget, pickFormat, sceneTarget, target, texture, vertexArray } from './gl.js';
import { bayMesh, flowerMesh, furMesh, noisePixels } from './meshes.js';
import { CORNER, finer, fromFloats, layers, loadPack, stubborn, stuffPixels } from './models.js';
import { ROLES, cast } from './people.js';
import * as props from './props.js';
import { cameraBasis, clamp, cross, dot, identity, mad, mat4mul, perspective, rng, viewFrom } from './math.js';
import { SOURCES } from './shaders.js';
import { BAY, BAY_FLOATS, COLOSSUS, PATH_BAYS, PATH_END, PATH_START } from './world.js';

const MAX_BAYS = 1700;
const IDENTITY3 = new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);
const MAX_OBJECTS = 200;
const MAX_CASTERS = 700;
const MAX_GLOWS = 1000;
/** How a glow is laid out in depth: how much nearer, in sizes, and what share of it. */
const ONE = [[0, 1]], SHEETS = [[-0.42, 0.06], [-0.28, 0.12], [-0.14, 0.19], [0, 0.26], [0.14, 0.19], [0.28, 0.12], [0.42, 0.06]];

/** Where each level's blades grow in and shrink away; one fades as the next takes over. */
const FUR_RANGES = [[-2, -1, 44, 54], [38, 56, 140, 175], [120, 175, 420, 620], [-2, -1, 900, 1000]];

/** How far the lantern's shadows reach, and what never casts one. */
const SHADE = { near: 0.07, far: 26 };
const NO_SHADE = new Set(['lantern', 'hanging', 'whale', 'bones', 'beyond', 'house', 'clockHand', 'balloon']);

/** How much to draw. `pixels` caps the render size, in millions; `shade` is the size of the lantern's shadow
    maps, and `beams` how finely its light in the fog is worked out: steps along each ray, and how small a picture. */
const TIERS = {
  low: { coarse: 2.2, pixels: 0.35, samples: 0, grass: 0.35, fur: 0.35, dust: 0.5, bloom: 5, flowers: 60, inset: 420, shade: 0, beams: null },
  medium: { coarse: 1.4, pixels: 1.5, samples: 2, grass: 0.6, fur: 0.6, dust: 0.8, bloom: 5, flowers: 130, inset: 720, shade: 256, blades: 0, beams: [8, 3] },
  high: { coarse: 1, pixels: 3.2, samples: 4, grass: 1, fur: 1, dust: 1, bloom: 6, flowers: 260, inset: 1280, shade: 768, blades: 15000, beams: [14, 2] },
};

export function guessTier(gl) {
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  if (/swiftshader|llvmpipe|software|basic render/i.test(name)) return 'low';
  if (matchMedia('(pointer: coarse)').matches) return navigator.deviceMemory < 4 || navigator.connection?.saveData ? 'low' : 'medium';
  return 'high';
}

/** How each animal moves, and how far off it can lose detail. */
const ANIMALS = { cat: [6, [2.2, 8]], crow: [0, [1.8, 8]], crowFlying: [1, [2.2, 9]], fish: [2, [1.4, 6]], whale: [4, [24, 80]], bones: [4, [26, 90]] };
/** The same for everything else that was made and left there. Motion 3 turns, 5 breathes. */
const THINGS = {
  lamp: [0, [5, 18]], hanging: [3, [15.8, 26]], stone: [0, [2.4, 9]], stake: [0, [3, 12]], hatted: [0, [2.6, 10]], hat: [0, [2, 8]], coats: [0, [3.2, 11]],
  easel: [0, [2.6, 10]], brush: [0, [2]], mirror: [0, [3, 11]], clock: [0, [3, 11]], clockHand: [3, [3]], pendulum: [3, [3]], phone: [0, [2.2, 8]], receiver: [3, [2.2]],
  table: [0, [4.5, 16]], chair: [0, [2.8, 10]], bed: [0, [3.4, 12]], sleeper: [5, [3.4, 12]], frame: [0, [3.5, 12]], leaf: [0, [3, 11]],
  balloon: [3, [3.5, 14]], boat: [0, [5, 18]], oar: [3, [4, 16]],
};
/** The files that hold the models, and the relief of skin (see tools/models). What makes the difference close to
    comes in once the walk can begin. */
const PACKS = ['hand', 'lantern', 'people', 'animals', 'things'], FINE = ['people', 'animals', 'things'];
const file = (name) => new URL(`../models/${name}`, import.meta.url).href;
const picture = (url) => stubborn(async (again) => {
  const img = new Image();
  img.src = again ? `${url}?${again}` : url;
  await img.decode();
  return img;
});

export async function createRenderer(gl, canvas, world, tierName) {
  const building = compilePrograms(gl, SOURCES);
  // Without the relief of skin everybody is a little smoother, and that is all.
  const fetching = Promise.all([picture(file('skin.webp')).catch(() => null), ...PACKS.map((name) => loadPack(file(`${name}.bin`)))]);
  fetching.catch(() => {}); // told when it is waited for
  let tier = TIERS[tierName] || TIERS[guessTier(gl)];
  const fmt = pickFormat(gl);

  // ---------------------------------------------------------------- geometry
  const bayData = { list: new Float32Array(MAX_BAYS * BAY_FLOATS), buf: null };
  const dynamic = (floats) => buffer(gl, new Float32Array(floats), gl.DYNAMIC_DRAW);
  const indexed = (mesh, sizes, extra = []) => {
    const vb = buffer(gl, mesh.vertices), ib = buffer(gl, mesh.indices, gl.STATIC_DRAW, gl.ELEMENT_ARRAY_BUFFER);
    return {
      vao: vertexArray(gl, [{ buffer: vb, sizes, first: 0 }, ...extra], ib),
      count: mesh.indices.length,
      type: mesh.indices instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT,
    };
  };
  const pause = () => new Promise((ok) => setTimeout(ok, 0));

  const lodBuffers = [0, 1, 2, 3].map(() => dynamic(MAX_BAYS * BAY_FLOATS));
  const perBay = (i) => ({ buffer: lodBuffers[i], sizes: [4, 4, 4, 4], first: 4, divisor: 1 });
  const bayLods = [
    bayMesh({ cols: 8, curveRows: 24, pierRows: 14, topCols: 8, topRows: 14 }),
    bayMesh({ cols: 4, curveRows: 16, pierRows: 10, topCols: 2, topRows: 5 }),
    bayMesh({ cols: 2, curveRows: 11, pierRows: 4, topCols: 1, topRows: 2 }),
    // The walking thing: more rows, because its legs bend.
    bayMesh({ cols: 5, curveRows: 20, pierRows: 74, topCols: 4, topRows: 8, even: true, depth: 9.5 + (COLOSSUS.hip - COLOSSUS.rest) / COLOSSUS.scale + 1 }),
  ];
  const bayMeshes = [0, 1, 2, 3].map((lod, i) => indexed(bayLods[lod], [3, 3], [perBay(i)]));
  await pause();
  const furSpecs = [
    { edge: 44, face: 5200, top: 0, height: 0.34, width: 0.0105, seed: 11, maxDepth: 40 },
    { edge: 13, face: 900, top: 700, height: 0.55, width: 0.026, seed: 12, maxDepth: 62 },
    { edge: 4.2, face: 90, top: 60, height: 1.0, width: 0.085, seed: 13, maxDepth: 80 },
    { edge: 26, face: 9000, top: 300, height: 0.5, width: 0.02, seed: 14, maxDepth: 68, even: true },
  ].map(furMesh);
  const furMeshes = [0, 1, 2, 3].map((lod, i) => ({
    vao: vertexArray(gl, [{ buffer: buffer(gl, furSpecs[lod].vertices), sizes: [3, 3, 4], first: 0 }, perBay(i)]),
    count: furSpecs[lod].count,
  }));
  await pause();

  // Shuffled so that drawing fewer of them thins the grass evenly.
  const rand = rng(5);
  const scatter = (n) => Float32Array.from({ length: n * 4 }, (_, i) => (i % 4 === 1 ? rand() - 0.5 : rand()));
  const rings = [
    { count: 46000, length: 14, inner: 0, scale: 1 },
    { count: 32000, length: 46, inner: 6, scale: 1.55 },
    { count: 20000, length: 128, inner: 17.5, scale: 2.7 },
  ].map((r) => ({ ...r, vao: vertexArray(gl, [{ buffer: buffer(gl, scatter(r.count)), sizes: [4], first: 0, divisor: 1 }]) }));

  // Lilies: every petal and stamen for the nearest, a simpler sort further off.
  const flowerBuf = dynamic(TIERS.high.flowers * 4);
  const [lily, plainLily] = [true, false].map((fine) => {
    const { vertices, count } = flowerMesh(fine);
    return { count, vao: vertexArray(gl, [{ buffer: buffer(gl, vertices), sizes: [3, 3, 2], first: 0 }, { buffer: flowerBuf, sizes: [4], first: 3, divisor: 1 }]) };
  });
  const drawLilies = (kind, from, n) => {
    if (n <= 0) return;
    gl.bindVertexArray(kind.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, flowerBuf);
    gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 16, from * 16);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, kind.count, n);
  };
  // Lilies grow in drifts along both edges, sparse at first and thick near the end.
  const flowers = [];
  for (let s = 20; s < PATH_END - 1; s += 0.5) {
    const far = s / PATH_END, drift = Math.sin(s * 0.13) + Math.sin(s * 0.047 + 2) + 2.2 * far * far;
    const n = s > 296 && s < 398 ? 1 + Math.floor(rand() * 3) : drift > 0.75 ? 1 + Math.floor(rand() * (1 + 4 * far)) : rand() < 0.04 ? 1 : 0;
    for (let i = 0; i < n; i++) {
      const side = rand() < 0.5 + 0.35 * Math.sin(s * 0.09) ? 1 : -1;
      flowers.push([s + rand() * 0.8, side * (1.15 + 2.1 * rand() ** 0.7), rand(), rand()]);
    }
  }

  const models = {};
  const casters = dynamic(MAX_CASTERS * 8);
  /** Takes a model in: all its levels of detail, finest first. `far` is where each gives way to the next. */
  const object = (name, model, motion = 0, { far = [], soul = 0 } = {}) => {
    const was = models[name], inst = was?.inst ?? dynamic(MAX_OBJECTS * 8);
    const layout = [[0, 4, gl.SHORT], [1, 4, gl.INT_2_10_10_10_REV], [2, 4, gl.UNSIGNED_BYTE], [5, 4, gl.BYTE], [6, 2, gl.SHORT]];
    const levels = layers(model).map((l) => {
      const vb = buffer(gl, l.data), ib = buffer(gl, l.index, gl.STATIC_DRAW, gl.ELEMENT_ARRAY_BUFFER);
      const vao = (from) => vertexArray(gl, [{ buffer: vb, parts: layout, stride: CORNER }, { buffer: from, sizes: [4, 4], first: 3, divisor: 1 }], ib);
      const own = { vao: vao(inst), shade: NO_SHADE.has(name) ? null : vao(casters), count: l.index.length, solid: l.solid ?? l.index.length, type: l.index instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT };
      own.free = () => {
        [own.vao, own.shade].forEach((v) => v && gl.deleteVertexArray(v));
        [vb, ib].forEach((b) => gl.deleteBuffer(b));
      };
      return own;
    });
    const { mid, half } = model;
    was?.levels.forEach((l) => l.free());
    models[name] = {
      levels, inst, far, head: model.head, seat: model.seat, redo: (fine) => object(name, finer(model, fine), motion, { far, soul }), reach: Math.hypot(...mid.map((v) => Math.abs(v) + half)),
      set: { uMotion: motion, uBox: [...mid, half], uJoint: model.joint ?? [0, 0, 0, 0], uSoul: soul },
    };
  };
  const made = (name, model, motion) => object(name, fromFloats(model.done()), motion);
  const [skin, ...packs] = await fetching;
  const pack = Object.assign({}, ...packs);
  object('lantern', pack.lantern, 0, { far: [3.5] });
  for (const [name, m] of Object.entries(pack)) {
    if (/^head/.test(name)) object(name, m, 6, { far: [2.6, 7, 20], soul: 1 });
    else if (ANIMALS[name] ?? THINGS[name]) {
      const [motion, far] = ANIMALS[name] ?? THINGS[name];
      object(name, m, motion, { far });
    }
    else if (Object.values(ROLES).some(([kind]) => name.startsWith(kind))) object(name, m, 0, { far: [3.4, 10, 28], soul: 1 });
    else continue;
    await pause();
  }
  object('hand', pack.hand);
  await pause();
  made('beyond', props.beyondModel());
  made('house', props.houseModel());
  await pause();
  const standing = Object.keys(models).filter((name) => name !== 'hand');

  const dustCount = 6000;
  const dustVao = vertexArray(gl, [{ buffer: buffer(gl, scatter(dustCount)), sizes: [4], first: 0 }]);
  const quad = buffer(gl, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]));
  const glowBuf = dynamic(MAX_GLOWS * 8);
  const glowVao = vertexArray(gl, [{ buffer: quad, sizes: [2], first: 0 }, { buffer: glowBuf, sizes: [4, 4], first: 1, divisor: 1 }]);
  const quadVao = vertexArray(gl, [{ buffer: quad, sizes: [2], first: 0 }]);
  const mist = world.mist.flat();
  const mistVao = vertexArray(gl, [{ buffer: quad, sizes: [2], first: 0 }, { buffer: buffer(gl, new Float32Array(mist)), sizes: [4, 4], first: 1, divisor: 1 }]);
  const mistCount = mist.length / 8;

  const noise = texture(gl, 256, 256, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, noisePixels(256, 9), { wrap: gl.REPEAT, mips: true });
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(4, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  const sharp = (t) => {
    gl.bindTexture(gl.TEXTURE_2D, t);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    return t;
  };
  const stuffTex = sharp(texture(gl, 512, 512, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, stuffPixels(512, noisePixels(256, 9)), { wrap: gl.REPEAT, mips: true }));
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); // the picture is one byte to a dot
  const skinTex = sharp(skin ? texture(gl, skin.naturalWidth, skin.naturalHeight, gl.R8, gl.RED, gl.UNSIGNED_BYTE, skin, { mips: true })
    : texture(gl, 1, 1, gl.R8, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array([158])));
  const emptyVao = gl.createVertexArray();
  const programs = await building.finish();

  // ---------------------------------------------------------------- size and quality
  let scene, resolved, depth, beams, chain = [], width = 0, height = 0, scale = 1, sampled = false;
  let across = 0, tall = 0, since = 0;
  function resize(force) {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const cw = Math.max(1, canvas.clientWidth), ch = Math.max(1, canvas.clientHeight);
    // While a phone's toolbars slide in or out the height changes with every frame. The picture stretches along until
    // they have settled: making everything anew that often is what makes phones give up.
    if (ch !== tall) since = performance.now();
    const sliding = !force && cw === across && Math.abs(ch - height * (cw / width)) < ch * 0.25 && performance.now() - since < 160;
    across = cw;
    tall = ch;
    if (sliding) return;
    const cap = Math.min(1, Math.sqrt((tier.pixels * 1e6) / (cw * ch * dpr * dpr)));
    const w = Math.max(2, Math.round(cw * dpr * cap * scale)), h = Math.max(2, Math.round(ch * dpr * cap * scale));
    if (!force && w === width && h === height) return;
    width = canvas.width = w;
    height = canvas.height = h;
    scene?.free();
    resolved?.free();
    chain.forEach((c) => c.free());
    let samples = Math.min(tier.samples, fmt.maxSamples);
    scene = sceneTarget(gl, w, h, fmt, samples);
    if (!scene.ok && samples) {
      scene.free();
      scene = sceneTarget(gl, w, h, fmt, 0);
      samples = 0;
    }
    sampled = samples > 1;
    resolved = target(gl, w, h, fmt);
    depth?.free();
    beams?.free();
    depth = beams = null;
    if (tier.beams) {
      depth = depthTarget(gl, w, h);
      beams = target(gl, Math.max(2, Math.ceil(w / tier.beams[1])), Math.max(2, Math.ceil(h / tier.beams[1])), fmt);
    }
    chain = [];
    for (let i = 0, a = w, b = h; i < tier.bloom; i++) {
      a = Math.max(2, a >> 1);
      b = Math.max(2, b >> 1);
      chain.push(target(gl, a, b, fmt));
    }
  }
  resize(true);

  // ---------------------------------------------------------------- the lantern's shadows
  const cubes = new Map();
  const bare = depthCube(gl, 4); // for when there are none
  const cubeOf = (size) => {
    if (!cubes.has(size)) cubes.set(size, depthCube(gl, size));
    return cubes.get(size);
  };
  const FACES = [[[1, 0, 0], [0, -1, 0]], [[-1, 0, 0], [0, -1, 0]], [[0, 1, 0], [0, 0, 1]], [[0, -1, 0], [0, 0, -1]], [[0, 0, 1], [0, -1, 0]], [[0, 0, -1], [0, -1, 0]]];
  const casting = new Float32Array(MAX_CASTERS * 8);
  /** Draws what is near the flame into the six maps around it. Says whether there are any. */
  function shade(f, path) {
    if (!tier.shade || !f.cage || f.lights[0][3] < 0.02) return null;
    const cube = cubeOf(tier.shade);
    if (!cube.ok) return null;
    const from = f.lights[0], { near: n, far } = SHADE;
    const items = [...Object.entries(f.objects), ...Object.entries(f.body ?? {})];
    const draws = FACES.map(() => []);
    let used = 0;
    FACES.forEach(([d], face) => {
      const axis = d.findIndex((v) => v), side = d[axis];
      for (const [name, list] of items) {
        const m = models[name], first = used;
        if (!m?.levels[0].shade) continue;
        for (const o of list) {
          if (used >= MAX_CASTERS) break;
          const r = m.reach * o[7], c = [o[0] - from[0], o[1] - from[1], o[2] - from[2]], ahead = c[axis] * side;
          // Ghosts, and people who are mostly ash, cast none.
          if (o[4] > 0.5 || (o[6] > 0 && m.set.uSoul) || Math.hypot(...c) - r > 13 || ahead < -r) continue;
          if (c.some((v, k) => k !== axis && Math.abs(v) - ahead > r * 1.45)) continue;
          casting.set(o, used++ * 8);
        }
        if (used > first) draws[face].push([m, first, used - first]);
      }
    });
    if (used) upload(casters, casting, used * 8);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.viewport(0, 0, cube.size, cube.size);
    const lens = perspective(Math.PI / 2, 1, n, far);
    FACES.forEach(([d, up], face) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, cube.faces[face]);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      const look = [cross(d, up), up, d.map((v) => -v)], vp = mat4mul(lens, viewFrom(from, ...look));
      if (draws[face].length) {
        programs.meshShade.use({ uLook: mat4mul(lens, viewFrom([0, 0, 0], ...look)), uModel: identity(), uTime: f.time, uCam: from.slice(0, 3), uPixel: 0 });
        for (const [m, first, count] of draws[face]) {
          const l = m.levels[Math.min(1, m.levels.length - 1)];
          programs.meshShade.set(m.set);
          gl.bindVertexArray(l.shade);
          gl.bindBuffer(gl.ARRAY_BUFFER, casters);
          gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 32, first * 32);
          gl.vertexAttribPointer(4, 4, gl.FLOAT, false, 32, first * 32 + 16);
          gl.drawElementsInstanced(gl.TRIANGLES, l.solid, l.type, 0, count); // hair is too thin to cast a shadow you could see
        }
      }
      if (path && face !== 2) {
        programs.flowerShade.use(path.common, path.sets, { uVP: vp, uBloom: 1 });
        drawLilies(plainLily, 0, path.close);
        if (tier.blades) {
          // Every few blades of grass, broader than they are, lying across the light.
          programs.grassShade.use(path.common, path.sets, { uVP: vp, uCam: from.slice(0, 3), uFoot: f.foot, uSea: f.sea, uRing: [rings[0].length, 0, 2.6, f.eyeS] });
          gl.bindVertexArray(rings[0].vao);
          gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 7, tier.blades);
        }
      }
    });
    return cube;
  }

  // The second picture: what the painter or the mirror sees.
  let view = null, viewKind = '', viewAge = 0;
  const blank = target(gl, 2, 2, fmt);
  function viewTarget(w, h) {
    if (view && view.w === w && view.h === h) return;
    view?.scene.free();
    view?.out.free();
    let samples = Math.min(tier.samples, fmt.maxSamples), into = sceneTarget(gl, w, h, fmt, samples);
    if (!into.ok && samples) {
      into.free();
      into = sceneTarget(gl, w, h, fmt, 0);
    }
    view = { w, h, scene: into, out: target(gl, w, h, fmt) };
  }

  // Watch the frame time and trade resolution, then density, for smoothness.
  let slow = 0, ticks = 0, settled = 0;
  function adapt(ms) {
    if (ms > 250) return; // the tab was away
    slow += (ms - slow) * 0.06;
    if (++ticks < 45) return;
    if (slow > 23 && scale > 0.6) {
      scale = Math.max(0.6, scale * 0.86);
      resize(true);
      ticks = 0;
      settled++;
    } else if (slow > 26 && tier !== TIERS.low) {
      tier = tier === TIERS.high ? TIERS.medium : TIERS.low;
      scale = 0.9;
      resize(true);
      ticks = 0;
    } else if (slow < 17.2 && scale < 1 && settled < 3 && ticks > 600) {
      scale = Math.min(1, scale * 1.12);
      resize(true);
      ticks = 0;
    }
  }

  // ---------------------------------------------------------------- frame
  const counts = [0, 0, 0, 0], furry = new Uint16Array(4);
  const lists = [0, 1, 2, 3].map(() => new Float32Array(MAX_BAYS * BAY_FLOATS));
  const glows = new Float32Array(MAX_GLOWS * 8);
  const objects = new Float32Array(MAX_OBJECTS * 8);
  const flowerList = new Float32Array(TIERS.high.flowers * 4);
  const near = new Float32Array(32 * 4);
  const upload = (buf, data, floats) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, floats);
  };

  function sortBays(f, eye, basis, aspect, tanY) {
    counts.fill(0);
    const smooth = []; // too far for blades to show
    const zoom = tanY / 0.6; // a long lens brings things closer
    const tanX = tanY * aspect, len = Math.hypot(1, tanX);
    const [fx, fy, fz] = basis.forward, [rx, ry, rz] = basis.right;
    const put = (bay, lod) => {
      lists[lod].set(bay.data, counts[lod]++ * BAY_FLOATS);
    };
    const flat = Math.abs(fy) < 0.55 + 0.2 * (1 - Math.min(1, tanY));
    for (const bay of world.bays) {
      const dx = bay.center[0] - eye[0], dy = bay.center[1] - eye[1], dz = bay.center[2] - eye[2];
      const flatDist = Math.hypot(dx, dz), d = Math.hypot(flatDist, Math.max(0, Math.abs(dy) - 20));
      const r = BAY.length * bay.scale * 0.75 + 6;
      if (d - r > f.fog.dist * 3.4) continue;
      if (flat && flatDist > r) {
        // Piers run far down, so cull on the horizontal only.
        const l = Math.hypot(fx, fz);
        const ahead = (dx * fx + dz * fz) / l, across = Math.abs(dx * rx + dz * rz);
        const spread = Math.hypot(1, tanY) / Math.max(0.35, l - Math.abs(fy) * tanY);
        if (ahead < -r || across > ahead * tanX * spread + r * len * spread) continue;
      }
      const e = (d * zoom) / Math.sqrt(bay.scale);
      if (e - (r * zoom) / Math.sqrt(bay.scale) > FUR_RANGES[2][3]) smooth.push(bay);
      else put(bay, e < 52 ? 0 : e < 170 ? 1 : 2);
    }
    for (const bay of f.colossus) put(bay, 3);
    furry.set(counts);
    for (const bay of smooth) put(bay, 2);
    for (let i = 0; i < 4; i++) if (counts[i]) upload(lodBuffers[i], lists[i], counts[i] * BAY_FLOATS);
    return zoom;
  }

  function fullscreen(program, sets) {
    program.use(sets);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function drawObjects(name, items, from, extra) {
    if (!items.length) return;
    const m = models[name], n = Math.min(items.length, MAX_OBJECTS), last = m.levels.length - 1;
    // Until the finest level has come, the distances for it say nothing.
    const far = m.far.slice(Math.max(0, m.far.length - last));
    // The nearer, the finer; and nothing for what is behind you.
    const which = (o) => {
      if (!from) return 0;
      const v = [o[0] - from.eye[0], o[1] - from.eye[1], o[2] - from.eye[2]], r = m.reach * o[7] + 0.6, ahead = dot(v, from.forward);
      if (ahead < -r || Math.abs(dot(v, from.right)) > (ahead + r) * from.wide + r * 1.5) return -1;
      const d = Math.hypot(...v) * tier.coarse * from.zoom;
      let k = 0;
      while (k < last && d > (far[k] ?? 1e9)) k++;
      return k;
    };
    const of = items.slice(0, n).map(which);
    m.levels.forEach((l, k) => {
      let used = 0;
      for (let i = 0; i < n; i++) if (of[i] === k) objects.set(items[i].slice(0, 8), used++ * 8);
      if (!used) return;
      upload(m.inst, objects, used * 8);
      programs.mesh.set({ ...m.set, ...extra });
      gl.bindVertexArray(l.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, l.count, l.type, 0, used);
    });
  }

  /** The bays of the path around you, for what grows on them. */
  function around(f) {
    const first = clamp(Math.floor((f.eyeS - PATH_START) / BAY.length) - 3, 0, PATH_BAYS - 8);
    for (let i = 0; i < 8; i++) {
      const d = world.bays[first + i].data;
      near.set([d[0], d[1], d[2], 0, d[4], d[5], d[6], 0, d[8], d[9], d[10], 0, d[12], d[13], d[14], 0], i * 16);
    }
    return { uBay: near, uBay0: [PATH_START + first * BAY.length, PATH_END] };
  }

  /** Puts the lilies around you in order, nearest first, and says how many there are, and how many are close. */
  function lilies(f) {
    const shown = flowers.filter((o) => Math.abs(o[0] - f.eyeS) < 32), skip = Math.max(1, shown.length / tier.flowers), some = [];
    for (let i = 0; i < shown.length && some.length < tier.flowers; i += skip) some.push(shown[Math.floor(i)]);
    some.sort((a, b) => Math.abs(a[0] - f.eyeS) - Math.abs(b[0] - f.eyeS)).forEach((o, i) => flowerList.set(o, i * 4));
    if (some.length) upload(flowerBuf, flowerList, some.length * 4);
    lilies.close = some.filter((o) => Math.abs(o[0] - f.eyeS) < 6).length;
    lilies.near = some.filter((o) => Math.abs(o[0] - f.eyeS) < (tier.samples ? 3.5 : 0)).length;
    return some.length;
  }

  /** One picture of the world into a framebuffer. With a mirror ({ p, n }), as seen in it from the same eye. */
  function draw(f, fb, width, height, mirror, cube = null) {
    const { cam } = f;
    const aspect = width / height;
    const tanY = Math.tan(cam.fov / 2);
    let basis = cameraBasis(cam.yaw, cam.pitch, cam.roll), eye = cam.pos;
    const lens = perspective(cam.fov, aspect, 0.06, 2600);
    let seen = viewFrom(eye, basis.right, basis.up, basis.back), turned = viewFrom([0, 0, 0], basis.right, basis.up, basis.back);
    if (mirror) {
      const { p, n } = mirror, d = dot(p, n), turn = (v) => mad(v, n, -2 * dot(v, n));
      const [a, b, c] = n;
      const flip = new Float32Array([1 - 2 * a * a, -2 * a * b, -2 * a * c, 0, -2 * a * b, 1 - 2 * b * b, -2 * b * c, 0, -2 * a * c, -2 * b * c, 1 - 2 * c * c, 0, 2 * d * a, 2 * d * b, 2 * d * c, 1]);
      seen = mat4mul(seen, flip);
      flip.fill(0, 12, 15);
      turned = mat4mul(turned, flip);
      eye = mad(turn(eye), n, 2 * d);
      basis = { forward: turn(basis.forward), right: turn(basis.right), up: turn(basis.up) };
      // Nothing behind the glass gets in the way: the near plane lies along it.
      const at = (v, w) => [0, 1, 2].map((r) => seen[r] * v[0] + seen[4 + r] * v[1] + seen[8 + r] * v[2] + seen[12 + r] * w);
      const N = at(n, 0), C = [...N, -dot(N, at(mad(p, n, 0.02), 1))];
      const q = [(Math.sign(C[0]) + lens[8]) / lens[0], (Math.sign(C[1]) + lens[9]) / lens[5], -1, (1 + lens[10]) / lens[14]];
      const k = 2 / (C[0] * q[0] + C[1] * q[1] + C[2] * q[2] + C[3] * q[3]);
      lens[2] = C[0] * k;
      lens[6] = C[1] * k;
      lens[10] = C[2] * k + 1;
      lens[14] = C[3] * k;
    }
    const vp = mat4mul(lens, seen);
    const zoom = sortBays(f, eye, basis, aspect, tanY);

    const occ = new Float32Array(20), occR = new Float32Array(8);
    f.shadows.slice(0, 5).forEach((o, i) => {
      occ.set(o.slice(0, 4), i * 4);
      occR[i] = o[4];
    });
    const lights = new Float32Array(12);
    f.lights.slice(0, 3).forEach((l, i) => lights.set(l, i * 4));
    const common = {
      uVP: vp, uLook: mat4mul(lens, turned), uCam: eye, uTime: f.time, uL: lights, uPale: f.pale, uSea: f.sea,
      uFog: [f.fog.dist, f.fog.power, f.fog.y, f.fog.low], uSky: [f.sky.bright, f.sky.from, f.sky.to, f.sky.beacon], uBeacon: f.sky.dir,
      uPulse: [...f.pulse.p, f.pulse.r], uPulseK: f.pulse.k, uHalo: cube && beams && f.held ? [0, f.halo[1], f.halo[2]] : f.halo, uOcc: occ, uOccR: occR,
      uPixel: (2 * tanY) / height, uNoise: 0, uSkin: 4, uStuff: 5,
      uDark: f.dark, uMoon: f.moon, uLids: f.lids,
      uShade: 3, uShadeK: [cube ? 1 : 0, SHADE.near, SHADE.far, cube ? 2 / cube.size : 0], uCage: f.cage ?? IDENTITY3,
      uLegA: f.legsA, uLegB: f.legsB,
      uRayX: basis.right.map((v) => v * tanY * aspect), uRayY: basis.up.map((v) => v * tanY), uRayZ: basis.forward,
    };

    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.viewport(0, 0, width, height);
    gl.depthMask(true);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, (cube ?? bare).tex);
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, skinTex);
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D, stuffTex);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, noise);

    const sky = () => {
      programs.sky.use(common);
      gl.bindVertexArray(emptyVao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    if (mirror) {
      // Depth is bent out of shape in there, so the sky has to come first.
      gl.disable(gl.DEPTH_TEST);
      sky();
      gl.enable(gl.DEPTH_TEST);
    }

    programs.bay.use(common);
    [0, 1, 2, 3].forEach((i) => {
      if (!counts[i]) return;
      gl.bindVertexArray(bayMeshes[i].vao);
      gl.drawElementsInstanced(gl.TRIANGLES, bayMeshes[i].count, bayMeshes[i].type, 0, counts[i]);
    });

    programs.fur.use(common);
    [0, 1, 2, 3].forEach((i) => {
      if (!furry[i]) return;
      programs.fur.set({ uRange: FUR_RANGES[i].map((v) => v / zoom) });
      gl.bindVertexArray(furMeshes[i].vao);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, Math.floor((furMeshes[i].count / 3) * tier.fur) * 3, furry[i]);
    });

    // Grass on the path, around the eye.
    if (f.grass) {
      const path = around(f);
      programs.grass.use(common, path, { uFoot: f.foot });
      for (const r of rings) {
        programs.grass.set({ uRing: [r.length, r.inner, r.scale, f.eyeS] });
        gl.bindVertexArray(r.vao);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 7, Math.floor(r.count * tier.grass));
      }
      const n = lilies(f);
      if (n) {
        programs.flower.use(common, path, { uBloom: 1 });
        const near = Math.min(n, lilies.near);
        drawLilies(lily, 0, near);
        drawLilies(plainLily, near, n - near);
      }
    }

    const shown = !f.inset || !view ? 0 : { paint: 1, mirror: 2, water: 3 }[viewKind];
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, shown ? view.out.tex : blank.tex);
    gl.activeTexture(gl.TEXTURE0);
    // Those who are only half there cover some of each pixel's samples, where there are any.
    const veil = f.dark > 0 && sampled;
    if (veil) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    programs.mesh.use(common, { uView: 2, uShown: shown, uPicture: props.PICTURE, uSize: [width, height], uVeil: veil ? 1 : 0 });
    const still = { uModel: identity(), uHeld: 0 }, from = { eye, forward: basis.forward, right: basis.right, wide: tanY * aspect, zoom: Math.max(0.05, Math.min(1.4, zoom)) };
    for (const name of standing) drawObjects(name, f.objects[name] ?? [], from, still);
    if (veil) gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);

    if (!mirror) sky();

    // See-through things, back to front enough.
    gl.enable(gl.BLEND);
    gl.depthMask(false);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    if (f.water) {
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, shown ? view.out.tex : blank.tex);
      gl.activeTexture(gl.TEXTURE0);
      programs.water.use(common, { uView: 2, uShown: shown, uSize: [width, height] });
      gl.bindVertexArray(quadVao);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    programs.mist.use(common);
    gl.bindVertexArray(mistVao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, mistCount);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    programs.dust.use(common, { uAhead: basis.forward });
    gl.bindVertexArray(dustVao);
    const px = height / 1080;
    for (const [box, size, bright, drift, part] of f.dust) {
      programs.dust.set({ uDust: [box, size * px, bright, drift] });
      gl.drawArrays(gl.POINTS, 0, Math.floor(dustCount * part * tier.dust));
    }
    gl.blendFunc(gl.ONE, gl.ONE);
    const glow = (items) => {
      let n = 0;
      for (const g of items) {
        const near = Math.hypot(g[0] - f.cam.pos[0], g[1] - f.cam.pos[1], g[2] - f.cam.pos[2]);
        // A wide glow is a ball of lit fog. As one flat sheet it would be cut off sharply by whatever stands in it, so
        // close to it is laid out in depth.
        const sheets = g[3] > 0.8 && g[5] < 0.5 && near < 40 ? SHEETS : ONE;
        for (const [off, part] of sheets) {
          if (n >= MAX_GLOWS) break;
          glows.set(g, n * 8);
          glows[n * 8 + 4] = g[4] * part;
          glows[n * 8 + 7] = Math.min(off * g[3], near * 0.8);
          n++;
        }
      }
      if (!n) return;
      upload(glowBuf, glows, n * 8);
      programs.glow.use(common, { uWave: f.wave });
      gl.bindVertexArray(glowVao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
    };
    glow(f.glows);

    if (f.held) {
      if (cube && beams) {
        // Light in the fog: worked out small, from a copy of the depths so far, and laid over what is there.
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, depth.fb);
        gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
        gl.bindFramebuffer(gl.FRAMEBUFFER, beams.fb);
        gl.viewport(0, 0, beams.w, beams.h);
        gl.disable(gl.BLEND);
        gl.disable(gl.DEPTH_TEST);
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D, depth.tex);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindVertexArray(emptyVao);
        fullscreen(programs.beam, { ...common, uDepth: 2, uLens: [0.06, 2600, f.beam], uSize: [beams.w, beams.h], uSteps: tier.beams[0] });
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        gl.viewport(0, 0, width, height);
        gl.bindTexture(gl.TEXTURE_2D, beams.tex);
        gl.enable(gl.BLEND);
        fullscreen(programs.up, { uTex: 0, uTexel: [1 / beams.w, 1 / beams.h], uGain: 1 });
        gl.bindTexture(gl.TEXTURE_2D, noise);
        gl.enable(gl.DEPTH_TEST);
      }
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      programs.mesh.use(common);
      drawObjects('hand', [[0, 0, 0, 0, 0, 0, 0, 1]], null, { uModel: f.held.hand, uHeld: 1 });
      drawObjects('lantern', [[0, 0, 0, 0, 0, 0, f.held.glow, 1]], null, { uModel: f.held.lantern, uHeld: 1 });
      gl.enable(gl.BLEND);
      gl.depthMask(false);
      glow(f.held.glows);
    }
    gl.disable(gl.BLEND);
    gl.depthMask(true);
    gl.disable(gl.DEPTH_TEST);
  }

  const settle = (from, to, w, h) => {
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from.fb);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to.fb);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
  };

  function render(f) {
    resize();
    f = { ...f, objects: cast(f.objects, models), body: f.body && cast({ watcher: [f.body] }, models) };
    if (f.inset?.objects) f.inset = { ...f.inset, objects: cast(f.inset.objects, models) };
    if (f.inset) {
      const { kind, mirror } = f.inset, k = Math.min(1, tier.inset / width);
      const [w, h] = mirror ? [Math.round(width * k), Math.round(height * k)] : [Math.min(768, tier.inset), Math.min(768, tier.inset) * 9 / 16];
      viewTarget(Math.max(2, w), Math.max(2, Math.round(h)));
      // The painter works a little slower than life.
      if (kind !== viewKind || ++viewAge >= (mirror ? 1 : 4)) {
        draw({ ...f, held: null, ...f.inset, inset: null }, view.scene.fb, view.w, view.h, mirror);
        settle(view.scene, view.out, view.w, view.h);
        viewKind = kind;
        viewAge = 0;
      }
    } else viewKind = '';
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, noise);
    const n = tier.shade && f.grass ? lilies(f) && lilies.close : 0;
    const cube = shade(f, tier.shade && f.grass ? { close: n, sets: around(f), common: { uCam: f.cam.pos, uTime: f.time, uL: new Float32Array([...f.lights[0], 0, 0, 0, 0, 0, 0, 0, 0]), uNoise: 0, uPixel: 0 } } : null);
    draw(f, scene.fb, width, height, null, cube);

    // ---------------------------------------------------------------- post
    settle(scene, resolved, width, height);
    gl.bindVertexArray(emptyVao);
    let src = resolved;
    chain.forEach((dst, i) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fb);
      gl.viewport(0, 0, dst.w, dst.h);
      gl.bindTexture(gl.TEXTURE_2D, src.tex);
      fullscreen(programs.down, { uTex: 0, uTexel: [1 / src.w, 1 / src.h], uFirst: i ? 0 : 1, uPale: f.pale });
      src = dst;
    });
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = chain.length - 2; i >= 0; i--) {
      const from = chain[i + 1], to = chain[i];
      gl.bindFramebuffer(gl.FRAMEBUFFER, to.fb);
      gl.viewport(0, 0, to.w, to.h);
      gl.bindTexture(gl.TEXTURE_2D, from.tex);
      fullscreen(programs.up, { uTex: 0, uTexel: [1 / from.w, 1 / from.h], uGain: 0.72 });
    }
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, chain[0].tex);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, resolved.tex);
    fullscreen(programs.final, {
      uTex: 0, uBloom: 1, uSize: [width, height], uSeed: (f.time * 7.13) % 1, uGrain: f.grain, uGlow: f.glow, uVignette: f.vignette, uFade: f.fade,
    });
  }

  /** Fetches the finest detail, and puts it in place a little at a time. */
  let gone = false;
  const detail = (async () => {
    for (const name of FINE) {
      if (gone || tier === TIERS.low) return;
      const more = await loadPack(file(`${name}-fine.bin`));
      for (const [k, fine] of Object.entries(more)) {
        if (gone) return;
        models[k].redo(fine);
        await new Promise((ok) => setTimeout(ok, 30));
      }
    }
  })();
  detail.catch((e) => console.warn('The finest detail did not come:', e)); // the walk goes on without it

  return {
    render, adapt, detail,
    /** For when the graphics card has let go: nothing of this can be used any more, and another takes its place. */
    stop() { gone = true; },
    get size() { return [width, height]; },
    get stats() { return { width, height, scale, tier: Object.keys(TIERS).find((k) => TIERS[k] === tier), bays: [...counts], furry: [...furry] }; },
  };
}
