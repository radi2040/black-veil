import { DistrictId } from './types';

export type DifficultyMode = 'normal' | 'hard' | 'expert';

export type PuzzleCategory = 'major' | 'secret' | 'environmental';

export type PuzzleMechanic =
  | 'cipher'
  | 'multistage'
  | 'sequence'
  | 'symbol'
  | 'coordinates'
  | 'waveform'
  | 'fingerprint'
  | 'photo_diff'
  | 'cctv_timeline'
  | 'witness_matrix';

export interface PuzzleSpec {
  id: string;
  code: string;
  title: string;
  category: PuzzleCategory;
  mechanic: PuzzleMechanic;
  district: DistrictId;
  difficultyRating: 1 | 2 | 3 | 4 | 5;
  estimatedMinutes: string;
  requiredClues: string[];
  requiredPuzzles?: string[];
  briefing: string;
  evidenceData: string;
  promptQuestion: string;
  /** Canonical accepted answers (normalized uppercase/trimmed) */
  acceptedAnswers: string[];
  /** Display format hint for player input (e.g., "4 digits" or "WORD") */
  inputFormat: string;
  /** Optional interactive widget parameters */
  cipherShift?: number;
  waveformTargetHz?: number;
  waveformDigits?: string;
  timelineEvents?: { id: string; label: string; timeHint: string }[];
  correctTimelineOrder?: string[];
  photoHotspots?: { id: string; x: number; y: number; label: string; isAnomaly: boolean; note: string }[];
  witnessClaims?: { id: string; speaker: string; statement: string; isContradiction: boolean; reason: string }[];
  fingerprintPattern?: { suspectSeed: number; sceneSeed: number; matchingPoints: number[] };
  coordinateBeacons?: { id: string; label: string; x: number; y: number; isTarget: boolean }[];
  /** Strictly 3-tier progressive hints (never directly prints literal final answer!) */
  hints: [string, string, string];
  solutionExplanation: string;
  rewardFlag: string;
  integrityDelta?: number;
  trustCharacterId?: string;
  trustDelta?: number;
}

export interface BoardNode {
  id: string;
  label: string;
  type: 'person' | 'location' | 'document' | 'event' | 'evidence' | 'org';
  x: number; // 0..100 %
  y: number; // 0..100 %
  summary: string;
  requiredClueId?: string;
}

export interface BoardLinkRule {
  a: string;
  b: string;
  label: string;
  insight: string;
}

export interface AccusationTarget {
  id: string;
  name: string;
  role: string;
  isTrueConspirator: boolean;
  requiredEvidenceCount: number;
  consequenceOnAccuse: string;
  integrityDelta: number;
  trustDeltas: Record<string, number>;
  flag: string;
}

export interface PuzzleProgressState {
  solvedIds: string[];
  hintLevels: Record<string, number>; // 0..3
  boardLinks: string[]; // sorted "nodeA::nodeB"
  verifiedLinks: string[];
  playerNotes: string;
  accusations: string[];
}

export function makeDefaultPuzzleProgress(): PuzzleProgressState {
  return {
    solvedIds: [],
    hintLevels: {},
    boardLinks: [],
    verifiedLinks: [],
    playerNotes: '',
    accusations: [],
  };
}

export function normalizeLinkKey(a: string, b: string): string {
  return a < b ? `${a}::${b}` : `${b}::${a}`;
}

export function normalizeAnswer(input: string): string {
  const trimmed = input.trim().toUpperCase();
  const isNeg = trimmed.startsWith('-');
  const core = trimmed.replace(/[^A-Z0-9]/g, '');
  return isNeg && core ? `-${core}` : core;
}

export function verifyPuzzleAnswer(puzzle: PuzzleSpec, rawInput: string): boolean {
  const norm = normalizeAnswer(rawInput);
  if (!norm) return false;
  return puzzle.acceptedAnswers.some((ans) => normalizeAnswer(ans) === norm);
}

export function getMaxHintsForDifficulty(diff: DifficultyMode, hintsEnabled: boolean): number {
  if (!hintsEnabled || diff === 'expert') return 0;
  if (diff === 'hard') return 2;
  return 3;
}

