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

export interface GeminiTtsOptions {
  /** Default: GOOGLE_API_KEY, then GEMINI_API_KEY. */
  apiKey?: string;
  /** A speech model your key can use. */
  model?: string;
  /** Direction put before every line, e.g. "Say calmly:". Not spoken. */
  style?: string;
  fetchFn?: typeof fetch;
  cacheDir?: string;
  /** Monthly characters. Default 200 000. */
  monthlyLimit?: number;
  /** For budget estimates. Default 0. */
  usdPerMillionChars?: number;
  /** Default true; check Google's terms for your use. */
  publishable?: boolean;
  timeoutMs?: number;
}
/** Gemini speech over HTTP. Voice is a prebuilt name like "Charon" or "Leda"; combine with voiceRouter for several characters. */
export class GeminiTtsProvider implements TtsProvider {
  constructor(voiceId?: string | null, options?: GeminiTtsOptions);
  readonly id: string;
  readonly voiceId: string;
  readonly license: string;
  readonly publishable: boolean;
  readonly monthlyUnitLimit: number;
  estimateUsd(chars: number): number;
  synthesize(text: string, outWav: string, speed?: number, ctx?: SynthContext): Promise<SynthResult>;
}

export interface GeminiDuoOptions {
  apiKey?: string;
  model?: string;
  /** Direction put before the conversation, e.g. "A calm chat:". Not spoken. */
  style?: string;
  fetchFn?: typeof fetch;
  cacheDir?: string;
  /** Monthly characters. Default 200 000. */
  monthlyLimit?: number;
  usdPerMillionChars?: number;
  publishable?: boolean;
  timeoutMs?: number;
}
/**
 * Two characters voiced in one Gemini request, then cut into lines. Speakers map the scene's who / from to a voice.
 * Lines come at normal speed; the library speeds a line up afterwards where it must fit.
 */
export class GeminiDuoProvider implements TtsProvider {
  constructor(speakers: Record<string, string>, options?: GeminiDuoOptions);
  readonly id: string;
  readonly voiceId: string;
  readonly license: string;
  readonly publishable: boolean;
  readonly monthlyUnitLimit: number;
  estimateUsd(chars: number): number;
  /** Not available: use the provider through createVideo. */
  synthesize(): Promise<void>;
  synthesizeBatch(lines: { text: string; ctx: SynthContext; out: string }[], work?: { dir?: string }): Promise<SynthResult>;
}

export interface ClipSpec {
  /** The still picture to bring to life (PNG, JPEG or WebP). */
  image: string;
  /** What moves, in words: "She waves; a tram passes. Static camera." */
  prompt: string;
  /** Where to save the .mp4. */
  out: string;
  /** Length in seconds (more than 0, at most 30). Default: the provider's. */
  seconds?: number;
}
export interface ClipResult {
  file: string;
  provider: string;
  license: string;
  /** Made by an AI model: the platform's AI label applies. */
  aiGenerated: boolean;
  publishable: boolean;
  costUsd: number;
  seconds: number;
  fromCache?: boolean;
}
/** Turns a still picture into a short clip. Bring your own, or use FalClips. */
export interface VideoClipProvider {
  id: string;
  cacheKey: string;
  estimateUsd?(seconds: number): number;
  monthlyUnitLimit?: number;
  generate(options: { image: string; prompt: string; out: string; seconds?: number }): Promise<ClipResult>;
}
export interface FalOptions {
  /** Default: FAL_KEY, then FAL_AI. */
  apiKey?: string;
  /** A fal.ai image-to-video model path. Names, prices and inputs change: check fal.ai. */
  model?: string;
  /** Added to every motion prompt. */
  style?: string;
  negativePrompt?: string;
  /** Default 5. */
  seconds?: number;
  fetchFn?: typeof fetch;
  /** Price of one clip, so the dollar budget counts clips. Default 0: set it from fal.ai's pricing page. */
  usdPerClip?: number;
  /** Clips per month. Default 10. */
  monthlyLimit?: number;
  publishable?: boolean;
  pollMs?: number;
  /** Give up waiting after this long (the job is kept and resumed by the next call). Default 600 000. */
  waitMs?: number;
}
/** fal.ai image-to-video over HTTP. Slow and paid; the key is only sent to fal.ai. */
export class FalClips implements VideoClipProvider {
  constructor(options?: FalOptions);
  readonly id: string;
  readonly cacheKey: string;
  readonly monthlyUnitLimit: number;
  estimateUsd(seconds: number): number;
  generate(options: { image: string; prompt: string; out: string; seconds?: number }): Promise<ClipResult>;
}

export interface MouthOptions {
  /** Curve values per second of video. Default 30. */
  fps?: number;
  /** How slowly the mouth closes, in ms. Default 60. */
  smoothMs?: number;
  /** Silence threshold above the noise floor, in dB. Default 8. */
  gateDb?: number;
  /** Shift the curve earlier, in ms. Default 40. */
  leadMs?: number;
}
/** How open a cartoon mouth should be, per video frame (0 to 1), from a mono 16-bit WAV. Pure code, no Python. */
export function mouthCurve(wavFile: string, options?: MouthOptions): number[];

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

