import { STRINGS, type Lang } from '../strings';
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { loadFont } from '@remotion/google-fonts/Nunito';
import { IFADELER, Karakter, type Ifade } from './Karakter';

const { fontFamily } = loadFont('normal', { weights: ['700', '800'], subsets: ['latin', 'latin-ext'] });


/** Karakter sayfası (§4.2): iki karakter × 6 ifade. Referans görsel: docs/ai-cift-karakterler.png */
export const KarakterSayfasi: React.FC<{ lang?: Lang }> = ({ lang = 'tr' }) => (
  <AbsoluteFill style={{ background: '#FFF4E8', fontFamily, color: '#2B2D42', padding: 40 }}>
    <div style={{ fontSize: 56, fontWeight: 800, marginBottom: 20 }}>{STRINGS[lang].sheetTitle}</div>
    {(['ece', 'mert'] as const).map((kim) => (
      <div key={kim} style={{ marginBottom: 30 }}>
        <div style={{ fontSize: 40, fontWeight: 800, marginBottom: 6 }}>{kim === 'ece' ? 'Ece' : 'Mert'}</div>
        <div style={{ display: 'flex', gap: 12 }}>
          {IFADELER.map((ifade) => (
            <div key={ifade} style={{ width: 312, textAlign: 'center' }}>
              <Karakter kim={kim} ifade={ifade} style={{ width: 300, height: 350, background: '#FFFFFF', borderRadius: 24 }} />
              <div style={{ fontSize: 28, fontWeight: 700 }}>{STRINGS[lang].expressions[ifade]}</div>
            </div>
          ))}
        </div>
      </div>
    ))}
  </AbsoluteFill>
);
