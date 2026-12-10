import { canSynthesizeCue,renderGeneratedAudio } from './proceduralFallback.js';
import { resolveEffectCue } from './effectProfile.js';
const PREFS_KEY = 'playmint-audio-v1';
const DEFAULTS = { music: 0.35, effects: 0.65, muted: false };
const GESTURES = ['pointerdown', 'pointerup', 'touchend', 'keydown'];
const MAX_VOICES = 8;
const CUE_INTERVAL = 45;
const COLD_CUE_LIMIT = 120;

function volume(value, fallback) {
  return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : fallback;
}

function preferences(data) {
  return {
    music: volume(data?.music, DEFAULTS.music),
    effects: volume(data?.effects, DEFAULTS.effects),
    muted: data?.muted === true,
  };
}

export class AudioManager {
  constructor({ tracks, effectUrl, victoryUrl, clips, scope = globalThis }) {
    this.tracks = tracks;
    this.effectUrl = effectUrl;
    this.victoryUrl = victoryUrl;
    this.clips = clips;
    this.scope = scope;
    this.listeners = new Set();
    this.voices = new Map();
    try {
      this.prefs = preferences(JSON.parse(scope.localStorage.getItem(PREFS_KEY)));
    } catch {
      this.prefs = preferences();
    }
  }

  getPreferences = () => this.prefs;

  subscribe = (listener) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  setPreferences(patch, event) {
    this.prefs = preferences({ ...this.prefs, ...patch });
    try { this.scope.localStorage.setItem(PREFS_KEY, JSON.stringify(this.prefs)); } catch { /* Storage is optional. */ }
    if (this.session && this.context?.state !== 'running') this.prepare(event);
    this.sync();
    this.listeners.forEach((listener) => listener());
  }

  canStart() {
    return this.prefs.muted || (!this.prefs.music && !this.prefs.effects) ||
      !(this.scope.AudioContext || this.scope.webkitAudioContext) || this.context?.state === 'running';
  }

  begin(track, paused = false, previous = null, profile = 'default', soundContext = null) {
    track = this.tracks[track] ? track : 'neutral';
    if (previous && this.session?.handle === previous && this.session.track === track && this.session.profile === profile && !this.session.ended) {
      this.scope.clearTimeout(this.session.retireTimer);
      previous.setPaused(paused);
      return previous;
    }
    this.dispose(this.session);
    this.scope.clearTimeout(this.idleTimer);
    if (this.effectLoadFailed) {
      this.effectLoad = null;
      this.effectLoadFailed = false;
    }
    const session = { track, profile, paused, offset: 0, lastCue: new Map(), soundContext, synthesized: new Map() };
    this.session = session;
    GESTURES.forEach((type) => this.scope.addEventListener(type, this.unlock, true));
    this.scope.document.addEventListener('visibilitychange', this.sync);
    this.sync();
    // The theme is known while the compiler is still fading out. Decode
    // during that pause so the Ready transition need not wait for a fetch.
    if (paused && this.context?.state === 'running' && !this.scope.document.hidden && !this.prefs.muted) {
      if (this.prefs.music) this.ensureMusic(session);
      if (this.prefs.effects) this.loadEffects();
    }
    session.handle = {
      play: (cue) => this.play(session, cue),
      setPaused: (value) => {
        if (this.session !== session || session.paused === value) return;
        session.paused = value;
        this.sync();
      },
      finish: (impact) => {
        if (this.session !== session || session.ended) return;
        session.ended = true;
        this.stopMusic(session);
        if (impact) this.play(session, impact, true);
      },
      result: (cue) => {
        if (this.session !== session || !session.ended || session.resultQueued) return;
        session.resultQueued = true;
        if (cue === 'victory' && this.victoryUrl) {
          if (!this.prefs.muted && this.prefs.effects) {
            session.victory = { offset: 0 };
            this.sync();
          }
          return;
        }
        const lastVoiceEnd = Math.max(0, ...this.voices.values());
        this.play(session, cue, true, lastVoiceEnd);
      },
      handoff: () => {
        session.retireTimer = this.scope.setTimeout(() => this.dispose(session), 300);
      },
      dispose: () => this.dispose(session),
    };
    return session.handle;
  }

