import type {
  GameScore,
  LeagueNight,
  LeagueSummary,
  LineupPlayer,
  MatchScores,
  RoundSummary,
  ScheduledMatch,
  TeamSide,
} from '../models/leagueNight';

const ROUND_COUNT = 5;
const PLAYERS_PER_TEAM = 5;

export type MatchScoreUpdate =
  | { ok: true; night: LeagueNight }
  | { ok: false; message: string };

export const SCHEDULE: ScheduledMatch[] = Array.from(
  { length: ROUND_COUNT * PLAYERS_PER_TEAM },
  (_, index) => {
    const round = Math.floor(index / PLAYERS_PER_TEAM) + 1;
    const homeSlot = (index % PLAYERS_PER_TEAM) + 1;
    const awaySlot = ((homeSlot - 1 + round - 1) % PLAYERS_PER_TEAM) + 1;
    const breaker: TeamSide = round === 2 || round === 4
      ? 'home'
      : round === 5 && (homeSlot === 2 || homeSlot === 4)
        ? 'home'
        : 'away';

    return {
      id: `${round}-${homeSlot}-${awaySlot}`,
      round,
      homeSlot,
      awaySlot,
      breaker,
    };
  },
);

export function scoreToPoints(score: GameScore | undefined): number {
  if (score === undefined) return 0;
  if (score === 'B' || score === 'R') return 10;
  return score;
}

export function isGameWin(score: GameScore | undefined): boolean {
  return score === 'B' || score === 'R' || score === 10;
}

function isValidMatchResult(
  homeScore: GameScore | undefined,
  awayScore: GameScore | undefined,
): boolean {
  return homeScore !== undefined
    && awayScore !== undefined
    && isGameWin(homeScore) !== isGameWin(awayScore);
}

export function sumRunAverages(lineup: LineupPlayer[]): number {
  return lineup.reduce((total, player) => total + player.runningAverage, 0);
}

export function getMatchScores(
  night: LeagueNight,
  match: ScheduledMatch,
): MatchScores {
  const homePlayer = night.homeLineup[match.homeSlot - 1];
  const awayPlayer = night.awayLineup[match.awaySlot - 1];
  if (homePlayer?.missingPlayer && awayPlayer?.missingPlayer) {
    return { home: 0, away: 0 };
  }
  if (homePlayer?.missingPlayer) return { home: 0, away: 10 };
  if (awayPlayer?.missingPlayer) return { home: 10, away: 0 };
  return night.scores[match.id] ?? {};
}

export function isMatchComplete(night: LeagueNight, match: ScheduledMatch): boolean {
  const scores = getMatchScores(night, match);
  return scores.home !== undefined
    && scores.away !== undefined
    && isGameWin(scores.home) !== isGameWin(scores.away);
}

export function getSubstituteAverage(...lineups: LineupPlayer[][]): number {
  const activePlayerAverages = lineups
    .flat()
    .filter((player) => player.playerId !== null && !player.substitute)
    .map((player) => player.runningAverage);
  return Math.max(0, ...activePlayerAverages);
}

export function handicapForTotals(
  homeTotal: number,
  awayTotal: number,
): { home: number; away: number } {
  const difference = Math.floor(Math.abs(homeTotal - awayTotal) + 0.5);
  if (homeTotal < awayTotal) return { home: difference, away: 0 };
  if (awayTotal < homeTotal) return { home: 0, away: difference };
  return { home: 0, away: 0 };
}

export function createEmptyLineup(): LineupPlayer[] {
  return Array.from({ length: PLAYERS_PER_TEAM }, (_, index) => ({
    slot: index + 1,
    playerId: null,
    name: '',
    runningAverage: 0,
    substitute: false,
    missingPlayer: false,
  }));
}

export function isLineupComplete(lineup: LineupPlayer[]): boolean {
  return lineup.every((player) =>
    player.name.trim().length > 0
    && (player.substitute || player.missingPlayer || player.playerId !== null),
  );
}

export function createLeagueNight(
  homeTeamId: number,
  awayTeamId: number,
  season: string,
  now = Date.now(),
): LeagueNight {
  return {
    season,
    homeTeamId,
    awayTeamId,
    homeLineup: createEmptyLineup(),
    awayLineup: createEmptyLineup(),
    scores: {},
    skippedMatchIds: [],
    updatedAt: now,
  };
}

