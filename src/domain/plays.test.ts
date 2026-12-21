import { describe, expect, it } from 'vitest';
import { cleanText, nameKey, parsePlay, playHits, targetKey, type RawPlay, type Target } from './plays';

const P = (text: string, type: string, off = 'GB') => parsePlay(text, type, off);

describe('nameKey', () => {
  it('matches Sleeper and ESPN spellings', () => {
    expect(nameKey('A. St. Brown')).toBe('a|stbrown');
    expect(nameKey('A.St. Brown')).toBe('a|stbrown');
    expect(nameKey('M. Harrison Jr.')).toBe('m|harrison');
    expect(nameKey('J.Love')).toBe('j|love');
  });
});

describe('parsePlay (real ESPN lines)', () => {
  it('completion: passer and receiver', () => {
    const r = P('J.Love pass short middle to J.Smith to GB 40 for 5 yards (J.Rodriguez).', 'Pass Reception');
    expect(r).toEqual([
      { nameKey: 'j|love', stats: { pass_att: 1, pass_cmp: 1, pass_yd: 5 } },
      { nameKey: 'j|smith', stats: { rec: 1, rec_tgt: 1, rec_yd: 5 } },
    ]);
  });
  it('shotgun prefix and a touchdown with extra point', () => {
    const r = P('(Shotgun) J.Love pass short left to C.Brooks for 11 yards, TOUCHDOWN. T.Smack extra point is GOOD, Center-M.Orzech, Holder-D.Whelan.', 'Passing Touchdown');
    expect(r.find(x => x.nameKey === 'c|brooks')!.stats).toEqual({ rec: 1, rec_tgt: 1, rec_yd: 11, rec_td: 1 });
    expect(r.find(x => x.nameKey === 'j|love')!.stats.pass_td).toBe(1);
    expect(r.find(x => x.nameKey === 't|smack')!.stats).toEqual({ xpm: 1 });
  });
  it('incompletion gives a target, no yards', () => {
    const r = P('(Shotgun) J.Love pass incomplete short right to C.Watson (J.Brents).', 'Pass Incompletion');
    expect(r).toEqual([{ nameKey: 'j|love', stats: { pass_att: 1, pass_inc: 1 } }, { nameKey: 'c|watson', stats: { rec_tgt: 1 } }]);
  });
  it('rushes, including a QB scramble touchdown', () => {
    expect(P('J.Jacobs up the middle to MIA 37 for 2 yards (Z.Anderson; C.Robinson).', 'Rush')).toEqual([{ nameKey: 'j|jacobs', stats: { rush_att: 1, rush_yd: 2 } }]);
    const r = P('(Shotgun) J.Love scrambles right end for 12 yards, TOUCHDOWN. Penalty on MIA-J.Marshall, Defensive Holding, declined. T.Smack extra point is GOOD, Center-M.Orzech, Holder-D.Whelan.', 'Rushing Touchdown');
    expect(r[0]).toEqual({ nameKey: 'j|love', stats: { rush_att: 1, rush_yd: 12, rush_td: 1 } });
  });
  it('field goals by distance', () => {
    expect(P(' J.Bates 36 yard field goal is GOOD, Center-H.Hatten, Holder-J.Fox.', 'Field Goal Good')).toEqual([{ nameKey: 'j|bates', stats: { fgm: 1, fgm_30_39: 1 } }]);
    expect(P('J.Bates 52 yard field goal is NO GOOD, Center-H.Hatten', 'Field Goal Missed')[0].stats).toEqual({ fgmiss: 1, fgmiss_50p: 1 });
  });
  it('sacks and interceptions', () => {
    expect(P('(Shotgun) J.Love sacked at GB 33 for -5 yards (J.Uche).', 'Sack')).toEqual([{ nameKey: 'j|love', stats: { pass_sack: 1 } }]);
    expect(P('J.Love pass deep left intended for C.Watson INTERCEPTED by Z.Anderson at MIA 20.', 'Interception')[0].stats).toEqual({ pass_att: 1, pass_int: 1 });
  });
  it('fumble lost only when the other team recovers', () => {
    expect(P('J.Jacobs up the middle for 3 yards. J.Jacobs FUMBLES (Z.Anderson), RECOVERED by MIA-Z.Anderson at GB 30.', 'Rush', 'GB').find(x => x.stats.fum)!.stats).toEqual({ fum: 1, fum_lost: 1 });
    expect(P('J.Jacobs up the middle for 3 yards. J.Jacobs FUMBLES, RECOVERED by GB-J.Love at GB 30.', 'Rush', 'GB').find(x => x.stats.fum)!.stats).toEqual({ fum: 1 });
  });
  it('ignores penalties, no-plays, two-point tries, kickoffs and punts', () => {
    expect(P('D.Whelan punts 64 yards to end zone, Center-M.Orzech, Touchback. PENALTY on MIA-K.Louis, Defensive Offside, 5 yards, enforced at GB 36 - No Play.', 'Penalty')).toEqual([]);
    expect(P('D.Carlson kicks 65 yards from MIA 35 to end zone, Touchback to the GB 35.', 'Kickoff')).toEqual([]);
    expect(P('M.Willis pass to K.Coleman for 2 yards, TWO-POINT CONVERSION ATTEMPT. SUCCEEDS', 'Pass Reception')).toEqual([]);
  });
});

