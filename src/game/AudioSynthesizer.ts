// ============================================================================
//  AudioSynthesizer — 100 % Web Audio API (aucun fichier .mp3 / .wav)
//   • Nappe : vent + crépitement de cheminée (bruit rose filtré) + carillon de
//     boîte à musique lent, mineur et légèrement désaccordé.
//   • Tenseur dynamique : battement de cœur 60 Hz en double impulsion dès 20 %
//     de suspicion, de 60 à 140 BPM à l'approche de l'alerte.
//   • Bruitages : interrupteur, parquet, papier, aboiement, ricanement…
// ============================================================================

export class AudioSynthesizer {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private musicVolumeNode: GainNode | null = null;
  private sfxVolumeNode: GainNode | null = null;
  private fireGain!: GainNode;
  private reverbSend!: GainNode;
  private noiseBuf!: AudioBuffer;
  private pinkBuf!: AudioBuffer;
  muted = false;
  musicVolume = 0.7;
  sfxVolume = 0.85;
  private tension = 0;
  private alertMode = false;
  private nextBeat = 0;
  private nextNote = 0;
  private nextPop = 0;
  private nextPad = 0;
  private padCount = 0;
  private noteIdx = 3;
  private fireProx = 0;

  /** Doit être appelé depuis un geste utilisateur (clic sur « Entrer »). */
  init(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const c = new AC();
    this.ctx = c;
    this.master = c.createGain();
    this.master.gain.value = this.muted ? 0 : 0.85;
    const comp = c.createDynamicsCompressor();
    this.master.connect(comp);
    comp.connect(c.destination);
    this.sfxBus = c.createGain(); this.sfxBus.gain.value = 0.9;
    this.sfxVolumeNode = c.createGain(); this.sfxVolumeNode.gain.value = this.sfxVolume;
    this.sfxBus.connect(this.sfxVolumeNode); this.sfxVolumeNode.connect(this.master);
    this.musicBus = c.createGain(); this.musicBus.gain.value = 1;
    this.musicVolumeNode = c.createGain(); this.musicVolumeNode.gain.value = this.musicVolume;
    this.musicBus.connect(this.musicVolumeNode); this.musicVolumeNode.connect(this.master);

    // réverbération convolutive à réponse impulsionnelle générée
    const conv = c.createConvolver();
    const len = Math.floor(c.sampleRate * 2.4);
    const ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
    }
    conv.buffer = ir;
    this.reverbSend = c.createGain(); this.reverbSend.gain.value = 0.5;
    this.reverbSend.connect(conv);
    const rv = c.createGain(); rv.gain.value = 0.55;
    conv.connect(rv); rv.connect(this.master);

    // buffers de bruit
    this.noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const nd = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.pinkBuf = c.createBuffer(1, c.sampleRate * 4, c.sampleRate);
    const pd = this.pinkBuf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < pd.length; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856;
      b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
      pd[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    }

    // nappe : crépitement continu (grondement grave) + vent
    const fire = c.createBufferSource(); fire.buffer = this.pinkBuf; fire.loop = true;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520;
    this.fireGain = c.createGain(); this.fireGain.gain.value = 0.16;
    fire.connect(lp); lp.connect(this.fireGain); this.fireGain.connect(this.musicBus);
    fire.start();
    const wind = c.createBufferSource(); wind.buffer = this.pinkBuf; wind.loop = true; wind.playbackRate.value = 0.6;
    const wbp = c.createBiquadFilter(); wbp.type = 'bandpass'; wbp.frequency.value = 380; wbp.Q.value = 0.7;
    const wg = c.createGain(); wg.gain.value = 0.07;
    const lfo = c.createOscillator(); lfo.frequency.value = 0.09;
    const lfoG = c.createGain(); lfoG.gain.value = 0.05;
    lfo.connect(lfoG); lfoG.connect(wg.gain); lfo.start();
    wind.connect(wbp); wbp.connect(wg); wg.connect(this.musicBus); wind.start();

