import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { wavDuration } from './audio.js';
import { chatterboxDir, chatterboxPython, chatterboxReference } from './chatterbox.js';

/** Runs a command, streams its output lines to `log`, and resolves with the full output. */
function exec(cmd: string, args: string[], log: (m: string) => void = () => {}): Promise<{ code: number; out: string }> {
  return new Promise((resolve) => {
    const p = spawn(cmd, args, { windowsHide: true });
    let out = '';
    const take = (d: Buffer) => {
      out += d.toString();
      for (const l of d.toString().split(/\r?\n/)) if (l.trim()) log(l);
    };
    p.stdout.on('data', take);
    p.stderr.on('data', take);
    p.on('error', (e) => resolve({ code: -1, out: String(e.message) }));
    p.on('close', (code) => resolve({ code: code ?? -1, out }));
  });
}

/** A system Python the model supports (3.10 to 3.12), as a command and leading arguments. */
export async function findPython(): Promise<{ cmd: string; args: string[]; version: string } | null> {
  const candidates: [string, string[]][] =
    process.platform === 'win32'
      ? [['py', ['-3.11']], ['py', ['-3.12']], ['py', ['-3.10']], ['python', []]]
      : [['python3.11', []], ['python3.12', []], ['python3.10', []], ['python3', []]];
  for (const [cmd, args] of candidates) {
    const r = await exec(cmd, [...args, '--version']);
    const m = r.code === 0 ? /Python (3)\.(\d+)\.(\d+)/.exec(r.out) : null;
    if (m && Number(m[2]) >= 10 && Number(m[2]) <= 12) return { cmd, args, version: `3.${m[2]}.${m[3]}` };
  }
  return null;
}

const hasNvidia = async () => (await exec('nvidia-smi', ['-L'])).code === 0;
const hasGit = async () => (await exec('git', ['--version'])).code === 0;

export interface SetupOptions {
  log?: (m: string) => void;
  /** WAV of your own voice to use as the reference; copied into place. */
  reference?: string;
  /** Install the CPU build of torch even if an NVIDIA GPU is found. */
  cpu?: boolean;
}

/**
 * Makes a Python environment for Chatterbox under the work folder: venv, torch (CUDA build if an NVIDIA GPU is found),
 * and Chatterbox itself. From GitHub when git is available (it has the newest model, v3); otherwise from PyPI (v2).
 * Downloads several GB the first time. The voice model itself is fetched on the first run.
 */
export async function setupChatterbox(o: SetupOptions = {}): Promise<void> {
  const log = o.log ?? (() => {});
  const venvPython = chatterboxPython();
  if (!existsSync(venvPython)) {
    const py = await findPython();
    if (!py) throw new Error('Python 3.10, 3.11 or 3.12 was not found. Install one (python.org), then run this again.');
    log(`Using Python ${py.version}; creating the environment in ${dirname(dirname(venvPython))}`);
    mkdirSync(chatterboxDir(), { recursive: true });
    const r = await exec(py.cmd, [...py.args, '-m', 'venv', `${chatterboxDir()}/venv`], log);
    if (r.code !== 0) throw new Error(`Could not create the Python environment:\n${r.out.slice(-600)}`);
  } else log('The Python environment already exists.');

  const pip = async (args: string[], what: string) => {
    log(`${what}...`);
    const r = await exec(venvPython, ['-m', 'pip', '--disable-pip-version-check', ...args], (l) => /^(Collecting|Downloading|Installing|Successfully|ERROR)/.test(l) && log(l));
    if (r.code !== 0) throw new Error(`${what} failed:\n${r.out.slice(-800)}`);
  };

  await pip(['install', '--upgrade', 'pip'], 'Updating pip');
  const gpu = !o.cpu && (await hasNvidia());
  log(gpu ? 'NVIDIA GPU found: installing the CUDA build of torch (about 2.5 GB).' : 'No NVIDIA GPU (or --cpu): installing the default torch. Voice cloning on CPU is very slow.');
  await pip(['install', 'torch==2.6.0', 'torchaudio==2.6.0', ...(gpu ? ['--index-url', 'https://download.pytorch.org/whl/cu124'] : [])], 'Installing torch');
  if (await hasGit()) await pip(['install', 'git+https://github.com/resemble-ai/chatterbox.git'], 'Installing Chatterbox from GitHub (newest model)');
  else {
    log('git was not found: installing the PyPI release of Chatterbox (older model, v2). Install git and run this again for the newest.');
    await pip(['install', 'chatterbox-tts'], 'Installing Chatterbox from PyPI');
  }

  if (o.reference) {
    if (!existsSync(o.reference)) throw new Error(`Reference file not found: ${o.reference}`);
    mkdirSync(chatterboxDir(), { recursive: true });
    copyFileSync(o.reference, chatterboxReference());
    log(`Reference voice copied to ${chatterboxReference()}`);
  } else if (!existsSync(chatterboxReference())) {
    log(`Next: save 10-20 seconds of your own clean speech as ${chatterboxReference()} (or set CHATTERBOX_REFERENCE).`);
  }
}

