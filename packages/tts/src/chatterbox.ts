import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { existsSync, renameSync, rmSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { join } from 'node:path';
import { run } from './audio.js';
import { CACHE, ffmpeg } from './paths.js';
import type { SynthContext, TtsProvider } from './providers.js';

/**
 * Your own voice, cloned locally with Chatterbox (open source, free, runs on your GPU).
 * A Python server loads the model once and stays up between lines and videos; it is closed after
 * `idleMs` without work, or by close(). Set it up with: npx social-inter-box voice setup chatterbox
 *
 * Use only your own voice, or one you have the right to clone. Whether videos made with it may be published
 * is your decision: `publishable` is false unless you set it.
 */

export interface ChatterboxOptions {
  /** WAV of the voice to clone (10-20 s of clean speech). Default: CHATTERBOX_REFERENCE, then <cache>/chatterbox/reference.wav. */
  reference?: string;
  /** Python with chatterbox installed. Default: CHATTERBOX_PYTHON, then the one `voice setup` made. */
  python?: string;
  /** 'auto' picks cuda, then mps, then cpu (cpu is very slow). */
  device?: 'auto' | 'cuda' | 'mps' | 'cpu';
  /** Multilingual model, e.g. 'v3' (versions that have only one ignore it). */
  model?: string;
  /** You confirm you may publish audio made with this voice. Default false. */
  publishable?: boolean;
  /** Shown as the voice id. */
  voiceId?: string;
  /** Base speaking rate applied to the audio (Chatterbox has no speed control). Default 1. */
  baseSpeed?: number;
  /** Style strength (Chatterbox "exaggeration"), 0.25-2. Default 0.5. */
  exaggeration?: number;
  cfgWeight?: number;
  temperature?: number;
  /** Close the server (frees the GPU) after this long without work. Default 10 minutes; 0 keeps it open. */
  idleMs?: number;
  /** How long the model may take to load. Default 5 minutes (the first run downloads it). */
  startTimeoutMs?: number;
  /** How long one line may take. Default 3 minutes. */
  lineTimeoutMs?: number;
  /** Server messages (loading, device). */
  log?: (message: string) => void;
  /** Replace the command that starts the server (for tests). */
  command?: { cmd: string; args: string[] };
}

export const chatterboxDir = () => join(CACHE, 'chatterbox');
export const chatterboxPython = () => join(chatterboxDir(), 'venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
export const chatterboxReference = () => join(chatterboxDir(), 'reference.wav');

/** Where the Python server script is: next to the code in the repo, or in the package. */
export function serverScript(): string {
  for (const p of [join(import.meta.dirname, 'python', 'chatterbox-server.py'), join(import.meta.dirname, '..', 'python', 'chatterbox-server.py')]) if (existsSync(p)) return p;
  throw new Error('chatterbox-server.py was not found next to the library.');
}

interface Pending {
  resolve: (v: Record<string, unknown>) => void;
  reject: (e: Error) => void;
}

/** One running server and what it is doing. */
class Server {
  readonly child: ChildProcessWithoutNullStreams;
  private readonly pending = new Map<number, Pending>();
  private stderrTail = '';
  private ready!: { resolve: () => void; reject: (e: Error) => void };
  readonly started = new Promise<void>((resolve, reject) => (this.ready = { resolve, reject }));
  exited = false;

  constructor(cmd: string, args: string[], private readonly log: (m: string) => void, private readonly onExit: () => void) {
    this.started.catch(() => {}); // reported to whoever awaits it, not as an unhandled rejection
    this.child = spawn(cmd, args, { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
    this.child.on('error', (e) => this.fail(new Error(`Could not start Python (${cmd}): ${e.message}`)));
    this.child.on('close', (code) => this.fail(new Error(`The Chatterbox server stopped (exit ${code}).${this.tail()}`)));
    this.child.stderr.on('data', (d: Buffer) => (this.stderrTail = (this.stderrTail + d.toString()).slice(-1500)));
    createInterface({ input: this.child.stdout }).on('line', (line) => this.onLine(line));
    this.hold(false);
  }

  private tail(): string {
    const t = this.stderrTail.replace(/\r/g, '\n').split('\n').filter((l) => l.trim() && !/Sampling:/.test(l)).slice(-6).join('\n');
    return t ? `\n${t}` : '';
  }

  private onLine(line: string): void {
    let m: Record<string, unknown>;
    try {
      m = JSON.parse(line) as Record<string, unknown>;
    } catch {
      return; // not ours
    }
    if (m.event === 'ready') {
      this.log(`Chatterbox ready on ${String(m.device)} (model ${String(m.model)})`);
      this.ready.resolve();
    } else if (m.event === 'fatal') this.fail(new Error(`Chatterbox could not start: ${String(m.error)}. Run: npx social-inter-box doctor`));
    else if (typeof m.id === 'number') {
      const p = this.pending.get(m.id);
      this.pending.delete(m.id);
      p?.resolve(m);
    }
  }

  private fail(e: Error): void {
    if (this.exited) return;
    this.exited = true;
    this.ready.reject(e);
    for (const p of this.pending.values()) p.reject(e);
    this.pending.clear();
    this.onExit();
  }

  /** While work is in flight the process must keep Node alive; idle, it must not. */
  hold(on: boolean): void {
    for (const s of [this.child, this.child.stdin, this.child.stdout, this.child.stderr] as unknown as { ref?: () => void; unref?: () => void }[]) (on ? s.ref : s.unref)?.call(s);
  }

  request(id: number, payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    return new Promise((resolve, reject) => {
      if (this.exited) return reject(new Error('The Chatterbox server is not running.'));
      this.pending.set(id, { resolve, reject });
      this.child.stdin.write(`${JSON.stringify({ id, ...payload })}\n`, (err) => err && reject(err));
    });
  }

  /** Ask the server to stop (closing its input ends it), and force it after 5 s. Keeps Node alive until it is gone. */
  kill(): void {
    if (this.exited) return;
    this.hold(true);
    this.child.stdin.end();
    const t = setTimeout(() => this.child.kill(), 5000);
    this.child.once('close', () => clearTimeout(t));
  }
}

export class ChatterboxProvider implements TtsProvider {
  readonly id = 'chatterbox';
  readonly voiceId: string;
  readonly license = 'Your own voice, cloned locally with Chatterbox (MIT; output carries an inaudible watermark). Publishing is your decision.';
  readonly publishable: boolean;
  private server?: Server;
  private starting?: Promise<Server>;
  private chain: Promise<unknown> = Promise.resolve();
  private nextId = 1;
  private idle?: NodeJS.Timeout;
  private readonly onProcessExit = () => this.server?.child.kill();

  constructor(private readonly o: ChatterboxOptions = {}) {
    this.voiceId = o.voiceId ?? 'my-voice';
    this.publishable = o.publishable ?? false;
    process.once('exit', this.onProcessExit);
  }

  private settings() {
    const reference = this.o.reference ?? process.env.CHATTERBOX_REFERENCE ?? chatterboxReference();
    const python = this.o.python ?? process.env.CHATTERBOX_PYTHON ?? chatterboxPython();
    return { reference, python };
  }

  /** Check the files before the (slow) start so the message is clear. */
  async prepare(): Promise<void> {
    if (this.o.command) return;
    const { reference, python } = this.settings();
    if (!existsSync(reference)) throw new Error(`Reference voice not found: ${reference}. Record 10-20 s of your own clean speech as a WAV, then set CHATTERBOX_REFERENCE or the "reference" option.`);
    if (!existsSync(python)) throw new Error(`Python for Chatterbox not found: ${python}. Run: npx social-inter-box voice setup chatterbox (or set CHATTERBOX_PYTHON).`);
  }

  private async ensure(): Promise<Server> {
    if (this.server && !this.server.exited) return this.server;
    this.starting ??= (async () => {
      await this.prepare();
      const { reference, python } = this.settings();
      const cmd = this.o.command ?? { cmd: python, args: [serverScript(), '--reference', reference, '--device', this.o.device ?? 'auto', '--model', this.o.model ?? 'v3'] };
      const s = new Server(cmd.cmd, cmd.args, this.o.log ?? (() => {}), () => {
        if (this.server === s) this.server = undefined;
      });
      this.o.log?.('Starting Chatterbox (the first start loads the model; this can take a minute)...');
      const timer = setTimeout(() => s.child.kill(), this.o.startTimeoutMs ?? 300_000);
      try {
        s.hold(true);
        await s.started;
      } catch (e) {
        s.kill();
        throw e;
      } finally {
        clearTimeout(timer);
        s.hold(false);
      }
      this.server = s;
      return s;
    })().finally(() => (this.starting = undefined));
    return this.starting;
  }

  async synthesize(text: string, outWav: string, speed = 1, ctx: SynthContext = {}): Promise<void> {
    // One line at a time: the model uses the whole GPU
    const job = this.chain.then(async () => {
      clearTimeout(this.idle);
      const s = await this.ensure();
      s.hold(true);
      const timer = setTimeout(() => s.child.kill(), this.o.lineTimeoutMs ?? 180_000);
      const raw = `${outWav}.raw.wav`;
      try {
        const r = await s.request(this.nextId++, {
          text,
          out: raw,
          lang: ctx.lang ?? 'en',
          exaggeration: this.o.exaggeration ?? 0.5,
          cfg_weight: this.o.cfgWeight ?? 0.5,
          temperature: this.o.temperature ?? 0.8,
        });
        if (r.ok !== true) throw new Error(`Chatterbox could not voice the line: ${String(r.error)}`);
        // Chatterbox has no speed control: the pipeline's tempo and hook fitting are applied to the audio here
        const tempo = Math.min(2, Math.max(0.5, (this.o.baseSpeed ?? 1) * speed));
        if (Math.abs(tempo - 1) < 0.01) renameSync(raw, outWav);
        else await run(ffmpeg(), ['-y', '-i', raw, '-af', `atempo=${tempo.toFixed(3)}`, '-ac', '1', '-c:a', 'pcm_s16le', outWav]);
      } finally {
        rmSync(raw, { force: true });
        clearTimeout(timer);
        s.hold(false);
        this.armIdle();
      }
    });
    this.chain = job.catch(() => {});
    await job;
  }

  private armIdle(): void {
    const ms = this.o.idleMs ?? 600_000;
    if (ms <= 0) return;
    clearTimeout(this.idle);
    this.idle = setTimeout(() => void this.close(), ms);
    this.idle.unref();
  }

  /** Stop the server (frees the GPU). Starts again on the next line. */
  async close(): Promise<void> {
    clearTimeout(this.idle);
    const s = this.server;
    this.server = undefined;
    if (!s || s.exited) return;
    const done = new Promise<void>((r) => s.child.once('close', () => r()));
    s.kill();
    await done;
  }
}