    this.nextNote = c.currentTime + 1.2;
    this.nextPop = c.currentTime + 0.3;
    this.nextPad = c.currentTime + 2.4;
    this.padCount = 0;
  }

  /** Volumes Musique et Effets separes, bornes entre 0 et 1, et sourdine. */
  setVolumes(music: number, sfx: number, muted = this.muted): void {
    const unit = (value: number, fallback: number) => (Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : fallback);
    this.musicVolume = unit(Number(music), this.musicVolume);
    this.sfxVolume = unit(Number(sfx), this.sfxVolume);
    this.muted = Boolean(muted);
    if (this.ctx) {
      const t = this.ctx.currentTime;
      this.musicVolumeNode?.gain.setTargetAtTime(this.musicVolume, t, 0.04);
      this.sfxVolumeNode?.gain.setTargetAtTime(this.sfxVolume, t, 0.04);
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.85, t, 0.04);
    }
  }

  setMuted(m: boolean): void {
    this.setVolumes(this.musicVolume, this.sfxVolume, m);
  }
  toggleMute(): boolean { this.setMuted(!this.muted); return this.muted; }

  suspend(): void { void this.ctx?.suspend(); }
  resume(): void { void this.ctx?.resume(); }

  dispose(): void {
    const c = this.ctx;
    this.ctx = null;
    if (c) void c.close().catch(() => {});
  }

  /** suspicion maximale (0..1) + alerte rouge : pilote le cœur et l'ambiance. */
  setTension(t: number, alert: boolean, fireProximity = 0): void {
    this.tension = t;
    this.alertMode = alert;
    this.fireProx = fireProximity;
  }

  /** Planificateur à anticipation, appelé à chaque frame. */
  update(): void {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    const now = c.currentTime;

    // battement de cœur
    if (this.tension > 0.2 || this.alertMode) {
      const k = this.alertMode ? 1 : Math.min(1, (this.tension - 0.2) / 0.8);
      const bpm = 60 + 80 * k;
      if (this.nextBeat < now) this.nextBeat = now + 0.02;
      while (this.nextBeat < now + 0.12) {
        this.heartbeat(this.nextBeat, k);
        this.nextBeat += 60 / bpm;
      }
    } else {
      this.nextBeat = 0;
    }

    // craquements du feu
    if (this.nextPop < now) this.nextPop = now;
    while (this.nextPop < now + 0.1) {
      this.pop(this.nextPop);
      this.nextPop += 0.03 - Math.log(1 - Math.random()) * 0.16;
    }
    this.fireGain.gain.setTargetAtTime(0.12 + this.fireProx * 0.2, now, 0.3);

    // boîte à musique
    if (this.nextNote < now) this.nextNote = now + 0.2;
    while (this.nextNote < now + 0.15) {
      if (Math.random() > 0.12) this.musicNote(this.nextNote);
      this.nextNote += this.alertMode ? 0.75 : 1.2 + Math.random() * 1.5;
    }
    // nappe grave et grelots lointains : enrichit la boite a musique sans masquer le tension
    if (this.nextPad < now) {
      this.pad(now + 0.05);
      if (this.padCount % 2 === 0) this.jingle(now + 1.1);
      this.padCount += 1;
      this.nextPad = now + 5.2;
    }
    const mt = this.alertMode ? 0.3 : 1 - this.tension * 0.55;
    this.musicBus.gain.setTargetAtTime(mt, now, 0.4);
  }

  // ------------------------------------------------------------ primitives
  private noise(buf: AudioBuffer, t: number, dur: number, off = 0): AudioBufferSourceNode {
    const s = this.ctx!.createBufferSource();
    s.buffer = buf;
    s.start(t, off % (buf.duration - dur - 0.01), dur);
    return s;
  }
  private env(g: AudioParam, t: number, peak: number, a: number, d: number): void {
    g.setValueAtTime(0.0001, t);
    g.linearRampToValueAtTime(peak, t + a);
    g.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  private osc(type: OscillatorType, f0: number, t: number, dur: number, f1?: number): OscillatorNode {
    const o = this.ctx!.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    o.start(t);
    o.stop(t + dur + 0.05);
    return o;
  }
  private send(n: AudioNode, amount: number): void {
    const g = this.ctx!.createGain();
    g.gain.value = amount;
    n.connect(g);
    g.connect(this.reverbSend);
  }

  // ----------------------------------------------------------- nappe sonore
  private pop(t: number): void {
    const c = this.ctx!;
    const s = this.noise(this.noiseBuf, t, 0.03 + Math.random() * 0.03, Math.random() * 1.5);
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1200 + Math.random() * 3800; bp.Q.value = 1.4;
    const g = c.createGain();
    this.env(g.gain, t, (0.04 + Math.random() * 0.1) * (0.5 + this.fireProx), 0.002, 0.03);
    s.connect(bp); bp.connect(g); g.connect(this.musicBus);
  }

  private musicNote(t: number): void {
    const c = this.ctx!;
    // gamme de la mineur harmonique (sol# sensible), cristalline
    const scale = [0, 2, 3, 5, 7, 8, 11, 12, 14, 15, 17, 19];
    this.noteIdx = Math.max(0, Math.min(scale.length - 1, this.noteIdx + Math.floor(Math.random() * 5) - 2));
    const f = 220 * Math.pow(2, scale[this.noteIdx] / 12) * (1 + (Math.random() - 0.5) * 0.018); // désaccord
    const g = c.createGain();
    this.env(g.gain, t, 0.07, 0.004, 2.8);
    const parts: Array<[number, number]> = [[1, 1], [3, 0.28], [4.02, 0.14], [6.1, 0.05]];
    parts.forEach(([m, a]) => {
      const o = this.osc('sine', f * m, t, 3);
      const og = c.createGain(); og.gain.value = a;
      o.connect(og); og.connect(g);
    });
    g.connect(this.musicBus);
    this.send(g, 0.9);
  }

  /** Nappe grave tenue : accord mineur doux qui enveloppe la boite a musique. */
  private pad(t: number): void {
    const c = this.ctx!;
    const chord = [110, 164.81, 220];
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.028, t + 1.2);
    g.gain.linearRampToValueAtTime(0.0001, t + 4.6);
    chord.forEach((freq, i) => {
      const o = this.osc(i % 2 === 0 ? 'sine' : 'triangle', freq * (1 + (i - 1) * 0.0015), t, 4.7);
      const og = c.createGain();
      og.gain.value = i === 0 ? 1 : 0.55;
      o.connect(og);
      og.connect(g);
    });
    g.connect(this.musicBus);
    this.send(g, 0.45);
  }

  /** Grelots cristallins tres discrets, toutes les deux nappes. */
  private jingle(t: number): void {
    const c = this.ctx!;
    [2093, 2637, 3136].forEach((freq, i) => {
      const o = this.osc('sine', freq * (1 + (Math.random() - 0.5) * 0.01), t + i * 0.16, 0.5);
      const g = c.createGain();
      this.env(g.gain, t + i * 0.16, 0.012, 0.005, 0.45);
      o.connect(g);
      g.connect(this.musicBus);
      this.send(g, 0.6);
    });
  }

  private heartbeat(t: number, k: number): void {
    const c = this.ctx!;
    const vol = 0.35 + 0.4 * k;
    [[0, 1], [0.17, 0.7]].forEach(([dt, v]) => {
      const tt = t + dt;
      const o = this.osc('sine', 78, tt, 0.16, 46);
      const g = c.createGain();
      this.env(g.gain, tt, vol * v, 0.008, 0.15);
      o.connect(g); g.connect(this.sfxBus);
      // harmonique à 120 Hz pour les petits haut-parleurs
      const o2 = this.osc('sine', 120, tt, 0.1, 70);
      const g2 = c.createGain();
      this.env(g2.gain, tt, vol * v * 0.3, 0.006, 0.09);
      o2.connect(g2); g2.connect(this.sfxBus);
    });
  }

  // -------------------------------------------------------------- bruitages
  click(): void {
    const c = this.ctx; if (!c) return;
    const t = c.currentTime;
    const o = this.osc('square', 1700, t, 0.03, 900);
    const g = c.createGain(); this.env(g.gain, t, 0.12, 0.001, 0.03);
    o.connect(g); g.connect(this.sfxBus);
    const s = this.noise(this.noiseBuf, t, 0.02);
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3000;
    const g2 = c.createGain(); this.env(g2.gain, t, 0.2, 0.001, 0.02);
    s.connect(hp); hp.connect(g2); g2.connect(this.sfxBus);
  }

  creak(): void {
    const c = this.ctx; if (!c) return;
    const t = c.currentTime;
    const o = c.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(80 + Math.random() * 25, t);
    o.frequency.linearRampToValueAtTime(150 + Math.random() * 30, t + 0.1);
    o.frequency.linearRampToValueAtTime(88, t + 0.28);
    const lfo = this.osc('sine', 38, t, 0.3); const lg = c.createGain(); lg.gain.value = 22;
    lfo.connect(lg); lg.connect(o.frequency);
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 5;
    const g = c.createGain(); this.env(g.gain, t, 0.2, 0.015, 0.3);
    o.start(t); o.stop(t + 0.4);
    o.connect(bp); bp.connect(g); g.connect(this.sfxBus);
    const s = this.noise(this.noiseBuf, t, 0.05);
    const g2 = c.createGain(); this.env(g2.gain, t, 0.14, 0.001, 0.05);
    s.connect(g2); g2.connect(this.sfxBus);
  }

  rustle(): void {
    const c = this.ctx; if (!c) return;
    const t = c.currentTime;
    for (let i = 0; i < 7; i++) {
      const tt = t + Math.random() * 0.4;
      const s = this.noise(this.noiseBuf, tt, 0.06, Math.random() * 1.5);
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 3000 + Math.random() * 3000; bp.Q.value = 0.9;
      const g = c.createGain(); this.env(g.gain, tt, 0.06 + Math.random() * 0.08, 0.004, 0.05);
      s.connect(bp); bp.connect(g); g.connect(this.sfxBus);
    }
  }

  bark(): void {
    const c = this.ctx; if (!c) return;
    const t0 = c.currentTime;
    [0, 0.26].forEach((dt, i) => {
      const t = t0 + dt;
      const o = this.osc('sawtooth', 200 - i * 25, t, 0.17, 100);
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1000;
      const bp = c.createBiquadFilter(); bp.type = 'peaking'; bp.frequency.value = 650; bp.gain.value = 9;
      const g = c.createGain(); this.env(g.gain, t, 0.36, 0.01, 0.18);
      o.connect(lp); lp.connect(bp); bp.connect(g); g.connect(this.sfxBus);
      this.send(g, 0.25);
      const s = this.noise(this.noiseBuf, t, 0.08);
      const nb = c.createBiquadFilter(); nb.type = 'bandpass'; nb.frequency.value = 600; nb.Q.value = 1.5;
      const g2 = c.createGain(); this.env(g2.gain, t, 0.18, 0.005, 0.08);
      s.connect(nb); nb.connect(g2); g2.connect(this.sfxBus);
    });
  }

  /** Ricanement caverneux du rôdeur (4 syllabes, grave, très réverbéré). */
  laugh(): void {
    const c = this.ctx; if (!c) return;
    const t0 = c.currentTime;
    for (let i = 0; i < 4; i++) {
      const t = t0 + i * 0.19;
      const o = this.osc('sawtooth', 96 - i * 5, t, 0.17, 72 - i * 3);
      const vib = this.osc('sine', 11, t, 0.2); const vg = c.createGain(); vg.gain.value = 5;
      vib.connect(vg); vg.connect(o.frequency);
      const f1 = c.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 480; f1.Q.value = 5;
      const f2 = c.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = 1050; f2.Q.value = 7;
      const g = c.createGain(); this.env(g.gain, t, 0.38, 0.02, 0.15);
      o.connect(f1); o.connect(f2);
      const m = c.createGain(); m.gain.value = 1;
      f1.connect(m); f2.connect(m); m.connect(g); g.connect(this.sfxBus);
      this.send(g, 1.1);
      const sub = this.osc('sine', 46, t, 0.18);
      const sg = c.createGain(); this.env(sg.gain, t, 0.2, 0.02, 0.15);
      sub.connect(sg); sg.connect(this.sfxBus);
    }
  }

  whoosh(): void {
    const c = this.ctx; if (!c) return;
    const t = c.currentTime;
    const s = this.noise(this.noiseBuf, t, 0.4);
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(300, t); bp.frequency.exponentialRampToValueAtTime(1800, t + 0.35);
    const g = c.createGain(); this.env(g.gain, t, 0.14, 0.1, 0.25);
    s.connect(bp); bp.connect(g); g.connect(this.sfxBus);
  }

  impact(): void {
    const c = this.ctx; if (!c) return;
    const t = c.currentTime;
    const s = this.noise(this.noiseBuf, t, 0.12);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200;
    const g = c.createGain(); this.env(g.gain, t, 0.34, 0.002, 0.1);
    s.connect(lp); lp.connect(g); g.connect(this.sfxBus);
    this.send(g, 0.3);
    const o = this.osc('sine', 170, t, 0.2, 48);
    const g2 = c.createGain(); this.env(g2.gain, t, 0.35, 0.003, 0.2);
    o.connect(g2); g2.connect(this.sfxBus);
  }

  puff(): void {
    const c = this.ctx; if (!c) return;
    const t = c.currentTime;
    const s = this.noise(this.noiseBuf, t, 0.9);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 650;
    const g = c.createGain(); this.env(g.gain, t, 0.3, 0.03, 0.8);
    s.connect(lp); lp.connect(g); g.connect(this.sfxBus);
  }

  sleep(): void {
    const c = this.ctx; if (!c) return;
    const t = c.currentTime;
    const o = this.osc('triangle', 560, t, 1.0, 170);
    const g = c.createGain(); this.env(g.gain, t, 0.12, 0.05, 0.95);
    o.connect(g); g.connect(this.sfxBus);
    this.send(g, 0.8);
  }

  question(): void {
    const c = this.ctx; if (!c) return;
    const t = c.currentTime;
    [[380, 520], [520, 700]].forEach(([a, b], i) => {
      const o = this.osc('sine', a, t + i * 0.1, 0.1, b);
      const g = c.createGain(); this.env(g.gain, t + i * 0.1, 0.08, 0.01, 0.1);
      o.connect(g); g.connect(this.sfxBus);
    });
  }

  mumble(): void {
    const c = this.ctx; if (!c) return;
    const t0 = c.currentTime;
    [[0, 0.18], [0.28, 0.26]].forEach(([dt, d], i) => {
      const t = t0 + dt;
      const o = this.osc('sawtooth', 120 - i * 15, t, d, 90);
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 330 + i * 120; bp.Q.value = 3;
      const g = c.createGain(); this.env(g.gain, t, 0.17, 0.03, d);
      o.connect(bp); bp.connect(g); g.connect(this.sfxBus);
    });
  }

  sting(): void {
    const c = this.ctx; if (!c) return;
    const t = c.currentTime;
    [[440, 200], [466, 210], [311, 150]].forEach(([a, b]) => {
      const o = this.osc('sawtooth', a, t, 0.9, b);
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1700;
      const g = c.createGain(); this.env(g.gain, t, 0.16, 0.01, 0.9);
      o.connect(lp); lp.connect(g); g.connect(this.sfxBus);
      this.send(g, 0.5);
    });
  }

  tick(urgent: boolean): void {
    const c = this.ctx; if (!c) return;
    const t = c.currentTime;
    const o = this.osc('sine', urgent ? 1320 : 880, t, 0.07);
    const g = c.createGain(); this.env(g.gain, t, urgent ? 0.16 : 0.1, 0.002, 0.07);
    o.connect(g); g.connect(this.sfxBus);
  }

  chime(good: boolean): void {
    const c = this.ctx; if (!c) return;
    const t0 = c.currentTime;
    const notes = good ? [0, 4, 7, 12, 16] : [12, 7, 3, 0];
    notes.forEach((n, i) => {
      const t = t0 + i * 0.16;
      const f = 330 * Math.pow(2, n / 12);
      const g = c.createGain(); this.env(g.gain, t, 0.12, 0.004, 1.6);
      [1, 3, 4.02].forEach((m, k) => { const o = this.osc('sine', f * m, t, 1.8); const og = c.createGain(); og.gain.value = [1, 0.25, 0.1][k]; o.connect(og); og.connect(g); });
      g.connect(this.sfxBus);
      this.send(g, 0.9);
    });
  }
}
