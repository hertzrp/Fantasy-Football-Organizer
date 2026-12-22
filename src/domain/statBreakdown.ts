// Why a player has the points he has: each stat his league scores, times what it is worth there.
export interface StatRow { key: string; label: string; count: number; points: number }

const LABEL: Record<string, string> = {
  pass_yd: 'Passing yards', pass_td: 'Passing TDs', pass_int: 'Interceptions thrown', pass_cmp: 'Completions', pass_inc: 'Incompletions',
  pass_att: 'Pass attempts', pass_fd: 'Passing first downs', pass_2pt: '2-pt passes', pass_sack: 'Times sacked', pass_int_td: 'Pick-sixes thrown',
  rush_yd: 'Rushing yards', rush_td: 'Rushing TDs', rush_att: 'Carries', rush_fd: 'Rushing first downs', rush_2pt: '2-pt runs',
  rec: 'Catches', rec_yd: 'Receiving yards', rec_td: 'Receiving TDs', rec_fd: 'Receiving first downs', rec_2pt: '2-pt catches', rec_tgt: 'Targets',
  bonus_rec_te: 'Tight end catch bonus', bonus_rec_rb: 'Running back catch bonus', bonus_rec_wr: 'Receiver catch bonus',
  fum: 'Fumbles', fum_lost: 'Fumbles lost', fum_rec: 'Fumble recoveries', fum_rec_td: 'Fumble return TDs',
  fgm: 'Field goals made', fgm_yds: 'Field goal yards', fgmiss: 'Field goals missed', xpm: 'Extra points made', xpmiss: 'Extra points missed',
  fgm_0_19: 'FG 0-19 yd', fgm_20_29: 'FG 20-29 yd', fgm_30_39: 'FG 30-39 yd', fgm_40_49: 'FG 40-49 yd', fgm_50p: 'FG 50+ yd',
  sack: 'Sacks', int: 'Interceptions', safe: 'Safeties', def_td: 'Defensive TDs', def_st_td: 'Return TDs', st_td: 'Special teams TDs',
  blk_kick: 'Blocked kicks', ff: 'Forced fumbles', pts_allow: 'Points allowed', yds_allow: 'Yards allowed',
  idp_tkl_solo: 'Solo tackles', idp_tkl_ast: 'Assisted tackles', idp_tkl: 'Tackles', idp_sack: 'Sacks', idp_int: 'Interceptions',
  idp_pass_def: 'Passes defended', idp_ff: 'Forced fumbles', idp_fum_rec: 'Fumble recoveries', idp_qb_hit: 'QB hits', idp_tkl_loss: 'Tackles for loss',
};
export function statLabel(k: string): string {
  if (LABEL[k]) return LABEL[k];
  let m = /^pts_allow_(\d+)_?(\d+)?(p)?$/.exec(k);
  if (m) return `Points allowed: ${m[2] ? `${m[1]}-${m[2]}` : m[1] === '0' ? 'none' : `${m[1].replace(/p$/, '')}+`}`;
  m = /^bonus_(pass|rush|rec)_yd_(\d+)$/.exec(k);
  if (m) return `${m[2]}+ ${{ pass: 'passing', rush: 'rushing', rec: 'receiving' }[m[1]]} yard bonus`;
  m = /^(pass|rush|rec)(?:_td)?_(\d+)p$/.exec(k);
  if (m) return `${m[2]}+ yard ${{ pass: 'pass', rush: 'run', rec: 'catch' }[m[1]]}${k.includes('_td_') ? ' TD' : ''} bonus`;
  const words = k.replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const ORDER = ['pass_', 'rush_', 'rec', 'bonus_', 'fum', 'fg', 'xp'];
const rank = (k: string) => { const i = ORDER.findIndex(p => k.startsWith(p)); return i < 0 ? ORDER.length : i; };

/**
 * Rows always add up to `total` (the score on screen). When Sleeper's official number differs from the stat line,
 * typically a correction after the game, the difference is shown as its own row rather than hidden.
 */
export function breakdown(stats: Record<string, number>, scoring: Record<string, number>, total: number): StatRow[] {
  const rows: StatRow[] = [];
  for (const [key, count] of Object.entries(stats)) {
    const points = r2(count * (scoring[key] ?? 0));
    if (points !== 0) rows.push({ key, label: statLabel(key), count: r2(count), points });
  }
  rows.sort((a, b) => rank(a.key) - rank(b.key) || Math.abs(b.points) - Math.abs(a.points));
  const gap = r2(total - rows.reduce((n, x) => n + x.points, 0));
  if (Math.abs(gap) >= 0.05) rows.push({ key: 'adjust', label: 'Sleeper adjustment', count: 0, points: gap });
  return rows;
}

/** The box score in one line, including things that score nothing, such as targets. */
export function statLine(s: Record<string, number>): string {
  const n = (k: string) => Math.round(s[k] ?? 0);
  const parts: string[] = [];
  if (n('pass_att')) parts.push(`${n('pass_cmp')}/${n('pass_att')} passing, ${n('pass_yd')} yd, ${n('pass_td')} TD, ${n('pass_int')} INT`);
  if (n('rush_att')) parts.push(`${n('rush_att')} carries, ${n('rush_yd')} yd, ${n('rush_td')} TD`);
  if (n('rec_tgt') || n('rec')) parts.push(`${n('rec')}/${n('rec_tgt')} catches, ${n('rec_yd')} yd, ${n('rec_td')} TD`);
  if (n('fga') || n('xpa')) parts.push(`${n('fgm')}/${n('fga')} FG, ${n('xpm')}/${n('xpa')} XP`);
  return parts.join(' · ');
}