export function calculateLeagueSummary(night: LeagueNight): LeagueSummary {
  const homeRunAverageTotal = sumRunAverages(night.homeLineup);
  const awayRunAverageTotal = sumRunAverages(night.awayLineup);
  const handicap = handicapForTotals(homeRunAverageTotal, awayRunAverageTotal);
  const homePlayerScores: (GameScore | undefined)[][] = Array.from(
    { length: PLAYERS_PER_TEAM },
    () => Array<GameScore | undefined>(ROUND_COUNT).fill(undefined),
  );
  const awayPlayerScores: (GameScore | undefined)[][] = Array.from(
    { length: PLAYERS_PER_TEAM },
    () => Array<GameScore | undefined>(ROUND_COUNT).fill(undefined),
  );
  const rounds: RoundSummary[] = Array.from({ length: ROUND_COUNT }, (_, index) => ({
    round: index + 1,
    homeTotal: 0,
    awayTotal: 0,
    homeTotalPlusHandicap: 0,
    awayTotalPlusHandicap: 0,
    homeWins: 0,
    awayWins: 0,
    hasRecordedScores: false,
    complete: false,
    winner: null,
    homeRunningTotal: 0,
    awayRunningTotal: 0,
  }));

  for (const match of SCHEDULE) {
    const matchScores = getMatchScores(night, match);
    const homeScore = matchScores.home;
    const awayScore = matchScores.away;
    const round = rounds[match.round - 1];

    if (homeScore !== undefined || awayScore !== undefined) {
      round.hasRecordedScores = true;
    }
    homePlayerScores[match.homeSlot - 1][match.round - 1] = homeScore;
    awayPlayerScores[match.awaySlot - 1][match.round - 1] = awayScore;
    round.homeTotal += scoreToPoints(homeScore);
    round.awayTotal += scoreToPoints(awayScore);
    if (isGameWin(homeScore)) round.homeWins += 1;
    if (isGameWin(awayScore)) round.awayWins += 1;
  }

  for (const round of rounds) {
    const matches = SCHEDULE.filter((match) => match.round === round.round);
    round.complete = matches.every((match) =>
      isValidMatchResult(night.scores[match.id]?.home, night.scores[match.id]?.away),
    );
    round.homeTotalPlusHandicap = round.homeTotal + handicap.home;
    round.awayTotalPlusHandicap = round.awayTotal + handicap.away;

    if (!round.complete) continue;

    if (round.homeTotalPlusHandicap > round.awayTotalPlusHandicap) {
      round.winner = 'home';
    } else if (round.awayTotalPlusHandicap > round.homeTotalPlusHandicap) {
      round.winner = 'away';
    } else if (round.homeWins > round.awayWins) {
      round.winner = 'home';
    } else if (round.awayWins > round.homeWins) {
      round.winner = 'away';
    }
  }

  let homeRunningTotal = 0;
  let awayRunningTotal = 0;
  for (const round of rounds) {
    homeRunningTotal += round.homeTotalPlusHandicap;
    awayRunningTotal += round.awayTotalPlusHandicap;
    round.homeRunningTotal = homeRunningTotal;
    round.awayRunningTotal = awayRunningTotal;
  }

  const homePlayerTotals = homePlayerScores.map((scores) =>
    scores.reduce<number>((total, score) => total + scoreToPoints(score), 0),
  );
  const awayPlayerTotals = awayPlayerScores.map((scores) =>
    scores.reduce<number>((total, score) => total + scoreToPoints(score), 0),
  );
  const complete = rounds.every((round) => round.complete);
  const homeRoundWins = rounds.filter((round) => round.winner === 'home').length;
  const awayRoundWins = rounds.filter((round) => round.winner === 'away').length;
  let overallWinner: TeamSide | null = null;
  if (complete && homeRoundWins !== awayRoundWins) {
    overallWinner = homeRoundWins > awayRoundWins ? 'home' : 'away';
  }

  return {
    homeRunAverageTotal,
    awayRunAverageTotal,
    homeHandicapPerRound: handicap.home,
    awayHandicapPerRound: handicap.away,
    homePlayerScores,
    awayPlayerScores,
    homePlayerTotals,
    awayPlayerTotals,
    rounds,
    overallWinner,
    complete,
  };
}