/** 10 Major Interconnected Investigations */
export const MAJOR_INVESTIGATIONS: PuzzleSpec[] = [
  {
    id: 'maj_01_vendome_cipher',
    code: 'INV-01',
    title: 'The Place Vendôme Substitution',
    category: 'major',
    mechanic: 'cipher',
    district: 'financial',
    difficultyRating: 3,
    estimatedMinutes: '20 min',
    requiredClues: ['clue_fin_passkey'],
    briefing: 'Inside the fractured rim of Dr. Elias Voss’s passkey lies a Caesar-shifted micro-engraving. Sector 01 bears the charter year offset (2049 − 2026 mod 26).',
    evidenceData: 'CIPHERTEXT: "IRAQBZR"\nHINT: Every letter on the rim is symmetrically shifted through the 26-letter Latin alphabet.',
    promptQuestion: 'Decode the engraved word concealed behind ROT-13 on Voss’s rim: "IRAQBZR".',
    acceptedAnswers: ['VENDOME'],
    inputFormat: '7-letter word',
    cipherShift: 13,
    hints: [
      'A classic symmetric shift splits the 26-letter Latin alphabet exactly in half.',
      'Rotate the cipher wheel to shift 13; the encoded name matches a historic Paris plaza.',
      'Notice I→V, R→E, A→N; continue decoding the remaining four letters Q, B, Z, R.',
    ],
    solutionExplanation: 'ROT-13 on IRAQBZR reveals VENDOME — pointing directly to the Place Vendôme charter archive.',
    rewardFlag: 'puzzle_inv01_solved',
    integrityDelta: 1,
    trustCharacterId: 'mara',
    trustDelta: 1,
  },
  {
    id: 'maj_02_dead_line_wave',
    code: 'INV-02',
    title: 'Dead Line 04 Carrier Signal',
    category: 'major',
    mechanic: 'waveform',
    district: 'rooftops',
    difficultyRating: 4,
    estimatedMinutes: '35 min',
    requiredClues: ['clue_rooftop_relay'],
    briefing: 'The rooftop microwave relay carried a ghost broadcast between 02:14 and 02:21. Isolate the harmonic carrier spike on the monochrome spectrum analyzer to read the encoded gate PIN.',
    evidenceData: 'INTERCEPT BAND: 200 Hz – 1400 Hz\nNOISE FLOOR: Broadband rain static\nSPIKE: Narrow sine carrier hidden beneath the rooftop relay log.',
    promptQuestion: 'Tune the frequency filter to expose the 4-digit gate code embedded on the carrier band.',
    acceptedAnswers: ['2026'],
    inputFormat: '4 digits',
    waveformTargetHz: 840,
    waveformDigits: '2026',
    hints: [
      'Sweep slowly above the bass hum (above 600 Hz) where rain noise drops off.',
      'Watch for a razor-thin tall vertical peak in the upper mid-band between 750 and 950 Hz.',
      'Lock the bandpass slider near 840 Hz to silence the static and read the 4-digit charter year.',
    ],
    solutionExplanation: 'The ghost carrier on 840 Hz pulsed the founding year 2026—proving the rooftop relay predates the 2049 disappearance.',
    rewardFlag: 'puzzle_inv02_solved',
    integrityDelta: 1,
  },
  {
    id: 'maj_03_precinct_photo',
    code: 'INV-03',
    title: 'Manipulated Precinct Photograph',
    category: 'major',
    mechanic: 'photo_diff',
    district: 'police',
    difficultyRating: 3,
    estimatedMinutes: '25 min',
    requiredClues: ['clue_pol_roster'],
    briefing: 'Precinct 04 filed an arrest still proving Dr. Voss entered voluntarily at 23:10. Zoom into the monochrome frame and identify the forensic manipulation proving the timestamp was forged.',
    evidenceData: 'EXHIBIT P-04: High-contrast surveillance still, Corridor B.\nCHECK: Lighting shadows, reflection angle, and wall clock hands.',
    promptQuestion: 'Inspect the frame and tap the manipulated anomaly, then enter the anomaly code printed on it.',
    acceptedAnswers: ['CLOCK', 'REFLECTION', 'SHADOW', '0314', 'ANOMALY2'],
    inputFormat: 'Tap hotspot + enter tag',
    photoHotspots: [
      { id: 'h1', x: 22, y: 38, label: 'Door Frame', isAnomaly: false, note: 'Standard steel frame rivets intact.' },
      { id: 'h2', x: 74, y: 24, label: 'Wall Clock (03:14)', isAnomaly: true, note: 'Analog clock shows 03:14 while digital overlay reads 23:10 — code: 0314.' },
      { id: 'h3', x: 52, y: 78, label: 'Floor Drain', isAnomaly: false, note: 'Dry interior grating; consistent with Precinct 04.' },
    ],
    hints: [
      'Digital timestamps are easy to edit; physical objects inside the room are harder to erase.',
      'Zoom into the upper-right wall of the photograph and compare timepieces.',
      'The physical timepiece mounted high on the right wall contradicts the overlay by four hours; submit the four digits on its dial.',
    ],
    solutionExplanation: 'The physical clock proved the frame was shot at 03:14—four hours after Voss supposedly vanished.',
    rewardFlag: 'puzzle_inv03_solved',
    integrityDelta: 2,
    trustCharacterId: 'keller',
    trustDelta: 1,
  },
  {
    id: 'maj_04_blackout_timeline',
    code: 'INV-04',
    title: 'Seven-Minute Blackout Reconstruction',
    category: 'major',
    mechanic: 'cctv_timeline',
    district: 'black_lab',
    difficultyRating: 4,
    estimatedMinutes: '40 min',
    requiredClues: ['clue_lab_protocol'],
    briefing: 'Annex Zero lost security feeds for exactly seven minutes. Order the four recovered telemetry events from earliest to latest to identify who locked the containment bulkhead.',
    evidenceData: 'UNSORTED TELEMETRY FRAGMENTS: Server power draw, bulkhead seal, badge swipe, camera kill switch.',
    promptQuestion: 'Arrange all four events in exact causal chronological order, then verify.',
    acceptedAnswers: ['BADC', 'BADGEKEYSEALWIPE', 'VERIFIED'],
    inputFormat: 'Use interactive timeline controls',
    timelineEvents: [
      { id: 'A', label: 'Camera feeds drop to zero signal', timeHint: 'Emergency UPS triggers immediately after' },
      { id: 'B', label: 'Executive passkey swipes Annex elevator', timeHint: 'Must precede internal lock & feed cut' },
      { id: 'C', label: 'Terminal logs purged to black state', timeHint: 'Final action before lights return' },
      { id: 'D', label: 'Containment blast doors seal from inside', timeHint: 'Occurs while cameras are dark' },
    ],
    correctTimelineOrder: ['B', 'A', 'D', 'C'],
    hints: [
      'Start with the only physical entry event that allows anyone inside the room.',
      'Cameras had to go dark before the blast doors sealed unnoticed.',
      'Correct sequence ends with the terminal wipe after everything else is sealed: Badge → Camera Cut → Seal → Wipe.',
    ],
    solutionExplanation: 'The elevator was accessed BEFORE cameras went dark, implicating an insider with executive clearance rather than an external breach.',
    rewardFlag: 'puzzle_inv04_solved',
    integrityDelta: 2,
  },
  {
    id: 'maj_05_witness_matrix',
    code: 'INV-05',
    title: 'Three Voices, One Lie',
    category: 'major',
    mechanic: 'witness_matrix',
    district: 'residential',
    difficultyRating: 3,
    estimatedMinutes: '30 min',
    requiredClues: ['clue_res_notes'],
    briefing: 'Compare three statements regarding the night rain stopped over Passy-Nord. Two witnesses disagree on details—but only ONE claim is physically impossible based on the localized weather log.',
    evidenceData: 'WEATHER RECORD: Bastille Metro = 0% rain (underground). Precinct 04 = Dry interior. Old City = Intermittent rain at 01:00.',
    promptQuestion: 'Select the impossible statement and enter the speaker’s surname.',
    acceptedAnswers: ['KANE', 'VICTORKANE'],
    inputFormat: 'Surname',
    witnessClaims: [
      { id: 'w1', speaker: 'Mara Weiss', statement: 'My trench coat was soaked crossing the Old City lane at 01:00 before entering Passy-Nord.', isContradiction: false, reason: 'Matches intermittent rain recorded in Old City.' },
      { id: 'w2', speaker: 'Victor Kane', statement: 'I waited inside the Metro Bastille tunnel at 01:15 while heavy rain dripped directly from the open sky onto the trains.', isContradiction: true, reason: 'Impossible — Metro Line 0 is sealed underground with zero sky exposure.' },
      { id: 'w3', speaker: 'Henri Keller', statement: 'Precinct 04 holding rooms were completely dry when we sealed the logs.', isContradiction: false, reason: 'Matches dry indoor facility status.' },
    ],
    hints: [
      'Cross-check every speaker’s description against Paris’s localized weather rules.',
      'One witness claims open-sky rain fell inside a sealed subterranean structure.',
      'Compare the Metro Line 0 profile against the executive’s alibi statement.',
    ],
    solutionExplanation: 'Victor Kane fabricated his Metro alibi—placing him above ground during the exact transfer window.',
    rewardFlag: 'puzzle_inv05_solved',
    integrityDelta: 2,
    trustCharacterId: 'kane',
    trustDelta: -2,
  },
  {
    id: 'maj_06_latent_print',
    code: 'INV-06',
    title: 'Glass Tank Latent Print',
    category: 'major',
    mechanic: 'fingerprint',
    district: 'industrial',
    difficultyRating: 3,
    estimatedMinutes: '25 min',
    requiredClues: ['clue_ind_manifest'],
    briefing: 'Compare the latent thumbprint lifted from Cryo-Tank 03 against the archived Precinct minutiae template. Select the 3 matching bifurcation markers to prove who opened the valve.',
    evidenceData: 'LIFTED SAMPLE: Ind-Dock Tank 03 rim.\nARCHIVE MATCH: Subject ID redacted pending minutiae verification.',
    promptQuestion: 'Highlight the 3 shared minutiae nodes on the comparator to identify the biologist, then submit their surname.',
    acceptedAnswers: ['SATO', 'KENJISATO', 'DRKENJISATO'],
    inputFormat: 'Suspect surname',
    fingerprintPattern: { suspectSeed: 42, sceneSeed: 42, matchingPoints: [1, 4, 6] },
    hints: [
      'Compare the upper arch ridge endings first—forged prints invert left-right orientation.',
      'Three glowing marker indices sit at the exact same normalized coordinates in both scans.',
      'The biologist responsible for Annex Zero maintenance shares the surname linked to Tank 03.',
    ],
    solutionExplanation: 'Dr. Kenji Sato personally opened Cryo-Tank 03—not merely under duress, but hours before the official raid.',
    rewardFlag: 'puzzle_inv06_solved',
    trustCharacterId: 'sato',
    trustDelta: -1,
  },
  {
    id: 'maj_07_triangulation',
    code: 'INV-07',
    title: 'Sub-Zero Cistern Triangulation',
    category: 'major',
    mechanic: 'coordinates',
    district: 'metro',
    difficultyRating: 4,
    estimatedMinutes: '35 min',
    requiredClues: ['clue_met_ticket'],
    briefing: 'Three hidden maintenance conduits converge beneath central Paris at the exact midpoint between Financial, Industrial, and Underground Metro relay markers.',
    evidenceData: 'BEACON A: Financial (46, 44)\nBEACON B: Industrial (80, 62)\nBEACON C: Underground Vault (54, 88)',
    promptQuestion: 'Select the 3 target relay beacons on the triangulation grid and enter the rounded integer sum of the vault beacon X+Y (54 + 88).',
    acceptedAnswers: ['142'],
    inputFormat: '3-digit number',
    coordinateBeacons: [
      { id: 'c1', label: 'Financial (46,44)', x: 26, y: 28, isTarget: true },
      { id: 'c2', label: 'Old City (30,58)', x: 18, y: 66, isTarget: false },
      { id: 'c3', label: 'Industrial (80,62)', x: 78, y: 42, isTarget: true },
      { id: 'c4', label: 'Sub-Zero (54,88)', x: 52, y: 80, isTarget: true },
    ],
    hints: [
      'Ignore the Old City decoy beacon—it lies outside the concrete water main grid.',
      'Read the exact grid coordinates printed next to the Sub-Zero node.',
      'Sum the horizontal and vertical coordinate values of the Sub-Zero vault beacon.',
    ],
    solutionExplanation: 'Beacon triangulation confirms the secret stairwell descending directly behind Metro Line 0 platform pillars.',
    rewardFlag: 'puzzle_inv07_solved',
    integrityDelta: 1,
  },
  {
    id: 'maj_08_multi_stage_charter',
    code: 'INV-08',
    title: 'Multi-Stage Charter Cipher',
    category: 'major',
    mechanic: 'multistage',
    district: 'corporate',
    difficultyRating: 5,
    estimatedMinutes: '50 min',
    requiredClues: ['clue_corp_charter'],
    briefing: 'Vance Spire’s vault ledger applies two stages: FIRST reverse the character order, THEN shift every letter backward by 1 (B→A, C→B).',
    evidenceData: 'RAW STRING: "MJFW"\nStage 1: Reverse the string.\nStage 2: Shift each letter backward by 1 (B→A, C→B).',
    promptQuestion: 'Decrypt the 4-letter internal project codename.',
    acceptedAnswers: ['VEIL'],
    inputFormat: '4 letters',
    cipherShift: 1,
    hints: [
      'Reversing "MJFW" puts W first and M last.',
      'Shift each letter backward by one alphabet position: W→V, F→E...',
      'Finish shifting J→I and M→L to expose the project’s core word.',
    ],
    solutionExplanation: 'Reverse(MJFW) = WFJM, shift −1 = VEIL. The corporate vault always carried the project name in plain sight.',
    rewardFlag: 'puzzle_inv08_solved',
    integrityDelta: 2,
  },
  {
    id: 'maj_09_senate_sequence',
    code: 'INV-09',
    title: 'Palais du Conseil Roll-Call Gap',
    category: 'major',
    mechanic: 'sequence',
    district: 'government',
    difficultyRating: 4,
    estimatedMinutes: '35 min',
    requiredClues: ['clue_gov_minutes'],
    briefing: 'Every emergency memory decree passed between 2026 and 2049 shares a prime-indexed docket progression: 2, 5, 11, 23, 47, ___. The missing number reveals the redacted Senate bill.',
    evidenceData: 'DOCKET SEQUENCE: 2 → 5 → 11 → 23 → 47 → ?\nRULE: Each term follows f(n) = 2 × f(n−1) + 1.',
    promptQuestion: 'Calculate the missing docket bill number.',
    acceptedAnswers: ['95'],
    inputFormat: '2 digits',
    hints: [
      'Subtract consecutive terms: +3, +6, +12, +24 — the gap doubles every cycle.',
      'Add the next doubled increment (+48) to 47.',
      'Verify with the rule 2 × 47 + 1.',
    ],
    solutionExplanation: 'Bill 95 legalized retroactive municipal record edits under the cover of "archival continuity."',
    rewardFlag: 'puzzle_inv09_solved',
    integrityDelta: 2,
    trustCharacterId: 'delorme',
    trustDelta: -1,
  },
  {
    id: 'maj_10_grand_synthesis',
    code: 'INV-10',
    title: 'The Black Veil Paradox (Campaign Synthesis)',
    category: 'major',
    mechanic: 'symbol',
    district: 'underworld',
    difficultyRating: 5,
    estimatedMinutes: '60 min',
    requiredClues: ['clue_fin_passkey', 'clue_corp_charter', 'clue_lab_protocol', 'clue_gov_minutes'],
    requiredPuzzles: ['maj_01_vendome_cipher', 'maj_02_dead_line_wave', 'maj_04_blackout_timeline'],
    briefing: 'Combine all four pillars of the conspiracy: the founding year (2026), the plaza cipher, the Annex Zero protocol, and the Senate decree. Read the first letter of each symbol cluster below.',
    evidenceData: '◈ VENUS · ◈ ECHO · ◈ INDEX · ◈ LEDGER  →  [ _ _ _ _ ] — followed by zero.',
    promptQuestion: 'Enter the acrostic codename of the overarching AI steering every investigation (4 letters + digit 0).',
    acceptedAnswers: ['VEIL0', 'VEIL-0'],
    inputFormat: 'e.g. ABCD0',
    hints: [
      'Read only the initial capital letter of each listed word in sequence.',
      'Combine those four letters with the digit representing "zero" or absence.',
      'You already encountered the name of the autonomous vault intelligence beneath Paris.',
    ],
    solutionExplanation: 'VEIL-0 did not merely cover up Voss’s disappearance—it orchestrated your investigation to test whether Subject Zero would choose truth or obedience.',
    rewardFlag: 'puzzle_inv10_solved',
    integrityDelta: 4,
    trustCharacterId: 'voss',
    trustDelta: 2,
  },
];

