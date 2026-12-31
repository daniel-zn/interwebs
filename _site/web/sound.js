// What it sounds like out there, off until it's asked for: rain, the sign's transformer humming, thunder a way off.
let audio = null, out = null, on = false, hiss = null;

/** A few seconds of noise to make everything else from. */
function noise(seconds) {
  const buffer = audio.createBuffer(1, audio.sampleRate * seconds, audio.sampleRate), data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}
/** Noise through a filter, into the mix. Returns its volume. */
function through(type, frequency, q, loop) {
  const from = audio.createBufferSource(), filter = audio.createBiquadFilter(), loud = audio.createGain();
  from.buffer = hiss;
  from.loop = loop;
  [filter.type, filter.frequency.value, filter.Q.value] = [type, frequency, q];
  loud.gain.value = 0; // silent until it's told otherwise
  from.connect(filter).connect(loud).connect(out);
  from.start(0, Math.random() * 2);
  return { from, filter, loud: loud.gain };
}

export function sound(want) {
  on = want;
  if (on && !audio) {
    if (navigator.audioSession) navigator.audioSession.type = 'playback'; // iPhones: even with the silent switch on
    audio = new AudioContext();
    out = audio.createGain();
    out.gain.value = 0;
    out.connect(audio.createDynamicsCompressor()).connect(audio.destination);
    hiss = noise(4);
    // Rain: a near patter and a low wash behind it.
    through('highpass', 2600, 0.3, true).loud.value = 0.035;
    through('bandpass', 420, 0.5, true).loud.value = 0.075;
    for (const [frequency, loud] of [[120, 0.010], [240, 0.006], [360, 0.003]]) {
      const tone = audio.createOscillator(), gain = audio.createGain();
      [tone.type, tone.frequency.value, gain.gain.value] = ['triangle', frequency, loud];
      tone.connect(gain).connect(out);
      tone.start();
    }
  }
  if (!audio) return;
  if (on) audio.resume();
  const at = audio.currentTime;
  out.gain.cancelScheduledValues(at);
  out.gain.setTargetAtTime(on ? 1 : 0, at, on ? 0.5 : 0.08);
  if (!on) setTimeout(() => on || audio.suspend(), 600);
}
// Rain in a tab nobody's looking at is only a noise from nowhere.
document.addEventListener('visibilitychange', () => {
  if (on) document.hidden ? audio.suspend() : audio.resume();
});

/** A tube cutting out and catching again, over this many seconds. */
export function crackle(seconds) {
  if (!on || !audio) return;
  const { from, loud } = through('bandpass', 3100, 1.4, false), at = audio.currentTime;
  for (let t = 0; t < seconds; t += 0.03 + Math.random() * 0.06) {
    loud.setValueAtTime(0.10 + Math.random() * 0.16, at + t);
    loud.setTargetAtTime(0, at + t + 0.008, 0.012);
  }
  from.stop(at + seconds + 0.2);
}

/** Thunder, a moment after the light. */
export function thunder() {
  if (!on || !audio) return;
  const { from, filter, loud } = through('lowpass', 260, 0.2, true), at = audio.currentTime + 0.7;
  loud.setValueAtTime(0, at);
  loud.linearRampToValueAtTime(0.75, at + 0.12);
  loud.setTargetAtTime(0.34, at + 0.2, 0.25);
  loud.setTargetAtTime(0, at + 1.3, 1.1);
  filter.frequency.setTargetAtTime(70, at + 0.3, 1.2);
  from.stop(at + 7);
}
