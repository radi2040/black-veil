import { DistrictId } from './types';

export type WeatherKind =
  | 'dry'
  | 'intermittent'
  | 'light_rain'
  | 'heavy_rain'
  | 'indoor'
  | 'underground';

export interface ShelterBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  roofY: number;
}

export interface RainSubZone {
  id: string;
  label: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  intensityMult: number;
  densityMult: number;
  audioMult: number;
}

export interface WeatherCycleConfig {
  dryDuration: number;
  rainDuration: number;
  rampDuration: number;
  startDry: boolean;
}

export interface DistrictWeatherProfile {
  kind: WeatherKind;
  label: string;
  allowRain: boolean;
  /** Target rain intensity [0..1] when actively raining in this district. */
  baseIntensity: number;
  /** Particle density scalar [0..1] independent of intensity. */
  particleDensity: number;
  /** Dry baseline fog density. */
  fogBase: number;
  /** Extra fog density added at full rain intensity. */
  fogRainBoost: number;
  /** Monochrome fog hex color when dry. */
  fogColorDry: number;
  /** Monochrome fog hex color when raining. */
  fogColorRain: number;
  /** Target wet pavement sheen [0..1] at full rain intensity. */
  wetnessTarget: number;
  /** Baseline wet sheen even when rain stops (residual puddles/dampness). */
  residualWetness: number;
  /** Max rain audio gain multiplier [0..1]. */
  rainAudioGain: number;
  /** Smooth ramp duration in seconds when entering/leaving weather zones. */
  transitionDuration: number;
  /** Subtle directional key light dimming factor during heavy rain [0..0.35]. */
  lightDimming: number;
  /** Low-lying rain mist sprite opacity [0..0.35]. */
  mistOpacity: number;
  /** Diagonal wind slant factor for falling streaks. */
  windSlantX: number;
  windSlantZ: number;
  /** Optional dynamic dry/rain cycle for intermittent zones. */
  cycle?: WeatherCycleConfig;
}

/**
 * Independently configurable weather profile for each district in Glass City.
 * Strictly monochromatic: fog and mist colors are pure greyscale (R === G === B).
 */
