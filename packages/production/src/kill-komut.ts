import type { KillState } from '@ro/db';

/** Telegram'dan gelen kill switch komutları. Yalnızca TELEGRAM_CHAT_ID sohbetinden kabul edilir. */
export type KillCommand = 'stop' | 'resume' | 'status';

export const KILL_RESUME = 'kill:ac';
export const KILL_CANCEL = 'kill:iptal';

const COMMANDS: Record<string, KillCommand> = { stop: 'stop', durdur: 'stop', resume: 'resume', devam: 'resume', status: 'status', durum: 'status' };

/** "/stop", "/stop@botname" → 'stop'; other text → null. The Turkish names work too. */
export function parseKillCommand(text: string | undefined): KillCommand | null {
  const m = text?.trim().match(/^\/([a-z]+)(?:@\w+)?(?:\s|$)/i);
  const name = m?.[1]!.toLowerCase();
  return name && Object.hasOwn(COMMANDS, name) ? COMMANDS[name]! : null;
}

export interface KillDeps {
  chatId: string;
  send(text: string): Promise<void>;
  /** "Are you sure?" with two buttons (callback data: KILL_RESUME / KILL_CANCEL). */
  askConfirm(text: string): Promise<void>;
  set(on: boolean): Promise<void>;
  state(): Promise<KillState>;
  heldCount(): Promise<number>;
  /** Anahtar kapandıktan sonra bekleyen yayınları kuyruğa geri alır; kaç tane olduğunu döner. */
  requeue(): Promise<number>;
}

const stateText = (s: KillState, held: number) =>
  `Kill switch: ${s.on ? '⏸ ON (nothing is published)' : '▶️ off (publishing is on)'}\n` +
  `.env: ${s.env ? 'on' : 'off'} · database: ${s.database === 'unreadable' ? 'unreadable' : s.database ? 'on' : 'off'}\n` +
  `Held publications: ${held}`;

/** Metin mesajı. Yetkisiz sohbet → hiçbir şey yapılmaz, false döner. */
export async function handleKillMessage(fromChat: string, text: string | undefined, d: KillDeps): Promise<boolean> {
  const command = parseKillCommand(text);
  if (!command || fromChat !== d.chatId) return false;
  if (command === 'stop') {
    await d.set(true);
    await d.send('⏸ Publishing stopped. New and waiting publications are held. Send /resume to publish again.');
  } else if (command === 'resume') {
    // Yayını açmak risklidir: tek mesajla açılmaz, buton onayı gerekir.
    await d.askConfirm('Publishing will resume and held publications will be queued. Are you sure?');
  } else {
    await d.send(stateText(await d.state(), await d.heldCount()));
  }
  return true;
}

/** Buton tıklaması. Dönen metin kullanıcıya gösterilir; null → bu bir kill butonu değil. */
export async function handleKillButton(fromChat: string, data: string | undefined, d: KillDeps): Promise<string | null> {
  if (data !== KILL_RESUME && data !== KILL_CANCEL) return null;
  if (fromChat !== d.chatId) return 'You cannot decide from this chat.';
  if (data === KILL_CANCEL) return 'Cancelled, publishing stays stopped.';
  await d.set(false);
  const state = await d.state();
  if (state.env) return '⚠️ The database switch is off, but GLOBAL_PUBLISH_KILL_SWITCH is still true in .env: publishing stays stopped. Edit .env and restart the worker.';
  const n = await d.requeue();
  return `▶️ Publishing resumed.${n ? ` ${n} held publications queued.` : ''}`;
}
