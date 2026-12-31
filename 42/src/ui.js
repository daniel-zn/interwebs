// The few words on screen: captions, what your hand would do, and the job card.
import { FEATURES } from './beasts.js';
import { VOICE } from './entries.js';
import { JOBS } from './state.js';

const $ = (id) => document.getElementById(id);

export class UI {
  constructor() {
    this.card = $('card');
    this.list = $('jobs');
    this.list.replaceChildren(...JOBS.map((j, i) => {
      const li = document.createElement('li');
      li.innerHTML = '<span class="n"></span><span class="what"></span><span class="mark" aria-hidden="true">PASSED</span>';
      li.querySelector('.n').textContent = i || '–';
      li.querySelector('.what').textContent = j.name;
      li.querySelector('.mark').style.setProperty('--tilt', `${((i * 37) % 11) - 6}deg`);
      return li;
    }));
    this.peek = 0;
    this.open = false;
    this.last = {};
  }

  set(id, text) {
    if (this.last[id] === text) return;
    this.last[id] = text;
    const el = $(id);
    el.textContent = text;
    el.classList.toggle('on', !!text);
  }

  caption(name, text) {
    this.set('who', name ?? '');
    this.set('said', text ?? '');
    $('caption').classList.toggle('on', !!text);
    $('caption').classList.toggle('book', name === VOICE.name);
  }

  /** The long arm's tools, along the bottom. Nothing in `o` puts them away. */
  tools(o) {
    const el = $('tools');
    el.hidden = !o;
    document.body.classList.toggle('shaping', !!o);
    if (!o) return;
    [...el.querySelectorAll('[data-tool]')].forEach((b, i) => {
      b.setAttribute('aria-pressed', String(i === o.tool));
      if (i === o.tool) this.set('tool-note', o.full ? 'That’s as much as one world will take. Rub something out.' : b.dataset.note);
    });
    this.set('tool-size', `${o.size} across`);
    el.style.setProperty('--wide', o.wide.toFixed(3));
    $('tool-undo').disabled = !o.some;
    this.set('tool-done', o.car ? 'Put it away' : 'That’ll do');
  }

  /** The seven questions an animal has to answer. Nothing in `o` puts them away. */
  maker(o) {
    const el = $('maker'), list = $('wheels');
    el.hidden = !o;
    document.body.classList.toggle('making', !!o);
    if (!o) return;
    if (!list.children.length) {
      list.replaceChildren(...FEATURES.map((f, i) => {
        const li = document.createElement('li'), b = document.createElement('b'), s = document.createElement('span');
        b.textContent = f.name;
        const arrow = (by, t, label) => {
          const a = document.createElement('button');
          a.type = 'button';
          a.textContent = t;
          a.dataset.wheel = i;
          a.dataset.by = by;
          a.setAttribute('aria-label', `${f.name}: ${label}`);
          return a;
        };
        li.append(b, arrow(-1, '‹', 'back'), s, arrow(1, '›', 'on'));
        return li;
      }));
    }
    [...list.children].forEach((li, i) => {
      li.classList.toggle('now', i === o.at);
      li.querySelector('span').textContent = FEATURES[i].options[o.recipe[FEATURES[i].id]];
    });
  }

  note(title, text) {
    this.set('note-title', title ?? '');
    this.set('note-text', text ?? '');
    $('note').classList.toggle('on', !!text);
  }

  prompt(key, text) {
    this.set('prompt-text', text ?? '');
    this.set('prompt-key', text ? key : '');
    $('prompt').classList.toggle('on', !!text);
    const b = $('use');
    if (this.lastUse !== text) {
      this.lastUse = text;
      b.textContent = text || 'Use';
      b.classList.toggle('on', !!text);
    }
  }

  next(text, way) {
    this.set('next-text', text);
    this.set('next-way', way);
    $('next').classList.toggle('empty', !text);
  }

  jobs(shift, stamped) {
    [...this.list.children].forEach((li, i) => {
      li.classList.toggle('done', i < shift.job);
      li.classList.toggle('now', i === shift.job);
      li.classList.toggle('fresh', JOBS[i].id === stamped);
    });
    if (stamped) this.peek = 3.6;
    this.showCard();
  }

  toggleCard(on = !this.open) {
    this.open = on;
    this.peek = 0;
    this.showCard();
  }

  showCard() {
    this.card.classList.toggle('on', this.open || this.peek > 0);
  }

  title(text, sub = '') {
    this.set('place', text);
    this.set('place-sub', sub);
    clearTimeout(this.clear);
    if (text) this.clear = setTimeout(() => this.title(''), 5200);
  }

  update(dt) {
    if (this.peek > 0) {
      this.peek -= dt;
      if (this.peek <= 0) this.showCard();
    }
  }
}