  unlock = (event) => {
    // Touch pointerdown is not an activation on WebKit. Its up/end handlers
    // run inside the native gesture, including on the virtual game buttons.
    if (!event.isTrusted || event.repeat || (event.type === 'pointerdown' && event.pointerType === 'touch')) return;
    if (this.session) this.prepare(event);
  };

  prepare(event) {
    if (!event?.isTrusted || this.prefs.muted || (!this.prefs.music && !this.prefs.effects)) return;
    this.scope.clearTimeout(this.idleTimer);
    try {
      const Context = this.scope.AudioContext || this.scope.webkitAudioContext;
      if (!Context) return;
      if (!this.context) {
        this.context = new Context();
        this.musicGain = this.context.createGain();
        this.effectsGain = this.context.createGain();
        this.musicGain.connect(this.context.destination);
        this.effectsGain.connect(this.context.destination);
        this.context.addEventListener('statechange', this.sync);
      }
      if (this.context.state !== 'running' && !this.resuming) {
        this.resuming = this.context.resume().catch(() => {}).finally(() => {
          this.resuming = null;
          this.sync();
        });
      }
      this.sync();
      if (!this.session) this.scheduleIdle(300000);
    } catch { /* An unavailable audio device never interrupts gameplay. */ }
  }

  scheduleIdle(delay) {
    this.scope.clearTimeout(this.idleTimer);
    this.idleTimer = this.scope.setTimeout(() => {
      if (!this.session && this.context?.state === 'running') this.context.suspend().catch(() => {});
    }, delay);
  }

  canPlay(session) {
    return !!session && this.session === session && !session.paused && !this.scope.document.hidden && !this.prefs.muted;
  }

  sync = () => {
    if (!this.musicGain) return;
    const { session, context, prefs } = this;
    this.musicGain.gain.value = prefs.muted ? 0 : prefs.music;
    this.effectsGain.gain.value = prefs.muted ? 0 : prefs.effects;
    const audible = this.canPlay(session) && context.state === 'running';
    if (!audible || !prefs.effects) {
      this.stopVoices();
      this.pauseVictory(session?.victory);
    }
    if (!session) return;
    if (audible && prefs.effects && session.victory) this.ensureVictory(session);
    if (audible && prefs.effects && !session.ended) this.loadEffects();
    if (audible && prefs.music && !session.ended) this.ensureMusic(session);
    else this.stopMusic(session);
  };

  async decode(url, signal) {
    try {
      if (typeof url === 'function') {
        if (signal?.aborted) return null;
        return await this.context.decodeAudioData(url());
      }
      const response = await this.scope.fetch(url, { signal, cache: 'force-cache' });
      if (!response.ok) return null;
      return await this.context.decodeAudioData(await response.arrayBuffer());
    } catch {
      return null;
    }
  }

  loadEffects() {
    this.effectLoad ??= this.decode(this.effectUrl).then((buffer) => {
      this.effectBuffer = buffer;
      this.effectLoadFailed = !buffer;
      return buffer;
    });
    return this.effectLoad;
  }

  async ensureMusic(session) {
    if (session.music || session.musicPending || session.musicFailed) return;
    session.musicPending = true;
    if (this.musicCache?.track !== session.track) {
      this.musicCache?.controller.abort();
      const controller = new AbortController();
      this.musicCache = {
        track: session.track,
        controller,
        load: this.decode(this.tracks[session.track], controller.signal),
      };
    }
    const cache = this.musicCache;
    const buffer = await cache.load;
    session.musicPending = false;
    if (!buffer) {
      session.musicFailed = true;
      if (this.musicCache === cache) this.musicCache = null;
      return;
    }
    if (!this.canPlay(session) || this.context.state !== 'running' || session.ended || !this.prefs.music) return;
    try {
      const source = this.context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.connect(this.musicGain);
      session.music = { source, startTime: this.context.currentTime, duration: buffer.duration };
      source.start(0, session.offset);
    } catch {
      this.stopMusic(session);
      session.musicFailed = true;
    }
  }

  stopMusic(session) {
    if (!session.music) return;
    const { source, startTime, duration } = session.music;
    session.offset = (session.offset + this.context.currentTime - startTime) % duration;
    session.music = null;
    this.stopSource(source);
  }

