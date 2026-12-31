import type {
  GameScore,
  LeagueNight,
  LineupPlayer,
  MatchScores,
} from '../models/leagueNight';

export const LEAGUE_NIGHT_STORAGE_KEY = 'pool-league-night';
export const LEAGUE_NIGHT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

const validScores = new Set<GameScore>(['B', 'R', 10, 7, 6, 5, 4, 3, 2, 1, 0]);

function isLineupPlayer(value: unknown): value is LineupPlayer {
  if (!value || typeof value !== 'object') return false;
  const player = value as Record<string, unknown>;
  const validPlayerId = player.playerId === null
    || (typeof player.playerId === 'number'
      && Number.isInteger(player.playerId)
      && player.playerId > 0);

  return Number.isInteger(player.slot)
    && validPlayerId
    && typeof player.name === 'string'
    && typeof player.runningAverage === 'number'
    && Number.isFinite(player.runningAverage)
    && player.runningAverage >= 0
    && typeof player.substitute === 'boolean'
    && (player.missingPlayer === undefined || typeof player.missingPlayer === 'boolean');
}

function isMatchScores(value: unknown): value is MatchScores {
  if (!value || typeof value !== 'object') return false;
  const scores = value as Record<string, unknown>;
  return Object.entries(scores).every(([side, score]) =>
    (side === 'home' || side === 'away') && validScores.has(score as GameScore),
  );
}

export function isLeagueNight(value: unknown): value is LeagueNight {
  if (!value || typeof value !== 'object') return false;
  const night = value as Record<string, unknown>;
  if (
    typeof night.season !== 'string'
    || !Number.isInteger(night.homeTeamId)
    || !Number.isInteger(night.awayTeamId)
    || night.homeTeamId === night.awayTeamId
    || typeof night.updatedAt !== 'number'
    || !Number.isFinite(night.updatedAt)
    || !Array.isArray(night.homeLineup)
    || !Array.isArray(night.awayLineup)
    || night.homeLineup.length !== 5
    || night.awayLineup.length !== 5
    || !night.homeLineup.every(isLineupPlayer)
    || !night.awayLineup.every(isLineupPlayer)
    || !night.scores
    || typeof night.scores !== 'object'
    || (night.skippedMatchIds !== undefined
      && (!Array.isArray(night.skippedMatchIds)
        || !night.skippedMatchIds.every((matchId) => typeof matchId === 'string')
        || new Set(night.skippedMatchIds).size !== night.skippedMatchIds.length))
  ) {
    return false;
  }

  if (
    night.homeLineup.some((player, index) => player.slot !== index + 1)
    || night.awayLineup.some((player, index) => player.slot !== index + 1)
  ) {
    return false;
  }

  return Object.values(night.scores).every(isMatchScores);
}

export function loadLeagueNight(
  storage: Pick<Storage, 'getItem' | 'removeItem'> = window.localStorage,
  now = Date.now(),
): LeagueNight | null {
  const saved = storage.getItem(LEAGUE_NIGHT_STORAGE_KEY);
  if (saved === null) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(saved);
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    storage.removeItem(LEAGUE_NIGHT_STORAGE_KEY);
    return null;
  }

  if (!isLeagueNight(parsed) || now - parsed.updatedAt > LEAGUE_NIGHT_MAX_AGE_MS) {
    storage.removeItem(LEAGUE_NIGHT_STORAGE_KEY);
    return null;
  }

  return parsed;
}

export function saveLeagueNight(
  night: LeagueNight,
  storage: Pick<Storage, 'setItem'> = window.localStorage,
): void {
  storage.setItem(LEAGUE_NIGHT_STORAGE_KEY, JSON.stringify(night));
}
