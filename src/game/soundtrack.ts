/**
 * Glass City — Original Adaptive Cinematic Soundtrack Engine
 * Pure procedural Web Audio composition in C Minor / Phrygian / Harmonic Minor.
 * Inspired by stark futuristic European monochrome cinema: dark orchestral strings,
 * haunting felt piano, sub-bass electronics, minimalist industrial percussion,
 * and carefully controlled silence.
 *
 * Optimized for Android: zero large audio downloads, ~600 KB shared reverb IR,
 * tight lookahead scheduler, smooth crossfaded stems, zero clipping.
 */

export type MusicCue =
  | 'menu'
  | 'city'
  | 'rain'
  | 'investigation'
  | 'tension'
  | 'chase'
  | 'combat'
  | 'resolution';

interface CueConfig {
  bpm: number;
  pad: number;
  piano: number;
  bass: number;
  strings: number;
  perc: number;
  tension: number;
  reverbSend: number;
  filterHz: number;
}

const CUE_MIX: Record<MusicCue, CueConfig> = {
  // Iconic, spacious, haunting main theme
  menu: {
    bpm: 56,
    pad: 0.72,
    piano: 0.92,
    bass: 0.42,
    strings: 0.56,
    perc: 0.0,
    tension: 0.14,
    reverbSend: 0.85,
    filterHz: 2400,
  },
  // Subtle, isolating futuristic city ambience
  city: {
    bpm: 62,
    pad: 0.62,
    piano: 0.34,
    bass: 0.36,
    strings: 0.28,
    perc: 0.12,
    tension: 0.08,
    reverbSend: 0.76,
    filterHz: 1850,
  },
  // Melancholy rainy avenue blending piano, strings & darkness
  rain: {
    bpm: 58,
    pad: 0.68,
    piano: 0.72,
    bass: 0.32,
    strings: 0.42,
    perc: 0.05,
    tension: 0.12,
    reverbSend: 0.92,
    filterHz: 1950,
  },
  // Restrained, curious forensic detective cue
  investigation: {
    bpm: 68,
    pad: 0.48,
    piano: 0.84,
    bass: 0.44,
    strings: 0.38,
    perc: 0.22,
    tension: 0.28,
    reverbSend: 0.72,
    filterHz: 2500,
  },
  // Gradually rising enemy detection tension
  tension: {
    bpm: 84,
    pad: 0.52,
    piano: 0.28,
    bass: 0.64,
    strings: 0.62,
    perc: 0.46,
    tension: 0.85,
    reverbSend: 0.58,
    filterHz: 2800,
  },
  // Urgent rhythmic pursuit
  chase: {
    bpm: 118,
    pad: 0.36,
    piano: 0.14,
    bass: 0.88,
    strings: 0.88,
    perc: 0.94,
    tension: 0.75,
    reverbSend: 0.42,
    filterHz: 4200,
  },
  // Brutalist, sophisticated tactical combat
  combat: {
    bpm: 124,
    pad: 0.34,
    piano: 0.1,
    bass: 0.98,
    strings: 0.96,
    perc: 1.0,
    tension: 0.9,
    reverbSend: 0.38,
    filterHz: 4800,
  },
  // Restrained cinematic resolution / ending
  resolution: {
    bpm: 54,
    pad: 0.76,
    piano: 0.96,
    bass: 0.36,
    strings: 0.68,
    perc: 0.0,
    tension: 0.0,
    reverbSend: 0.95,
    filterHz: 2200,
  },
};

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// Original harmonic voicings (MIDI notes, all strictly rooted in C minor noir language)
const PROGRESSIONS: Record<string, number[][]> = {
  // Cm9 -> Abmaj7#11 -> Fm9 -> G7b9
  mainTheme: [
    [36, 48, 55, 58, 62, 63], // Cm9
    [32, 44, 51, 56, 60, 62], // Abmaj7#11
    [29, 41, 48, 51, 55, 56], // Fm9
    [31, 43, 47, 50, 56, 62], // G7b9
  ],
  // Sparse C minor pedal -> Db/C Phrygian -> Fm -> C5
  city: [
    [36, 43, 51, 55],
    [37, 44, 49, 55],
    [36, 41, 48, 56],
    [36, 43, 50, 55],
  ],
  // Melancholy descending noir line: Cm -> Ab -> Fm -> Gsus4
  rain: [
    [36, 48, 51, 55, 62],
    [32, 44, 48, 51, 59],
    [29, 41, 44, 48, 55],
    [31, 43, 48, 50, 55],
  ],
  // Suspenseful Dorian/Harmonic: Cm(add9) -> Cm(maj7) -> Fmin6 -> Abmaj7
  investigation: [
    [36, 43, 51, 62],
    [36, 47, 51, 55],
    [29, 41, 44, 50],
    [32, 44, 48, 55],
  ],
  // Dissonant half-step tension: C/Gb -> Db -> G7alt -> Cm
  tension: [
    [36, 42, 48, 51],
    [37, 43, 49, 52],
    [31, 43, 49, 56],
    [36, 42, 47, 51],
  ],
  // Driving chase/combat: Cm -> Ab -> Fm -> G
  action: [
    [36, 48, 51, 55],
    [32, 44, 48, 51],
    [29, 41, 44, 48],
    [31, 43, 46, 50],
  ],
  // Dignified resolution: Cm9 -> Abmaj7 -> Fm9 -> C(add9)
  resolution: [
    [36, 48, 55, 62, 63],
    [32, 44, 51, 56, 60],
    [29, 41, 48, 55, 56],
    [36, 43, 50, 55, 62],
  ],
};