  async ensureVictory(session) {
    const cue = session.victory;
    if (cue.done || cue.pending || cue.source) return;
    cue.pending = true;
    this.victoryLoad ??= this.decode(this.victoryUrl).then((buffer) => {
      if (!buffer) this.victoryLoad = null;
      return buffer;
    });
    const buffer = await this.victoryLoad;
    cue.pending = false;
    if (!buffer) { cue.done = true; return; }
    if (!this.canPlay(session) || !this.prefs.effects || this.context.state !== 'running') return;
    if (cue.offset >= buffer.duration) { cue.done = true; return; }
    const startAt = Math.max(this.context.currentTime, ...this.voices.values());
    let source;
    try {
      source = this.context.createBufferSource();
      source.buffer = buffer;
      source.connect(this.effectsGain);
      source.onended = () => {
        if (cue.source !== source) return;
        cue.source = null;
        cue.done = true;
        source.disconnect();
      };
      source.start(startAt, cue.offset);
      cue.startAt = startAt;
      cue.source = source;
    } catch {
      source?.disconnect();
      cue.done = true;
    }
  }

  pauseVictory(cue) {
    if (!cue?.source) return;
    const { source } = cue;
    cue.offset = Math.min(source.buffer.duration, cue.offset + Math.max(0, this.context.currentTime - cue.startAt));
    cue.source = null;
    this.stopSource(source);
  }

  play(session, cue, ending = false, startAt = 0) {
    const mapped=resolveEffectCue(cue,session.profile);
    const clip = this.clips[mapped.cue];
    if ((!clip && !(session.soundContext && canSynthesizeCue(cue))) || !this.context || !this.prefs.effects || !this.canPlay(session) || !!session.ended !== ending) return;
    const now = this.scope.performance.now();
    if (now - (session.lastCue.get(cue) ?? -Infinity) < CUE_INTERVAL) return;
    session.lastCue.set(cue, now);
    const fallback=()=>{
      if(!session.soundContext || !canSynthesizeCue(cue))return;
      let buffer=session.synthesized.get(cue);
      if(!buffer){
        buffer=renderGeneratedAudio(this.context,'effect',cue,session.soundContext,0);
        if(buffer)session.synthesized.set(cue,buffer);
      }
      if(buffer)this.playClip(buffer,[0,buffer.duration],startAt,1);
    };
    if(!clip || this.effectLoadFailed){fallback();return;}
    if (this.effectBuffer) this.playClip(this.effectBuffer, clip, startAt, mapped.rate);
    else this.loadEffects().then((buffer) => {
      if (this.scope.performance.now()-now>COLD_CUE_LIMIT || !this.prefs.effects ||
          !this.canPlay(session) || !!session.ended!==ending)return;
      if(buffer)this.playClip(buffer,clip,startAt,mapped.rate);
      else fallback();
    });
  }

  playClip(buffer, [offset, duration], startAt, rate = 1) {
    if (this.context.state !== 'running' || (this.voices.size >= MAX_VOICES && startAt <= this.context.currentTime)) return;
    try {
      const source = this.context.createBufferSource();
      source.buffer = buffer;
      source.connect(this.effectsGain);
      source.onended = () => {
        this.voices.delete(source);
        source.disconnect();
      };
      if(source.playbackRate) source.playbackRate.value=rate;
      source.start(startAt, offset, duration);
      this.voices.set(source, Math.max(startAt, this.context.currentTime) + duration/rate);
    } catch { /* A dropped cue is harmless. */ }
  }

  stopSource(source) {
    source.onended = null;
    try { source.stop(); } catch { /* Already ended. */ }
    source.disconnect();
  }

  stopVoices() {
    for (const source of this.voices.keys()) this.stopSource(source);
    this.voices.clear();
  }

  dispose(session) {
    if (!session || this.session !== session) return;
    this.scope.clearTimeout(session.retireTimer);
    this.session = null;
    GESTURES.forEach((type) => this.scope.removeEventListener(type, this.unlock, true));
    this.scope.document.removeEventListener('visibilitychange', this.sync);
    this.stopMusic(session);
    this.stopVoices();
    this.pauseVictory(session.victory);
    if (this.context) {
      // Leave quick Phaser remounts warm and suspend the device after gameplay.
      this.scheduleIdle(1500);
    }
  }
}
