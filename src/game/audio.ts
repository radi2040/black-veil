import { DistrictId } from './types';
import { MusicCue, NoirSoundtrackEngine } from './soundtrack';

export class NoirAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private ambienceBus: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;

  // Dual localized rain noise layers
  private rainLightGain: GainNode | null = null;
  private rainHeavyGain: GainNode | null = null;
  private rainLightFilter: BiquadFilterNode | null = null;
  private rainHeavyFilter: BiquadFilterNode | null = null;

  // Persistent room/environment bed (shaped uniquely per district)
  private roomNoiseGain: GainNode | null = null;
  private roomNoiseFilter: BiquadFilterNode | null = null;
  private roomHumOsc: OscillatorNode | null = null;
  private roomHumGain: GainNode | null = null;

  // Original adaptive soundtrack engine
  private soundtrack: NoirSoundtrackEngine | null = null;

  // Settings & state
  private enabled = true;
  private masterVolume = 0.65;
  private musicVolume = 0.72;
  private sfxVolume = 0.85;
  private unlocked = false;
  private noiseBuffer: AudioBuffer | null = null;

  // Environment timers
  private districtId: DistrictId = 'financial';
  private ambientMode: 'city' | 'metro' | 'interior' | 'industrial' = 'city';
  private musicCue: MusicCue = 'menu';
  private tensionLevel = 0;
  private rainIntensity = 0;
  private rainSheltered = false;

  private envTimer = 0;
  private dripTimer = 0;
  private thunderTimer = 14;
  private industrialTimer = 6;
  private radioTimer = 9;

  public init(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    // Gentle broadcast limiter/compressor so combat percussion + SFX never clip
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.knee.value = 18;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.008;
    compressor.release.value = 0.22;
    compressor.connect(ctx.destination);
    this.compressor = compressor;

    const master = ctx.createGain();
    master.gain.value = this.enabled ? this.masterVolume : 0;
    master.connect(compressor);
    this.masterGain = master;

    // Independent Music, SFX & Ambience buses for clean mixing
    const musicBus = ctx.createGain();
    musicBus.gain.value = this.musicVolume * 0.72;
    musicBus.connect(master);
    this.musicBus = musicBus;

    const sfxBus = ctx.createGain();
    sfxBus.gain.value = this.sfxVolume;
    sfxBus.connect(master);
    this.sfxBus = sfxBus;

    const ambienceBus = ctx.createGain();
    ambienceBus.gain.value = this.sfxVolume * 0.85;
    ambienceBus.connect(master);
    this.ambienceBus = ambienceBus;

    // Shared 2-second pink/white noise buffer (minimal RAM on Android)
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0,
      b1 = 0,
      b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.14) * 1.4));
    }
    this.noiseBuffer = buffer;

    // Layer 1: Light drizzle / delicate surface patter (starts strictly silent)
    const lightSrc = ctx.createBufferSource();
    lightSrc.buffer = buffer;
    lightSrc.loop = true;
    const rainLightFilter = ctx.createBiquadFilter();
    rainLightFilter.type = 'bandpass';
    rainLightFilter.frequency.value = 1850;
    rainLightFilter.Q.value = 0.65;
    const rainLightGain = ctx.createGain();
    rainLightGain.gain.value = 0;
    lightSrc.connect(rainLightFilter);
    rainLightFilter.connect(rainLightGain);
    rainLightGain.connect(ambienceBus);
    lightSrc.start();
    this.rainLightFilter = rainLightFilter;
    this.rainLightGain = rainLightGain;

    // Layer 2: Heavy downpour / industrial storm wash (starts strictly silent)
    const heavySrc = ctx.createBufferSource();
    heavySrc.buffer = buffer;
    heavySrc.loop = true;
    const rainHeavyFilter = ctx.createBiquadFilter();
    rainHeavyFilter.type = 'lowpass';
    rainHeavyFilter.frequency.value = 920;
    rainHeavyFilter.Q.value = 0.5;
    const rainHeavyGain = ctx.createGain();
    rainHeavyGain.gain.value = 0;
    heavySrc.connect(rainHeavyFilter);
    rainHeavyFilter.connect(rainHeavyGain);
    rainHeavyGain.connect(ambienceBus);
    heavySrc.start(0, 0.7);
    this.rainHeavyFilter = rainHeavyFilter;
    this.rainHeavyGain = rainHeavyGain;

    // Architectural room-tone noise bed (AC vent, wind, subterranean draft, factory rumble)
    const roomSrc = ctx.createBufferSource();
    roomSrc.buffer = buffer;
    roomSrc.loop = true;
    const roomNoiseFilter = ctx.createBiquadFilter();
    roomNoiseFilter.type = 'lowpass';
    roomNoiseFilter.frequency.value = 280;
    roomNoiseFilter.Q.value = 0.9;
    const roomNoiseGain = ctx.createGain();
    roomNoiseGain.gain.value = 0.02;
    roomSrc.connect(roomNoiseFilter);
    roomNoiseFilter.connect(roomNoiseGain);
    roomNoiseGain.connect(ambienceBus);
    roomSrc.start(0, 0.3);
    this.roomNoiseFilter = roomNoiseFilter;
    this.roomNoiseGain = roomNoiseGain;

    // Architectural low mechanical/fluorescent hum (50Hz European mains / turbine / cryo)
    const roomHumOsc = ctx.createOscillator();
    roomHumOsc.type = 'sine';
    roomHumOsc.frequency.value = 50;
    const roomHumGain = ctx.createGain();
    roomHumGain.gain.value = 0.0;
    roomHumOsc.connect(roomHumGain);
    roomHumGain.connect(ambienceBus);
    roomHumOsc.start();
    this.roomHumOsc = roomHumOsc;
    this.roomHumGain = roomHumGain;

    // Boot original adaptive noir soundtrack engine
    this.soundtrack = new NoirSoundtrackEngine(ctx, musicBus, buffer);
    this.soundtrack.start();

    this.unlocked = true;
    this.applyDistrictSoundscape(this.districtId);
    this.soundtrack.setCue(this.musicCue, this.tensionLevel);
    this.setRainIntensity(this.rainIntensity, this.rainSheltered);
  }

  public isUnlocked(): boolean {
    return this.unlocked && this.ctx !== null && this.ctx.state === 'running';
  }

  public setSettings(
    enabled: boolean,
    masterVolume: number,
    musicVolume = this.musicVolume,
    sfxVolume = this.sfxVolume
  ): void {
    this.enabled = enabled;
    this.masterVolume = Math.max(0, Math.min(1, masterVolume));
    this.musicVolume = Math.max(0, Math.min(1, musicVolume));
    this.sfxVolume = Math.max(0, Math.min(1, sfxVolume));

    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.enabled ? this.masterVolume : 0, t, 0.08);
    }
    if (this.musicBus) {
      this.musicBus.gain.setTargetAtTime(this.musicVolume * 0.72, t, 0.08);
    }
    if (this.sfxBus) {
      this.sfxBus.gain.setTargetAtTime(this.sfxVolume, t, 0.08);
    }
    if (this.ambienceBus) {
      this.ambienceBus.gain.setTargetAtTime(this.sfxVolume * 0.85, t, 0.08);
    }
  }

  public setAmbientMode(mode: 'city' | 'metro' | 'interior' | 'industrial'): void {
    this.ambientMode = mode;
  }

  public setDistrictSoundscape(id: DistrictId): void {
    this.districtId = id;
    this.applyDistrictSoundscape(id);
  }

  private applyDistrictSoundscape(id: DistrictId): void {
    if (!this.ctx || !this.roomNoiseGain || !this.roomNoiseFilter || !this.roomHumOsc || !this.roomHumGain) {
      return;
    }
    const t = this.ctx.currentTime;
    const profiles: Record<
      DistrictId,
      { filterType: BiquadFilterType; freq: number; q: number; noise: number; humHz: number; hum: number; musicAtt: number }
    > = {
      // Financial plaza: gentle open-sky night breeze across brutalist glass towers
      financial: { filterType: 'bandpass', freq: 240, q: 0.7, noise: 0.042, humHz: 55, hum: 0.008, musicAtt: 1.0 },
      // Residential alley: quieter hush, calm air
      residential: { filterType: 'lowpass', freq: 210, q: 0.6, noise: 0.028, humHz: 50, hum: 0.004, musicAtt: 0.94 },
      // Industrial docks: turbine/machinery air pressure rumble
      industrial: { filterType: 'lowpass', freq: 340, q: 1.1, noise: 0.068, humHz: 46, hum: 0.026, musicAtt: 0.95 },
      // Underground metro: deep cavernous tunnel air & rail hum
      metro: { filterType: 'lowpass', freq: 165, q: 1.4, noise: 0.088, humHz: 40, hum: 0.032, musicAtt: 0.82 },
      // Corporate HQ: sterile precision HVAC ventilation + subtle server room hum
      corporate: { filterType: 'bandpass', freq: 480, q: 0.8, noise: 0.03, humHz: 100, hum: 0.011, musicAtt: 0.84 },
      // Police Precinct: slightly rougher interior vent + fluorescent ballast buzz
      police: { filterType: 'bandpass', freq: 390, q: 0.9, noise: 0.038, humHz: 120, hum: 0.01, musicAtt: 0.8 },
      // Abandoned Archive Hall: hollow drafty wind moaning through broken masonry
      abandoned: { filterType: 'bandpass', freq: 260, q: 1.6, noise: 0.052, humHz: 48, hum: 0.006, musicAtt: 0.78 },
      // Sub-Zero Vault: cold pressurized cryo hum
      underworld: { filterType: 'lowpass', freq: 190, q: 1.9, noise: 0.065, humHz: 60, hum: 0.038, musicAtt: 0.82 },
      // Underground Black Laboratory: clinical filtration hiss & high precision hum
      black_lab: { filterType: 'bandpass', freq: 520, q: 1.3, noise: 0.044, humHz: 80, hum: 0.022, musicAtt: 0.86 },
      // Old City: narrow echoing stone street breeze
      old_city: { filterType: 'bandpass', freq: 290, q: 1.1, noise: 0.038, humHz: 50, hum: 0.005, musicAtt: 0.96 },
      // Government District: austere cathedral-like marble hall silence
      government: { filterType: 'lowpass', freq: 260, q: 0.8, noise: 0.022, humHz: 60, hum: 0.007, musicAtt: 0.84 },
      // Rooftop Network: strong high-altitude wind shear across steel girders
      rooftops: { filterType: 'bandpass', freq: 380, q: 0.65, noise: 0.095, humHz: 52, hum: 0.012, musicAtt: 1.0 },
    };

    const p = profiles[id];
    this.roomNoiseFilter.type = p.filterType;
    this.roomNoiseFilter.frequency.setTargetAtTime(p.freq, t, 0.8);
    this.roomNoiseFilter.Q.setTargetAtTime(p.q, t, 0.8);
    this.roomNoiseGain.gain.setTargetAtTime(p.noise, t, 0.8);
    this.roomHumOsc.frequency.setTargetAtTime(p.humHz, t, 0.8);
    this.roomHumGain.gain.setTargetAtTime(p.hum, t, 0.8);
    this.soundtrack?.setInteriorAttenuation(p.musicAtt);
  }

  public setMusicCue(cue: MusicCue, tensionLevel = 0): void {
    this.musicCue = cue;
    this.tensionLevel = tensionLevel;
    this.soundtrack?.setCue(cue, tensionLevel);
  }

  public playDetectionSting(highAlert: boolean): void {
    if (!this.unlocked || !this.enabled) return;
    this.soundtrack?.playDetectionSting(highAlert);
  }

  public playMilestoneSwell(): void {
    if (!this.unlocked || !this.enabled) return;
    this.soundtrack?.playMilestoneSwell();
  }

  /**
   * Smoothly sets localized rain audio level [0..1]. Zero strictly mutes rain indoors/underground.
   * When under an awning/skybridge, sound subtly muffles via low-pass filtering rather than hard cutting.
   */
  public setRainIntensity(intensity: number, sheltered: boolean): void {
    const clamped = Math.max(0, Math.min(1, intensity));
    this.rainIntensity = clamped;
    this.rainSheltered = sheltered;
    if (
      !this.ctx ||
      !this.rainLightGain ||
      !this.rainHeavyGain ||
      !this.rainLightFilter ||
      !this.rainHeavyFilter
    ) {
      return;
    }
    const t = this.ctx.currentTime;
    const shelterMuffle = sheltered ? 0.35 : 1.0;
    const lightVol = Math.min(1, clamped * 1.6) * 0.1 * shelterMuffle;
    const heavyVol = Math.pow(clamped, 1.45) * 0.18 * shelterMuffle;

    this.rainLightGain.gain.setTargetAtTime(lightVol, t, 0.25);
    this.rainHeavyGain.gain.setTargetAtTime(heavyVol, t, 0.28);
    this.rainLightFilter.frequency.setTargetAtTime(sheltered ? 680 : 1850, t, 0.25);
    this.rainHeavyFilter.frequency.setTargetAtTime(sheltered ? 380 : 960, t, 0.25);
  }

  public tick(dt: number): void {
    if (!this.unlocked || !this.enabled || !this.ctx || !this.ambienceBus) return;
    const id = this.districtId;

    // 1. Exterior city distant traffic swells & sirens
    if (id === 'financial' || id === 'residential') {
      this.envTimer += dt;
      const interval = id === 'financial' ? 22 : 34;
      if (this.envTimer > interval) {
        this.envTimer = 0;
        this.playDistantTrafficSwell(Math.random() * 1.4 - 0.7);
      }
    }

    // 2. Distant rolling thunder when heavily raining outdoors
    if (this.rainIntensity >= 0.45 && !this.rainSheltered) {
      this.thunderTimer -= dt;
      if (this.thunderTimer <= 0) {
        this.thunderTimer = 18 + Math.random() * 20;
        this.playDistantThunder(Math.random() * 1.6 - 0.8);
      }
    }

    // 3. Spatial water dripping (rainy alleys, metro tunnels, abandoned hall, vault)
    const shouldDrip =
      id === 'metro' ||
      id === 'abandoned' ||
      id === 'underworld' ||
      (this.rainIntensity > 0.18 && (id === 'industrial' || id === 'financial'));
    if (shouldDrip) {
      this.dripTimer -= dt;
      if (this.dripTimer <= 0) {
        this.dripTimer = id === 'industrial' ? 0.9 + Math.random() * 1.4 : 2.2 + Math.random() * 3.8;
        this.playWaterDrip(Math.random() * 1.6 - 0.8, id === 'metro' || id === 'abandoned');
      }
    }

    // 4. Industrial mechanical clangs / steam hiss & Metro distant rail sweeps
    if (id === 'industrial' || id === 'underworld' || id === 'metro') {
      this.industrialTimer -= dt;
      if (this.industrialTimer <= 0) {
        this.industrialTimer = id === 'metro' ? 16 + Math.random() * 14 : 9 + Math.random() * 11;
        if (id === 'metro') {
          this.playDistantMetroPass();
        } else {
          this.playIndustrialClang(Math.random() * 1.4 - 0.7, id === 'underworld');
        }
      }
    }

    // 5. Police precinct muffled dispatch radio squelch / Corporate elevator chime
    if (id === 'police' || id === 'corporate') {
      this.radioTimer -= dt;
      if (this.radioTimer <= 0) {
        this.radioTimer = id === 'police' ? 11 + Math.random() * 12 : 20 + Math.random() * 16;
        if (id === 'police') this.playMutedRadioBursts(Math.random() * 1.2 - 0.6);
        else this.playCorporateChime(Math.random() * 1.2 - 0.6);
      }
    }

    // 6. Abandoned structural creak
    if (id === 'abandoned') {
      this.industrialTimer -= dt;
      if (this.industrialTimer <= 0) {
        this.industrialTimer = 10 + Math.random() * 12;
        this.playStructuralCreak(Math.random() * 1.4 - 0.7);
      }
    }

    void this.ambientMode;
  }

  private routePanned(node: AudioNode, destination: AudioNode, pan: number): void {
    if (this.ctx && typeof this.ctx.createStereoPanner === 'function') {
      const p = this.ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      node.connect(p);
      p.connect(destination);
    } else {
      node.connect(destination);
    }
  }

  private playDistantTrafficSwell(pan: number): void {
    if (!this.ctx || !this.ambienceBus) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, t);
    osc.frequency.linearRampToValueAtTime(84, t + 3.2);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.022, t + 1.2);
    g.gain.linearRampToValueAtTime(0.0001, t + 3.6);
    osc.connect(g);
    this.routePanned(g, this.ambienceBus, pan);
    osc.start(t);
    osc.stop(t + 3.7);
  }

  private playDistantThunder(pan: number): void {
    if (!this.ctx || !this.ambienceBus || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(220, t);
    filter.frequency.exponentialRampToValueAtTime(68, t + 4.8);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.18 * this.rainIntensity, t + 0.55);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 5.6);

    src.connect(filter);
    filter.connect(g);
    this.routePanned(g, this.ambienceBus, pan);
    src.start(t, Math.random() * 0.6, 5.8);
    src.stop(t + 5.9);
  }

  private playWaterDrip(pan: number, resonant: boolean): void {
    if (!this.ctx || !this.ambienceBus) return;
    const t = this.ctx.currentTime;
    const startF = resonant ? 920 + Math.random() * 340 : 1200 + Math.random() * 520;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startF, t);
    osc.frequency.exponentialRampToValueAtTime(startF * 1.48, t + 0.045);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(resonant ? 0.038 : 0.022, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (resonant ? 0.19 : 0.09));

    osc.connect(g);
    this.routePanned(g, this.ambienceBus, pan);
    osc.start(t);
    osc.stop(t + 0.22);
  }

  private playIndustrialClang(pan: number, icy: boolean): void {
    if (!this.ctx || !this.ambienceBus) return;
    const t = this.ctx.currentTime;
    const baseF = icy ? 420 + Math.random() * 180 : 110 + Math.random() * 55;
    const osc = this.ctx.createOscillator();
    osc.type = icy ? 'triangle' : 'square';
    osc.frequency.setValueAtTime(baseF, t);
    osc.frequency.exponentialRampToValueAtTime(baseF * 0.72, t + 1.2);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = icy ? baseF * 2.1 : baseF * 2.6;
    filter.Q.value = icy ? 8 : 5;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.032, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);

    osc.connect(filter);
    filter.connect(g);
    this.routePanned(g, this.ambienceBus, pan);
    osc.start(t);
    osc.stop(t + 1.7);
  }

  private playDistantMetroPass(): void {
    if (!this.ctx || !this.ambienceBus || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(140, t);
    filter.frequency.linearRampToValueAtTime(360, t + 2.6);
    filter.frequency.linearRampToValueAtTime(120, t + 5.8);
    filter.Q.value = 1.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.072, t + 2.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 6.0);

    const panNode = typeof this.ctx.createStereoPanner === 'function' ? this.ctx.createStereoPanner() : null;
    src.connect(filter);
    filter.connect(g);
    if (panNode) {
      panNode.pan.setValueAtTime(-0.85, t);
      panNode.pan.linearRampToValueAtTime(0.85, t + 5.8);
      g.connect(panNode);
      panNode.connect(this.ambienceBus);
    } else {
      g.connect(this.ambienceBus);
    }
    src.start(t, 0, 6.2);
    src.stop(t + 6.3);
  }

  private playMutedRadioBursts(pan: number): void {
    if (!this.ctx || !this.ambienceBus || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const start = t + i * (0.14 + Math.random() * 0.08);
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1100 + Math.random() * 450;
      filter.Q.value = 3.2;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(0.018, start + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.11);
      src.connect(filter);
      filter.connect(g);
      this.routePanned(g, this.ambienceBus, pan);
      src.start(start, Math.random() * 0.8, 0.13);
    }
  }

  private playCorporateChime(pan: number): void {
    if (!this.ctx || !this.ambienceBus) return;
    const t = this.ctx.currentTime;
    [784, 587.33].forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.0001, t + i * 0.22);
      g.gain.linearRampToValueAtTime(0.014, t + i * 0.22 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.22 + 0.9);
      osc.connect(g);
      this.routePanned(g, this.ambienceBus!, pan);
      osc.start(t + i * 0.22);
      osc.stop(t + i * 0.22 + 1.0);
    });
  }

  private playStructuralCreak(pan: number): void {
    if (!this.ctx || !this.ambienceBus) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(64, t);
    osc.frequency.linearRampToValueAtTime(48, t + 1.1);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 180;
    filter.Q.value = 7;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.026, t + 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
    osc.connect(filter);
    filter.connect(g);
    this.routePanned(g, this.ambienceBus, pan);
    osc.start(t);
    osc.stop(t + 1.3);
  }

  public playFootstep(surface: 'stone' | 'metal' | 'tile', crouch: boolean): void {
    if (!this.ctx || !this.sfxBus || !this.noiseBuffer || !this.enabled) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = surface === 'metal' ? 'bandpass' : 'lowpass';
    filter.frequency.value =
      surface === 'metal' ? 920 : surface === 'tile' ? 680 : 420 + Math.random() * 120;
    filter.Q.value = surface === 'metal' ? 4.5 : 1.1;

    const g = this.ctx.createGain();
    const vol = crouch ? 0.032 : 0.075;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + (surface === 'metal' ? 0.09 : 0.075));

    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxBus);
    src.start(t, Math.random() * 0.5, 0.12);
  }

  public playGunshot(suppressed = true, pan = 0): void {
    if (!this.ctx || !this.sfxBus || !this.noiseBuffer || !this.enabled) return;
    const t = this.ctx.currentTime;

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const nf = this.ctx.createBiquadFilter();
    nf.type = suppressed ? 'bandpass' : 'lowpass';
    nf.frequency.setValueAtTime(suppressed ? 1400 : 2200, t);
    nf.frequency.exponentialRampToValueAtTime(220, t + 0.14);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(suppressed ? 0.24 : 0.36, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    noise.connect(nf);
    nf.connect(ng);
    this.routePanned(ng, this.sfxBus, pan);
    noise.start(t, 0, 0.2);

    const punch = this.ctx.createOscillator();
    punch.type = 'sine';
    punch.frequency.setValueAtTime(160, t);
    punch.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    const pg = this.ctx.createGain();
    pg.gain.setValueAtTime(0.28, t);
    pg.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    punch.connect(pg);
    this.routePanned(pg, this.sfxBus, pan);
    punch.start(t);
    punch.stop(t + 0.14);
  }

  public playDoor(): void {
    if (!this.ctx || !this.sfxBus || !this.noiseBuffer || !this.enabled) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(320, t);
    filter.frequency.linearRampToValueAtTime(980, t + 0.18);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.14, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxBus);
    src.start(t, 0, 0.35);

    const latch = this.ctx.createOscillator();
    latch.type = 'triangle';
    latch.frequency.setValueAtTime(140, t);
    latch.frequency.exponentialRampToValueAtTime(55, t + 0.08);
    const lg = this.ctx.createGain();
    lg.gain.setValueAtTime(0.18, t);
    lg.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    latch.connect(lg);
    lg.connect(this.sfxBus);
    latch.start(t);
    latch.stop(t + 0.1);
  }

  public playClueChime(): void {
    if (!this.ctx || !this.sfxBus || !this.enabled) return;
    this.playMilestoneSwell();
  }

  public playBeep(freq = 680, duration = 0.06): void {
    if (!this.ctx || !this.sfxBus || !this.enabled) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.08, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  public playTakedown(): void {
    if (!this.ctx || !this.sfxBus || !this.enabled) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, t);
    osc.frequency.exponentialRampToValueAtTime(34, t + 0.22);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.32, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(t);
    osc.stop(t + 0.25);
  }

  public suspend(): void {
    if (this.ctx && this.ctx.state === 'running') {
      void this.ctx.suspend().catch(() => {});
    }
  }

  public resume(): void {
    if (this.ctx && this.ctx.state === 'suspended' && this.enabled) {
      void this.ctx.resume().catch(() => {});
    }
  }

  public dispose(): void {
    this.soundtrack?.dispose();
    this.soundtrack = null;
    try {
      this.roomHumOsc?.stop();
    } catch {
      // ignore
    }
    this.roomHumOsc = null;
    void this.compressor;
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
