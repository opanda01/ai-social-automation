// Açık yayınları listeler ve belirsiz (needs_check) olanları çözer.
//   npm run yayin
//   npm run yayin -- --resolve <id> --post <postId> --i-approve   # it is on Instagram
//   npm run yayin -- --resolve <id> --failed --i-approve          # it is not there
// <id>: listedeki yayın kimliği ya da video kimliği (baştan birkaç karakter yeter).
import { parseArgs } from 'node:util';
import { cliArgs } from '@ro/core';
import { db, killSwitchState } from '@ro/db';
import { errorText } from '../errors.js';
import { findPublication, openPublications, resolvePublication } from '../yayin.js';

const { values: a } = parseArgs({
  args: cliArgs(),
  options: {
    kontrol: { type: 'string' },
    post: { type: 'string' },
    basarisiz: { type: 'boolean', default: false },
    onayliyorum: { type: 'boolean', default: false },
  },
});

try {
  if (a.kontrol) {
    if (!a.onayliyorum) throw new Error('Add --i-approve to resolve a publication');
    if (!a.post === !a.basarisiz) throw new Error('Give --post <postId> or --failed (exactly one)');
    const pub = await findPublication(a.kontrol);
    const result = await resolvePublication(pub.id, a.post ? { postId: a.post } : { failed: true });
    console.log(`✓ ${pub.slug} · "${pub.title}": saved as ${result}`);
  } else {
    const kill = await killSwitchState();
    console.log(`Kill switch: ${kill.on ? 'ON (nothing is published)' : 'off'}`);
    const rows = await openPublications();
    console.log(rows.length ? 'Open publications:' : 'No open publications.');
    for (const r of rows)
      console.log(`  ${r.id.slice(0, 8)}  ${r.scheduledAt.toLocaleString('en-GB')}  ${r.status.padEnd(14)} ${r.slug}  ${r.title}${r.error ? `  ⚠ ${r.error}` : ''}`);
  }
} catch (e) {
  console.error(`✗ ${errorText(e)}`);
  process.exitCode = 1;
} finally {
  await db().end();
}
