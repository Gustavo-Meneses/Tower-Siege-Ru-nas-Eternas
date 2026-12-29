// Procedural Dark Fantasy Soundtrack Sequencer & SFX Engine (Web Audio API)
window.TS = window.TS || {};

TS.AudioEngine = class AudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.sfxMuted = false;
    this.musicMuted = false;
    this.mood = 'calm'; // calm | battle | boss
    this._step = 0;
    this._timer = null;
    this._started = false;
  }

  _ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.85;
      this.masterGain.connect(this.ctx.destination);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicMuted ? 0 : 0.24;
      this.musicGain.connect(this.masterGain);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxMuted ? 0 : 0.85;
      this.sfxGain.connect(this.masterGain);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    if (!this._started) {
      this._started = true;
      this._startMusicLoop();
    }
    return this.ctx;
  }

  unlock() {
    this._ensure();
  }

  setMood(mood) {
    this.mood = mood;
  }

  toggleMusic() {
    this.musicMuted = !this.musicMuted;
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(this.musicMuted ? 0 : 0.24, this.ctx.currentTime, 0.08);
    }
    return this.musicMuted;
  }

  toggleSfx() {
    this.sfxMuted = !this.sfxMuted;
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(this.sfxMuted ? 0 : 0.85, this.ctx.currentTime, 0.05);
    }
    return this.sfxMuted;
  }

  // Dark Fantasy D-Minor Harmonic / Phrygian real-time procedural soundtrack
  _startMusicLoop() {
    // Progression in D minor: Dm -> Bb -> Gm -> A7 (freqs in Hz)
    const chords = [
      { bass: 73.42,  arp: [146.83, 174.61, 220.00, 293.66, 220.00, 174.61, 261.63, 220.00] }, // Dm
      { bass: 58.27,  arp: [116.54, 146.83, 174.61, 233.08, 174.61, 146.83, 220.00, 174.61] }, // Bb
      { bass: 98.00,  arp: [196.00, 233.08, 293.66, 392.00, 293.66, 233.08, 349.23, 293.66] }, // Gm
      { bass: 110.00, arp: [220.00, 277.18, 329.63, 440.00, 329.63, 277.18, 311.13, 277.18] }, // A7 / Phrygian tension
    ];

    const tick = () => {
      const intervalMs = this.mood === 'boss' ? 195 : this.mood === 'battle' ? 245 : 350;
      if (this.ctx && this.ctx.state === 'running' && !this.musicMuted) {
        const now = this.ctx.currentTime;
        const bar = Math.floor(this._step / 8) % chords.length;
        const beat = this._step % 8;
        const ch = chords[bar];

        // 1. Dark choir / cathedral organ pad at start of each bar
        if (beat === 0) {
          this._playPad(ch.bass, intervalMs * 7.8 / 1000, now);
          this._playPad(ch.bass * 1.5, intervalMs * 7.8 / 1000, now, 0.08);
        }

        // 2. Gothic harp / harpsichord arpeggio
        const note = ch.arp[beat] * (this.mood === 'boss' && beat % 2 === 1 ? 2 : 1);
        this._playPluck(note, intervalMs * 1.7 / 1000, now, this.mood === 'calm' ? 0.11 : 0.16);

        // 3. War drums (taiko / timpani) during battle & boss phases
        if (this.mood === 'battle' && (beat === 0 || beat === 4 || beat === 6)) {
          this._playDrum(beat === 0 ? 78 : 64, now, beat === 0 ? 0.34 : 0.22);
        } else if (this.mood === 'boss') {
          if (beat === 0 || beat === 2 || beat === 4 || beat === 5 || beat === 7) {
            this._playDrum(beat === 0 ? 92 : 66, now, beat === 0 ? 0.42 : 0.28);
          }
          // High dramatic brass-like accent on beat 0 & 4
          if (beat === 0 || beat === 4) {
            this._playBrass(ch.arp[2] * 2, 0.38, now);
          }
        }
        this._step++;
      }
      this._timer = setTimeout(tick, intervalMs);
    };
    tick();
  }

  _playPad(freq, dur, now, vol = 0.14) {
    const ctx = this.ctx;
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc1.type = 'sawtooth'; osc1.frequency.setValueAtTime(freq, now);
    osc2.type = 'triangle'; osc2.frequency.setValueAtTime(freq * 1.004, now);
    filter.type = 'lowpass'; filter.frequency.setValueAtTime(340, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.35);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc1.connect(filter); osc2.connect(filter);
    filter.connect(gain); gain.connect(this.musicGain);
    osc1.start(now); osc2.start(now);
    osc1.stop(now + dur + 0.05); osc2.stop(now + dur + 0.05);
  }

  _playPluck(freq, dur, now, vol = 0.14) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1900, now);
    filter.frequency.exponentialRampToValueAtTime(320, now + dur);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(filter); filter.connect(gain); gain.connect(this.musicGain);
    osc.start(now); osc.stop(now + dur + 0.03);
  }

  _playDrum(freq, now, vol = 0.3) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 1.6, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.22);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
    osc.connect(gain); gain.connect(this.musicGain);
    osc.start(now); osc.stop(now + 0.28);
  }

  _playBrass(freq, dur, now) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, now);
    filter.type = 'lowpass'; filter.frequency.setValueAtTime(920, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(filter); filter.connect(gain); gain.connect(this.musicGain);
    osc.start(now); osc.stop(now + dur + 0.04);
  }

  // ── SFX ──
  playTone(freq, endFreq, dur, type = 'triangle', vol = 0.08) {
    const ctx = this._ensure();
    if (!ctx || this.sfxMuted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(25, endFreq), now + dur);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + dur);
  }

  playShoot(t) {
    if (t === 'archer')   this.playTone(740, 260, 0.07, 'triangle', 0.055);
    if (t === 'mage')     this.playTone(520, 890, 0.14, 'sine', 0.065);
    if (t === 'ballista') this.playTone(230, 82,  0.16, 'sawtooth', 0.075);
    if (t === 'frost')    this.playTone(1080, 620, 0.12, 'sine', 0.05);
    if (t === 'cannon')   this.playTone(140, 36,  0.22, 'sawtooth', 0.11);
  }
  playExplosion()    { this.playTone(115, 26, 0.30, 'sawtooth', 0.13); }
  playKill()         { this.playTone(340, 520, 0.09, 'triangle', 0.055); }
  playBuild()        { this.playTone(280, 440, 0.12, 'triangle', 0.08); }
  playUpgrade()      { this.playTone(440, 880, 0.22, 'sine', 0.095); }
  playGateHit()      { this.playTone(155, 48, 0.32, 'sawtooth', 0.14); }
  playMeteorImpact() {
    this.playTone(130, 24, 0.42, 'sawtooth', 0.18);
    this.playTone(240, 45, 0.32, 'triangle', 0.12);
  }
  playBlizzard() {
    this.playTone(1400, 420, 0.55, 'sine', 0.11);
    setTimeout(() => this.playTone(980, 310, 0.45, 'triangle', 0.09), 140);
  }
  playGoldenEdict() {
    this.playTone(523, 523, 0.14, 'triangle', 0.10);
    setTimeout(() => this.playTone(659, 659, 0.16, 'triangle', 0.10), 90);
    setTimeout(() => this.playTone(784, 1046, 0.34, 'sine', 0.12), 180);
  }
  playNecroSummon() { this.playTone(190, 420, 0.28, 'sawtooth', 0.075); }
  playBossRoar()    { this.playTone(120, 42, 0.65, 'sawtooth', 0.18); }
  playTowerStun()   { this.playTone(320, 90, 0.25, 'sawtooth', 0.10); }
  playWaveClear() {
    this.playTone(440, 440, 0.12, 'triangle', 0.08);
    setTimeout(() => this.playTone(554, 554, 0.14, 'triangle', 0.08), 110);
    setTimeout(() => this.playTone(659, 659, 0.26, 'triangle', 0.095), 220);
  }
};
