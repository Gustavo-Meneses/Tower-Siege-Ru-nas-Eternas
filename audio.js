// Procedural Web Audio API SFX Engine (Zero external audio dependencies)
window.TS = window.TS || {};

TS.AudioEngine = class AudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  _ensure() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  playTone(freq, endFreq, dur, type = 'triangle', vol = 0.08) {
    const ctx = this._ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(25, endFreq), now + dur);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur);
  }

  playShoot(towerType) {
    if (towerType === 'archer')   this.playTone(720, 260, 0.07, 'triangle', 0.05);
    if (towerType === 'mage')     this.playTone(540, 880, 0.14, 'sine', 0.06);
    if (towerType === 'ballista') this.playTone(220, 85,  0.15, 'sawtooth', 0.07);
    if (towerType === 'frost')    this.playTone(1050, 620, 0.12, 'sine', 0.045);
    if (towerType === 'cannon')   this.playTone(135, 38,  0.22, 'sawtooth', 0.11);
  }

  playExplosion() { this.playTone(110, 28, 0.28, 'sawtooth', 0.12); }
  playKill()      { this.playTone(340, 520, 0.09, 'triangle', 0.055); }
  playBuild()     { this.playTone(280, 440, 0.12, 'triangle', 0.08); }
  playUpgrade()   { this.playTone(440, 880, 0.22, 'sine', 0.09); }
  playGateHit()   { this.playTone(160, 52,  0.30, 'sawtooth', 0.13); }
  playWaveClear() {
    this.playTone(440, 440, 0.12, 'triangle', 0.08);
    setTimeout(() => this.playTone(554, 554, 0.14, 'triangle', 0.08), 110);
    setTimeout(() => this.playTone(659, 659, 0.24, 'triangle', 0.09), 220);
  }
};