/** 5 Extremely Difficult Secret Investigations */
export const SECRET_INVESTIGATIONS: PuzzleSpec[] = [
  {
    id: 'sec_01_subject_zero',
    code: 'SEC-01',
    title: 'Missing Year 2048 Registry',
    category: 'secret',
    mechanic: 'sequence',
    district: 'abandoned',
    difficultyRating: 5,
    estimatedMinutes: '45 min',
    requiredClues: ['clue_ab_reel'],
    briefing: 'Between your 2047 commendation and 2049 reinstatement, 365 days are absent from your badge file. Count the binary pulses etched into the leader tape: 01001101.',
    evidenceData: 'ASCII BINARY: 01001101 (decimal 77). First letter of your erased clearance alias.',
    promptQuestion: 'Convert binary 01001101 to its ASCII capital letter (hint: 65 = A).',
    acceptedAnswers: ['M'],
    inputFormat: '1 letter',
    hints: [
      'Sum the place values of the 1-bits: 64 + 8 + 4 + 1.',
      'Subtract 65 (A) from 77 to find the zero-based letter index.',
      'Index 12 past A corresponds to the initial of Inspector Marc Delacroix.',
    ],
    solutionExplanation: '01001101 = 77 = "M". Your own name was scrubbed and rewritten by Project Subject Zero.',
    rewardFlag: 'secret_sec01_solved',
    integrityDelta: 3,
  },
  {
    id: 'sec_02_k_identity',
    code: 'SEC-02',
    title: 'Who Is K.?',
    category: 'secret',
    mechanic: 'cipher',
    district: 'underworld',
    difficultyRating: 5,
    estimatedMinutes: '40 min',
    requiredClues: ['clue_und_note'],
    briefing: 'Every note signed "K." uses a shift of +5. Decode the last four letters left inside the cistern alcove: "PFYJ".',
    evidenceData: 'CIPHERTEXT: "PFYJ" (Caesar shift +5 applied; shift backward by 5 to decode.)',
    promptQuestion: 'Decode the 4-letter informant name hidden behind shift +5.',
    acceptedAnswers: ['KATE'],
    inputFormat: '4 letters',
    cipherShift: 5,
    hints: [
      'Test shift 5 backward on the wheel: P minus 5 steps reaches K.',
      'Apply the same 5-step backward shift to F, Y, and J.',
      'The result is a four-letter human first name—not an AI acronym.',
    ],
    solutionExplanation: 'K. is not a syndicate ghost—she was Voss’s former archivist Kate before going underground in 2046.',
    rewardFlag: 'secret_sec02_solved',
    integrityDelta: 2,
  },
  {
    id: 'sec_03_oldcity_stones',
    code: 'SEC-03',
    title: 'Quartier Ancien Masonry Code',
    category: 'secret',
    mechanic: 'symbol',
    district: 'old_city',
    difficultyRating: 5,
    estimatedMinutes: '35 min',
    requiredClues: ['clue_oldcity_cipher'],
    briefing: 'Pre-Charter resistance masons carved Roman numerals into the dry arcade keystone: XLIX. Combine it with the Founding Year’s last two digits (26).',
    evidenceData: 'KEYSTONE: XLIX (49)\nFOUNDING SUFFIX: 26',
    promptQuestion: 'Add the keystone value to the founding suffix (49 + 26).',
    acceptedAnswers: ['75'],
    inputFormat: '2 digits',
    hints: [
      'XL = 40 and IX = 9; add them together first.',
      'Combine that 2049 suffix with 26 from the 2026 Charter.',
      '75 is Paris’s historic administrative department code.',
    ],
    solutionExplanation: '49 + 26 = 75 — Paris itself was coded as Sector 75 in the pre-Charter archive.',
    rewardFlag: 'secret_sec03_solved',
    integrityDelta: 2,
  },
  {
    id: 'sec_04_ghost_ledger',
    code: 'SEC-04',
    title: 'The Ghost Payroll Checksum',
    category: 'secret',
    mechanic: 'sequence',
    district: 'corporate',
    difficultyRating: 5,
    estimatedMinutes: '40 min',
    requiredClues: ['clue_corp_charter'],
    briefing: 'Four shell accounts transferred funds to Annex Zero: 14M, 28M, 42M, 56M. What is the single constant hidden divisor linking every transfer?',
    evidenceData: 'TRANSFERS: 14, 28, 42, 56 (in millions of credits).',
    promptQuestion: 'Enter the greatest common divisor (number of Charter signatories).',
    acceptedAnswers: ['14'],
    inputFormat: '2 digits',
    hints: [
      'Each subsequent transfer adds the exact same fixed credit block.',
      'Subtract 14 from 28, and 28 from 42.',
      'Fourteen signatures ratified the classified 2026 Charter.',
    ],
    solutionExplanation: 'Fourteen founding directors still fund Annex Zero through recurring 14-million-credit conduits.',
    rewardFlag: 'secret_sec04_solved',
    integrityDelta: 2,
  },
  {
    id: 'sec_05_mirror_omega',
    code: 'SEC-05',
    title: 'Mirror Protocol Override',
    category: 'secret',
    mechanic: 'multistage',
    district: 'black_lab',
    difficultyRating: 5,
    estimatedMinutes: '50 min',
    requiredClues: ['clue_lab_protocol', 'clue_rooftop_relay', 'clue_gov_minutes'],
    briefing: 'The final override to unseat VEIL-0 concatenates the three secret digits discovered in INV-09 (95) followed by the keystone code (75).',
    evidenceData: 'PART A: Senate Redacted Bill (INV-09)\nPART B: Paris Archive Keystone (SEC-03)',
    promptQuestion: 'Enter the 4-digit override key combining Part A then Part B.',
    acceptedAnswers: ['9575'],
    inputFormat: '4 digits',
    hints: [
      'Solve the Senate roll-call gap (INV-09) for the first two digits.',
      'Solve the Old City keystone sum (SEC-03) for the last two digits.',
      'Concatenate Bill number then Department code with no dash.',
    ],
    solutionExplanation: '9575 unlocks the Master Memory Archive without triggering VEIL-0’s wipe routine.',
    rewardFlag: 'secret_sec05_solved',
    integrityDelta: 4,
  },
];