// Carefully spaced felt-piano motifs (step index 0..15 per bar -> MIDI note or null for silence)
const MENU_MELODY: (number | null)[][] = [
  [74, null, null, null, 75, null, null, null, 72, null, null, null, null, null, 67, null],
  [74, null, null, null, null, null, 70, null, 72, null, null, null, null, null, null, null],
  [68, null, null, null, 72, null, null, null, 70, null, null, null, 67, null, null, null],
  [68, null, null, null, null, null, 65, null, 67, null, null, null, null, null, null, null],
];

const RAIN_MELODY: (number | null)[][] = [
  [null, null, 75, null, null, null, null, null, 74, null, null, null, null, null, null, null],
  [72, null, null, null, null, null, 70, null, null, null, null, null, 67, null, null, null],
  [null, null, 68, null, null, null, null, null, 67, null, null, null, 65, null, null, null],
  [67, null, null, null, null, null, null, null, 62, null, null, null, null, null, null, null],
];

const INVESTIGATION_MELODY: (number | null)[][] = [
  [72, null, 67, null, null, null, 75, null, 74, null, null, null, 67, null, null, null],
  [71, null, 67, null, null, null, 74, null, 72, null, null, null, null, null, 63, null],
  [65, null, null, null, 70, null, null, null, 68, null, 67, null, null, null, null, null],
  [67, null, 70, null, 72, null, null, null, 74, null, null, null, null, null, null, null],
];

const RESOLUTION_MELODY: (number | null)[][] = [
  [74, null, null, null, null, null, 75, null, 79, null, null, null, null, null, null, null],
  [75, null, null, null, 74, null, null, null, 72, null, null, null, null, null, null, null],
  [70, null, null, null, null, null, 68, null, 67, null, null, null, null, null, null, null],
  [74, null, null, null, null, null, null, null, 72, null, null, null, null, null, null, null],
];

export class NoirSoundtrackEngine {
  private ctx: AudioContext;
  private outGain: GainNode;
  private noiseBuffer: AudioBuffer;
  private reverbNode: ConvolverNode;
  private reverbSendGain: GainNode;
  private musicFilter: BiquadFilterNode;

  // Crossfadable musical stems
  private padBus: GainNode;
  private pianoBus: GainNode;
  private bassBus: GainNode;
  private stringsBus: GainNode;
  private percBus: GainNode;
  private tensionBus: GainNode;

  // Subtle stereo echo for piano & metallic noir pings
  private delayNode: DelayNode;
  private delayFeedback: GainNode;
  private delayWet: GainNode;

  // Persistent evolving sub-harmonic drone oscillators (very low CPU)
  private droneGain: GainNode;
  private droneFilter: BiquadFilterNode;
  private droneOscs: OscillatorNode[] = [];
  private tensionDroneGain: GainNode;
  private tensionDroneFilter: BiquadFilterNode;
  private tensionOscs: OscillatorNode[] = [];

