import {renderGeneratedAudio} from './proceduralFallback.js';
import { resolveEffectCue } from './effectProfile.js';
import { loadSourceAudio, selectSourceAudio, sourceAudioUrl, sourceAudioPool } from './sourceAudioLibrary.js';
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

  begin(track, paused = false, previous = null, profile = 'default', sourceContext = null) {
    track = this.tracks[track] ? track : 'neutral';
    if (previous && this.session?.handle === previous && this.session.track === track && this.session.profile === profile && JSON.stringify(this.session.sourceContext)===JSON.stringify(sourceContext) && !this.session.ended) {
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
    const session = { track, profile, paused, offset: 0, lastCue: new Map(), sourceContext, sourceCounts:new Map() };
    if(sourceContext){
      this.musicRotations??=new Map();
      const key=[sourceContext.family,sourceContext.theme,sourceContext.mode].join('|');
      session.musicRotationKey=key;session.musicIteration=this.musicRotations.get(key)||0;
      if(!this.musicRotations.has(key)&&this.musicRotations.size>=64)this.musicRotations.delete(this.musicRotations.keys().next().value);
      this.musicRotations.set(key,session.musicIteration+1);
      this.sourceCatalog ??= loadSourceAudio((...args)=>this.scope.fetch(...args)).then(records=>{this.sourceRecords=records;return records;});}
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
        this.stopAmbience(session);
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
    if(audible&&prefs.effects&&!session.ended&&session.sourceContext){this.ensureAmbience(session);this.primeSourceEffects(session);}
    else this.stopAmbience(session);
  };

  async decode(url, signal) {
    try {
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

  sourceRecord(session,kind,cue='',iteration=0){
    return selectSourceAudio(this.sourceRecords,session.sourceContext,kind,cue,iteration);
  }
  async decodeSource(rec){
    const url=sourceAudioUrl(rec);if(!url)return null;
    // Catalog is public and same-origin; check bytes against the build's digest.
    try{
      const response=await this.scope.fetch(url,{cache:'force-cache'});if(!response.ok)return null;
      const bytes=await response.arrayBuffer();if(bytes.byteLength!==rec.bytes)return null;
      if(this.scope.crypto?.subtle){
        const hash=Array.from(new Uint8Array(await this.scope.crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
        if(hash!==rec.sha256)return null;
      }
      return await this.context.decodeAudioData(bytes);
    }catch{return null;}
  }
  cachedSource(rec){
    if(!rec)return null;
    this.sourceBuffers??=new Map();
    if(!this.sourceBuffers.has(rec.id)){
      // Bound decoded audio memory on mobile; evicted entries are reloadable.
      if(this.sourceBuffers.size>=24)this.sourceBuffers.delete(this.sourceBuffers.keys().next().value);
      const entry={buffer:null};
      entry.load=this.decodeSource(rec).then(b=>{entry.buffer=b;return b;});
      this.sourceBuffers.set(rec.id,entry);
    }
    return this.sourceBuffers.get(rec.id);
  }
  generatedBuffer(session,kind,cue='',iteration=0){
    if(!session?.sourceContext||!this.context)return null;
    this.generatedAudioCache??=new Map();
    const key=JSON.stringify([session.sourceContext,kind,cue,iteration%3]);
    if(!this.generatedAudioCache.has(key)){
      if(this.generatedAudioCache.size>=24)this.generatedAudioCache.delete(this.generatedAudioCache.keys().next().value);
      const b=renderGeneratedAudio(this.context,kind,cue,session.sourceContext,iteration%3);
      if(b)this.generatedAudioCache.set(key,b);
    }
    return this.generatedAudioCache.get(key)||null;
  }
  playGenerated(session,cue,startAt=0){
    const count=session.sourceCounts.get(cue)||0;
    const buffer=this.generatedBuffer(session,'effect',cue,count);
    if(!buffer)return false;
    session.sourceCounts.set(cue,count+1);
    this.playClip(buffer,[0,buffer.duration],startAt,1);
    return true;
  }
  async primeSourceEffects(session){
    if(session.sourcePrimed)return;session.sourcePrimed=true;
    await this.sourceCatalog;
    if(this.session!==session||!this.canPlay(session))return;
    const cues=session.sourceContext.mode==='shooter'?['arenaShot','projectileImpact','pickup','enemyDamage']:['jump','landing','pickup','melee'];
    for(const cue of cues)this.cachedSource(this.sourceRecord(session,'effect',cue));
  }
  async ensureAmbience(session){
    if(session.ambience||session.ambiencePending||session.ambienceFailed)return;
    session.ambiencePending=true;await this.sourceCatalog;
    const rec=this.sourceRecord(session,'ambience');
    const buffer=(rec?await this.decodeSource(rec):null)||this.generatedBuffer(session,'ambience');
    session.ambiencePending=false;
    if(!buffer){session.ambienceFailed=true;return;}
    if(!this.canPlay(session)||session.ended||!this.prefs.effects||this.context.state!=='running')return;
    try{
      const source=this.context.createBufferSource(),gain=this.context.createGain();
      source.buffer=buffer;source.loop=true;gain.gain.value=.18;source.connect(gain);gain.connect(this.effectsGain);
      source.start(0,(session.ambienceOffset||0)%buffer.duration);
      session.ambience={source,gain,startTime:this.context.currentTime,duration:buffer.duration};
    }catch{session.ambienceFailed=true;}
  }
  stopAmbience(session){
    if(!session?.ambience)return;
    const {source,gain,startTime,duration}=session.ambience;
    session.ambienceOffset=((session.ambienceOffset||0)+Math.max(0,this.context.currentTime-startTime))%duration;
    session.ambience=null;this.stopSource(source);gain.disconnect();
  }
  async ensureMusic(session) {
    if (session.music || session.musicPending || session.musicFailed) return;
    session.musicPending = true;
    if(session.sourceContext)await this.sourceCatalog;
    if(this.session!==session){session.musicPending=false;return;}
    const pool=sourceAudioPool(this.sourceRecords,session.sourceContext,'music');
    const chosen=this.sourceRecord(session,'music','',session.musicIteration||0);
    const cacheKey=chosen?.id||session.track;
    if (this.musicCache?.track !== cacheKey) {
      this.musicCache?.controller.abort();
      const controller = new AbortController();
      this.musicCache = {
        track: cacheKey,
        controller,
        load: chosen ? this.decodeSource(chosen) : this.decode(this.tracks[session.track], controller.signal),
      };
    }
    const cache = this.musicCache;
    let buffer=await cache.load,libraryPlayed=!!(buffer&&chosen);
    if(!buffer&&chosen){
      for(let i=1;i<Math.min(pool.length,3);i++){
        if(this.session!==session){session.musicPending=false;return;}
        const alternate=this.sourceRecord(session,'music','',(session.musicIteration||0)+i);
        buffer=await this.decodeSource(alternate);if(buffer){session.musicIteration+=i;libraryPlayed=true;break;}
      }
      if(!buffer)buffer=await this.decode(this.tracks[session.track],cache.controller.signal);
    }
    buffer ||= this.generatedBuffer(session,'music');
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
      source.loop = !libraryPlayed || pool.length<2;
      source.connect(this.musicGain);
      session.music = { source, startTime: this.context.currentTime, duration: buffer.duration };
      if(!source.loop)source.onended=()=>{
        if(session.music?.source!==source)return;
        session.music=null;source.disconnect();session.offset=0;session.musicIteration++;
        if(session.musicRotationKey)this.musicRotations.set(session.musicRotationKey,session.musicIteration+1);
        if(this.canPlay(session)&&!session.ended&&this.prefs.music)this.ensureMusic(session);
      };
      source.start(0, session.offset%buffer.duration);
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
    if(session.sourceContext)await this.sourceCatalog;
    const sourceVictory=this.sourceRecord(session,'effect','victory');
    const buffer = (sourceVictory?await this.decodeSource(sourceVictory):null)||(await this.victoryLoad)||this.generatedBuffer(session,'effect','victory');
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
    if ((!clip&&!session.sourceContext) || !this.context || !this.prefs.effects || !this.canPlay(session) || !!session.ended !== ending) return;
    const now = this.scope.performance.now();
    if (now - (session.lastCue.get(cue) ?? -Infinity) < CUE_INTERVAL) return;
    session.lastCue.set(cue, now);
    if(session.sourceContext){
      const count=session.sourceCounts.get(cue)||0;
      const rec=this.sourceRecord(session,'effect',cue,count);
      const entry=this.cachedSource(rec);
      if(entry?.buffer){session.sourceCounts.set(cue,count+1);this.playClip(entry.buffer,[0,Math.min(entry.buffer.duration,2.0)],startAt,1);return;}
      if(entry)session.sourceCounts.set(cue,count);
      else session.sourceCounts.set(cue,count+1);
    }
    if(!clip){this.playGenerated(session,cue,startAt);return;}
    if (this.effectBuffer) this.playClip(this.effectBuffer, clip, startAt, mapped.rate);
    else this.loadEffects().then((buffer) => {
      if (this.scope.performance.now() - now <= COLD_CUE_LIMIT && this.prefs.effects && this.canPlay(session) && !!session.ended === ending){if(buffer)this.playClip(buffer,clip,startAt,mapped.rate);else this.playGenerated(session,cue,startAt);}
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
    this.stopAmbience(session);
    this.stopVoices();
    this.pauseVictory(session.victory);
    if (this.context) {
      // Leave quick Phaser remounts warm and suspend the device after gameplay.
      this.scheduleIdle(1500);
    }
  }
}