export function getFirstIncompleteMatchIndex(night: LeagueNight): number {
  const skippedMatchIds = night.skippedMatchIds ?? [];
  const index = SCHEDULE.findIndex((match) =>
    !skippedMatchIds.includes(match.id)
    && !isValidMatchResult(getMatchScores(night, match).home, getMatchScores(night, match).away),
  );
  if (index >= 0) return index;
  const firstIncomplete = SCHEDULE.findIndex((match) =>
    !isValidMatchResult(getMatchScores(night, match).home, getMatchScores(night, match).away),
  );
  return firstIncomplete < 0 ? 0 : firstIncomplete;
}

export function updateMatchScore(
  night: LeagueNight,
  matchId: string,
  side: TeamSide,
  score: GameScore | undefined,
  now = Date.now(),
): MatchScoreUpdate {
  const scheduledMatch = SCHEDULE.find((match) => match.id === matchId);
  if (
    scheduledMatch
    && (night.homeLineup[scheduledMatch.homeSlot - 1]?.missingPlayer
      || night.awayLineup[scheduledMatch.awaySlot - 1]?.missingPlayer)
  ) {
    return {
      ok: false,
      message: 'This match has automatic Missing Player scoring and cannot be changed.',
    };
  }
  if (score === 'B' && scheduledMatch && scheduledMatch.breaker !== side) {
    return {
      ok: false,
      message: 'Only the breaking player can score B (Break and Run).',
    };
  }
  if (score === 'R' && scheduledMatch && scheduledMatch.breaker === side) {
    return {
      ok: false,
      message: 'Only the non-breaking player can score R (Runout).',
    };
  }

  const currentScores = night.scores[matchId] ?? {};
  const opposingSide: TeamSide = side === 'home' ? 'away' : 'home';
  const opposingScore = currentScores[opposingSide];
  if (score !== undefined && opposingScore !== undefined) {
    if (isGameWin(score) && isGameWin(opposingScore)) {
      return {
        ok: false,
        message: `The ${opposingSide} player already has a winning score for this match. Change or clear that score first.`,
      };
    }
    if (!isGameWin(score) && !isGameWin(opposingScore)) {
      return {
        ok: false,
        message: 'A completed match must have exactly one winning score (B, R, or 10). Change one score to a winner.',
      };
    }
  }

  const matchScores = { ...currentScores };
  if (score === undefined) {
    delete matchScores[side];
  } else {
    matchScores[side] = score;
  }

  const scores = { ...night.scores };
  if (Object.keys(matchScores).length === 0) {
    delete scores[matchId];
  } else {
    scores[matchId] = matchScores;
  }

  const updatedNight = { ...night, scores, updatedAt: now };
  if (isValidMatchResult(matchScores.home, matchScores.away)) {
    updatedNight.skippedMatchIds = (night.skippedMatchIds ?? [])
      .filter((skippedMatchId) => skippedMatchId !== matchId);
  }

  return { ok: true, night: updatedNight };
}

export function updateLineup(
  night: LeagueNight,
  side: TeamSide,
  lineup: LineupPlayer[],
  now = Date.now(),
): LeagueNight {
  const homeLineup = side === 'home' ? lineup : night.homeLineup;
  const awayLineup = side === 'away' ? lineup : night.awayLineup;
  const substituteAverage = getSubstituteAverage(homeLineup, awayLineup);
  const updateSubstitutes = (teamLineup: LineupPlayer[]) => teamLineup.map((player) =>
    player.substitute ? { ...player, runningAverage: substituteAverage } : player,
  );
  const updatedHomeLineup = updateSubstitutes(homeLineup);
  const updatedAwayLineup = updateSubstitutes(awayLineup);
  const scores = { ...night.scores };
  for (const match of SCHEDULE) {
    if (
      updatedHomeLineup[match.homeSlot - 1]?.missingPlayer
      || updatedAwayLineup[match.awaySlot - 1]?.missingPlayer
    ) {
      delete scores[match.id];
    }
  }

  return {
    ...night,
    homeLineup: updatedHomeLineup,
    awayLineup: updatedAwayLineup,
    scores,
    updatedAt: now,
  };
}