describe('parsePlay (ESPN quirks found in real games)', () => {
  it('keeps the touchdown when a two-point try is described in the same text', () => {
    const r = P('B.Allen right guard for 1 yard, TOUCHDOWN. TWO-POINT CONVERSION ATTEMPT. B.Allen rushes left tackle. ATTEMPT SUCCEEDS.', 'Rushing Touchdown');
    expect(r).toEqual([{ nameKey: 'b|allen', stats: { rush_att: 1, rush_yd: 1, rush_td: 1 } }]);
  });
  it('drops lead-in sentences and replay-review notes', () => {
    expect(P('W.Sherman reported in as eligible.  A.Estime right tackle for 46 yards, TOUCHDOWN. TWO-POINT CONVERSION ATTEMPT. A.Kamara rushes up the middle. ATTEMPT FAILS.', 'Rushing Touchdown')[0].stats.rush_yd).toBe(46);
    expect(P('Direct snap to P.Freiermuth.  P.Freiermuth up the middle to PIT 40 for 1 yard (R.Smith; N.Madubuike).', 'Rush')[0].nameKey).toBe('p|freiermuth');
    const r = P('(Shotgun) M.Stafford pass short middle to K.Mumpfield to LA 37 for 7 yards (C.Downs). Los Angeles Rams challenged the short of the line to gain ruling, and the ruling on the field was upheld.', 'Pass Reception');
    expect(r[1].stats.rec_yd).toBe(7);
  });
  it('uses the corrected play after an overturned call', () => {
    const r = P('(Shotgun) C.Williams pass incomplete deep right to R.Odunze. Chicago challenged the incomplete pass ruling, and the play was REVERSED. (Shotgun) C.Williams pass deep right to R.Odunze to MIN 30 for 25 yards.', 'Pass Reception');
    expect(r.find(x => x.nameKey === 'r|odunze')!.stats.rec_yd).toBe(25);
  });
  it('counts kneel-downs as rushes, like Sleeper does', () => {
    expect(P('M.Jones kneels to NE 20 for -1 yards.', 'Rush')).toEqual([{ nameKey: 'm|jones', stats: { rush_att: 1, rush_yd: -1 } }]);
  });
  it('reads a run that ends in a fumble even though ESPN types it as a fumble recovery', () => {
    const r = P('J.Jacobs up the middle to GB 30 for 3 yards. J.Jacobs FUMBLES (Z.Anderson), RECOVERED by MIA-Z.Anderson at GB 30.', 'Fumble Recovery (Opponent)');
    expect(r.find(x => x.stats.rush_att)!.stats).toEqual({ rush_att: 1, rush_yd: 3 });
  });
  it('tells the two Robinsons apart by ESPN two-letter prefixes', () => {
    expect(P('Bi.Robinson left guard to ATL 38 for 3 yards (S.Styles; F.Luvu).', 'Rush')[0].nameKey).toBe('bi|robinson');
    expect(P('A.Dalton pass short middle to Br.Robinson to ATL 34 for 5 yards (S.Styles).', 'Pass Reception')[1].nameKey).toBe('br|robinson');
  });
  it('keeps the extra point when a replay review sits in front of it', () => {
    const r = P('D.Feeney reported in as eligible.  S.Tucker up the middle for 1 yard, TOUCHDOWN. The Replay Official reviewed the runner broke the plane ruling, and the play was Upheld. The ruling on the field stands. C.McLaughlin extra point is GOOD, Center-E.Deckers.', 'Rushing Touchdown');
    expect(r.map(x => x.nameKey)).toEqual(['s|tucker', 'c|mclaughlin']);
    expect(P('V.Vea and D.Feeney reported in as eligible.  S.Tucker up the middle for 1 yard, TOUCHDOWN.', 'Rushing Touchdown')[0].nameKey).toBe('s|tucker');
  });
  it('charges a lost fumble to the ball carrier, using the last recovery', () => {
    const r = P('A.Richardson pass short middle to T.Warren to IND 36 for 7 yards (A.Hill; C.Gray). FUMBLES (A.Hill), RECOVERED by TEN-J.Franklin-Myers at IND 39.', 'Fumble Recovery (Opponent)', 'IND');
    expect(r.filter(x => x.nameKey === 't|warren').map(x => x.stats)).toEqual([{ rec: 1, rec_tgt: 1, rec_yd: 7 }, { fum: 1, fum_lost: 1 }]);
    expect(P('(Shotgun) M.Rudolph FUMBLES (Aborted) at PIT 35, recovered by PIT-J.Warren at PIT 32.', 'Fumble Recovery (Own)', 'PIT').find(x => x.stats.fum)).toBeUndefined();
  });
  it('ignores a play the offence was flagged on and replayed', () => {
    expect(P('(Shotgun) D.Sampson left end pushed ob at NYG 15 for 21 yards (J.Holland). PENALTY on CLV-M.Corley, Offensive Holding, 10 yards, enforced at NYG 33.', 'Rush', 'CLV')).toEqual([]);
    expect(P('(Shotgun) J.Allen pass short left to K.Shakir pushed ob at CHI 31 for 50 yards (I.Yiadom). PENALTY on BUF-T.Johnson, Taunting, 15 yards, enforced at CHI 31.', 'Pass Reception', 'BUF').length).toBe(2);
    expect(P('(Shotgun) D.Sampson left end for 9 yards (J.Holland). PENALTY on NYG-J.Holland, Defensive Holding, 5 yards, enforced at NYG 20.', 'Rush', 'CLV').length).toBe(1);
  });
  it('ignores touchdowns that were nullified', () => {
    expect(P('D.Swift right guard for 2 yards, TOUCHDOWN NULLIFIED by Penalty. PENALTY on CHI, Illegal Shift, 5 yards, enforced at BUF 2 - No Play.', 'Penalty')).toEqual([]);
  });
});

