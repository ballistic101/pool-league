import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import {
  calculateLeagueSummary,
  getFirstIncompleteMatchIndex,
  getMatchScores,
  isGameWin,
  SCHEDULE,
  updateMatchScore,
} from '../../domain/leagueRules';
import leagueData from '../../data/league-data.json';
import type { GameScore, LeagueNight, ScheduledMatch, TeamSide } from '../../models/leagueNight';
import { useLeagueNight } from '../../state/leagueNightContext';

const SCORE_OPTIONS: { value: string; label: string; score: GameScore }[] = [
  { value: 'B', label: 'B — Break and Run', score: 'B' },
  { value: 'R', label: 'R — Runout', score: 'R' },
  ...[10, 7, 6, 5, 4, 3, 2, 1, 0].map((score) => ({
    value: String(score),
    label: String(score),
    score: score as GameScore,
  })),
];

function playerForMatch(
  night: LeagueNight,
  match: ScheduledMatch,
  side: TeamSide,
) {
  const lineup = side === 'home' ? night.homeLineup : night.awayLineup;
  const slot = side === 'home' ? match.homeSlot : match.awaySlot;
  return lineup[slot - 1];
}

function scoreFromValue(value: string): GameScore | undefined {
  return SCORE_OPTIONS.find((option) => option.value === value)?.score;
}

function isMatchComplete(night: LeagueNight, match: ScheduledMatch): boolean {
  const scores = getMatchScores(night, match);
  return scores?.home !== undefined
    && scores.away !== undefined
    && isGameWin(scores.home) !== isGameWin(scores.away);
}

function findNextAvailableMatchIndex(
  night: LeagueNight,
  visibleIndexes: number[],
  skippedMatchIds: string[],
): number | undefined {
  const isAvailable = (index: number) => {
    const match = SCHEDULE[index];
    return !visibleIndexes.includes(index)
      && !skippedMatchIds.includes(match.id)
      && !isMatchComplete(night, match);
  };

  for (let index = 0; index < SCHEDULE.length; index += 1) {
    if (isAvailable(index)) return index;
  }
  return undefined;
}

function findNextSkippedMatchIndex(
  night: LeagueNight,
  visibleIndexes: number[],
): number | undefined {
  for (const matchId of night.skippedMatchIds ?? []) {
    const index = SCHEDULE.findIndex((match) => match.id === matchId);
    if (
      index >= 0
      && !visibleIndexes.includes(index)
      && !isMatchComplete(night, SCHEDULE[index])
    ) {
      return index;
    }
  }
  return undefined;
}

function isVisibleMatchIndexes(value: unknown): value is number[] {
  return Array.isArray(value)
    && value.length > 0
    && value.length <= 2
    && value.every((index) =>
      Number.isInteger(index) && index >= 0 && index < SCHEDULE.length,
    )
    && new Set(value).size === value.length;
}