export const DISTRICT_WEATHER_PROFILES: Record<DistrictId, DistrictWeatherProfile> = {
  // Financial district (Place Vendôme / Downtown): Mostly dry, occasional light rain
  financial: {
    kind: 'intermittent',
    label: 'Overcast',
    allowRain: true,
    baseIntensity: 0.46,
    particleDensity: 0.56,
    fogBase: 0.017,
    fogRainBoost: 0.008,
    fogColorDry: 0x131313,
    fogColorRain: 0x1b1b1b,
    wetnessTarget: 0.68,
    residualWetness: 0.22,
    rainAudioGain: 0.48,
    transitionDuration: 3.8,
    lightDimming: 0.16,
    mistOpacity: 0.14,
    windSlantX: -0.09,
    windSlantZ: 0.03,
    cycle: {
      dryDuration: 24,
      rainDuration: 12,
      rampDuration: 4.5,
      startDry: true,
    },
  },

  // Residential district (Passy-Nord): Mostly dry, very rare light drizzle
  residential: {
    kind: 'dry',
    label: 'Clear Night',
    allowRain: true,
    baseIntensity: 0.24,
    particleDensity: 0.3,
    fogBase: 0.018,
    fogRainBoost: 0.005,
    fogColorDry: 0x111111,
    fogColorRain: 0x161616,
    wetnessTarget: 0.36,
    residualWetness: 0.08,
    rainAudioGain: 0.24,
    transitionDuration: 4.4,
    lightDimming: 0.08,
    mistOpacity: 0.07,
    windSlantX: -0.05,
    windSlantZ: 0.02,
    cycle: {
      dryDuration: 40,
      rainDuration: 9,
      rampDuration: 4.5,
      startDry: true,
    },
  },

  // Industrial district (Quai de l'Usine): Heavy continuous rain, dense fog, wet steel streets
  industrial: {
    kind: 'heavy_rain',
    label: 'Heavy Rain',
    allowRain: true,
    baseIntensity: 1.0,
    particleDensity: 1.0,
    fogBase: 0.022,
    fogRainBoost: 0.016,
    fogColorDry: 0x151515,
    fogColorRain: 0x202020,
    wetnessTarget: 1.0,
    residualWetness: 0.85,
    rainAudioGain: 1.0,
    transitionDuration: 2.8,
    lightDimming: 0.28,
    mistOpacity: 0.28,
    windSlantX: -0.22,
    windSlantZ: 0.07,
  },

  // Underground metro: Strictly NO rainfall, NO rain audio
  metro: {
    kind: 'underground',
    label: 'Underground',
    allowRain: false,
    baseIntensity: 0,
    particleDensity: 0,
    fogBase: 0.023,
    fogRainBoost: 0,
    fogColorDry: 0x0d0d0d,
    fogColorRain: 0x0d0d0d,
    wetnessTarget: 0.14,
    residualWetness: 0.14,
    rainAudioGain: 0,
    transitionDuration: 1.6,
    lightDimming: 0,
    mistOpacity: 0,
    windSlantX: 0,
    windSlantZ: 0,
  },

  // Corporate HQ (Indoor): Absolutely NO rain
  corporate: {
    kind: 'indoor',
    label: 'Interior',
    allowRain: false,
    baseIntensity: 0,
    particleDensity: 0,
    fogBase: 0.014,
    fogRainBoost: 0,
    fogColorDry: 0x191919,
    fogColorRain: 0x191919,
    wetnessTarget: 0,
    residualWetness: 0,
    rainAudioGain: 0,
    transitionDuration: 1.4,
    lightDimming: 0,
    mistOpacity: 0,
    windSlantX: 0,
    windSlantZ: 0,
  },

  // Police Precinct (Indoor): Absolutely NO rain
  police: {
    kind: 'indoor',
    label: 'Interior',
    allowRain: false,
    baseIntensity: 0,
    particleDensity: 0,
    fogBase: 0.017,
    fogRainBoost: 0,
    fogColorDry: 0x151515,
    fogColorRain: 0x151515,
    wetnessTarget: 0,
    residualWetness: 0,
    rainAudioGain: 0,
    transitionDuration: 1.4,
    lightDimming: 0,
    mistOpacity: 0,
    windSlantX: 0,
    windSlantZ: 0,
  },

  // Abandoned Archive Hall (Indoor ruin): Absolutely NO rain
  abandoned: {
    kind: 'indoor',
    label: 'Sheltered Ruin',
    allowRain: false,
    baseIntensity: 0,
    particleDensity: 0,
    fogBase: 0.024,
    fogRainBoost: 0,
    fogColorDry: 0x121212,
    fogColorRain: 0x121212,
    wetnessTarget: 0,
    residualWetness: 0,
    rainAudioGain: 0,
    transitionDuration: 1.6,
    lightDimming: 0,
    mistOpacity: 0,
    windSlantX: 0,
    windSlantZ: 0,
  },

  // Sub-Zero Vault / Central AI Core (Underground): Strictly NO rainfall
  underworld: {
    kind: 'underground',
    label: 'Sub-Zero Vault',
    allowRain: false,
    baseIntensity: 0,
    particleDensity: 0,
    fogBase: 0.024,
    fogRainBoost: 0,
    fogColorDry: 0x090909,
    fogColorRain: 0x090909,
    wetnessTarget: 0.16,
    residualWetness: 0.16,
    rainAudioGain: 0,
    transitionDuration: 1.6,
    lightDimming: 0,
    mistOpacity: 0,
    windSlantX: 0,
    windSlantZ: 0,
  },

  // Underground Black Laboratory (Clinical underground): Strictly NO rainfall
  black_lab: {
    kind: 'underground',
    label: 'Containment',
    allowRain: false,
    baseIntensity: 0,
    particleDensity: 0,
    fogBase: 0.019,
    fogRainBoost: 0,
    fogColorDry: 0x101010,
    fogColorRain: 0x101010,
    wetnessTarget: 0.08,
    residualWetness: 0.08,
    rainAudioGain: 0,
    transitionDuration: 1.5,
    lightDimming: 0,
    mistOpacity: 0,
    windSlantX: 0,
    windSlantZ: 0,
  },

  // The Old City: Narrow historic alleys with occasional localized street rain
  old_city: {
    kind: 'intermittent',
    label: 'Damp Cobbles',
    allowRain: true,
    baseIntensity: 0.62,
    particleDensity: 0.7,
    fogBase: 0.02,
    fogRainBoost: 0.011,
    fogColorDry: 0x121212,
    fogColorRain: 0x191919,
    wetnessTarget: 0.84,
    residualWetness: 0.28,
    rainAudioGain: 0.62,
    transitionDuration: 3.4,
    lightDimming: 0.18,
    mistOpacity: 0.18,
    windSlantX: -0.11,
    windSlantZ: 0.04,
    cycle: {
      dryDuration: 18,
      rainDuration: 15,
      rampDuration: 4.0,
      startDry: false,
    },
  },

  // Government District (Parliament Hall & Covered Court): Strictly dry interior
  government: {
    kind: 'indoor',
    label: 'Chamber',
    allowRain: false,
    baseIntensity: 0,
    particleDensity: 0,
    fogBase: 0.015,
    fogRainBoost: 0,
    fogColorDry: 0x161616,
    fogColorRain: 0x161616,
    wetnessTarget: 0,
    residualWetness: 0,
    rainAudioGain: 0,
    transitionDuration: 1.4,
    lightDimming: 0,
    mistOpacity: 0,
    windSlantX: 0,
    windSlantZ: 0,
  },

  // Rooftop Network: High-altitude exposed bridge storm (kiosk & access decks stay sheltered)
  rooftops: {
    kind: 'light_rain',
    label: 'Skyline Squall',
    allowRain: true,
    baseIntensity: 0.78,
    particleDensity: 0.82,
    fogBase: 0.016,
    fogRainBoost: 0.012,
    fogColorDry: 0x141414,
    fogColorRain: 0x1e1e1e,
    wetnessTarget: 0.92,
    residualWetness: 0.4,
    rainAudioGain: 0.78,
    transitionDuration: 2.6,
    lightDimming: 0.22,
    mistOpacity: 0.22,
    windSlantX: -0.26,
    windSlantZ: 0.09,
  },
};