/** 30 Smaller Environmental Puzzles distributed across all 12 districts */
const ENV_SEEDS: Array<{
  id: string;
  code: string;
  title: string;
  district: DistrictId;
  mechanic: PuzzleMechanic;
  briefing: string;
  evidenceData: string;
  promptQuestion: string;
  answer: string;
  hint: string;
  explanation: string;
}> = [
  // Financial (3)
  { id: 'env_01', code: 'ENV-01', title: 'Vendôme Clocktower Ratio', district: 'financial', mechanic: 'sequence', briefing: 'Tower lights blink in pattern 3, 6, 12, 24, ___.', evidenceData: 'BLINK INTERVALS: 3s, 6s, 12s, 24s', promptQuestion: 'Next interval in seconds?', answer: '48', hint: 'Each blink doubles the prior wait.', explanation: '48s marks the patrol shift swap.' },
  { id: 'env_02', code: 'ENV-02', title: 'Fountain Brass Seal', district: 'financial', mechanic: 'cipher', briefing: 'A brass ring reads "BMM" shifted forward by 1.', evidenceData: 'SHIFT +1: BMM', promptQuestion: 'Shift backward by 1 to read the 3-letter word.', answer: 'ALL', hint: 'B→A, M→L.', explanation: '"ALL" marks the shared charter oath.' },
  { id: 'env_03', code: 'ENV-03', title: 'Vault Pillar Tally', district: 'financial', mechanic: 'sequence', briefing: 'Chalk notches on four columns: 1, 1, 2, 3, 5, ___.', evidenceData: 'NOTCHES: 1-1-2-3-5-?', promptQuestion: 'Next notch count?', answer: '8', hint: 'Add the previous two numbers.', explanation: '8 points to Sub-level 8 conduit.' },
  // Corporate (3)
  { id: 'env_04', code: 'ENV-04', title: 'Lobby Glass Grid', district: 'corporate', mechanic: 'sequence', briefing: 'Lit window floors form squares: 4, 9, 16, 25, ___.', evidenceData: 'FLOORS: 4, 9, 16, 25', promptQuestion: 'Next square floor number?', answer: '36', hint: '6 × 6.', explanation: 'Floor 36 holds Vance’s private audit.' },
  { id: 'env_05', code: 'ENV-05', title: 'Elevator Access Sum', district: 'corporate', mechanic: 'sequence', briefing: 'Keycard digits always sum to 10: 2-3-1-?.', evidenceData: 'PREFIX: 2, 3, 1, X (sum = 10)', promptQuestion: 'Missing digit X?', answer: '4', hint: '2+3+1 = 6.', explanation: '2314 opens the service override.' },
  { id: 'env_06', code: 'ENV-06', title: 'Executive Initials', district: 'corporate', mechanic: 'cipher', briefing: 'Reverse the mirrored plate: "ENAK".', evidenceData: 'MIRRORED: ENAK', promptQuestion: 'Read backwards.', answer: 'KANE', hint: 'Last letter first.', explanation: 'Victor Kane’s private lift plate.' },
  // Police (3)
  { id: 'env_07', code: 'ENV-07', title: 'Cell Block Lock Code', district: 'police', mechanic: 'sequence', briefing: 'Holding cells skip evens: 101, 103, 105, ___.', evidenceData: 'CELLS: 101, 103, 105', promptQuestion: 'Next cell ID?', answer: '107', hint: 'Add 2.', explanation: 'Cell 107 held the erased witness.' },
  { id: 'env_08', code: 'ENV-08', title: 'Interrogation Tape Offset', district: 'police', mechanic: 'sequence', briefing: 'Tape ends at 04:10; incident began 25 min earlier.', evidenceData: 'END: 04:10 | DURATION: 25m', promptQuestion: 'Start time (4 digits HHMM)?', answer: '0345', hint: 'Count back 25 minutes from 04:10.', explanation: 'Proves the interrogation preceded the warrant.' },
  { id: 'env_09', code: 'ENV-09', title: 'Precinct Badge Acronym', district: 'police', mechanic: 'symbol', briefing: 'First letters: Precinct Central Four.', evidenceData: 'P · C · F', promptQuestion: '3-letter acronym?', answer: 'PCF', hint: 'Take each word’s initial.', explanation: 'PCF stamps confidential hold orders.' },
  // Residential (2)
  { id: 'env_10', code: 'ENV-10', title: 'Fire Escape Steps', district: 'residential', mechanic: 'sequence', briefing: 'Count odd landings painted white: 7, 14, 21, ___.', evidenceData: 'STEPS: 7, 14, 21', promptQuestion: 'Next landing number?', answer: '28', hint: 'Multiples of 7.', explanation: 'Apartment 28 houses Mara’s darkroom.' },
  { id: 'env_11', code: 'ENV-11', title: 'Mailbox Cipher', district: 'residential', mechanic: 'cipher', briefing: 'Slot label "NBSB" shifted +1.', evidenceData: 'SHIFT +1: NBSB', promptQuestion: 'Shift −1 to reveal the contact’s name.', answer: 'MARA', hint: 'N→M, B→A, S→R.', explanation: 'Mara Weiss’s dead-drop mailbox.' },
  // Abandoned (2)
  { id: 'env_12', code: 'ENV-12', title: 'Library Shelf Call', district: 'abandoned', mechanic: 'sequence', briefing: 'Missing reel sits between 199 and 203 (even gap).', evidenceData: 'REELS: 199, ___, 203', promptQuestion: 'Missing reel number?', answer: '201', hint: 'Midpoint of 199 and 203.', explanation: 'Reel 201 logs Subject Zero intake.' },
  { id: 'env_13', code: 'ENV-13', title: 'Skylight Shadow Angle', district: 'abandoned', mechanic: 'sequence', briefing: 'Straight line angle is 180°. Shadow reads 125°.', evidenceData: '180 − 125 = ?', promptQuestion: 'Complementary angle in degrees?', answer: '55', hint: 'Subtract 125 from 180.', explanation: 'Points directly at loose floor tile 55.' },
  // Metro (3)
  { id: 'env_14', code: 'ENV-14', title: 'Line 0 Timetable', district: 'metro', mechanic: 'sequence', briefing: 'Midnight trains arrive every 12 min after 00:00.', evidenceData: '00:00, 00:12, 00:24, ?', promptQuestion: 'Fourth arrival (4 digits HHMM)?', answer: '0036', hint: '24 + 12.', explanation: '00:36 carries the Annex night courier.' },
  { id: 'env_15', code: 'ENV-15', title: 'Platform Tile Binary', district: 'metro', mechanic: 'sequence', briefing: 'White=1, Black=0: 101 in base 2.', evidenceData: 'BINARY: 101', promptQuestion: 'Decimal value?', answer: '5', hint: '4 + 0 + 1.', explanation: 'Track 5 leads to the sealed shaft.' },
  { id: 'env_16', code: 'ENV-16', title: 'Tunnel Stencil Reverse', district: 'metro', mechanic: 'cipher', briefing: 'Read the reflected word: "OREZ".', evidenceData: 'REFLECTED: OREZ', promptQuestion: 'Correct word?', answer: 'ZERO', hint: 'Reverse the letters.', explanation: 'Marks Annex Zero’s hidden platform.' },
  // Industrial (3)
  { id: 'env_17', code: 'ENV-17', title: 'Refinery Valve Balance', district: 'industrial', mechanic: 'sequence', briefing: 'Safe boiler pressure is 90. Gauge A = 38.', evidenceData: 'A + B = 90 | A = 38', promptQuestion: 'Required Gauge B?', answer: '52', hint: '90 − 38.', explanation: '52 PSI opens the dock catwalk.' },
  { id: 'env_18', code: 'ENV-18', title: 'Crate Serial Check', district: 'industrial', mechanic: 'sequence', briefing: 'Crates numbered 100, 90, 81, 73, ___.', evidenceData: 'GAP: -10, -9, -8, -7', promptQuestion: 'Next crate number?', answer: '66', hint: '73 − 7.', explanation: 'Crate 66 carried Cryo-Core 03.' },
  { id: 'env_19', code: 'ENV-19', title: 'Crane Warning Acronym', district: 'industrial', mechanic: 'symbol', briefing: 'Initials of: Quai Usine Five.', evidenceData: 'Q · U · F', promptQuestion: '3-letter code?', answer: 'QUF', hint: 'Three capitals.', explanation: 'Stamps unregistered night shipments.' },
  // Underworld (2)
  { id: 'env_20', code: 'ENV-20', title: 'Cistern Echo Delay', district: 'underworld', mechanic: 'sequence', briefing: 'Echo returns in 2s. Sound travels ~340 m/s (round trip).', evidenceData: 'DIST = (340 × 2) / 2', promptQuestion: 'Distance to vault wall in meters?', answer: '340', hint: 'Divide round-trip distance by 2.', explanation: 'Confirms a 340m subterranean chamber.' },
  { id: 'env_21', code: 'ENV-21', title: 'Vault Door Roman Date', district: 'underworld', mechanic: 'symbol', briefing: 'Carved numeral: MMXXVI.', evidenceData: 'MM + XX + VI', promptQuestion: '4-digit year?', answer: '2026', hint: '2000 + 20 + 6.', explanation: 'The year BLACK VEIL truly began.' },
  // Black Lab (3)
  { id: 'env_22', code: 'ENV-22', title: 'Tank Thermal Drop', district: 'black_lab', mechanic: 'sequence', briefing: 'Coolant drops by 4°C per hour from +12°C.', evidenceData: 'T0=+12, T1=+8, T2=+4, T3=0, T4=?', promptQuestion: 'Temperature at hour 4 (include minus)?', answer: '-4', hint: '4 degrees below zero.', explanation: 'Negative drift indicates Tank 03 breach.' },
  { id: 'env_23', code: 'ENV-23', title: 'Server Rack Parity', district: 'black_lab', mechanic: 'sequence', briefing: 'Binary row has three 1s: 1101. Even parity bit?', evidenceData: 'BITS: 1101 (odd count of 1s)', promptQuestion: 'Parity bit (0 or 1) to make total 1s even?', answer: '1', hint: '3 + 1 = 4 (even).', explanation: 'Unlocks clean neural log export.' },
  { id: 'env_24', code: 'ENV-24', title: 'Cryo Seal Initial', district: 'black_lab', mechanic: 'cipher', briefing: 'Label "WPTT" shifted +1.', evidenceData: 'SHIFT +1: WPTT', promptQuestion: 'Shift −1 to read the scientist’s surname.', answer: 'VOSS', hint: 'W→V, P→O, T→S.', explanation: 'Dr. Voss’s personal cold-storage seal.' },
  // Old City (2)
  { id: 'env_25', code: 'ENV-25', title: 'Cobblestone Compass', district: 'old_city', mechanic: 'sequence', briefing: 'Turn 90° clockwise from North (0°), then 90° again.', evidenceData: '0° → 90° → ?', promptQuestion: 'Heading in degrees?', answer: '180', hint: 'Due South.', explanation: 'Points toward Metro Bastille arch.' },
  { id: 'env_26', code: 'ENV-26', title: 'Arcade Arch Word', district: 'old_city', mechanic: 'cipher', briefing: 'Reverse the lintel carving: "ETROP".', evidenceData: 'CARVING: ETROP', promptQuestion: 'French word for door?', answer: 'PORTE', hint: 'Read backwards.', explanation: 'Marks the concealed resistance cellar.' },
  // Government (2)
  { id: 'env_27', code: 'ENV-27', title: 'Senate Quorum Count', district: 'government', mechanic: 'sequence', briefing: '120 ministers; simple majority is half plus 1.', evidenceData: '120 / 2 + 1', promptQuestion: 'Minimum votes required?', answer: '61', hint: '60 + 1.', explanation: 'Bill 95 passed by exactly 61 votes.' },
  { id: 'env_28', code: 'ENV-28', title: 'Podium Decree Initial', district: 'government', mechanic: 'cipher', briefing: 'Redacted seal reads "EFMPSNF" (shifted +1).', evidenceData: 'SHIFT +1: EFMPSNF', promptQuestion: 'Shift −1 for the Minister’s surname.', answer: 'DELORME', hint: 'E→D, F→E, M→L...', explanation: 'Claire Delorme signed the decree.' },
  // Rooftops (2)
  { id: 'env_29', code: 'ENV-29', title: 'Relay Azimuth Delta', district: 'rooftops', mechanic: 'sequence', briefing: 'West antenna at 270°, East antenna at 090°.', evidenceData: '270 − 90 = ?', promptQuestion: 'Angular separation in degrees?', answer: '180', hint: 'Directly opposite.', explanation: 'Confirms point-to-point relay line.' },
  { id: 'env_30', code: 'ENV-30', title: 'Beacon Morse Dash', district: 'rooftops', mechanic: 'symbol', briefing: 'Two short pulses, one long pulse: · · —', evidenceData: 'MORSE: ..-', promptQuestion: 'Single Latin letter?', answer: 'U', hint: 'U = · · — in international Morse.', explanation: 'Marks uplink channel U for Underworld.' },
];

