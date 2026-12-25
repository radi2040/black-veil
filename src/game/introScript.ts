import { MusicCue } from './soundtrack';

export type SubtitleLanguage = 'en' | 'off';

export interface IntroSubtitleCue {
  /** Offset in seconds from the start of the chapter narration audio */
  start: number;
  /** Offset in seconds from the start of the chapter narration audio */
  end: number;
  en: string;
}

export interface IntroChapter {
  id: string;
  index: number;
  scene:
    | 'city_aerial'
    | 'street_arteries'
    | 'vantage_spire'
    | 'surveillance'
    | 'secret_lab'
    | 'discovery'
    | 'vanished'
    | 'detective_desk';
  titleEn: string;
  audioSrc: string;
  /** Measured duration of the generated MP3 narration file */
  audioDuration: number;
  /** Atmospheric visual lead-in before narrator speaks */
  preRoll: number;
  /** Breathing room / music swell after narrator finishes */
  postRoll: number;
  musicCue: MusicCue;
  /** 0..1 base music bed level during silence; ducks lower during speech */
  musicGain: number;
  rainLevel: number;
  /** Optional dramatic silence window relative to chapter start */
  silenceWindow?: [number, number];
  /** Play deep cinematic sub-bass impact at chapter cut */
  impactOnEnter?: boolean;
  subtitles: IntroSubtitleCue[];
}

