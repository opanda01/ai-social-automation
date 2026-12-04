import React from 'react';
import { storyTheme as T } from '../../themes/psikoloji';
import { SahneArt } from './Sahne';
import type { Sahne } from './props';

/**
 * Geliştirici aracı (yayında kullanılmaz): senaryodaki her sahneyi seçilen saniyelerde yan yana çizer.
 * `npx remotion still src/index.ts SahneKontrol out.png --props=kontrol.json --frame=0`
 */
export type SahneKontrolProps = { satirlar: { id: string; sahne: Sahne }[]; zamanlar: number[] };
const FPS = 30;

export const SahneKontrol: React.FC<SahneKontrolProps> = ({ satirlar, zamanlar }) => (
  <div style={{ background: T.paper, width: '100%', height: '100%', padding: 10, boxSizing: 'border-box' }}>
    {satirlar.map((r) => (
      <div key={r.id} style={{ display: 'flex', gap: 8, marginBottom: 8, alignItems: 'center' }}>
        <div style={{ width: 70, fontFamily: 'monospace', fontSize: 18, color: T.ink }}>{r.id}</div>
        {zamanlar.map((t) => (
          <div key={t} style={{ position: 'relative', width: 340, height: 290, overflow: 'hidden', border: `2px solid ${T.ink}`, background: T.paper }}>
            <SahneArt sahne={r.sahne} f={Math.round(t * FPS)} dur={300} fps={FPS} giris={false} />
            <div style={{ position: 'absolute', left: 4, top: 2, fontFamily: 'monospace', fontSize: 16, color: T.accent }}>{t}s</div>
          </div>
        ))}
      </div>
    ))}
  </div>
);