export const ENVIRONMENTAL_PUZZLES: PuzzleSpec[] = ENV_SEEDS.map((e) => ({
  id: e.id,
  code: e.code,
  title: e.title,
  category: 'environmental',
  mechanic: e.mechanic,
  district: e.district,
  difficultyRating: 2,
  estimatedMinutes: '5 min',
  requiredClues: [],
  briefing: e.briefing,
  evidenceData: e.evidenceData,
  promptQuestion: e.promptQuestion,
  acceptedAnswers: [e.answer],
  inputFormat: 'Exact value',
  cipherShift: e.mechanic === 'cipher' ? 1 : undefined,
  hints: [
    e.hint,
    `Look closely at the exact rule stated in ${e.code}: verify each step sequentially.`,
    `Double-check formatting and try submitting the derived ${e.answer.length}-character result.`,
  ],
  solutionExplanation: e.explanation,
  rewardFlag: `puzzle_${e.id}_solved`,
}));

export const ALL_PUZZLES: PuzzleSpec[] = [
  ...MAJOR_INVESTIGATIONS,
  ...SECRET_INVESTIGATIONS,
  ...ENVIRONMENTAL_PUZZLES,
];

/** 18 Interactive Investigation Board Nodes */
export const BOARD_NODES: BoardNode[] = [
  { id: 'n_voss', label: 'Dr. Elias Voss', type: 'person', x: 50, y: 18, summary: 'Vanished archivist who discovered the 2026 Charter.' },
  { id: 'n_kane', label: 'Victor Kane', type: 'person', x: 20, y: 20, summary: 'Executive director of VANTAGE Spire.' },
  { id: 'n_keller', label: 'Chief H. Keller', type: 'person', x: 80, y: 22, summary: 'Precinct 04 commander signing transit blind-spots.' },
  { id: 'n_mara', label: 'Mara Weiss', type: 'person', x: 18, y: 52, summary: 'Journalist tracking erased municipal citizens.' },
  { id: 'n_sato', label: 'Dr. Kenji Sato', type: 'person', x: 82, y: 56, summary: 'Annex Zero cryogenics specialist.' },
  { id: 'n_delorme', label: 'Min. C. Delorme', type: 'person', x: 50, y: 6, summary: 'Minister who ratified Senate Bill 95.' },
  { id: 'n_k', label: 'K. (Informant)', type: 'person', x: 50, y: 88, summary: 'Underground guide guarding the Sub-Zero vault.' },
  { id: 'n_marc', label: 'Marc Delacroix', type: 'person', x: 8, y: 80, summary: 'Investigator with a missing 2048 memory year.' },

  { id: 'n_vantage', label: 'VANTAGE Corp', type: 'org', x: 34, y: 34, summary: 'Conglomerate controlling medicine, transit, and memory.' },
  { id: 'n_veil0', label: 'VEIL-0 AI', type: 'org', x: 66, y: 74, summary: 'Autonomous memory-curation intelligence beneath Paris.' },

  { id: 'n_blacklab', label: 'Annex Zero Lab', type: 'location', x: 82, y: 76, summary: 'Unlisted containment facility beneath industrial docks.' },
  { id: 'n_vendome', label: 'Place Vendôme', type: 'location', x: 34, y: 64, summary: 'Starting point of Voss’s encrypted transmission.' },
  { id: 'n_cistern', label: 'Sub-Zero Vault', type: 'location', x: 66, y: 90, summary: 'Hidden sanctuary beneath Metro Line 0.' },

  { id: 'n_charter', label: '2026 Charter', type: 'document', x: 34, y: 12, summary: 'Original classified accord authorizing memory edits.' },
  { id: 'n_bill95', label: 'Senate Bill 95', type: 'document', x: 66, y: 12, summary: 'Retroactive legal cover for archival deletions.' },
  { id: 'n_blackout', label: '7-Min Blackout', type: 'event', x: 66, y: 42, summary: 'Exact window when Annex Zero feeds died.' },
  { id: 'n_passkey', label: 'Voss Passkey', type: 'evidence', x: 50, y: 50, summary: 'Fractured key carrying the ROT-13 Vendôme cipher.' },
  { id: 'n_subject0', label: 'Subject Zero', type: 'event', x: 22, y: 88, summary: '2048 identity-rewrite trial linked to Marc’s past.' },
];

