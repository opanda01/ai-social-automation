/** English spellings of the command options; the original Turkish names keep working. */
const ALIASES: Record<string, string> = {
  niche: 'nis', topic: 'konu', script: 'senaryo', fake: 'sahte', pool: 'havuz', date: 'tarih',
  pending: 'bekleyen', decision: 'karar', note: 'not', list: 'listele', add: 'ekle', file: 'dosya',
  check: 'dogrula', 'source-check': 'kaynak-kontrolu', 'no-source-check': 'no-kaynak-kontrolu',
  provider: 'saglayici', voice: 'ses', caption: 'aciklama', 'i-approve': 'onayliyorum',
  stop: 'durdur', resume: 'ac', status: 'durum', resolve: 'kontrol', failed: 'basarisiz',
};
const VALUES: Record<string, string> = { approve: 'onayla', reject: 'reddet' };

export function cliArgs(argv: readonly string[] = process.argv.slice(2)): string[] {
  return argv.map((a, i) => {
    const m = /^--([a-z-]+)(=.*)?$/.exec(a);
    if (m && Object.hasOwn(ALIASES, m[1]!)) return `--${ALIASES[m[1]!]}${m[2] ?? ''}`;
    const afterDecision = argv[i - 1] === '--decision' || argv[i - 1] === '--karar';
    return afterDecision && Object.hasOwn(VALUES, a) ? VALUES[a]! : a;
  });
}
