// Yayın durdurma anahtarı (worker yeniden başlamadan, ~5 sn içinde etki eder).
//   npm run kill -- --status
//   npm run kill -- --stop
//   npm run kill -- --resume --i-approve      # bekleyenler bir dakika içinde kuyruğa girer
import { parseArgs } from 'node:util';
import { cliArgs } from '@ro/core';
import { db, killSwitchState, setKillSwitch } from '@ro/db';
import { errorText } from '../errors.js';

const { values: a } = parseArgs({
  args: cliArgs(),
  options: {
    durdur: { type: 'boolean', default: false },
    ac: { type: 'boolean', default: false },
    durum: { type: 'boolean', default: false },
    onayliyorum: { type: 'boolean', default: false },
  },
});

try {
  if (a.durdur && a.ac) throw new Error('Give --stop or --resume, not both');
  if (a.durdur) {
    await setKillSwitch(true);
    console.log('⏸ Publishing stopped. New and waiting publications are held.');
  } else if (a.ac) {
    if (!a.onayliyorum) throw new Error('To publish again add --i-approve: npm run kill -- --resume --i-approve');
    await setKillSwitch(false);
    const s = await killSwitchState();
    console.log(
      s.env
        ? '⚠️ The database switch is off, but GLOBAL_PUBLISH_KILL_SWITCH is still true in .env: publishing stays stopped.'
        : '▶️ Publishing resumed. Held publications are queued within a minute.',
    );
  }
  const s = await killSwitchState();
  const held = Number((await db().query<{ n: string }>(`SELECT count(*) n FROM publication WHERE status = 'held'`)).rows[0]!.n);
  const database = s.database === 'unreadable' ? 'unreadable' : s.database ? 'on' : 'off';
  console.log(`Kill switch: ${s.on ? 'ON (nothing is published)' : 'off'} · .env: ${s.env ? 'on' : 'off'} · database: ${database} · held: ${held}`);
} catch (e) {
  console.error(`✗ ${errorText(e)}`);
  process.exitCode = 1;
} finally {
  await db().end();
}