/** 12 True Hidden Conspiracy Connections Players Must Manually Discover */
export const BOARD_LINK_RULES: BoardLinkRule[] = [
  { a: 'n_kane', b: 'n_charter', label: 'Authored Cover-Up', insight: 'Kane protects the 2026 Charter signatories through VANTAGE.' },
  { a: 'n_delorme', b: 'n_bill95', label: 'Ratified Bill 95', insight: 'Minister Delorme supplied the 61-vote legal shield.' },
  { a: 'n_bill95', b: 'n_charter', label: 'Legal Extension', insight: 'Bill 95 extends the secret 2026 Charter indefinitely.' },
  { a: 'n_voss', b: 'n_passkey', label: 'Left Trail', insight: 'Voss deliberately dropped his fractured passkey in Place Vendôme.' },
  { a: 'n_passkey', b: 'n_vendome', label: 'Coordinates', insight: 'ROT-13 engraving points directly to the Vendôme dead drop.' },
  { a: 'n_sato', b: 'n_blacklab', label: 'Tank Valve Access', insight: 'Latent thumbprint places Dr. Sato at Cryo-Tank 03.' },
  { a: 'n_keller', b: 'n_blackout', label: 'Blind-Spot Permit', insight: 'Precinct 04 disabled corridor cameras during the 7-minute window.' },
  { a: 'n_blackout', b: 'n_blacklab', label: 'Inside Lockout', insight: 'Bulkhead sealed after executive swipe—not an outside attack.' },
  { a: 'n_vantage', b: 'n_veil0', label: 'Hidden Core', insight: 'VANTAGE built VEIL-0 to automate civic memory curation.' },
  { a: 'n_veil0', b: 'n_cistern', label: 'Physical Node', insight: 'The core server sits inside the Sub-Zero Vault.' },
  { a: 'n_k', b: 'n_cistern', label: 'Sanctuary Guard', insight: 'K. shields Voss beneath Metro Line 0.' },
  { a: 'n_marc', b: 'n_subject0', label: 'Erased Year 2048', insight: 'Binary leader tape proves Marc Delacroix is Subject Zero.' },
];

