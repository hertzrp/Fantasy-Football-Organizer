import type { BracketView } from '../domain/bracket';
import type { MatchupView } from '../domain/types';
import { loadEspnBracket } from './espn/bracket';
import { loadSleeperBracket } from './sleeper/bracket';

export const loadBracket = (m: MatchupView): Promise<BracketView> => (m.platform === 'espn' ? loadEspnBracket(m) : loadSleeperBracket(m));