describe('first downs, long plays and bonuses', () => {
  it('first down only when the yards reach the distance (a touchdown is scored, not a first down)', () => {
    expect(parsePlay('J.Wright left end to MIA 16 for 6 yards (E.Williams).', 'Rush', 'MIA', 5)[0].stats.rush_fd).toBe(1);
    expect(parsePlay('J.Wright left end to MIA 16 for 4 yards (E.Williams).', 'Rush', 'MIA', 5)[0].stats.rush_fd).toBeUndefined();
  });
  it('tags long catches and touchdown length tiers', () => {
    const r = parsePlay('(Shotgun) J.Allen pass short left to K.Shakir for 55 yards, TOUCHDOWN.', 'Passing Touchdown', 'BUF', 10);
    expect(r[1].stats).toMatchObject({ rec_td: 1, rec_40p: 1, rec_td_40p: 1, rec_td_50p: 1 });
    expect(r[0].stats).toMatchObject({ pass_cmp_40p: 1, pass_td_40p: 1, pass_td_50p: 1 });
    expect(parsePlay('J.Allen pass deep middle to D.Moore to CHI 34 for 35 yards (E.Hicks).', 'Pass Reception', 'BUF', 10)[1].stats.rec_30_39).toBe(1);
  });
});

describe('playHits bonuses', () => {
  const mkPlay = (id: number, text: string, type: string): RawPlay => ({ id: String(id), text, type, team: 'BUF', period: 1, clock: '1:00', at: id * 1000, seq: id, game: 'g', dist: 20 });
  const tgt = (pos: string, scoring: Record<string, number>): Target => ({ leagueKey: 'L', side: 'me', playerId: 'p', name: 'D. Moore', pos, team: 'BUF', scoring });
  it('awards the 100-yard bonus once, on the play that crosses it', () => {
    const plays = [mkPlay(1, 'J.Allen pass short left to D.Moore to CHI 40 for 60 yards (E.Hicks).', 'Pass Reception'), mkPlay(2, 'J.Allen pass short left to D.Moore to CHI 10 for 45 yards (E.Hicks).', 'Pass Reception'), mkPlay(3, 'J.Allen pass short left to D.Moore to CHI 5 for 5 yards (E.Hicks).', 'Pass Reception')];
    const idx = new Map<string, Target[]>([[targetKey('BUF', 'd|moore'), [tgt('WR', { rec_yd: 0.1, bonus_rec_yd_100: 3 })]]]);
    const hits = playHits(plays, idx).sort((a, b) => a.seq - b.seq);
    expect(hits.map(h => h.chips[0].delta)).toEqual([6, 7.5, 0.5]);   // 60*.1 | 45*.1 + 3 bonus | 5*.1
  });
  it('adds the per-catch tight-end premium only for tight ends', () => {
    const play = mkPlay(1, 'J.Allen pass short left to D.Moore to CHI 40 for 6 yards (E.Hicks).', 'Pass Reception');
    const sc = { rec: 1, bonus_rec_te: 0.75 };
    expect(playHits([play], new Map([[targetKey('BUF', 'd|moore'), [tgt('TE', sc)]]]))[0].chips[0].delta).toBe(1.75);
    expect(playHits([play], new Map([[targetKey('BUF', 'd|moore'), [tgt('WR', sc)]]]))[0].chips[0].delta).toBe(1);
  });
});

