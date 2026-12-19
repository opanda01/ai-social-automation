#!/usr/bin/env node
import { existsSync } from 'node:fs';
import { chatterboxDoctor, chatterboxPython, ffmpeg, setupChatterbox, WHISPER_DIR, type Check } from '@ro/tts';
import { readFileSync } from 'node:fs';
import { initProject } from './init.js';
import { recordingPlan } from './recording.js';
import { useHome } from './index.js';

const HELP = `social-inter-box

  social-inter-box init [folder]                   set up a new project: example script, key list, ignore rules
      --language tr|en                             language of the example (default en)
  social-inter-box doctor                          check this computer
  social-inter-box voice setup chatterbox          set up your own cloned voice (local, free, needs a GPU for speed)
      --reference voice.wav                        10-20 s of your own clean speech
      --cpu                                        install the CPU build even if a GPU exists
  social-inter-box voice lines script.json         list the lines to record for your own voice, and the file names
      --voice-id me                                recordings folder name (default: default)
  Options for all commands:  --home <folder>       work folder (default ./.social-inter-box)
`;

function flag(args: string[], name: string): string | undefined {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
}

const mark = (c: Check) => (c.ok ? (c.warn ? '!' : '✓') : c.warn ? '!' : '✗');
const show = (title: string, checks: Check[]) => {
  console.log(`\n${title}`);
  for (const c of checks) console.log(`  ${mark(c)} ${c.name}: ${c.detail}`);
};

async function doctor(): Promise<number> {
  const general: Check[] = [];
  const node = Number(process.versions.node.split('.')[0]);
  general.push({ name: 'Node.js', ok: node >= 22, detail: `${process.versions.node}${node >= 22 ? '' : ' (22 or newer is needed)'}` });
  try {
    general.push({ name: 'ffmpeg (from Remotion)', ok: existsSync(ffmpeg()), detail: ffmpeg() });
  } catch (e) {
    general.push({ name: 'ffmpeg (from Remotion)', ok: false, detail: (e as Error).message.split('\n')[0]! });
  }
  general.push({ name: 'Word timing (whisper)', ok: existsSync(WHISPER_DIR), warn: true, detail: existsSync(WHISPER_DIR) ? 'installed' : 'not installed yet: it is downloaded (~140 MB) the first time you make a voiced video' });
  const key = process.env.GOOGLE_API_KEY ?? process.env.GOOGLE_TTS_API_KEY;
  general.push({ name: 'Google voice key', ok: !!key, warn: true, detail: key ? 'GOOGLE_API_KEY is set' : 'not set (only needed for the "google" voice)' });
  show('Basics', general);

  const cb = await chatterboxDoctor();
  const none = !existsSync(process.env.CHATTERBOX_PYTHON ?? chatterboxPython());
  show('Your own voice (Chatterbox, optional)', none ? cb.map((c) => ({ ...c, warn: true })) : cb);
  const failed = general.some((c) => !c.ok && !c.warn);
  console.log(failed ? '\nFix the ✗ items above.' : '\nGood to go. (! items are optional or will fix themselves.)');
  return failed ? 1 : 0;
}

export async function main(args: string[]): Promise<number> {
  const home = flag(args, '--home');
  const cmd = args.filter((a, i) => !a.startsWith('--') && !(args[i - 1] ?? '').startsWith('--'));
  if (!cmd.length || args.includes('--help') || args.includes('-h') || cmd[0] === 'help') {
    console.log(HELP);
    return 0;
  }
  if (cmd[0] === 'init') {
    const dir = cmd[1] ?? '.';
    const r = initProject(dir, { language: flag(args, '--language') === 'tr' ? 'tr' : 'en' });
    for (const f of r.created) console.log(`  created ${f}`);
    for (const f of r.skipped) console.log(`  kept    ${f} (already there)`);
    console.log(`\nNext:\n  ${dir === '.' ? '' : `cd ${dir}\n  `}npm install social-inter-box\n  node make-video.mjs\nCheck this computer any time with: npx social-inter-box doctor`);
    return 0;
  }
  useHome(home);
  if (cmd[0] === 'doctor') return doctor();
  if (cmd[0] === 'voice' && cmd[1] === 'setup' && cmd[2] === 'chatterbox') {
    await setupChatterbox({ log: (m) => console.log(m), reference: flag(args, '--reference'), cpu: args.includes('--cpu') });
    show('Check', await chatterboxDoctor());
    return 0;
  }
  if (cmd[0] === 'voice' && cmd[1] === 'lines') {
    if (!cmd[2]) throw new Error('Give the script file: social-inter-box voice lines script.json');
    const plan = recordingPlan(JSON.parse(readFileSync(cmd[2], 'utf8')), { voiceId: flag(args, '--voice-id') });
    const todo = plan.lines.filter((l) => !l.done);
    console.log(`Folder: ${plan.dir}\nRecord each line as a PCM WAV file with the name shown (10-20 s, quiet room, same distance from the microphone).\n`);
    for (const l of plan.lines) console.log(`  ${l.done ? '✓' : '○'} ${l.file}  ${l.text}`);
    console.log(todo.length ? `\n${todo.length} of ${plan.lines.length} still to record (also saved in to-record.txt).` : '\nEverything is recorded.');
    return 0;
  }
  console.error(`Unknown command: ${cmd.join(' ')}\n${HELP}`);
  return 2;
}

main(process.argv.slice(2)).then(
  (code) => process.exit(code),
  (e: Error) => {
    console.error(`\nError: ${e.message}`);
    process.exit(1);
  },
);