/** An existing template (composition) with your own format id and music. */
export interface FormatDefinition {
  /** Template id, e.g. 'Mesajlasma'. */
  composition: string;
  /** Background music, relative to the template's public folder, e.g. 'sfx/cift-dongu.wav'. */
  music: string;
  code?: boolean;
}
/**
 * Adds a format id that renders with an existing template. Templates are compiled ahead of time, so this cannot add a new look.
 * Built-in ids cannot be replaced; registering your own id again replaces it.
 */
export function registerFormat(id: string, def: FormatDefinition): void;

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
  /** A picture behind the video: your own file, a stock-photo search, or one an image generator draws. */
  background?: BackgroundSpec;
  /** A puzzle generated by code. Give either this or script. */
  puzzle?: 'countdown' | 'liar' | 'cubes';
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
  /** Words the voice says wrong, with the spelling to say instead: { Girocard: 'jirokart' }. Screen text keeps the written form. */
  pronunciations?: Record<string, string>;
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
  /** The background picture and its terms, when you asked for one. */
  background?: ImageResult;
  /** Credit lines the licences ask you to show (put them in the caption). */
  credits: string[];
  /** Anything in the video was made by an AI model: the platform's AI label applies. */
  aiGenerated: boolean;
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

export type Aspect = '9:16' | '16:9' | '1:1' | '3:4' | '4:3';

/** A picture on disk and what you need to decide whether and how it may be used. */
export interface ImageResult {
  file: string;
  mime: string;
  source: 'generated' | 'search' | 'file';
  provider: string;
  /** Terms the picture comes under. */
  license: string;
  /** Credit to show if the licence asks for it. */
  attribution?: string;
  sourceUrl?: string;
  /** Made by an AI model: such videos need the platform's AI label. */
  aiGenerated: boolean;
  publishable: boolean;
  costUsd: number;
  /** Answered from the cache: no call was made. */
  fromCache?: boolean;
}
/** Makes a picture from a description (paid). */
export interface ImageProvider {
  id: string;
  /** Anything that changes the picture for the same prompt (model, style). */
  cacheKey: string;
  estimateUsd?(n: number): number;
  monthlyUnitLimit?: number;
  /** Save the picture as `<outBase>.<ext>`. */
  generate(prompt: string, outBase: string, options?: { aspect?: Aspect }): Promise<ImageResult>;
}
/** Finds an existing picture for search words. */
export interface ImageSearch {
  id: string;
  cacheKey: string;
  estimateUsd?(n: number): number;
  monthlyUnitLimit?: number;
  find(query: string, outBase: string, options?: { aspect?: Aspect }): Promise<ImageResult>;
}

/** What to put behind the video. Give exactly one of prompt, query or file. */
export interface BackgroundSpec {
  /** Describe the picture; an image generator draws it (paid). */
  prompt?: string;
  /** Search words; a stock-photo search finds an openly licensed picture (free). */
  query?: string;
  /** Your own picture file. */
  file?: string;
  /** Mark your own file as AI-made. Only used with `file`. */
  aiGenerated?: boolean;
  /** How much the page colour covers the picture, 0 to 0.9. Default 0.6. */
  dim?: number;
}