describe('playHits', () => {
  const sc = { rec: 1, rec_yd: 0.1, rec_td: 6, pass_yd: 0.04, pass_td: 4 };
  const tg = (side: 'me' | 'op', leagueKey: string, pid: string, name: string, pos: string, scoring: Record<string, number> = sc): Target => ({ leagueKey, side, playerId: pid, name, pos, team: 'GB', scoring });
  const play: RawPlay = { id: '9', text: '(Shotgun) J.Love pass short left to C.Brooks for 11 yards, TOUCHDOWN.', type: 'Passing Touchdown', team: 'GB', period: 2, clock: '4:10', at: 1000, seq: 9, game: 'g1' };
  it('prices a play per league and merges one player across leagues', () => {
    const idx = new Map<string, Target[]>([[targetKey('GB', 'c|brooks'), [tg('me', 'L1', 'p1', 'C. Brooks', 'WR'), tg('me', 'L2', 'p1', 'C. Brooks', 'WR', { ...sc, rec: 0 })]]]);
    const hits = playHits([play], idx);
    expect(hits).toHaveLength(1);
    expect(hits[0].chips).toEqual([{ key: 'L1', delta: 8.1 }, { key: 'L2', delta: 7.1 }]);
    expect(hits[0].clock).toBe('Q2 4:10');
  });
  it('keeps my player and an opposing owner of the same player apart', () => {
    const idx = new Map<string, Target[]>([[targetKey('GB', 'c|brooks'), [tg('me', 'L1', 'p1', 'C. Brooks', 'WR'), tg('op', 'L3', 'p1', 'C. Brooks', 'WR')]]]);
    expect(playHits([play], idx).map(h => h.side).sort()).toEqual(['me', 'op']);
  });
  it('drops plays worth zero and players not in a matchup', () => {
    const idx = new Map<string, Target[]>([[targetKey('GB', 'c|brooks'), [tg('me', 'L1', 'p1', 'C. Brooks', 'WR', { pass_yd: 0.04 })]]]);
    expect(playHits([play], idx)).toEqual([]);
    expect(playHits([play], new Map())).toEqual([]);
  });
});

describe('cleanText', () => {
  it('drops the injury-update tail ESPN appends to a play', () => {
    expect(cleanText('K.Cousins pass short left to T.Hockenson for 3 yards (D.Barnes). ** Injury Update: MIN-A.Jones has returned to the game.'))
      .toBe('K.Cousins pass short left to T.Hockenson for 3 yards (D.Barnes).');
  });
});
