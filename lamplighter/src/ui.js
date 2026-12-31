// The little there is on screen besides the picture.
const $ = (id) => document.getElementById(id);

export function createUI(input) {
  const line = $('line'), hint = $('hint'), lamps = $('lamps'), place = $('place');
  let lineTimer, lampTimer, hintTimer, placeTimer;
  // What has been noticed is remembered from one walk to the next.
  const KEY = 'lamplighter.noticed', WALK = 'lamplighter.walk';
  let known = [];
  try {
    known = JSON.parse(localStorage.getItem(KEY)) ?? [];
    if (!Array.isArray(known)) known = [];
  } catch { /* nothing kept */ }
  for (let i = 0; i < 7; i++) lamps.append(document.createElement('li'));

  const ui = {
    line(text, seconds, delay = 0) {
      clearTimeout(lineTimer);
      line.classList.remove('on');
      lineTimer = setTimeout(() => {
        line.textContent = text;
        line.classList.add('on');
        lineTimer = setTimeout(() => line.classList.remove('on'), seconds * 1000);
      }, delay * 1000 + 60);
    },
    /** Black words, on the other side of the door. */
    pale(on) {
      document.body.classList.toggle('pale', on);
    },
    place(name) {
      clearTimeout(placeTimer);
      place.textContent = name;
      place.classList.add('on');
      placeTimer = setTimeout(() => place.classList.remove('on'), 5200);
    },
    noticed(list) {
      const seen = list.filter((c) => c.seen || known.includes(c.id));
      known = seen.map((c) => c.id);
      try {
        localStorage.setItem(KEY, JSON.stringify(known));
      } catch { /* not kept */ }
      for (const box of document.querySelectorAll('.noticed')) {
        box.hidden = !seen.length;
        box.querySelector('.count').textContent = seen.length === list.length ? 'You noticed everything' : `Noticed, ${seen.length} of ${list.length}`;
        const items = (dark) => list.filter((c) => !!c.dark === dark).map((c) => {
          const li = document.createElement('li'), found = known.includes(c.id);
          li.textContent = found ? c.name : '· · ·';
          if (!found) li.setAttribute('aria-label', 'Not noticed yet');
          li.classList.toggle('missed', !found);
          return li;
        });
        box.querySelector('ul').replaceChildren(...items(false));
        box.querySelector('ul.unlit').replaceChildren(...items(true));
      }
    },
    hint(text, seconds) {
      clearTimeout(hintTimer);
      hint.textContent = text;
      hint.classList.add('on');
      hintTimer = setTimeout(() => hint.classList.remove('on'), seconds * 1000);
    },
    lamps(states) {
      lamps.hidden = false;
      requestAnimationFrame(() => lamps.classList.add('on'));
      [...lamps.children].forEach((li, i) => li.classList.toggle('lit', states[i]));
      lamps.setAttribute('aria-label', `Lamps lit: ${states.filter(Boolean).length} of 7`);
      clearTimeout(lampTimer);
      lampTimer = setTimeout(() => lamps.classList.remove('on'), 6500);
    },
    begin() {
      $('title').classList.add('gone');
      document.body.classList.add('playing');
    },
    walking() {
      $('menu').hidden = !input.touch;
      ui.hint(input.touch
        ? 'Drag on the left to walk, on the right to look. Hold the lantern to raise it'
        : 'W A S D to walk, mouse to look, hold click to raise the lantern', 9);
    },
    /** How to put the lantern out, and what for. */
    teach(what) {
      const how = input.touch ? 'Tap the lantern' : input.padded ? 'X' : 'F or right click';
      if (what === 'douse') ui.hint(input.touch ? 'Tap the lantern to put it out' : `${how} puts the lantern out`, 9);
      if (what === 'light') ui.hint(input.touch ? 'Tap it again to light it' : `${how} lights it again`, 7);
      if (what === 'flame') ui.hint(input.touch ? 'The lamp needs a flame. Tap the lantern to light it' : `The lamp needs a flame. ${how} lights yours`, 6);
    },
    /** The way you walked, kept in this browser, so that it can be shown to you next time. */
    keep(track) {
      try {
        localStorage.setItem(WALK, JSON.stringify(track.map((t) => Math.round(t * 10))));
      } catch { /* not kept */ }
    },
    recall() {
      try {
        const track = JSON.parse(localStorage.getItem(WALK));
        return Array.isArray(track) && track.length > 100 && track.every((t) => Math.abs(t) < 40) ? track.map((t) => t / 10) : null;
      } catch {
        return null;
      }
    },
    ending(list, away) {
      line.classList.remove('on');
      $('last').textContent = away ? 'You left it burning.' : known.includes('eyes') ? 'You took your turn.' : 'It could have ended another way.';
      if (list) ui.noticed(list);
      const e = $('ending');
      document.exitPointerLock?.(); // or the button could never be clicked
      $('menu').hidden = true;
      e.hidden = false;
      e.classList.add('faint');
      setTimeout(() => e.classList.remove('faint'), 60);
      document.body.classList.remove('playing');
    },
    reset() {
      for (const el of [line, hint, lamps, place]) el.classList.remove('on');
      clearTimeout(lineTimer);
      clearTimeout(lampTimer);
      clearTimeout(hintTimer);
      clearTimeout(placeTimer);
      lamps.hidden = true;
      lamps.setAttribute('aria-label', 'Lamps lit');
      for (const li of lamps.children) li.classList.remove('lit');
      $('ending').hidden = true;
      $('menu').hidden = true;
      $('title').classList.remove('gone');
      document.body.classList.remove('playing');
    },
  };
  return ui;
}
