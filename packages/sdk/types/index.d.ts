// Hand-written public types of the published package (the workspace types point at internal packages).
// scripts/smoke-library.mjs compiles a TypeScript file against this on every CI run.

/** What a voice provider may want to know about the line it is voicing. */
export interface SynthContext {
  /** Who speaks (cast id from scene props `who` / `from`). */
  speaker?: string;
  lang?: 'tr' | 'en';
}
/** Return this from synthesize when no paid call was made, so it is not counted against limits. */
export interface SynthResult {
  cached?: boolean;
}

/** A voice provider (see docs/own-tts.md). */
export interface TtsProvider {
  id: string;
  voiceId: string;
  license: string;
  /** False if the license does not allow publishing audio made with it. */
  publishable: boolean;
  /** Write the spoken text to outWav as a WAV file. speed: 1 is normal. */
  synthesize(text: string, outWav: string, speed?: number, ctx?: SynthContext): Promise<void | SynthResult>;
  /** Estimated cost in USD of voicing this many characters. Free and local providers leave it out (= 0). */
  estimateUsd?(chars: number): number;
  /** Monthly characters that keep a free quota safe; applies when the studio sets no limit for this provider. */
  monthlyUnitLimit?: number;
  /** Paid calls one synthesize makes (default 1). */
  calls?: number;
  /** The provider that really voices this line (a router answers with one of its voices). */
  route?(ctx: SynthContext): TtsProvider;
  /** Called with every line before voicing starts, to fail early. */
  prepare?(texts: readonly string[], contexts?: readonly SynthContext[]): Promise<void>;
}

export interface GoogleOptions {
  /** Default: GOOGLE_API_KEY, then GOOGLE_TTS_API_KEY. */
  apiKey?: string;
  fetchFn?: typeof fetch;
  /** Same text + voice + speed is not asked (or billed) twice. */
  cacheDir?: string;
  /** Base speaking rate. Default 1.2. */
  baseSpeed?: number;
  /** Monthly characters that keep a free quota safe. Default 800 000. */
  monthlyLimit?: number;
  /** Price per million characters beyond the free quota (for budget estimates). Default 0. */
  usdPerMillionChars?: number;
  /** Accept voices outside Standard, WaveNet and Chirp 3 HD. */
  allowAnyVoice?: boolean;
  /** Default true; check Google's terms for your use. */
  publishable?: boolean;
}
/** Google Cloud Text-to-Speech over HTTP. Voice like "en-US-Wavenet-D" or "tr-TR-Wavenet-E@-3" (pitch). */
export class GoogleProvider implements TtsProvider {
  constructor(voiceId?: string | null, options?: GoogleOptions);
  readonly id: string;
  readonly voiceId: string;
  readonly license: string;
  readonly publishable: boolean;
  readonly monthlyUnitLimit: number;
  estimateUsd(chars: number): number;
  synthesize(text: string, outWav: string, speed?: number, ctx?: SynthContext): Promise<SynthResult>;
}

export interface ChatterboxOptions {
  /** WAV of the voice to clone (10-20 s of your own clean speech). Default: CHATTERBOX_REFERENCE, then <home>/cache/chatterbox/reference.wav. */
  reference?: string;
  /** Python with Chatterbox installed. Default: CHATTERBOX_PYTHON, then the one `voice setup` made. */
  python?: string;
  device?: 'auto' | 'cuda' | 'mps' | 'cpu';
  /** Multilingual model, e.g. 'v3'. */
  model?: string;
  /** You confirm audio made with this voice may be published. Default false. */
  publishable?: boolean;
  voiceId?: string;
  /** Speaking rate applied to the audio. Default 1. */
  baseSpeed?: number;
  exaggeration?: number;
  cfgWeight?: number;
  temperature?: number;
  /** Close the server (frees the GPU) after this long without work. Default 10 minutes; 0 keeps it open. */
  idleMs?: number;
  startTimeoutMs?: number;
  lineTimeoutMs?: number;
  log?: (message: string) => void;
}
/** Your own voice, cloned locally with Chatterbox. A Python server loads the model once and stays up between lines. */
export class ChatterboxProvider implements TtsProvider {
  constructor(options?: ChatterboxOptions);
  readonly id: string;
  readonly voiceId: string;
  readonly license: string;
  readonly publishable: boolean;
  prepare(): Promise<void>;
  synthesize(text: string, outWav: string, speed?: number, ctx?: SynthContext): Promise<void>;
  /** Stop the server (frees the GPU). */
  close(): Promise<void>;
}
export interface Check {
  name: string;
  ok: boolean;
  /** A problem that does not stop you. */
  warn?: boolean;
  detail: string;
}
export interface SetupOptions {
  log?: (message: string) => void;
  /** WAV of your own voice to copy into place. */
  reference?: string;
  /** Install the CPU build of torch even if a GPU exists. */
  cpu?: boolean;
}
/** Makes a Python environment for Chatterbox (several GB). Same as: npx social-inter-box voice setup chatterbox */
export function setupChatterbox(options?: SetupOptions): Promise<void>;
/** Checks what Chatterbox needs, without loading the model. */
export function chatterboxDoctor(options?: { python?: string; reference?: string }): Promise<Check[]>;

