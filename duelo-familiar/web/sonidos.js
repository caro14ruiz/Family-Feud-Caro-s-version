// Todos los sonidos se sintetizan aquí con Web Audio: no hay archivos de audio.
const Sonido = (() => {
  let ac, sal, bus, ruido;
  const listo = () => ac?.state === 'running';
  async function activar() {
    if (!ac) {
      // En iPhone, que suene aunque el interruptor esté en silencio
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
      ac = new (window.AudioContext || window.webkitAudioContext)();
      sal = ac.createDynamicsCompressor(); sal.connect(ac.destination); nuevoBus();
      ac.onstatechange = () => api.alCambiar?.();
      ruido = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
      const d = ruido.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    await ac.resume(); return listo();
  }
  function nuevoBus() { bus = ac.createGain(); bus.gain.value = .9; bus.connect(sal); }
  function callar() { if (!ac) return; const b = bus; b.gain.setTargetAtTime(0, ac.currentTime, .04); setTimeout(() => b.disconnect(), 400); nuevoBus(); }
  // Nota: frecuencia, inicio (s), duración, volumen, forma de onda, frecuencia final
  function nota(f, t, d, v = .3, w = 'triangle', f2) {
    const o = ac.createOscillator(), g = ac.createGain(), t0 = ac.currentTime + t;
    o.type = w; o.frequency.setValueAtTime(f, t0); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + d);
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(v, t0 + .008); g.gain.exponentialRampToValueAtTime(.0008, t0 + d);
    o.connect(g).connect(bus); o.start(t0); o.stop(t0 + d + .02);
  }
  function golpe(t, d, v, f = 1800, q = .8, tipo = 'bandpass') {
    const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(), t0 = ac.currentTime + t;
    s.buffer = ruido; b.type = tipo; b.frequency.value = f; b.Q.value = q;
    g.gain.setValueAtTime(v, t0); g.gain.exponentialRampToValueAtTime(.0008, t0 + d);
    s.connect(b).connect(g).connect(bus); s.start(t0, Math.random()); s.stop(t0 + d + .02);
  }
  const N = n => 440 * 2 ** ((n - 69) / 12);
  const metal = (n, t, d, v = .16) => { nota(N(n), t, d, v, 'sawtooth'); nota(N(n) * 1.004, t, d, v * .7, 'square'); };
  const S = {
    bien() { [[84, 0], [88, .09], [91, .18]].forEach(([n, t]) => { nota(N(n), t, 1, .34, 'sine'); nota(N(n) * 2.76, t, .35, .09, 'sine'); }); },
    mal() { // zumbador grave
      [98, 104, 147].forEach(f => { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
        o.type = 'sawtooth'; o.frequency.value = f; g.gain.setValueAtTime(.3, t); g.gain.setValueAtTime(.3, t + .75);
        g.gain.linearRampToValueAtTime(0, t + .88); o.connect(g).connect(bus); o.start(t); o.stop(t + .9); }); },
    timbre() { for (let i = 0; i < 5; i++) { nota(1568, i * .07, .12, .3, 'square'); nota(2093, i * .07 + .035, .1, .22, 'square'); } },
    redoble() { for (let t = 0; t < 2.6; t += .045) golpe(t, .07, .12 + t * .16, 900, .6); golpe(2.65, 1.3, .7, 6000, .3, 'highpass'); nota(110, 2.65, .5, .6, 'sine', 45); },
    aplausos() { for (let i = 0; i < 260; i++) { const t = Math.random() * 3.6; golpe(t, .05, .3 * Math.sin(Math.PI * Math.min(1, (t + .5) / 4.1)) * Math.random() + .02, 900 + Math.random() * 1600, 1.4); } },
    fanfarria() { [[67, 0, .16], [72, .16, .16], [76, .32, .16], [79, .48, .4], [76, .9, .16], [79, 1.06, 1.3]].forEach(([n, t, d]) => { metal(n, t, d + .12); metal(n - 12, t, d + .12, .1); });
      [72, 76, 84].forEach(n => metal(n, 1.06, 1.5, .09)); golpe(1.06, 1.4, .4, 6000, .3, 'highpass'); },
    tema() { // melodía original en 6/8, dos vueltas
      const m = [72, 76, 79, 81, 79, 76, 74, 77, 81, 83, 81, 77, 76, 79, 84, 83, 81, 79, 77, 76, 74, 72, 0, 72], b = [48, 53, 48, 43], p = .155;
      for (let v = 0; v < 2; v++) m.forEach((n, i) => { const t = (v * 24 + i) * p; if (n) { metal(n, t, .2, .1); nota(N(n + 12), t, .25, .1); }
        if (i % 3 === 0) { nota(N(b[i / 6 | 0]) , t, .3, .4, 'triangle'); golpe(t, .06, .2, 300, .7); } else golpe(t, .04, .13, 7000, .5, 'highpass'); });
      [72, 76, 79, 84].forEach(n => metal(n, 48 * p, .9, .1)); },
    triste() { [[62, 0], [61, .38], [60, .76]].forEach(([n, t]) => metal(n, t, .42)); nota(N(59), 1.14, 1.3, .24, 'sawtooth', N(55)); },
    risas() { for (let v = 0; v < 7; v++) { const f = 170 + Math.random() * 260, o = Math.random() * .4, k = .13 + Math.random() * .05;
      for (let i = 0; i < 10; i++) { const g = .1 * (1 - i / 11); nota(f * (1.25 - i * .03), o + i * k, .1, g, 'sawtooth', f * .85); golpe(o + i * k, .07, g, 1100 + f, 3); } } },
    puntos() { for (let i = 0; i < 14; i++) nota(N(72 + i), i * .055, .12, .2, 'square'); nota(N(88), .8, .9, .3, 'sine'); },
    armado() { nota(660, 0, .12, .25); nota(990, .12, .2, .25); },
    pregunta() { golpe(0, .35, .25, 1200, .6); nota(300, 0, .3, .2, 'sine', 900); },
    cambio() { golpe(0, .3, .2, 700, .6); },
    tic() { golpe(0, .03, .5, 2600, 4); nota(1200, 0, .04, .2, 'square'); }
  };
  const VOL = { aplausos: 3.2, redoble: 2.2, risas: 1.8, triste: 1.3 };
  const api = { activar, listo, callar, tocar: n => { if (!listo() || !S[n]) return;
    if (!VOL[n]) return S[n]();
    const base = bus, g = ac.createGain(); g.gain.value = VOL[n]; g.connect(base); bus = g; try { S[n](); } finally { bus = base; } } };
  return api;
})();