  // Lookahead scheduler state
  private cue: MusicCue = 'menu';
  private tensionLevel = 0;
  private interiorAttenuation = 1.0; // Subtle restraint indoors
  private playing = false;
  private schedulerId: number | null = null;
  private nextStepTime = 0;
  private stepInBar = 0;
  private barIndex = 0;
  private phraseCycle = 0;
  private currentBpm = 56;
  private targetBpm = 56;
  private activeFilterHz = 2200;

  constructor(ctx: AudioContext, destination: AudioNode, noiseBuffer: AudioBuffer) {
    this.ctx = ctx;
    this.noiseBuffer = noiseBuffer;

    // Master music bus with gentle tone-shaping lowpass filter
    this.outGain = ctx.createGain();
    this.outGain.gain.value = 0.0;

    this.musicFilter = ctx.createBiquadFilter();
    this.musicFilter.type = 'lowpass';
    this.musicFilter.frequency.value = this.activeFilterHz;
    this.musicFilter.Q.value = 0.65;

    this.musicFilter.connect(this.outGain);
    this.outGain.connect(destination);

    // Lightweight synthetic dark hall convolution reverb (~1.9s impulse, generated once)
    this.reverbNode = ctx.createConvolver();
    this.reverbNode.buffer = this.createDarkHallImpulse(1.9, 2.8);
    this.reverbSendGain = ctx.createGain();
    this.reverbSendGain.gain.value = 0.6;
    this.reverbSendGain.connect(this.reverbNode);
    this.reverbNode.connect(this.musicFilter);

    // Subtle noir tape echo
    this.delayNode = ctx.createDelay(1.2);
    this.delayNode.delayTime.value = 0.42;
    this.delayFeedback = ctx.createGain();
    this.delayFeedback.gain.value = 0.34;
    this.delayWet = ctx.createGain();
    this.delayWet.gain.value = 0.24;
    const delayFilter = ctx.createBiquadFilter();
    delayFilter.type = 'lowpass';
    delayFilter.frequency.value = 1400;

    this.delayNode.connect(delayFilter);
    delayFilter.connect(this.delayFeedback);
    this.delayFeedback.connect(this.delayNode);
    delayFilter.connect(this.delayWet);
    this.delayWet.connect(this.musicFilter);
    this.delayWet.connect(this.reverbSendGain);

    // Individual crossfadable stems
    this.padBus = this.createStem(0.5);
    this.pianoBus = this.createStem(0.5);
    this.bassBus = this.createStem(0.4);
    this.stringsBus = this.createStem(0.4);
    this.percBus = this.createStem(0.0);
    this.tensionBus = this.createStem(0.1);

    // Route reverb sends (dry + wet balance per stem)
    this.padBus.connect(this.reverbSendGain);
    this.pianoBus.connect(this.reverbSendGain);
    this.pianoBus.connect(this.delayNode);
    this.stringsBus.connect(this.reverbSendGain);
    this.tensionBus.connect(this.reverbSendGain);

    // Persistent evolving low orchestral drone bed (C1 + G1 + subtle detuned C2)
    this.droneFilter = ctx.createBiquadFilter();
    this.droneFilter.type = 'lowpass';
    this.droneFilter.frequency.value = 210;
    this.droneFilter.Q.value = 1.2;
    this.droneGain = ctx.createGain();
    this.droneGain.gain.value = 0.14;
    this.droneFilter.connect(this.droneGain);
    this.droneGain.connect(this.padBus);

    const droneNotes = [
      { f: 32.7, type: 'sawtooth' as OscillatorType, g: 0.42 }, // C1
      { f: 49.0, type: 'triangle' as OscillatorType, g: 0.28 }, // G1
      { f: 65.41, type: 'sawtooth' as OscillatorType, g: 0.18 }, // C2
      { f: 65.72, type: 'triangle' as OscillatorType, g: 0.14 }, // Slightly detuned shimmer
    ];
    droneNotes.forEach((d) => {
      const osc = ctx.createOscillator();
      osc.type = d.type;
      osc.frequency.value = d.f;
      const g = ctx.createGain();
      g.gain.value = d.g;
      osc.connect(g);
      g.connect(this.droneFilter);
      osc.start();
      this.droneOscs.push(osc);
    });

    // Subtle slow LFO breathing on drone filter
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = 0.085;
    lfoGain.gain.value = 65;
    lfo.connect(lfoGain);
    lfoGain.connect(this.droneFilter.frequency);
    lfo.start();
    this.droneOscs.push(lfo);

    // Persistent dissonant minor-2nd/tritone tension string drone (fades in only on tension/chase/combat)
    this.tensionDroneFilter = ctx.createBiquadFilter();
    this.tensionDroneFilter.type = 'bandpass';
    this.tensionDroneFilter.frequency.value = 540;
    this.tensionDroneFilter.Q.value = 1.4;
    this.tensionDroneGain = ctx.createGain();
    this.tensionDroneGain.gain.value = 0.0;
    this.tensionDroneFilter.connect(this.tensionDroneGain);
    this.tensionDroneGain.connect(this.tensionBus);

    [138.59, 185.0, 277.18].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 2 ? 'sawtooth' : 'triangle';
      osc.frequency.value = freq;
      osc.detune.value = idx * 7 - 7;
      const g = ctx.createGain();
      g.gain.value = idx === 2 ? 0.18 : 0.28;
      osc.connect(g);
      g.connect(this.tensionDroneFilter);
      osc.start();
      this.tensionOscs.push(osc);
    });

    this.applyCueMix(this.cue, 1.5);
  }

  private createStem(initialGain: number): GainNode {
    const g = this.ctx.createGain();
    g.gain.value = initialGain;
    g.connect(this.musicFilter);
    return g;
  }

  private createDarkHallImpulse(seconds: number, decay: number): AudioBuffer {
    const rate = this.ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const impulse = this.ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        const env = Math.pow(1 - i / len, decay);
        // Darkened metallic hall decay (one-pole lowpass so highs fade faster than lows)
        lp = lp * 0.68 + white * 0.32;
        data[i] = lp * env * 0.65;
      }
    }
    return impulse;
  }

  public start(): void {
    if (this.playing) return;
    this.playing = true;
    const now = this.ctx.currentTime;
    this.outGain.gain.setTargetAtTime(1.0, now, 0.8);
    this.nextStepTime = now + 0.08;
    this.schedulerId = window.setInterval(() => this.scheduler(), 30);
  }

  public setCue(cue: MusicCue, tensionLevel = 0): void {
    const clampedTension = Math.max(0, Math.min(1, tensionLevel));
    this.tensionLevel = clampedTension;
    if (cue === this.cue) {
      this.updateTensionDrone();
      return;
    }
    const prev = this.cue;
    this.cue = cue;

    const isUrgent = cue === 'chase' || cue === 'combat';
    const fadeSec = cue === 'resolution' ? 1.8 : isUrgent ? 0.35 : prev === 'combat' || prev === 'chase' ? 1.6 : 1.1;

    // On shift into menu or resolution, gently reset bar position at natural boundary
    if ((cue === 'menu' || cue === 'resolution') && this.stepInBar > 8) {
      this.stepInBar = 0;
      this.barIndex = 0;
    }

    this.applyCueMix(cue, fadeSec);
    this.updateTensionDrone();
  }

  public setInteriorAttenuation(factor: number): void {
    this.interiorAttenuation = Math.max(0.45, Math.min(1.0, factor));
    this.applyCueMix(this.cue, 0.8);
  }

  private applyCueMix(cue: MusicCue, timeConst: number): void {
    const m = CUE_MIX[cue];
    const t = this.ctx.currentTime;
    this.targetBpm = m.bpm;
    const att = cue === 'menu' || cue === 'resolution' ? 1.0 : this.interiorAttenuation;

    this.padBus.gain.setTargetAtTime(m.pad * att * 0.42, t, timeConst);
    this.pianoBus.gain.setTargetAtTime(m.piano * 0.65, t, timeConst * 0.9);
    this.bassBus.gain.setTargetAtTime(m.bass * (cue === 'combat' || cue === 'chase' ? 0.62 : 0.48), t, timeConst * 0.7);
    this.stringsBus.gain.setTargetAtTime(m.strings * 0.42, t, timeConst * 0.9);
    this.percBus.gain.setTargetAtTime(m.perc * 0.68, t, isUrgentCue(cue) ? 0.28 : timeConst * 0.7);
    this.tensionBus.gain.setTargetAtTime(m.tension * 0.36, t, timeConst * 0.8);
    this.reverbSendGain.gain.setTargetAtTime(m.reverbSend * 0.62, t, timeConst);
    this.musicFilter.frequency.setTargetAtTime(m.filterHz * (0.72 + 0.28 * att), t, timeConst);
    this.activeFilterHz = m.filterHz;
  }

  private updateTensionDrone(): void {
    const t = this.ctx.currentTime;
    const base = CUE_MIX[this.cue].tension;
    const combined =
      this.cue === 'resolution'
        ? 0
        : Math.min(1, base * 0.55 + this.tensionLevel * 0.65);
    this.tensionDroneGain.gain.setTargetAtTime(combined * 0.32, t, 0.35);
    this.tensionDroneFilter.frequency.setTargetAtTime(420 + combined * 680, t, 0.4);
  }

  /**
   * Restrained cinematic sting for clue discovery / door unlock / major milestone.
   */
  public playMilestoneSwell(): void {
    const t = this.ctx.currentTime;
    // Soft C-G-D-Eb felt piano + warm upper string shimmer
    const notes = [60, 67, 74, 75];
    notes.forEach((midi, idx) => {
      this.triggerFeltPiano(midi, t + idx * 0.11, 2.8, 0.18 - idx * 0.02);
    });
    this.triggerStringChord([48, 55, 62, 63], t, 3.6, 0.09);
  }

  /**
   * Dark metallic/string tension hit when spotted by hostile security.
   */
  public playDetectionSting(highAlert: boolean): void {
    const t = this.ctx.currentTime;
    const freq = highAlert ? 98 : 73.42;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.48, t + (highAlert ? 0.95 : 0.65));

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(highAlert ? 1400 : 720, t);
    filter.frequency.exponentialRampToValueAtTime(160, t + 0.9);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(highAlert ? 0.24 : 0.14, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (highAlert ? 1.1 : 0.72));

    osc.connect(filter);
    filter.connect(g);
    g.connect(this.tensionBus);
    osc.start(t);
    osc.stop(t + 1.15);

    if (highAlert) {
      this.triggerMetallicHit(t, 0.24, 620);
    }
  }

  private scheduler(): void {
    if (!this.playing) return;
    // Smooth tempo gliding so transitions never lurch
    this.currentBpm += (this.targetBpm - this.currentBpm) * 0.08;
    const stepDur = 60 / Math.max(40, this.currentBpm) / 4; // 16th-note resolution
    const scheduleAhead = 0.14;

    while (this.nextStepTime < this.ctx.currentTime + scheduleAhead) {
      this.scheduleStep(this.stepInBar, this.barIndex, this.nextStepTime, stepDur);
      this.nextStepTime += stepDur;
      this.stepInBar += 1;
      if (this.stepInBar >= 16) {
        this.stepInBar = 0;
        this.barIndex = (this.barIndex + 1) % 4;
        if (this.barIndex === 0) {
          this.phraseCycle += 1;
        }
      }
    }
  }

  private scheduleStep(step: number, bar: number, time: number, stepDur: number): void {
    const barDur = stepDur * 16;
    const cue = this.cue;

    // 1. Orchestral dark string pad chords (on bar downbeat)
    if (step === 0) {
      const chordProg =
        cue === 'menu'
          ? PROGRESSIONS.mainTheme
          : cue === 'rain'
            ? PROGRESSIONS.rain
            : cue === 'investigation'
              ? PROGRESSIONS.investigation
              : cue === 'tension'
                ? PROGRESSIONS.tension
                : cue === 'chase' || cue === 'combat'
                  ? PROGRESSIONS.action
                  : cue === 'resolution'
                    ? PROGRESSIONS.resolution
                    : PROGRESSIONS.city;
      const chord = chordProg[bar % chordProg.length];

      // Deep orchestral pad bed
      this.triggerPadChord(chord.slice(0, 4), time, barDur * 1.15, cue === 'menu' ? 0.16 : 0.12);

      // Upper suspenseful string swell (alternate breathing phrases in city/rain)
      if (cue !== 'city' || this.phraseCycle % 2 === 0 || bar % 2 === 0) {
        this.triggerStringChord(
          chord.slice(1).map((n) => n + 12),
          time,
          barDur * 1.1,
          cue === 'combat' || cue === 'chase' ? 0.08 : 0.1
        );
      }

      // Update deep bass drone pitch smoothly toward bar root
      const rootHz = midiToHz(chord[0] - 12);
      if (this.droneOscs[0]) this.droneOscs[0].frequency.setTargetAtTime(Math.max(28, rootHz), time, 0.25);
      if (this.droneOscs[1]) this.droneOscs[1].frequency.setTargetAtTime(Math.max(41, rootHz * 1.5), time, 0.25);
    }

    // 2. Haunting felt-piano motifs (with deliberate breathing silences!)
    if (cue === 'menu') {
      const note = MENU_MELODY[bar][step];
      if (note !== null) {
        const vel = step === 0 ? 0.2 : 0.15;
        this.triggerFeltPiano(note, time, stepDur * 9, vel);
        // Sparse octave shadow every other bar
        if (bar % 2 === 0 && step === 0) {
          this.triggerFeltPiano(note - 24, time, barDur * 0.95, 0.14);
        }
      }
    } else if (cue === 'rain') {
      // Leave occasional silent breath bar so rain & thunder own the space
      if (this.phraseCycle % 3 !== 2 || bar < 2) {
        const note = RAIN_MELODY[bar][step];
        if (note !== null) {
          this.triggerFeltPiano(note, time, stepDur * 10, 0.15);
        }
      }
    } else if (cue === 'investigation') {
      const note = INVESTIGATION_MELODY[bar][step];
      if (note !== null) {
        this.triggerFeltPiano(note, time, stepDur * 6.5, 0.13);
      }
      // Subtle forensic glass harmonic ping
      if (step === 8 && bar % 2 === 1) {
        this.triggerMetallicGlass(time, 86, 0.045, step % 4 === 0 ? -0.45 : 0.45);
      }
    } else if (cue === 'resolution') {
      const note = RESOLUTION_MELODY[bar][step];
      if (note !== null) {
        this.triggerFeltPiano(note, time, stepDur * 12, 0.18);
      }
      if (step === 0 && bar === 3) {
        this.triggerFeltPiano(48, time, barDur * 1.6, 0.15);
      }
    } else if (cue === 'city') {
      // Very sparse isolated noir piano notes + distant metallic texture
      if (this.phraseCycle % 2 === 0 && ((bar === 0 && step === 4) || (bar === 2 && step === 8))) {
        const cityNote = bar === 0 ? 75 : 74;
        this.triggerFeltPiano(cityNote, time, stepDur * 10, 0.1);
      }
      if ((bar === 1 && step === 0) || (bar === 3 && step === 10)) {
        const pan = bar === 1 ? -0.65 : 0.65;
        this.triggerMetallicGlass(time, bar === 1 ? 67 : 74, 0.04, pan);
      }
    } else if (cue === 'tension') {
      // High sparse uneasy piano pulse
      if (step === 0 || (step === 10 && bar % 2 === 1)) {
        this.triggerFeltPiano(bar % 2 === 0 ? 75 : 73, time, stepDur * 5, 0.09);
      }
    }

    // 3. Electronic bassline & minimalist industrial pulse
    if (cue === 'city' || cue === 'rain') {
      if (step === 0 || (cue === 'city' && step === 8)) {
        const bassMidi = bar === 1 ? 32 : bar === 2 ? 29 : 36;
        this.triggerSubBass(bassMidi, time, stepDur * 6, 0.22);
      }
    } else if (cue === 'investigation') {
      if (step === 0 || step === 6 || step === 12) {
        const bassMidi = bar === 2 ? 29 : bar === 3 ? 32 : 36;
        this.triggerSubBass(bassMidi, time, stepDur * 3.5, 0.2);
      }
    } else if (cue === 'tension') {
      if (step % 4 === 0) {
        const bassMidi = bar === 1 ? 37 : bar === 2 ? 31 : 36;
        this.triggerSubBass(bassMidi, time, stepDur * 2.8, 0.28 + this.tensionLevel * 0.12);
      }
      if (step % 2 === 0) {
        this.triggerTickPulse(time, 0.055 + this.tensionLevel * 0.06, step % 4 === 0 ? 0.2 : -0.2);
      }
    } else if (cue === 'chase') {
      // Driving 16th-note dark electronic bass ostinato
      const root = bar === 1 ? 32 : bar === 2 ? 29 : bar === 3 ? 31 : 36;
      const offset = step % 4 === 3 ? 3 : step % 8 === 6 ? 7 : 0;
      const accent = step % 4 === 0 ? 0.34 : 0.2;
      this.triggerActionBass(root + offset, time, stepDur * 0.9, accent);

      // Rapid spiccato string ostinato (8th notes)
      if (step % 2 === 0) {
        const pat = [12, 12, 15, 12, 17, 12, 15, 14];
        const sNote = root + pat[(step / 2) % pat.length] + 12;
        this.triggerSpiccatoString(sNote, time, stepDur * 1.45, step % 4 === 0 ? 0.18 : 0.12);
      }

      // Urgent cinematic chase percussion
      if (step === 0 || step === 6 || step === 10 || step === 12) {
        this.triggerIndustrialKick(time, step === 0 ? 0.42 : 0.3);
      }
      if (step === 4 || step === 12) {
        this.triggerIndustrialSnare(time, 0.22);
      }
      if (step % 2 === 0) {
        this.triggerTickPulse(time, step % 4 === 0 ? 0.1 : 0.05, step % 4 === 0 ? -0.3 : 0.3);
      }
      if (step === 14 && bar === 3) {
        this.triggerMetallicHit(time, 0.2, 520);
      }
    } else if (cue === 'combat') {
      // Heavy brutalist combat riff
      const root = bar === 1 ? 32 : bar === 2 ? 29 : bar === 3 ? 31 : 36;
      if (step % 2 === 0 || step === 15) {
        const riffOffset = step === 6 ? 3 : step === 10 ? 6 : step === 14 ? 7 : 0;
        this.triggerActionBass(root + riffOffset, time, stepDur * 1.25, step % 4 === 0 ? 0.42 : 0.28);
      }

      // Dramatic dark low string/brass stabs on strong accents
      if (step === 0 || (step === 6 && bar % 2 === 0) || (step === 10 && bar === 3)) {
        this.triggerStringChord([root + 12, root + 15, root + 19, root + 24], time, stepDur * 4.5, 0.16);
      }

      // Rapid driving spiccato upper strings
      if (step % 2 === 0) {
        const sOffset = [24, 24, 27, 24, 30, 24, 27, 26][(step / 2) % 8];
        this.triggerSpiccatoString(root + sOffset, time, stepDur * 1.2, 0.16);
      }

      // Heavy industrial percussion
      if (step === 0 || step === 3 || step === 8 || step === 10) {
        this.triggerIndustrialKick(time, step === 0 ? 0.48 : 0.34);
      }
      if (step === 4 || step === 12) {
        this.triggerIndustrialSnare(time, 0.32);
        this.triggerMetallicHit(time, 0.16, step === 4 ? 460 : 720);
      }
      if (step % 2 === 1) {
        this.triggerTickPulse(time, 0.085, (step % 4 === 1 ? -0.4 : 0.4));
      }
    }

    // 4. Slow cinematic pulse in menu/city
    if (cue === 'city' && step === 0 && bar % 2 === 0) {
      this.triggerIndustrialKick(time, 0.18);
    }
  }

  private triggerFeltPiano(midi: number, time: number, dur: number, vol: number): void {
    const freq = midiToHz(midi);
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    osc1.type = 'triangle';
    osc2.type = 'sine';
    osc1.frequency.value = freq;
    osc2.frequency.value = freq * 2.0; // Warm felt overtone

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(freq * 4.5, time);
    filter.frequency.exponentialRampToValueAtTime(Math.max(240, freq * 1.4), time + dur * 0.8);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.022);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    const g2 = this.ctx.createGain();
    g2.gain.value = 0.22;

    osc1.connect(filter);
    osc2.connect(g2);
    g2.connect(filter);
    filter.connect(g);
    g.connect(this.pianoBus);

    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + dur + 0.08);
    osc2.stop(time + dur + 0.08);
  }

  private triggerPadChord(notes: number[], time: number, dur: number, vol: number): void {
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(340, time);
    filter.frequency.linearRampToValueAtTime(760, time + dur * 0.45);
    filter.frequency.linearRampToValueAtTime(300, time + dur);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vol, time + dur * 0.35);
    g.gain.linearRampToValueAtTime(vol * 0.85, time + dur * 0.72);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.6);

    filter.connect(g);
    g.connect(this.padBus);

    notes.forEach((m, idx) => {
      const osc = this.ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.value = midiToHz(m);
      osc.detune.value = (idx - 1.5) * 6;
      const ng = this.ctx.createGain();
      ng.gain.value = 1 / notes.length;
      osc.connect(ng);
      ng.connect(filter);
      osc.start(time);
      osc.stop(time + dur + 0.7);
    });
  }

  private triggerStringChord(notes: number[], time: number, dur: number, vol: number): void {
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(920, time);
    filter.frequency.linearRampToValueAtTime(1650, time + dur * 0.3);
    filter.frequency.linearRampToValueAtTime(680, time + dur);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vol, time + Math.min(0.45, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.45);

    filter.connect(g);
    g.connect(this.stringsBus);

    notes.forEach((m, idx) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = midiToHz(m);
      osc.detune.value = (idx % 2 === 0 ? 1 : -1) * (5 + idx * 2);
      const ng = this.ctx.createGain();
      ng.gain.value = 1 / notes.length;
      osc.connect(ng);
      ng.connect(filter);
      osc.start(time);
      osc.stop(time + dur + 0.5);
    });
  }

  private triggerSpiccatoString(midi: number, time: number, dur: number, vol: number): void {
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = midiToHz(midi);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1350, time);
    filter.frequency.exponentialRampToValueAtTime(480, time + dur);
    filter.Q.value = 1.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.stringsBus);
    osc.start(time);
    osc.stop(time + dur + 0.04);
  }

  private triggerSubBass(midi: number, time: number, dur: number, vol: number): void {
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = midiToHz(midi);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    osc.connect(g);
    g.connect(this.bassBus);
    osc.start(time);
    osc.stop(time + dur + 0.05);
  }

  private triggerActionBass(midi: number, time: number, dur: number, vol: number): void {
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = midiToHz(midi);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(680, time);
    filter.frequency.exponentialRampToValueAtTime(130, time + dur);
    filter.Q.value = 2.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.bassBus);
    osc.start(time);
    osc.stop(time + dur + 0.04);
  }

  private triggerIndustrialKick(time: number, vol: number): void {
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, time);
    osc.frequency.exponentialRampToValueAtTime(34, time + 0.16);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.28);
    osc.connect(g);
    g.connect(this.percBus);
    osc.start(time);
    osc.stop(time + 0.3);
  }

  private triggerIndustrialSnare(time: number, vol: number): void {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(980, time);
    filter.Q.value = 1.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.18);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.percBus);
    src.start(time, Math.random() * 0.4, 0.2);
  }

  private triggerTickPulse(time: number, vol: number, pan: number): void {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 3200;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.045);

    if (typeof this.ctx.createStereoPanner === 'function') {
      const p = this.ctx.createStereoPanner();
      p.pan.value = pan;
      src.connect(filter);
      filter.connect(g);
      g.connect(p);
      p.connect(this.percBus);
    } else {
      src.connect(filter);
      filter.connect(g);
      g.connect(this.percBus);
    }
    src.start(time, Math.random() * 0.8, 0.055);
  }

  private triggerMetallicHit(time: number, vol: number, freq: number): void {
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(freq, time);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.45, time + 0.28);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq * 1.4;
    filter.Q.value = 6.5;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.34);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.percBus);
    osc.start(time);
    osc.stop(time + 0.36);
  }

  private triggerMetallicGlass(time: number, midi: number, vol: number, pan: number): void {
    const freq = midiToHz(midi);
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const osc2 = this.ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = freq * 2.756; // Bell-like inharmonic partial
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 2.4);
    const g2 = this.ctx.createGain();
    g2.gain.value = 0.2;

    osc.connect(g);
    osc2.connect(g2);
    g2.connect(g);

    if (typeof this.ctx.createStereoPanner === 'function') {
      const p = this.ctx.createStereoPanner();
      p.pan.value = pan;
      g.connect(p);
      p.connect(this.pianoBus);
    } else {
      g.connect(this.pianoBus);
    }
    osc.start(time);
    osc2.start(time);
    osc.stop(time + 2.5);
    osc2.stop(time + 2.5);
  }

  public dispose(): void {
    this.playing = false;
    if (this.schedulerId !== null) {
      window.clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
    this.droneOscs.forEach((o) => {
      try {
        o.stop();
      } catch {
        // ignore
      }
    });
    this.tensionOscs.forEach((o) => {
      try {
        o.stop();
      } catch {
        // ignore
      }
    });
  }
}

function isUrgentCue(cue: MusicCue): boolean {
  return cue === 'chase' || cue === 'combat';
}