/** Scores one take: higher is better. */
export type Judge = (text: string, wavFile: string, ctx: SynthContext) => Promise<number>;
/** Counts the words a speech recognizer understood (needs the whisper install). */
export const whisperJudge: Judge;
/** Voices every line n times (default 3) and keeps the best take. Each take is a paid call for a paid provider. */
export function bestOfN(provider: TtsProvider, options?: { n?: number; judge?: Judge }): TtsProvider;
/** Different characters, different voices. The scene's speaker picks the provider. */
export function voiceRouter(options: { default: TtsProvider; speakers?: Record<string, TtsProvider> }): TtsProvider;

/** A validated video script. Format-specific fields are in `scenes` and `props`. */
export interface Script {
  formatId: string;
  title: string;
  scenes: { voiceover: string; props: Record<string, unknown>; [k: string]: unknown }[];
  voice?: { publishable: boolean; [k: string]: unknown };
  [k: string]: unknown;
}

export interface CreateVideoOptions {
  /** Work folder for downloads, voice files and the template copy. Default: ./.social-inter-box */
  home?: string;
  /** Output .mp4 path. */
  out: string;
  /** A puzzle generated by code. Give either this or script. */
  puzzle?: 'countdown' | 'liar';
  /** Your own script (any registered format). */
  script?: unknown;
  /** Puzzle language. Default: en. */
  language?: 'en' | 'tr';
  /** Same seed, same puzzle. Default: random. */
  seed?: number;
  /** Color theme name. */
  theme?: string;
  /** Voice provider name (registerVoice). Default: none (silent). */
  voice?: string;
  voiceId?: string;
  /** Progress messages, e.g. the one-time download of the word-timing model for voiced videos. */
  log?: (message: string) => void;
  onProgress?: (progress: number) => void;
}

export interface CreatedVideo {
  path: string;
  script: Script;
  /** False if the voice license does not allow publishing, or the voice step reported problems. */
  publishable: boolean;
  issues: string[];
}

export function createVideo(options: CreateVideoOptions): Promise<CreatedVideo>;
/** The validated script the options describe, before voicing. */
export function buildScript(options: Omit<CreateVideoOptions, 'out'>): Script;
/** Adds (or replaces) a voice provider. */
export function registerVoice(name: string, factory: (voiceId: string | null) => TtsProvider): void;

export type UsageUnit = 'chars' | 'images' | 'tokens';
export interface UsageEvent { provider: string; unit: UsageUnit; units: number; usd: number }
export interface UsageTotal { usd: number; units: number }

/** Where spending is kept. The default is a JSON file; an app can keep it in its own database. */
export interface UsageLedger {
  total(month: string, provider?: string): Promise<UsageTotal>;
  record(month: string, e: UsageEvent): Promise<void>;
  /** True the first time `key` is seen. */
  once(key: string): Promise<boolean>;
}

export class MemoryLedger implements UsageLedger {
  total(month: string, provider?: string): Promise<UsageTotal>;
  record(month: string, e: UsageEvent): Promise<void>;
  once(key: string): Promise<boolean>;
}
export class FileLedger implements UsageLedger {
  constructor(file: string | (() => string));
  total(month: string, provider?: string): Promise<UsageTotal>;
  record(month: string, e: UsageEvent): Promise<void>;
  once(key: string): Promise<boolean>;
}

export interface BudgetOptions {
  /** Monthly limit in US dollars for all paid calls together. */
  monthlyUsd?: number;
  /** Per-provider monthly limit in its own unit (e.g. characters, to protect a free quota). */
  unitLimits?: Record<string, number>;
  /** Warn once per month at this share of the limit. Default 0.8. */
  warnAt?: number;
  /** Month boundaries follow this time zone. Default UTC. */
  timezone?: string;
  ledger?: UsageLedger;
  onWarning?: (message: string) => void;
}

export class Budget {
  readonly ledger: UsageLedger;
}
export class BudgetExceededError extends Error {
  details: { provider: string; spentUsd: number; estimateUsd: number; limitUsd: number; month: string };
}
export class UnitLimitError extends Error {
  details: { provider: string; used: number; wanted: number; limit: number; month: string };
}
/** "YYYY-MM" of `now` in time zone `tz` (default UTC). */
export function monthKey(now: Date, tz?: string): string;

export interface StudioOptions {
  /** Work folder (see CreateVideoOptions.home). */
  home?: string;
  /** Spending limits. Usage is kept in <home>/cache/usage.json unless you give a `ledger`. */
  budget?: BudgetOptions;
}
export interface Studio {
  createVideo(options: CreateVideoOptions): Promise<CreatedVideo>;
  budget?: Budget;
}
/** The same video maker with settings for every video: work folder and spending limits. */
export function createStudio(options?: StudioOptions): Studio;

/** Point the library at a work folder (createVideo does this on first use). */
export function useHome(home?: string): void;
