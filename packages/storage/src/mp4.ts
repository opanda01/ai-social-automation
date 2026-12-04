import { openSync, readSync, closeSync, fstatSync } from 'node:fs';

/**
 * Instagram şartı: "moov atom at the front of the file". Üst seviye kutuları sırayla okur;
 * moov, mdat'tan önce geliyorsa true.
 */
export function checkFastStart(path: string): { ok: boolean; order: string[] } {
  const fd = openSync(path, 'r');
  try {
    const size = fstatSync(fd).size;
    const order: string[] = [];
    const head = Buffer.alloc(16);
    let pos = 0;
    while (pos + 8 <= size && order.length < 50) {
      readSync(fd, head, 0, 16, pos);
      let len = head.readUInt32BE(0);
      const type = head.toString('latin1', 4, 8);
      if (len === 1) len = Number(head.readBigUInt64BE(8));
      else if (len === 0) len = size - pos;
      if (len < 8) break;
      order.push(type);
      if (type === 'moov' || type === 'mdat') {
        if (order.includes('moov') && order.includes('mdat')) break;
      }
      pos += len;
    }
    const m = order.indexOf('moov');
    const d = order.indexOf('mdat');
    return { ok: m !== -1 && (d === -1 || m < d), order };
  } finally {
    closeSync(fd);
  }
}
