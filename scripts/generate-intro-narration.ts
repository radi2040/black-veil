import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { GoogleGenAI } from '@google/genai';

const OUT_DIR = path.resolve(import.meta.dirname, '../public/audio/intro');
fs.mkdirSync(OUT_DIR, { recursive: true });

const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

interface ChapterScript {
  id: string;
  file: string;
  style: string;
  text: string;
}

const CHAPTERS: ChapterScript[] = [
  {
    id: 'ch01_city',
    file: 'ch01_city.mp3',
    style: 'Deep, mature, resonant male film noir narrator. Slow, calm, cinematic, understated gravitas, measured pauses, warm low baritone like a classic European sci-fi thriller opening.',
    text: 'Paris. Two thousand forty-nine. <breath> They stopped building monuments to gods a century ago. Now they build them to concrete, glass, and silence. From forty stories up, the rain looks clean... almost forgiving. Down here, it only polishes the steel.',
  },
  {
    id: 'ch02_arteries',
    file: 'ch02_arteries.mp3',
    style: 'Deep, mature, world-weary male film noir narrator. Intimate, reflective, steady pace with subtle sorrow and mystery.',
    text: 'Ten million people cross these avenues every morning without ever raising their eyes. <breath> They work beneath the towers. They ride the vaulted tunnels. They trade yesterday for shelter... and call the quiet peace. That was always the bargain.',
  },
  {
    id: 'ch03_vantage',
    file: 'ch03_vantage.mp3',
    style: 'Deep, authoritative, ominous male film noir narrator. Deliberate, controlled tension, crisp articulation, lingering pauses before key words.',
    text: 'And at the center of that bargain... stands Vantage Corporation. <breath> It did not conquer this city with armies. It conquered it with medicine, transit, credit, and memory. One by one, every civic record passed through its glass cathedral... until the company stopped serving the future, and started authoring it.',
  },
  {
    id: 'ch04_surveillance',
    file: 'ch04_surveillance.mp3',
    style: 'Deep, hushed, suspenseful male film noir narrator. Subtle edge of unease, steady cinematic cadence.',
    text: 'Every crossing remembers your gait. Every doorway weighs your pulse. <breath> Their artificial minds do not merely watch the streets... they decide which questions belong in them. Crime fell. Unrest vanished. And somewhere between efficiency and obedience, a whole city forgot how to whisper.',
  },
  {
    id: 'ch05_lab',
    file: 'ch05_lab.mp3',
    style: 'Deep, quiet, mysterious male film noir narrator. Low close-mic storytelling tone, building intrigue.',
    text: 'Four levels beneath the industrial docks, far from the rain, lies a facility absent from every municipal blueprint. <breath> Its chief architect was Doctor Elias Voss—a man paid to preserve human history. Until the night he noticed the ink was still wet on the past.',
  },
  {
    id: 'ch06_discovery',
    file: 'ch06_discovery.mp3',
    style: 'Deep, tense, haunted male film noir narrator. Slow dramatic delivery with heavy, deliberate pauses before revelations.',
    text: 'Inside the sealed archive, Voss uncovered a charter signed in two thousand twenty-six. <breath> Names of citizens who never existed. Decades rewritten between two heartbeats. <breath> Memory itself... treated like classified freight. What he found was not a flaw in the machine. It was the blueprint.',
  },
  {
    id: 'ch07_vanished',
    file: 'ch07_vanished.mp3',
    style: 'Deep, somber, chilling male film noir narrator. Sparse, stark, whispered finality.',
    text: 'Forty-eight hours later, the security feeds went blind for seven minutes. <breath> When the lights returned... the glass was cold. The terminal was wiped. And Doctor Elias Voss had ceased to exist in every official file in Europe.',
  },
  {
    id: 'ch08_detective',
    file: 'ch08_detective.mp3',
    style: 'Deep, intimate, resolute male film noir narrator. Unhurried closing lines with powerful quiet weight and long dramatic pauses between the final three sentences.',
    text: 'Which brings the file to my desk. One encrypted transmission, routed through a dead line no agency still monitors... pointing straight into Place Vendôme. <breath> They thought the truth could be erased. ... They were wrong. ... Because someone remembered.',
  },
];

function probeDurationSec(filePath: string): number {
  const out = execFileSync(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', filePath],
    { encoding: 'utf8' }
  ).trim();
  return Math.round(parseFloat(out) * 1000) / 1000;
}

async function generateChapter(ch: ChapterScript): Promise<{ id: string; file: string; durationSec: number }> {
  const wavPath = path.join(OUT_DIR, `${ch.id}.wav`);
  const mp3Path = path.join(OUT_DIR, ch.file);

  console.log(`Generating ${ch.id}...`);
  const interaction = await audioAi.interactions.create({
    model: 'gemini-3.8-flash-tts',
    input: [
      {
        type: 'text',
        text: ch.text,
        annotations: [
          {
            type: 'speech_metadata',
            style: ch.style,
          },
        ],
      },
    ],
    response_format: { type: 'audio' },
    generation_config: {
      speech_config: [
        {
          language: 'en-US',
          voice: 'Charon',
        },
      ],
    },
    store: false,
  });

  const audio = (interaction as { output_audio?: { data?: string } }).output_audio;
  if (!audio?.data) {
    throw new Error(`No audio returned for ${ch.id}`);
  }

  fs.writeFileSync(wavPath, Buffer.from(audio.data, 'base64'));

  // Warm cinema baritone mastering + compact MP3 encoding for Android/offline bundle
  execFileSync('ffmpeg', [
    '-y',
    '-i', wavPath,
    '-af', 'highpass=f=65,lowpass=f=10500,equalizer=f=140:t=q:w=1.2:g=2.5,equalizer=f=3200:t=q:w=1.0:g=1.2,loudnorm=I=-15:TP=-1.5:LRA=9',
    '-codec:a', 'libmp3lame',
    '-b:a', '80k',
    '-ar', '24000',
    '-ac', '1',
    mp3Path,
  ], { stdio: 'ignore' });

  fs.unlinkSync(wavPath);
  const durationSec = probeDurationSec(mp3Path);
  const sizeKb = Math.round(fs.statSync(mp3Path).size / 1024);
  console.log(`  -> ${ch.file}: ${durationSec.toFixed(2)}s (${sizeKb} KB)`);
  return { id: ch.id, file: ch.file, durationSec };
}

async function main() {
  const results = [];
  for (const ch of CHAPTERS) {
    results.push(await generateChapter(ch));
  }
  const manifestPath = path.join(OUT_DIR, 'manifest.json');
  fs.writeFileSync(manifestPath, JSON.stringify({ chapters: results }, null, 2));
  const total = results.reduce((sum, r) => sum + r.durationSec, 0);
  console.log(`\nDone! Total narration duration: ${total.toFixed(2)}s across ${results.length} chapters.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