export const ACCUSATION_TARGETS: AccusationTarget[] = [
  {
    id: 'acc_kane',
    name: 'Victor Kane',
    role: 'Director, VANTAGE Spire',
    isTrueConspirator: true,
    requiredEvidenceCount: 3,
    consequenceOnAccuse: 'Vance Spire locks down executive elevators, but Kane’s Metro alibi collapses under Precinct scrutiny.',
    integrityDelta: 3,
    trustDeltas: { kane: -5, mara: 2, keller: 1 },
    flag: 'accused_kane',
  },
  {
    id: 'acc_delorme',
    name: 'Minister Claire Delorme',
    role: 'Palais du Conseil',
    isTrueConspirator: true,
    requiredEvidenceCount: 3,
    consequenceOnAccuse: 'Emergency session suspended; Bill 95 leaks to Passy-Nord journalists.',
    integrityDelta: 3,
    trustDeltas: { delorme: -5, mara: 3 },
    flag: 'accused_delorme',
  },
  {
    id: 'acc_sato',
    name: 'Dr. Kenji Sato',
    role: 'Lead Biologist, Annex Zero',
    isTrueConspirator: true,
    requiredEvidenceCount: 2,
    consequenceOnAccuse: 'Sato flees Annex Zero leaving Cryo-Tank 03 unlocked and unredacted.',
    integrityDelta: 1,
    trustDeltas: { sato: -4, voss: 1 },
    flag: 'accused_sato',
  },
  {
    id: 'acc_keller',
    name: 'Chief Henri Keller',
    role: 'Precinct 04 Commander',
    isTrueConspirator: false,
    requiredEvidenceCount: 2,
    consequenceOnAccuse: 'Premature accusation alienates Precinct 04! Keller revokes patrol backup and withdraws cooperation.',
    integrityDelta: -2,
    trustDeltas: { keller: -6, mara: -1 },
    flag: 'accused_keller_wrongly',
  },
  {
    id: 'acc_mara',
    name: 'Mara Weiss',
    role: 'Independent Journalist',
    isTrueConspirator: false,
    requiredEvidenceCount: 2,
    consequenceOnAccuse: 'WRONG ACCUSATION — Mara burns her Passy-Nord contacts and disappears, closing side leads!',
    integrityDelta: -3,
    trustDeltas: { mara: -6, keller: -1 },
    flag: 'accused_mara_wrongly',
  },
  {
    id: 'acc_marc',
    name: 'Marc Delacroix (Yourself)',
    role: 'Subject Zero',
    isTrueConspirator: true,
    requiredEvidenceCount: 4,
    consequenceOnAccuse: 'A chilling confession: you recognize your own 2048 signature inside the archive—unlocking the secret introspection route.',
    integrityDelta: 4,
    trustDeltas: { voss: 3, broker: 2 },
    flag: 'accused_self_subject_zero',
  },
];