export function createWeatherProfileOverride(
  base: DistrictWeatherProfile,
  overrides: Partial<DistrictWeatherProfile>
): DistrictWeatherProfile {
  return { ...base, ...overrides };
}

export function isPointUnderShelter(x: number, z: number, shelters: ShelterBox[]): boolean {
  for (let i = 0; i < shelters.length; i++) {
    const s = shelters[i];
    if (x >= s.minX && x <= s.maxX && z >= s.minZ && z <= s.maxZ) {
      return true;
    }
  }
  return false;
}

export function findActiveRainSubZone(
  x: number,
  z: number,
  zones: RainSubZone[]
): RainSubZone | null {
  for (let i = 0; i < zones.length; i++) {
    const zone = zones[i];
    if (x >= zone.minX && x <= zone.maxX && z >= zone.minZ && z <= zone.maxZ) {
      return zone;
    }
  }
  return null;
}

/**
 * Evaluates a smooth intermittent weather cycle [0..1] for districts with occasional rain.
 */
export function evaluateWeatherCycle(
  cycle: WeatherCycleConfig | undefined,
  elapsedSeconds: number
): number {
  if (!cycle) return 1;
  const total = Math.max(1, cycle.dryDuration + cycle.rainDuration);
  const offset = cycle.startDry ? 0 : cycle.dryDuration;
  const t = (elapsedSeconds + offset) % total;
  const ramp = Math.min(cycle.rampDuration, cycle.rainDuration * 0.45, cycle.dryDuration * 0.45);

  if (t < cycle.dryDuration) return 0;
  const rainT = t - cycle.dryDuration;
  if (rainT < ramp) return rainT / Math.max(0.01, ramp);
  if (rainT > cycle.rainDuration - ramp) {
    return Math.max(0, (cycle.rainDuration - rainT) / Math.max(0.01, ramp));
  }
  return 1;
}

export function formatWeatherStatus(
  profile: DistrictWeatherProfile,
  liveIntensity: number,
  sheltered: boolean
): string {
  if (!profile.allowRain) return profile.label;
  if (sheltered) return 'Sheltered';
  if (liveIntensity >= 0.65) return 'Heavy Rain';
  if (liveIntensity >= 0.28) return 'Rain';
  if (liveIntensity >= 0.06) return 'Light Rain';
  return profile.kind === 'intermittent' ? 'Dry · Overcast' : 'Dry';
}