export interface GeminiOptions {
  /** Default: GOOGLE_API_KEY, then GEMINI_API_KEY. */
  apiKey?: string;
  /** A Gemini image model your key can use. Default: gemini-2.5-flash-image. */
  model?: string;
  /** Added to every prompt. Default: a plain background style (no text, no people). */
  style?: string;
  fetchFn?: typeof fetch;
  /** For budget estimates; set it from Google's pricing page. */
  usdPerImage?: number;
  /** Pictures per month that keep a bill small. Default 30. */
  monthlyLimit?: number;
  /** Default true; check Google's terms for your use. */
  publishable?: boolean;
  timeoutMs?: number;
}
/** Gemini image generation over HTTP. Pictures carry an invisible SynthID watermark and need the AI label. */
export class GeminiImages implements ImageProvider {
  constructor(options?: GeminiOptions);
  readonly id: string;
  readonly cacheKey: string;
  readonly monthlyUnitLimit: number;
  estimateUsd(n: number): number;
  generate(prompt: string, outBase: string, options?: { aspect?: Aspect }): Promise<ImageResult>;
}
export interface CloudflareOptions {
  /** Default: CLOUDFLARE_API_TOKEN (needs the Workers AI permission). */
  apiToken?: string;
  /** Default: CLOUDFLARE_ACCOUNT_ID. */
  accountId?: string;
  /** Default: FLUX.1 schnell. */
  model?: string;
  /** Added to every prompt. */
  style?: string;
  /** 1 to 8, default 4. */
  steps?: number;
  fetchFn?: typeof fetch;
  /** For budget estimates beyond the free allowance. Default 0. */
  usdPerImage?: number;
  /** Pictures per month. Default 300. */
  monthlyLimit?: number;
  publishable?: boolean;
  timeoutMs?: number;
}
/** Cloudflare Workers AI (FLUX) image generation over HTTP, with a daily free allowance. Pictures come out square; templates crop them to 9:16. They need the AI label. */
export class CloudflareImages implements ImageProvider {
  constructor(options?: CloudflareOptions);
  readonly id: string;
  readonly cacheKey: string;
  readonly monthlyUnitLimit: number;
  estimateUsd(n: number): number;
  generate(prompt: string, outBase: string, options?: { aspect?: Aspect }): Promise<ImageResult>;
}
export interface OpenverseOptions {
  /** Licences you accept. Default: CC0, public domain and CC BY (credit required). */
  licenses?: ('cc0' | 'pdm' | 'by' | 'by-sa')[];
  fetchFn?: typeof fetch;
  /** Smallest short side that counts as sharp enough. Default 720. */
  minShortSide?: number;
}
/** Openly licensed pictures from openverse.org (no key). Show the returned credit for CC BY pictures. */
export class OpenverseImages implements ImageSearch {
  constructor(options?: OpenverseOptions);
  readonly id: string;
  readonly cacheKey: string;
  find(query: string, outBase: string, options?: { aspect?: Aspect }): Promise<ImageResult>;
}
export interface PexelsOptions {
  /** Default: PEXELS_API_KEY. */
  apiKey?: string;
  fetchFn?: typeof fetch;
  minShortSide?: number;
}
/** Free stock photos from pexels.com under the Pexels licence. */
export class PexelsImages implements ImageSearch {
  constructor(options?: PexelsOptions);
  readonly id: string;
  readonly cacheKey: string;
  find(query: string, outBase: string, options?: { aspect?: Aspect }): Promise<ImageResult>;
}
export interface FolderOptions {
  /** Your pictures. File names are the search words. */
  dir: string;
  license?: string;
  aiGenerated?: boolean;
  publishable?: boolean;
}
/** Picks from your own folder of pictures by file name. */
export class FolderImages implements ImageSearch {
  constructor(options: FolderOptions);
  readonly id: string;
  readonly cacheKey: string;
  find(query: string, outBase: string): Promise<ImageResult>;
}
/** Where pictures come from. Search defaults to Openverse; a generator must be chosen because it costs money. */
export interface ImageSources {
  generate?: ImageProvider;
  search?: ImageSearch;
}

export interface StudioOptions {
  /** Image generator and search for `background`. */
  images?: ImageSources;
  /** Makes clips for createClip (paid, slow). */
  clips?: VideoClipProvider;
  /** Work folder (see CreateVideoOptions.home). */
  home?: string;
  /** Voice for every video that does not name its own (`voice: 'none'` in a video makes that one silent). */
  voice?: string;
  voiceId?: string;
  /** Words to say differently in every video; a video's own `pronunciations` replaces this list. */
  pronunciations?: Record<string, string>;
  /** Spending limits. Usage is kept in <home>/cache/usage.json unless you give a `ledger`. */
  budget?: BudgetOptions;
}
/** 3-4 clips of your own and the texts over them. */
export interface MontageSpec {
  /** Video files in order (mp4, mov or webm). Copied into the work folder once. */
  clips: string[];
  /** Text over the first clip: at most 6 words. */
  hook: string;
  /** Short texts over the middle clips, in order. */
  texts?: string[];
  /** Text on the last clip. */
  closing: string;
  title?: string;
  caption?: string;
  hashtags?: string[];
  /** The clips were made by an AI model (the platform's AI label applies). Default: false. */
  aiGenerated?: boolean;
}
export interface ClipInfo {
  durationSec: number;
  width: number;
  height: number;
}
export function parseClipInfo(ffmpegOutput: string): ClipInfo | undefined;
export type MontageOptions = MontageSpec & { out: string; home?: string; onProgress?: (progress: number) => void };
/** A video from 3-4 clips of your own: hook, short texts, closing card, crossfades, music under the clips' own sound. */
export function createMontage(options: MontageOptions): Promise<CreatedVideo>;

export interface Studio {
  /** A montage of your clips (no speech). */
  createMontage(options: MontageOptions): Promise<CreatedVideo>;
  createVideo(options: CreateVideoOptions): Promise<CreatedVideo>;
  /** A short clip from a still picture. Needs `clips`; counted by the budget; the same request is never paid twice. */
  createClip(options: ClipSpec): Promise<ClipResult>;
  budget?: Budget;
}
/** The same video maker with settings for every video: work folder and spending limits. */
export function createStudio(options?: StudioOptions): Studio;

/** Point the library at a work folder (createVideo does this on first use). */
export function useHome(home?: string): void;