export const INTRO_CHAPTERS: IntroChapter[] = [
  {
    id: 'ch01_city',
    index: 0,
    scene: 'city_aerial',
    titleEn: 'I · Paris, 2049',
    audioSrc: '/audio/intro/ch01_city.mp3',
    audioDuration: 24.24,
    preRoll: 2.8,
    postRoll: 2.2,
    musicCue: 'menu',
    musicGain: 0.72,
    rainLevel: 0.65,
    impactOnEnter: true,
    subtitles: [
      { start: 0.0, end: 3.1, en: 'Paris. 2049.' },
      { start: 3.2, end: 9.0, en: 'They stopped building monuments to gods a century ago.' },
      { start: 9.1, end: 13.8, en: 'Now they build them to concrete, glass, and silence.' },
      { start: 13.9, end: 19.6, en: 'From forty stories up, the rain looks clean... almost forgiving.' },
      { start: 19.7, end: 24.2, en: 'Down here, it only polishes the steel.' },
    ],
  },
  {
    id: 'ch02_arteries',
    index: 1,
    scene: 'street_arteries',
    titleEn: 'II · The Bargain',
    audioSrc: '/audio/intro/ch02_arteries.mp3',
    audioDuration: 19.94,
    preRoll: 1.4,
    postRoll: 1.8,
    musicCue: 'rain',
    musicGain: 0.62,
    rainLevel: 0.85,
    subtitles: [
      { start: 0.0, end: 5.5, en: 'Ten million people cross these avenues every morning without ever raising their eyes.' },
      { start: 5.6, end: 10.6, en: 'They work beneath the towers. They ride the vaulted tunnels.' },
      { start: 10.7, end: 16.2, en: 'They trade yesterday for shelter... and call the quiet peace.' },
      { start: 16.3, end: 19.9, en: 'That was always the bargain.' },
    ],
  },
  {
    id: 'ch03_vantage',
    index: 2,
    scene: 'vantage_spire',
    titleEn: 'III · Vantage Corporation',
    audioSrc: '/audio/intro/ch03_vantage.mp3',
    audioDuration: 27.48,
    preRoll: 1.4,
    postRoll: 2.0,
    musicCue: 'city',
    musicGain: 0.72,
    rainLevel: 0.35,
    impactOnEnter: true,
    subtitles: [
      { start: 0.0, end: 5.0, en: 'And at the center of that bargain... stands VANTAGE Corporation.' },
      { start: 5.1, end: 9.8, en: 'It did not conquer this city with armies.' },
      { start: 9.9, end: 16.5, en: 'It conquered it with medicine, transit, credit, and memory.' },
      { start: 16.6, end: 22.0, en: 'One by one, every civic record passed through its glass cathedral...' },
      { start: 22.1, end: 27.48, en: 'Until the company stopped serving the future, and started authoring it.' },
    ],
  },
  {
    id: 'ch04_surveillance',
    index: 3,
    scene: 'surveillance',
    titleEn: 'IV · Under Observation',
    audioSrc: '/audio/intro/ch04_surveillance.mp3',
    audioDuration: 25.56,
    preRoll: 1.2,
    postRoll: 2.0,
    musicCue: 'tension',
    musicGain: 0.65,
    rainLevel: 0.52,
    impactOnEnter: true,
    subtitles: [
      { start: 0.0, end: 5.5, en: 'Every crossing remembers your gait. Every doorway weighs your pulse.' },
      { start: 5.6, end: 12.2, en: 'Their artificial minds do not merely watch the streets... they decide which questions belong in them.' },
      { start: 12.3, end: 17.5, en: 'Crime fell. Unrest vanished.' },
      { start: 17.6, end: 25.56, en: 'And somewhere between efficiency and obedience, a whole city forgot how to whisper.' },
    ],
  },
  {
    id: 'ch05_lab',
    index: 4,
    scene: 'secret_lab',
    titleEn: 'V · Annex Zero',
    audioSrc: '/audio/intro/ch05_lab.mp3',
    audioDuration: 21.62,
    preRoll: 1.6,
    postRoll: 1.6,
    musicCue: 'investigation',
    musicGain: 0.58,
    rainLevel: 0.0,
    subtitles: [
      { start: 0.0, end: 8.2, en: 'Four levels beneath the industrial docks, far from the rain, lies a facility absent from every municipal blueprint.' },
      { start: 8.3, end: 15.2, en: 'Its chief architect was Dr. Elias Voss—a man paid to preserve human history.' },
      { start: 15.3, end: 21.62, en: 'Until the night he noticed the ink was still wet on the past.' },
    ],
  },
  {
    id: 'ch06_discovery',
    index: 5,
    scene: 'discovery',
    titleEn: 'VI · The Charter',
    audioSrc: '/audio/intro/ch06_discovery.mp3',
    audioDuration: 26.57,
    preRoll: 1.4,
    postRoll: 2.2,
    musicCue: 'investigation',
    musicGain: 0.52,
    rainLevel: 0.0,
    silenceWindow: [15.5, 20.5],
    impactOnEnter: true,
    subtitles: [
      { start: 0.0, end: 6.4, en: 'Inside the sealed archive, Voss uncovered a charter signed in 2026.' },
      { start: 6.5, end: 13.0, en: 'Names of citizens who never existed. Decades rewritten between two heartbeats.' },
      { start: 13.1, end: 18.8, en: 'Memory itself... treated like classified freight.' },
      { start: 18.9, end: 26.57, en: 'What he found was not a flaw in the machine. It was the blueprint.' },
    ],
  },
  {
    id: 'ch07_vanished',
    index: 6,
    scene: 'vanished',
    titleEn: 'VII · Vanished',
    audioSrc: '/audio/intro/ch07_vanished.mp3',
    audioDuration: 20.16,
    preRoll: 1.2,
    postRoll: 2.4,
    musicCue: 'resolution',
    musicGain: 0.42,
    rainLevel: 0.0,
    silenceWindow: [0.0, 2.5],
    impactOnEnter: true,
    subtitles: [
      { start: 0.0, end: 6.4, en: 'Forty-eight hours later, the security feeds went blind for seven minutes.' },
      { start: 6.5, end: 13.0, en: 'When the lights returned... the glass was cold. The terminal was wiped.' },
      { start: 13.1, end: 20.16, en: 'And Dr. Elias Voss had ceased to exist in every official file in Europe.' },
    ],
  },
  {
    id: 'ch08_detective',
    index: 7,
    scene: 'detective_desk',
    titleEn: 'VIII · First Clue',
    audioSrc: '/audio/intro/ch08_detective.mp3',
    audioDuration: 23.52,
    preRoll: 2.0,
    postRoll: 5.8,
    musicCue: 'menu',
    musicGain: 0.56,
    rainLevel: 0.72,
    silenceWindow: [12.0, 17.5],
    impactOnEnter: true,
    subtitles: [
      { start: 0.0, end: 3.4, en: 'Which brings the file to my desk.' },
      { start: 3.5, end: 11.4, en: 'One encrypted transmission, routed through a dead line no agency still monitors... pointing straight into Place Vendôme.' },
      { start: 11.5, end: 16.0, en: 'They thought the truth could be erased.' },
      { start: 16.1, end: 19.3, en: 'They were wrong.' },
      { start: 19.4, end: 23.52, en: 'Because someone remembered.' },
    ],
  },
];

export const INTRO_TOTAL_DURATION = INTRO_CHAPTERS.reduce(
  (sum, ch) => sum + ch.preRoll + ch.audioDuration + ch.postRoll,
  0
);

export function getChapterStartOffset(index: number): number {
  let acc = 0;
  for (let i = 0; i < index && i < INTRO_CHAPTERS.length; i++) {
    acc += INTRO_CHAPTERS[i].preRoll + INTRO_CHAPTERS[i].audioDuration + INTRO_CHAPTERS[i].postRoll;
  }
  return acc;
}
