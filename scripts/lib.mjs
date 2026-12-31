// Shared helpers for the site scripts.
import { readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';

export const ROOT = join(import.meta.dirname, '..');
/** The arcade's words on the landing page name every game, up to this many; past it, one fewer than this and how many more. */
export const NAMED = 12;
export const COVER_NAMES = ['cover.png', 'cover.webp', 'cover.jpg', 'cover.gif', 'cover.svg'];

export async function exists(path) {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

// Folders at the top of the repo that are never projects (and, inside a
// project, the dev-only files and folders the build leaves out).
export const NOT_PROJECTS = ['dist', 'node_modules', 'scripts', 'tools', 'tests', 'test-results'];

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };
/** Text from HTML source: entities decoded, so the build can escape it exactly once. */
const decode = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
  if (e[0] !== '#') return ENTITIES[e.toLowerCase()] ?? m;
  const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1));
  return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m;
});

const meta = (html, name) =>
  decode(html.match(new RegExp(`<meta\\s+name="${name}"\\s+content="([^"]*)"`, 'i'))?.[1].trim() ?? '');

/** Every top-level folder with an index.html is a project. */
export async function findProjects() {
  const entries = await readdir(ROOT, { withFileTypes: true });
  const projects = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || /^[._]/.test(entry.name) || NOT_PROJECTS.includes(entry.name)) continue;
    const dir = join(ROOT, entry.name);
    const index = join(dir, 'index.html');
    if (!(await exists(index))) continue;
    const html = await readFile(index, 'utf8');
    let cover = null;
    for (const name of COVER_NAMES) {
      if (await exists(join(dir, name))) {
        cover = name;
        break;
      }
    }
    const order = meta(html, 'interwebs:order');
    projects.push({
      slug: entry.name,
      dir,
      title: decode(html.match(/<title>([^<]*)<\/title>/i)?.[1].trim() ?? '') || entry.name,
      description: meta(html, 'description'),
      kind: meta(html, 'interwebs:kind') || 'Experience',
      // A game that's on the landing page too, not only in the arcade.
      landing: meta(html, 'interwebs:landing') === 'yes',
      accent: meta(html, 'interwebs:accent') || meta(html, 'theme-color'),
      // Projects with an order come first (lower first), then the rest by title.
      order: order !== '' && Number.isFinite(Number(order)) ? Number(order) : Infinity,
      cover,
    });
  }
  return sortProjects(projects);
}

// Projects first by order (lower first), then the rest by title.
export const sortProjects = (list) => list.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));

/**
 * Mounted projects: they live in their own repo and Worker and are served at /<folder>/ through a service
 * binding (see worker.js). _mounts/mounts.json describes their cards; _mounts/<folder>.<ext> is the cover.
 * An entry with "card": false is served without a card.
 */
export async function findMounts() {
  const table = JSON.parse(await readFile(join(ROOT, '_mounts', 'mounts.json'), 'utf8'));
  const files = await readdir(join(ROOT, '_mounts'));
  return Object.entries(table).map(([slug, m]) => ({
    slug,
    binding: m.binding,
    // "card": false serves the folder without listing it anywhere.
    card: m.card !== false,
    title: m.title || slug,
    description: m.description || '',
    kind: m.kind || 'Experience',
    landing: m.landing === true,
    accent: m.accent || '',
    order: Number.isFinite(m.order) ? m.order : Infinity,
    coverFile: COVER_NAMES.map((n) => n.replace('cover', slug)).find((n) => files.includes(n)) ?? null,
  }));
}
