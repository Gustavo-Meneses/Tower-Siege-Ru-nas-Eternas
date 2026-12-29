// Procedural DOOM-Inspired Dark Metal Synth Soundtrack & Punchy FPS SFX (Web Audio API)
window.TS3D = window.TS3D || {};

TS3D.AudioEngine = class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.musicMuted = false;
    this.sfxMuted = false;
    this.mood = 'calm'; // calm | battle | boss
    this._step = 0;
    this._started = false;
  }

  _ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.85;
      this.master.connect(this.ctx.destination);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicMuted ? 0 : 0.22;
      this.musicGain.connect(this.master);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxMuted ? 0 : 0.88;
      this.sfxGain.connect(this.master);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    if (!this._started) {
      this._started = true;
      this._loopMusic();
    }
    return this.ctx;
  }

  unlock() { this._ensure(); }
  setMood(m) { this.mood = m; }

  toggleMusic() {
    this.musicMuted = !this.musicMuted;
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(this.musicMuted ? 0 : 0.22, this.ctx.currentTime, 0.06);
    }
    return this.musicMuted;
  }

  toggleSfx() {
    this.sfxMuted = !this.sfxMuted;
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(this.sfxMuted ? 0 : 0.88, this.ctx.currentTime, 0.05);
    }
    return this.sfxMuted;
  }

  _loopMusic() {
    // Classic E1M1 / DOOM Dark Phrygian Riff in D/E Minor
    const riffCalm   = [73.42, 0, 73.42, 87.31, 73.42, 0, 69.30, 65.41, 73.42, 0, 73.42, 98.00, 73.42, 0, 82.41, 73.42];
    const riffBattle = [82.41, 82.41, 164.81, 82.41, 82.41, 146.83, 82.41, 82.41, 130.81, 82.41, 82.41, 116.54, 82.41, 82.41, 123.47, 130.81];
    const riffBoss   = [73.42, 73.42, 146.83, 73.42, 77.78, 73.42, 155.56, 73.42, 110.00, 73.42, 103.83, 73.42, 98.00, 87.31, 77.78, 73.42];

    const tick = () => {
      const ms = this.mood === 'boss' ? 132 : this.mood === 'battle' ? 152 : 260;
      if (this.ctx && this.ctx.state === 'running' && !this.musicMuted) {
        const now = this.ctx.currentTime;
        const idx = this._step % 16;
        const riff = this.mood === 'boss' ? riffBoss : this.mood === 'battle' ? riffBattle : riffCalm;
        const freq = riff[idx];

        if (freq > 0) {
          this._playDoomGuitar(freq, (ms / 1000) * (this.mood === 'calm' ? 1.4 : 0.92), now, this.mood === 'calm' ? 0.14 : 0.24);
        }
        if (this.mood !== 'calm') {
          if (idx % 4 === 0 || (this.mood === 'boss' && (idx === 6 || idx === 14))) {
            this._playKick(now, 0.36);
          }
          if (idx === 4 || idx === 12) {
            this._playSnare(now, 0.16);
          }
        } else if (idx % 8 === 0) {
          this._playKick(now, 0.20);
        }
        this._step++;
      }
      setTimeout(tick, ms);
    };
    tick();
  }

  _playDoomGuitar(freq, dur, now, vol) {
    const ctx = this.ctx;
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc1.type = 'sawtooth'; osc1.frequency.setValueAtTime(freq, now);
    osc2.type = 'square';   osc2.frequency.setValueAtTime(freq * 1.498, now); // Power chord 5th!
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(this.mood === 'calm' ? 480 : 1250, now);
    filter.frequency.exponentialRampToValueAtTime(220, now + dur);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc1.connect(filter); osc2.connect(filter);
    filter.connect(gain); gain.connect(this.musicGain);
    osc1.start(now); osc2.start(now);
    osc1.stop(now + dur + 0.03); osc2.stop(now + dur + 0.03);
  }

  _playKick(now, vol) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.14);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    osc.connect(g); g.connect(this.musicGain);
    osc.start(now); osc.stop(now + 0.18);
  }

  _playSnare(now, vol) {
    const ctx = this.ctx;
    const buf = ctx.createBuffer(1, ctx.sampleRate * 0.09, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const flt = ctx.createBiquadFilter();
    flt.type = 'highpass'; flt.frequency.value = 950;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    src.connect(flt); flt.connect(g); g.connect(this.musicGain);
    src.start(now);
  }

  playTone(f1, f2, dur, type = 'triangle', vol = 0.09) {
    const ctx = this._ensure();
    if (!ctx || this.sfxMuted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f1, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(24, f2), now + dur);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g); g.connect(this.sfxGain);
    osc.start(now); osc.stop(now + dur);
  }

  playPlayerFire(explosive = false) {
    this.playTone(explosive ? 220 : 420, explosive ? 45 : 95, 0.13, 'sawtooth', 0.16);
    this.playTone(880, 190, 0.08, 'triangle', 0.08);
  }
  playHitmarker(crit = false) { this.playTone(crit ? 1480 : 980, crit ? 1960 : 1220, 0.055, 'sine', 0.09); }
  playTowerShoot(t) {
    if (t === 'archer')   this.playTone(680, 260, 0.06, 'triangle', 0.04);
    if (t === 'mage')     this.playTone(480, 820, 0.10, 'sine', 0.045);
    if (t === 'ballista') this.playTone(210, 80,  0.12, 'sawtooth', 0.055);
    if (t === 'frost')    this.playTone(1040, 640, 0.09, 'sine', 0.04);
    if (t === 'cannon')   this.playTone(130, 36,  0.18, 'sawtooth', 0.08);
  }
  playBuild()      { this.playTone(240, 520, 0.14, 'triangle', 0.12); }
  playUpgrade()    { this.playTone(440, 880, 0.22, 'sine', 0.12); }
  playExplosion()  { this.playTone(120, 26, 0.34, 'sawtooth', 0.16); }
  playKill()       { this.playTone(320, 560, 0.09, 'triangle', 0.07); }
  playGateHit()    { this.playTone(145, 42, 0.34, 'sawtooth', 0.18); }
  playBlizzard()   { this.playTone(1350, 390, 0.50, 'sine', 0.12); }
  playEdict()      { this.playTone(523, 1046, 0.32, 'triangle', 0.12); }
  playBossRoar()   { this.playTone(115, 38, 0.65, 'sawtooth', 0.20); }
  playWaveClear()  {
    this.playTone(440, 440, 0.12, 'triangle', 0.10);
    setTimeout(() => this.playTone(554, 554, 0.14, 'triangle', 0.10), 100);
    setTimeout(() => this.playTone(659, 880, 0.26, 'sine', 0.12), 200);
  }
};
