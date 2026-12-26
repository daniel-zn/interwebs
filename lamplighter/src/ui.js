// The little there is on screen besides the picture.
const $ = (id) => document.getElementById(id);

export function createUI(input) {
  const line = $('line'), hint = $('hint'), lamps = $('lamps');
  let lineTimer, lampTimer, hintTimer;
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
    ending() {
      const e = $('ending');
      document.exitPointerLock?.(); // or the button could never be clicked
      $('menu').hidden = true;
      e.hidden = false;
      e.classList.add('faint');
      setTimeout(() => e.classList.remove('faint'), 60);
      document.body.classList.remove('playing');
    },
    reset() {
      for (const el of [line, hint, lamps]) el.classList.remove('on');
      clearTimeout(lineTimer);
      clearTimeout(lampTimer);
      clearTimeout(hintTimer);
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
