# Add your own TTS

The project ships no commercial TTS service. Connect the one you want.

## Without code

If your service accepts `POST {"text","voice","speed"}` and answers with a WAV file, run `npm run setup` and choose
"My TTS service". It asks for the address and API key. For any other request format, write a provider:

## With code

1. Create `packages/tts/src/my-tts.ts`:

```ts
import { writeFile } from 'node:fs/promises';
import type { TtsProvider } from './providers.js';

export class MyTtsProvider implements TtsProvider {
  readonly id = 'my-tts';
  readonly license = 'terms of your service';
  /** Set to true only if the license allows publishing the audio. */
  readonly publishable = false;

  constructor(readonly voiceId = 'default') {}

  /** Write the spoken text to outWav as a WAV file. speed: 1 is normal. */
  async synthesize(text: string, outWav: string, speed = 1): Promise<void> {
    // Example endpoint: replace the address and body with your service's.
    const res = await fetch(process.env.MY_TTS_URL!, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text, voice: this.voiceId, speed }),
    });
    if (!res.ok) throw new Error(`TTS failed: HTTP ${res.status}`);
    await writeFile(outWav, Buffer.from(await res.arrayBuffer()));
  }
}
```

2. Register it in `packages/tts/src/custom.ts` (replace `export {};`):

```ts
import { MyTtsProvider } from './my-tts.js';
import { registerProvider } from './providers.js';

registerProvider('my-tts', (voiceId) => new MyTtsProvider(voiceId ?? undefined));
```

3. Select it in your niche file:

```yaml
voice:
  tts: my-tts
  voiceId: null
```

Keep API keys in `.env`, never in code.
