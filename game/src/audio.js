// All sound is synthesised with WebAudio at run time: no audio files, no network.
// The context is created on the first user gesture (browsers block audio before that).

export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let crackleTimer = null;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    } catch {
      return false;
    }
    return true;
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (!ensure() || muted) return;
    try {
      const t0 = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
      gain.gain.setValueAtTime(vol || 0.15, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      osc.connect(gain);
      gain.connect(master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch {
      // Sound is decoration: never let it break the game.
    }
  }

  function noise(dur, vol, lowpass) {
    if (!ensure() || muted) return;
    try {
      const t0 = ctx.currentTime;
      const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(vol || 0.2, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      let node = src;
      if (lowpass) {
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = lowpass;
        src.connect(filter);
        node = filter;
      }
      node.connect(gain);
      gain.connect(master);
      src.start(t0);
    } catch {
      // Sound is decoration.
    }
  }

  return {
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
    chop() {
      noise(0.08, 0.25, 900);
      tone(180, 0.07, 'triangle', 0.12, 90);
    },
    pickup() {
      tone(660, 0.09, 'sine', 0.14, 990);
    },
    eat() {
      tone(320, 0.08, 'triangle', 0.14, 240);
      setTimeout(() => tone(280, 0.08, 'triangle', 0.12, 200), 90);
    },
    build() {
      noise(0.12, 0.2, 1200);
      tone(220, 0.12, 'square', 0.07, 330);
    },
    swing() {
      noise(0.1, 0.1, 2400);
    },
    hit() {
      tone(140, 0.1, 'sawtooth', 0.16, 70);
      noise(0.06, 0.16, 700);
    },
    hurt() {
      tone(200, 0.18, 'sawtooth', 0.2, 60);
    },
    growl() {
      tone(75, 0.5, 'sawtooth', 0.12, 55);
      tone(110, 0.4, 'square', 0.05, 80);
    },
    wolfDie() {
      tone(300, 0.25, 'sawtooth', 0.12, 60);
    },
    cook() {
      tone(520, 0.12, 'sine', 0.12, 780);
    },
    win() {
      [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.22, 'triangle', 0.16), i * 130));
    },
    lose() {
      [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'triangle', 0.14), i * 160));
    },
    night() {
      tone(196, 0.5, 'sine', 0.1, 147);
    },
    dawn() {
      tone(262, 0.4, 'sine', 0.1, 392);
    },
    /** Start/stop the campfire crackle loop (one interval, shared). */
    setCrackle(on) {
      if (on && !crackleTimer) {
        crackleTimer = setInterval(() => {
          if (!muted && Math.random() < 0.6) noise(0.05 + Math.random() * 0.05, 0.05 + Math.random() * 0.06, 3000);
        }, 260);
      } else if (!on && crackleTimer) {
        clearInterval(crackleTimer);
        crackleTimer = null;
      }
    },
  };
}
