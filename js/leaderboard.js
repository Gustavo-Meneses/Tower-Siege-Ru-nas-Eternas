// Global Leaderboard (Supabase REST API) + LocalStorage Fallback
window.TS3D = window.TS3D || {};

TS3D.LeaderboardManager = class LeaderboardManager {
  constructor() {
    this.storageKey = 'ts_doom3d_v4_leaderboard';
    this.playerKey = 'ts_ruinas_player_name';
    this.seedDefaults();
  }

  isGlobalEnabled() {
    const cfg = TS3D.CONFIG.LEADERBOARD || {};
    return Boolean(cfg.supabaseUrl && cfg.supabaseAnonKey && cfg.supabaseUrl.startsWith('http'));
  }

  getSavedPlayerName() {
    return localStorage.getItem(this.playerKey) || '';
  }

  savePlayerName(name) {
    localStorage.setItem(this.playerKey, name.trim().slice(0, 20));
  }

  seedDefaults() {
    if (localStorage.getItem(this.storageKey)) return;
    const defaults = [
      { player_name: 'Guardião Aldric', score: 24800, wave: 15, biome: 'ruins',    kills: 265, created_at: '2026-12-01' },
      { player_name: 'Magus Vaelen',    score: 18450, wave: 13, biome: 'volcanic', kills: 210, created_at: '2026-12-05' },
      { player_name: 'Lyra Glacial',    score: 13900, wave: 10, biome: 'glacial',  kills: 158, created_at: '2026-12-10' },
      { player_name: 'Balista Sombria', score: 9200,  wave: 7,  biome: 'ruins',    kills: 104, created_at: '2026-12-14' },
    ];
    localStorage.setItem(this.storageKey, JSON.stringify(defaults));
  }

  getLocalScores() {
    try {
      const arr = JSON.parse(localStorage.getItem(this.storageKey) || '[]');
      return arr.sort((a, b) => b.score - a.score).slice(0, 20);
    } catch {
      return [];
    }
  }

  saveLocalScore(entry) {
    const list = this.getLocalScores();
    list.push(entry);
    list.sort((a, b) => b.score - a.score);
    localStorage.setItem(this.storageKey, JSON.stringify(list.slice(0, 20)));
  }

  async fetchTopScores(limit = 15) {
    if (!this.isGlobalEnabled()) {
      return { mode: 'local', rows: this.getLocalScores().slice(0, limit) };
    }
    const { supabaseUrl, supabaseAnonKey, table } = TS3D.CONFIG.LEADERBOARD;
    const url = `${supabaseUrl.replace(/\/$/, '')}/rest/v1/${table}?select=player_name,score,wave,biome,kills,created_at&order=score.desc&limit=${limit}`;
    try {
      const res = await fetch(url, {
        headers: {
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${supabaseAnonKey}`,
        },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const rows = await res.json();
      return { mode: 'global', rows };
    } catch (err) {
      console.warn('Global leaderboard fallback to local:', err);
      return { mode: 'local', rows: this.getLocalScores().slice(0, limit), error: 'Offline / erro ao conectar no Supabase' };
    }
  }

  async submitScore({ player_name, score, wave, biome, kills }) {
    const cleanName = (player_name || 'Anônimo').replace(/[<>]/g, '').trim().slice(0, 20) || 'Anônimo';
    this.savePlayerName(cleanName);
    const entry = {
      player_name: cleanName,
      score: Math.max(0, Math.round(score)),
      wave: Math.max(0, Math.round(wave)),
      biome: biome || 'ruins',
      kills: Math.max(0, Math.round(kills)),
      created_at: new Date().toISOString().slice(0, 10),
    };
    this.saveLocalScore(entry);

    if (!this.isGlobalEnabled()) {
      return { ok: true, mode: 'local' };
    }

    const { supabaseUrl, supabaseAnonKey, table } = TS3D.CONFIG.LEADERBOARD;
    const url = `${supabaseUrl.replace(/\/$/, '')}/rest/v1/${table}`;
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${supabaseAnonKey}`,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal',
        },
        body: JSON.stringify({
          player_name: entry.player_name,
          score: entry.score,
          wave: entry.wave,
          biome: entry.biome,
          kills: entry.kills,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return { ok: true, mode: 'global' };
    } catch (err) {
      console.warn('Supabase submit error:', err);
      return { ok: true, mode: 'local', warning: 'Salvo localmente (falha no Supabase)' };
    }
  }
};
