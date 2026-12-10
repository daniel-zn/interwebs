// Local persistence for level stars, best scores, and player settings.
const KEY = 'alley-sling-v1';

const defaults = () => ({
  levels: {}, // { [levelId]: { stars: 0..3, score: number } }
  settings: {
    muted: false,
    reducedMotion: null,
  },
});

export function loadStore() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaults();
    const parsed = JSON.parse(raw);
    return {
      levels: parsed?.levels && typeof parsed.levels === 'object' ? parsed.levels : {},
      settings: {
        muted: !!parsed?.settings?.muted,
        reducedMotion: typeof parsed?.settings?.reducedMotion === 'boolean' ? parsed.settings.reducedMotion : null,
      },
    };
  } catch {
    return defaults();
  }
}

export function saveStore(store) {
  try {
    localStorage.setItem(KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota or private-mode failures.
  }
}

export function recordLevelResult(store, levelId, score, stars) {
  const prev = store.levels[levelId] || { stars: 0, score: 0 };
  const isNewBest = score > prev.score;
  store.levels[levelId] = {
    stars: Math.max(prev.stars, stars),
    score: Math.max(prev.score, score),
  };
  saveStore(store);
  return { isNewBest, bestScore: store.levels[levelId].score, bestStars: store.levels[levelId].stars };
}

export function totalStars(store) {
  return Object.values(store.levels).reduce((sum, entry) => sum + (entry?.stars || 0), 0);
}