function MatchCard({
  match,
  night,
  scoreError,
  canSkip,
  canAdvance,
  onScoreChange,
  onSkipMatch,
  onNextMatch,
}: {
  match: ScheduledMatch;
  night: LeagueNight;
  scoreError?: string;
  canSkip: boolean;
  canAdvance: boolean;
  onScoreChange: (match: ScheduledMatch, side: TeamSide, score: GameScore | undefined) => void;
  onSkipMatch: (match: ScheduledMatch) => void;
  onNextMatch: (match: ScheduledMatch) => void;
}) {
  const homePlayer = playerForMatch(night, match, 'home');
  const awayPlayer = playerForMatch(night, match, 'away');
  const scores = getMatchScores(night, match);
  const hasMissingPlayer = Boolean(homePlayer?.missingPlayer || awayPlayer?.missingPlayer);
  const bothMissing = Boolean(homePlayer?.missingPlayer && awayPlayer?.missingPlayer);
  const breaker = match.breaker === 'home' ? homePlayer : awayPlayer;
  const matchComplete = isMatchComplete(night, match);
  const scoreOptionsFor = (side: TeamSide) => SCORE_OPTIONS.filter(({ score }) =>
    score === 'B'
      ? side === match.breaker
      : score === 'R'
        ? side !== match.breaker
        : true,
  );

  return (
    <article className="match-card panel">
      <div className="match-heading">
        <p className="eyebrow">Round {match.round} · Match {match.homeSlot}</p>
        <p className="breaker-label">
          {match.breaker === 'home' ? 'Home' : 'Away'} breaks: {breaker?.name || 'Player not selected'}
        </p>
      </div>
      <div className="match-contest">
        <div className="match-player">
          <div>
            <span className="slot-label">Home · H{match.homeSlot}</span>
            <h3>{homePlayer?.name || 'Player not selected'}</h3>
            <p>Run average: {homePlayer?.runningAverage.toFixed(1) ?? '—'}</p>
          </div>
          <label>
            <span className="visually-hidden">H{match.homeSlot} score</span>
            <select
              aria-label={`H${match.homeSlot} score`}
              disabled={hasMissingPlayer}
              value={scores.home === undefined ? '' : String(scores.home)}
              onChange={(event) => onScoreChange(
                match,
                'home',
                scoreFromValue(event.target.value),
              )}
            >
              <option value="">Score</option>
              {scoreOptionsFor('home').map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>
        </div>
        <span className="versus" aria-hidden="true">VS</span>
        <div className="match-player">
          <div>
            <span className="slot-label">Away · V{match.awaySlot}</span>
            <h3>{awayPlayer?.name || 'Player not selected'}</h3>
            <p>Run average: {awayPlayer?.runningAverage.toFixed(1) ?? '—'}</p>
          </div>
          <label>
            <span className="visually-hidden">V{match.awaySlot} score</span>
            <select
              aria-label={`V${match.awaySlot} score`}
              disabled={hasMissingPlayer}
              value={scores.away === undefined ? '' : String(scores.away)}
              onChange={(event) => onScoreChange(
                match,
                'away',
                scoreFromValue(event.target.value),
              )}
            >
              <option value="">Score</option>
              {scoreOptionsFor('away').map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>
        </div>
      </div>
      {hasMissingPlayer && (
        <p className="helper-text">
          {bothMissing
            ? 'Both players are missing; this game is scored 0–0 and remains incomplete.'
            : 'Missing Player automatically loses this game 10–0.'}
        </p>
      )}
      {scoreError && <p className="error-message" role="alert">{scoreError}</p>}
      <div className="match-card-actions">
        <button
          aria-label={`Skip match Round ${match.round}, Match ${match.homeSlot}`}
          className="button button-secondary"
          disabled={!canSkip}
          onClick={() => onSkipMatch(match)}
        >
          Skip match
        </button>
        <button
          aria-label={`Next match after Round ${match.round}, Match ${match.homeSlot}`}
          className="button button-secondary"
          disabled={!matchComplete || !canAdvance}
          onClick={() => onNextMatch(match)}
        >
          Next match
        </button>
      </div>
    </article>
  );
}

function LeagueNightPage() {
  const { night, setNight } = useLeagueNight();
  const location = useLocation();
  const navigationState = location.state;
  const requestedWindowStart = typeof navigationState === 'object'
    && navigationState !== null
    && 'windowStart' in navigationState
    && typeof navigationState.windowStart === 'number'
    && Number.isInteger(navigationState.windowStart)
    ? navigationState.windowStart
    : undefined;
  const requestedVisibleMatchIndexes = typeof navigationState === 'object'
    && navigationState !== null
    && 'visibleMatchIndexes' in navigationState
    && isVisibleMatchIndexes(navigationState.visibleMatchIndexes)
    ? navigationState.visibleMatchIndexes
    : undefined;
  const [windowStart, setWindowStart] = useState(() =>
    night
      ? requestedWindowStart === undefined
        ? getFirstIncompleteMatchIndex(night)
        : Math.max(0, Math.min(requestedWindowStart, SCHEDULE.length - 1))
      : 0,
  );
  const [visibleMatchIndexes, setVisibleMatchIndexes] = useState(() => {
    if (!night) return [];
    if (requestedVisibleMatchIndexes) return [...requestedVisibleMatchIndexes].sort((a, b) => a - b);
    if (requestedWindowStart !== undefined) {
      const start = Math.max(0, Math.min(requestedWindowStart, SCHEDULE.length - 1));
      return [start, start + 1].filter((index) => index < SCHEDULE.length);
    }

    const first = getFirstIncompleteMatchIndex(night);
    const indexes = [first];
    const next = findNextAvailableMatchIndex(
      night,
      indexes,
      night.skippedMatchIds ?? [],
    );
    if (next !== undefined) indexes.push(next);
    return indexes;
  });
  const [scoreErrors, setScoreErrors] = useState<Record<string, string>>({});
  if (!night) return <Navigate to="/" replace />;

  const activeNight = night;
  const homeTeam = leagueData.teams.find((team) => team.id === activeNight.homeTeamId);
  const awayTeam = leagueData.teams.find((team) => team.id === activeNight.awayTeamId);
  if (!homeTeam || !awayTeam) return <Navigate to="/" replace />;
  const lineupsComplete = [...activeNight.homeLineup, ...activeNight.awayLineup]
    .every((player) => player.name.trim().length > 0);
  if (!lineupsComplete) return <Navigate to="/players" replace />;
  const summary = calculateLeagueSummary(activeNight);
  const visibleMatches = visibleMatchIndexes.map((index) => SCHEDULE[index]);
  const skippedMatchIds = activeNight.skippedMatchIds ?? [];
  const nextAvailableMatchIndex = findNextAvailableMatchIndex(
    activeNight,
    visibleMatchIndexes,
    skippedMatchIds,
  );
  const nextSkippedMatchIndex = findNextSkippedMatchIndex(activeNight, visibleMatchIndexes);
  const visibleRoundSummaries = [...new Set(visibleMatches.map((match) => match.round))]
    .map((round) => summary.rounds[round - 1]);
  const completedMatches = SCHEDULE.filter((match) => isMatchComplete(activeNight, match)).length;

  function showMatchIndexes(indexes: number[]) {
    const orderedIndexes = [...indexes].sort((a, b) => a - b);
    setVisibleMatchIndexes(orderedIndexes);
    if (orderedIndexes.length > 0) setWindowStart(orderedIndexes[0]);
  }

  function handleScoreChange(
    match: ScheduledMatch,
    side: TeamSide,
    score: GameScore | undefined,
  ) {
    const result = updateMatchScore(activeNight, match.id, side, score);
    if (!result.ok) {
      setScoreErrors((current) => ({ ...current, [match.id]: result.message }));
      return;
    }

    setNight(result.night);
    setScoreErrors((current) => {
      const next = { ...current };
      delete next[match.id];
      return next;
    });
  }

  function handleSkipMatch(match: ScheduledMatch) {
    const matchIndex = SCHEDULE.indexOf(match);
    if (
      matchIndex < 0
      || isMatchComplete(activeNight, match)
      || skippedMatchIds.includes(match.id)
    ) {
      return;
    }

    const updatedSkippedMatchIds = [...skippedMatchIds, match.id];
    const nextIndex = findNextAvailableMatchIndex(
      activeNight,
      visibleMatchIndexes,
      updatedSkippedMatchIds,
    );
    if (nextIndex === undefined) return;

    setNight({
      ...activeNight,
      skippedMatchIds: updatedSkippedMatchIds,
      updatedAt: Date.now(),
    });
    showMatchIndexes(visibleMatchIndexes.map((index) =>
      index === matchIndex ? nextIndex : index,
    ));
  }

  function handleNextMatch(match: ScheduledMatch) {
    const matchIndex = SCHEDULE.indexOf(match);
    if (matchIndex < 0 || !isMatchComplete(activeNight, match)) return;

    if (nextSkippedMatchIndex !== undefined) {
      const nextSkippedMatch = SCHEDULE[nextSkippedMatchIndex];
      setNight({
        ...activeNight,
        skippedMatchIds: skippedMatchIds.filter((matchId) => matchId !== nextSkippedMatch.id),
        updatedAt: Date.now(),
      });
      showMatchIndexes(visibleMatchIndexes.map((index) =>
        index === matchIndex ? nextSkippedMatchIndex : index,
      ));
      return;
    }

    if (nextAvailableMatchIndex === undefined) return;
    showMatchIndexes(visibleMatchIndexes.map((index) =>
      index === matchIndex ? nextAvailableMatchIndex : index,
    ));
  }

  return (
    <main className="page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{activeNight.season}</p>
          <h2>League night</h2>
          <p>{completedMatches} of {SCHEDULE.length} matches recorded</p>
        </div>
        <Link className="text-link" to="/">Home</Link>
      </div>

      <div className="match-list">
        {visibleMatches.map((match) => (
          <MatchCard
            key={match.id}
            match={match}
            night={activeNight}
            scoreError={scoreErrors[match.id]}
            canSkip={
              !isMatchComplete(activeNight, match)
              && !skippedMatchIds.includes(match.id)
              && nextAvailableMatchIndex !== undefined
            }
            canAdvance={
              isMatchComplete(activeNight, match)
              && (nextSkippedMatchIndex !== undefined || nextAvailableMatchIndex !== undefined)
            }
            onScoreChange={handleScoreChange}
            onSkipMatch={handleSkipMatch}
            onNextMatch={handleNextMatch}
          />
        ))}
      </div>

      <details className="score-key panel">
        <summary>Score key</summary>
        <ul>
          <li><strong>B</strong> — Break and run; only the breaker can receive it. Counts as 10 points.</li>
          <li><strong>R</strong> — Runout; only the non-breaker can receive it. Counts as 10 points.</li>
          <li><strong>10</strong> — A win that is not a break and run or runout.</li>
          <li><strong>0–7</strong> — The number of balls pocketed.</li>
          <li>A completed game must have exactly one winner.</li>
        </ul>
      </details>

      <div className="round-summaries">
        {visibleRoundSummaries.map((roundSummary) => (
          <section
            className="round-summary panel"
            aria-label={`Round ${roundSummary.round} running totals`}
            key={roundSummary.round}
          >
            <div>
              <p className="eyebrow">Round {roundSummary.round} totals</p>
              <div className="running-totals">
                <strong className="round-total-heading">Total + Handicap:</strong>
                <div className="running-total-team running-total-home">
                  <span>Home · {homeTeam.name}</span>
                  <strong>
                    {roundSummary.homeTotalPlusHandicap}
                    <span
                      aria-label={`Running total: ${roundSummary.homeRunningTotal}`}
                      className="running-total-detail"
                      title={`Running total: ${roundSummary.homeRunningTotal}`}
                    >
                      {' '}({roundSummary.homeRunningTotal})
                    </span>
                  </strong>
                </div>
                <div className="running-total-team running-total-away">
                  <span>Away · {awayTeam.name}</span>
                  <strong>
                    {roundSummary.awayTotalPlusHandicap}
                    <span
                      aria-label={`Running total: ${roundSummary.awayRunningTotal}`}
                      className="running-total-detail"
                      title={`Running total: ${roundSummary.awayRunningTotal}`}
                    >
                      {' '}({roundSummary.awayRunningTotal})
                    </span>
                  </strong>
                </div>
              </div>
            </div>
            <p>
              {roundSummary.complete
                ? roundSummary.winner
                  ? `${roundSummary.winner === 'home' ? 'Home' : 'Away'} won this round`
                  : 'Round is tied'
                : 'Round in progress'}
            </p>
          </section>
        ))}
      </div>

      <div className="page-actions">
        <Link
          className="button button-secondary"
          to="/scoresheet"
          state={{ from: '/league_night', windowStart, visibleMatchIndexes }}
        >
          View scoresheet
        </Link>
      </div>
      <p className="helper-text action-help">Scores are saved on this device as you enter them.</p>
    </main>
  );
}

export default LeagueNightPage;
