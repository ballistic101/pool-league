import { describe, expect, it } from 'vitest';
import {
  calculateLeagueSummary,
  createLeagueNight,
  createEmptyLineup,
  getFirstIncompleteMatchIndex,
  getMatchScores,
  handicapForTotals,
  isGameWin,
  scoreToPoints,
  SCHEDULE,
  updateMatchScore,
  updateLineup,
} from './leagueRules';
import type { GameScore, LeagueNight, TeamSide } from '../models/leagueNight';

function completeRound(
  night: LeagueNight,
  homeScore: GameScore,
  awayScore: GameScore,
): LeagueNight {
  const scores = { ...night.scores };
  for (const match of SCHEDULE.filter((candidate) => candidate.round === 1)) {
    scores[match.id] = { home: homeScore, away: awayScore };
  }
  return { ...night, scores };
}

describe('league schedule and scoring rules', () => {
  it('creates all unique round-robin pairings with the fixed break assignments', () => {
    expect(SCHEDULE).toHaveLength(25);
    expect(new Set(SCHEDULE.map((match) => `${match.homeSlot}-${match.awaySlot}`)).size)
      .toBe(25);
    expect(SCHEDULE.slice(0, 5).map(({ homeSlot, awaySlot }) => [homeSlot, awaySlot]))
      .toEqual([[1, 1], [2, 2], [3, 3], [4, 4], [5, 5]]);
    expect(SCHEDULE.slice(5, 10).map(({ homeSlot, awaySlot }) => [homeSlot, awaySlot]))
      .toEqual([[1, 2], [2, 3], [3, 4], [4, 5], [5, 1]]);
    expect(SCHEDULE.filter((match) => match.round === 1).map((match) => match.breaker))
      .toEqual(['away', 'away', 'away', 'away', 'away']);
    expect(SCHEDULE.filter((match) => match.round === 2).map((match) => match.breaker))
      .toEqual(['home', 'home', 'home', 'home', 'home']);
    expect(SCHEDULE.filter((match) => match.round === 3).map((match) => match.breaker))
      .toEqual(['away', 'away', 'away', 'away', 'away']);
    expect(SCHEDULE.filter((match) => match.round === 4).map((match) => match.breaker))
      .toEqual(['home', 'home', 'home', 'home', 'home']);
    expect(SCHEDULE.filter((match) => match.round === 5).map((match) => match.breaker))
      .toEqual(['away', 'home', 'away', 'home', 'away']);
  });

  it('counts B and R as ten points and as game wins', () => {
    expect(scoreToPoints('B')).toBe(10);
    expect(scoreToPoints('R')).toBe(10);
    expect(scoreToPoints(7)).toBe(7);
    expect(isGameWin('B')).toBe(true);
    expect(isGameWin('R')).toBe(true);
    expect(isGameWin(10)).toBe(true);
    expect(isGameWin(7)).toBe(false);
  });

  it('rounds average differences half up and awards the handicap to the lower-average team', () => {
    expect(handicapForTotals(42.5, 40)).toEqual({ home: 0, away: 3 });
    expect(handicapForTotals(40, 42.5)).toEqual({ home: 3, away: 0 });
    expect(handicapForTotals(31.4, 37.4)).toEqual({ home: 6, away: 0 });
    expect(handicapForTotals(40, 40)).toEqual({ home: 0, away: 0 });
  });

  it('updates substitute averages from the highest selected player on either team', () => {
    const night = createLeagueNight(1, 2, '2026 Winter Thursday');
    const homeLineup = createEmptyLineup();
    homeLineup[0] = {
      ...homeLineup[0],
      playerId: 1,
      name: 'Home player',
      runningAverage: 7,
    };
    homeLineup[1] = {
      ...homeLineup[1],
      name: 'Home substitute',
      runningAverage: 0,
      substitute: true,
    };
    const homeUpdated = updateLineup(night, 'home', homeLineup, 1000);
    expect(homeUpdated.homeLineup[1].runningAverage).toBe(7);

    const awayLineup = [...homeUpdated.awayLineup];
    awayLineup[0] = {
      ...awayLineup[0],
      playerId: 2,
      name: 'Away player',
      runningAverage: 8.5,
    };
    awayLineup[1] = {
      ...awayLineup[1],
      name: 'Away substitute',
      runningAverage: 0,
      substitute: true,
    };
    const awayUpdated = updateLineup(homeUpdated, 'away', awayLineup, 2000);
    expect(awayUpdated.homeLineup[1].runningAverage).toBe(8.5);
    expect(awayUpdated.awayLineup[1].runningAverage).toBe(8.5);

    awayLineup[0] = { ...awayLineup[0], runningAverage: 6 };
    const recalculated = updateLineup(awayUpdated, 'away', awayLineup, 3000);
    expect(recalculated.homeLineup[1].runningAverage).toBe(7);
    expect(recalculated.awayLineup[1].runningAverage).toBe(7);
  });

  it('automatically awards each game against a missing player and clears superseded scores', () => {
    const night = createLeagueNight(1, 2, '2026 Winter Thursday');
    const match = SCHEDULE[0];
    const scores: LeagueNight['scores'] = {
      [match.id]: { home: 7, away: 10 },
    };
    const scoredNight = {
      ...night,
      scores,
    };
    const homeLineup = createEmptyLineup();
    homeLineup[0] = {
      ...homeLineup[0],
      name: 'Missing Player',
      missingPlayer: true,
    };
    const updatedNight = updateLineup(scoredNight, 'home', homeLineup, 1000);
    const summary = calculateLeagueSummary(updatedNight);

    expect(updatedNight.scores[match.id]).toBeUndefined();
    expect(getMatchScores(updatedNight, match)).toEqual({ home: 0, away: 10 });
    expect(summary.homePlayerScores[0][0]).toBe(0);
    expect(summary.awayPlayerScores[0][0]).toBe(10);
    expect(summary.rounds[0].homeTotal).toBe(0);
    expect(summary.rounds[0].awayTotal).toBe(10);
    expect(summary.rounds[0].complete).toBe(false);
    expect(getFirstIncompleteMatchIndex(updatedNight)).toBe(1);
    expect(updateMatchScore(updatedNight, match.id, 'home', 7).ok).toBe(false);
  });

  it('scores opposing missing players 0–0 without completing the game', () => {
    const night = createLeagueNight(1, 2, '2026 Winter Thursday');
    const homeLineup = createEmptyLineup();
    const awayLineup = createEmptyLineup();
    homeLineup[0] = { ...homeLineup[0], missingPlayer: true };
    awayLineup[0] = { ...awayLineup[0], missingPlayer: true };
    const homeUpdated = updateLineup(night, 'home', homeLineup, 1000);
    const updatedNight = updateLineup(homeUpdated, 'away', awayLineup, 2000);
    const summary = calculateLeagueSummary(updatedNight);

    expect(getMatchScores(updatedNight, SCHEDULE[0])).toEqual({ home: 0, away: 0 });
    expect(summary.rounds[0].complete).toBe(false);
    expect(getFirstIncompleteMatchIndex(updatedNight)).toBe(0);
  });

  it('does not declare a round winner until all five matches are complete', () => {
    const night = createLeagueNight(1, 2, '2026 Winter Thursday');
    const summary = calculateLeagueSummary({
      ...night,
      scores: { [SCHEDULE[0].id]: { home: 10, away: 0 } },
    });

    expect(summary.rounds[0].homeTotal).toBe(10);
    expect(summary.rounds[0].awayTotal).toBe(0);
    expect(summary.rounds[0].complete).toBe(false);
    expect(summary.rounds[0].winner).toBeNull();
  });

  it('starts on the first incomplete match that has not been skipped', () => {
    const night = createLeagueNight(1, 2, '2026 Winter Thursday');
    expect(getFirstIncompleteMatchIndex({
      ...night,
      skippedMatchIds: [SCHEDULE[0].id, SCHEDULE[1].id],
    })).toBe(2);
  });

  it('uses game wins to break a valid total tie and rejects double-loss matches', () => {
    const night = createLeagueNight(1, 2, '2026 Winter Thursday');
    const homeLoserScores = [6, 5, 5] as const;
    const scores: LeagueNight['scores'] = {};
    for (const [index, match] of SCHEDULE.filter((item) => item.round === 1).entries()) {
      scores[match.id] = index < 3
        ? { home: 10, away: homeLoserScores[index] }
        : { home: 3, away: 10 };
    }
    const tiedTotals = calculateLeagueSummary({ ...night, scores });
    const doubleLosses = calculateLeagueSummary(completeRound(night, 5, 5));

    expect(tiedTotals.rounds[0].homeTotal).toBe(tiedTotals.rounds[0].awayTotal);
    expect(tiedTotals.rounds[0].homeWins).toBe(3);
    expect(tiedTotals.rounds[0].awayWins).toBe(2);
    expect(tiedTotals.rounds[0].winner).toBe('home');
    expect(doubleLosses.rounds[0].complete).toBe(false);
    expect(doubleLosses.rounds[0].winner).toBeNull();
  });

  it('rejects a second winner score without changing the existing score', () => {
    const night = createLeagueNight(1, 2, '2026 Winter Thursday');
    const match = SCHEDULE[0];
    const nonBreaker: TeamSide = match.breaker === 'home' ? 'away' : 'home';
    const firstWinner = updateMatchScore(night, match.id, match.breaker, 'B', 1000);
    expect(firstWinner.ok).toBe(true);
    if (!firstWinner.ok) throw new Error('Expected the first winning score to be accepted.');

    const conflict = updateMatchScore(firstWinner.night, match.id, nonBreaker, 10, 2000);
    expect(conflict).toEqual({
      ok: false,
      message: `The ${match.breaker} player already has a winning score for this match. Change or clear that score first.`,
    });
    expect(firstWinner.night.scores[match.id]).toEqual({ [match.breaker]: 'B' });
  });

  it('only allows B for the breaker and R for the non-breaker', () => {
    const night = createLeagueNight(1, 2, '2026 Winter Thursday');
    const awayBreak = SCHEDULE[0];
    const homeBreak = SCHEDULE[5];

    expect(updateMatchScore(night, awayBreak.id, 'home', 'B').ok).toBe(false);
    expect(updateMatchScore(night, awayBreak.id, 'away', 'R').ok).toBe(false);
    expect(updateMatchScore(night, homeBreak.id, 'home', 'B').ok).toBe(true);
    expect(updateMatchScore(night, homeBreak.id, 'away', 'R').ok).toBe(true);
  });

  it('requires exactly one winning score when both players have scores', () => {
    const night = createLeagueNight(1, 2, '2026 Winter Thursday');
    const match = SCHEDULE[0];
    const nonBreaker: TeamSide = match.breaker === 'home' ? 'away' : 'home';
    const firstLoss = updateMatchScore(night, match.id, nonBreaker, 7);
    expect(firstLoss.ok).toBe(true);
    if (!firstLoss.ok) throw new Error('Expected the first score to be accepted.');

    const secondLoss = updateMatchScore(firstLoss.night, match.id, match.breaker, 3);
    expect(secondLoss).toEqual({
      ok: false,
      message: 'A completed match must have exactly one winning score (B, R, or 10). Change one score to a winner.',
    });
    expect(firstLoss.night.scores[match.id]).toEqual({ [nonBreaker]: 7 });

    expect(updateMatchScore(firstLoss.night, match.id, match.breaker, 10).ok).toBe(true);
  });
});