export interface Check {
  name: string;
  ok: boolean;
  /** A problem that does not stop you (shown as a warning). */
  warn?: boolean;
  detail: string;
}

const PROBE = `
import json, sys
out = {"python": sys.version.split()[0]}
try:
    import torch
    out["torch"] = torch.__version__
    out["cuda"] = bool(torch.cuda.is_available())
    out["gpu"] = torch.cuda.get_device_name(0) if out["cuda"] else ""
    mps = getattr(torch.backends, "mps", None)
    out["mps"] = bool(mps and mps.is_available())
except Exception as e:
    out["torch_error"] = str(e)
try:
    import inspect
    from chatterbox.mtl_tts import ChatterboxMultilingualTTS
    out["chatterbox"] = True
    out["v3"] = "t3_model" in inspect.signature(ChatterboxMultilingualTTS.from_pretrained).parameters
except Exception as e:
    out["chatterbox_error"] = f"{type(e).__name__}: {e}"
print(json.dumps(out))
`;

/** Checks what Chatterbox needs, without loading the model. */
export async function chatterboxDoctor(o: { python?: string; reference?: string } = {}): Promise<Check[]> {
  const python = o.python ?? process.env.CHATTERBOX_PYTHON ?? chatterboxPython();
  const reference = o.reference ?? process.env.CHATTERBOX_REFERENCE ?? chatterboxReference();
  const checks: Check[] = [];

  if (!existsSync(python)) {
    checks.push({ name: 'Python for Chatterbox', ok: false, detail: `not found at ${python}. Run: npx social-inter-box voice setup chatterbox` });
  } else {
    const r = await exec(python, ['-c', PROBE]);
    let p: Record<string, unknown> = {};
    try {
      p = JSON.parse(r.out.trim().split('\n').at(-1) ?? '{}') as Record<string, unknown>;
    } catch {
      /* reported below */
    }
    checks.push({ name: 'Python for Chatterbox', ok: r.code === 0 && !!p.python, detail: r.code === 0 ? `Python ${String(p.python)} (${python})` : r.out.slice(-300) });
    checks.push(p.chatterbox ? { name: 'Chatterbox package', ok: true, detail: p.v3 ? 'installed (newest model, v3)' : 'installed (older model, v2: install from GitHub for v3)' } : { name: 'Chatterbox package', ok: false, detail: String(p.chatterbox_error ?? 'not installed') });
    if (p.torch_error) checks.push({ name: 'torch', ok: false, detail: String(p.torch_error) });
    else if (p.torch) checks.push(p.cuda ? { name: 'GPU', ok: true, detail: `${String(p.gpu)} (CUDA, torch ${String(p.torch)})` } : p.mps ? { name: 'GPU', ok: true, detail: 'Apple GPU (mps)' } : { name: 'GPU', ok: false, warn: true, detail: 'none found: cloning on the CPU works but is very slow' });
  }

  if (!existsSync(reference)) checks.push({ name: 'Reference voice', ok: false, detail: `not found: ${reference}. Save 10-20 s of your own clean speech there, or set CHATTERBOX_REFERENCE` });
  else {
    try {
      const sec = wavDuration(reference);
      checks.push({ name: 'Reference voice', ok: sec >= 5, warn: sec >= 5 && sec < 8, detail: `${reference} (${sec.toFixed(1)} s)${sec < 5 ? ': too short, use 10-20 s' : sec < 8 ? ': short; 10-20 s clones better' : ''}` });
    } catch {
      checks.push({ name: 'Reference voice', ok: false, warn: true, detail: `${reference}: could not read it as a WAV file (${readFileSync(reference).length} bytes)` });
    }
  }
  return checks;
}
