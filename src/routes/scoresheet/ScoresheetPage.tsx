import { Link, Navigate, useLocation } from 'react-router-dom';
import leagueData from '../../data/league-data.json';
import {
  calculateLeagueSummary,
  getMatchScores,
  isMatchComplete,
  SCHEDULE,
} from '../../domain/leagueRules';
import type { LeagueTeam } from '../../models/leagueData';
import type { LeagueNight, TeamSide } from '../../models/leagueNight';
import { useLeagueNight } from '../../state/leagueNightContext';

type SummaryRowKind =
  | 'run-average'
  | 'team-total'
  | 'handicap'
  | 'total-handicap'
  | 'rounds-won'
  | 'running-total';

type MatchIndicator = {
  code: 'A' | 'B';
  color: 'red' | 'blue';
};

type ActiveMatchKey = {
  match: (typeof SCHEDULE)[number];
  indicator: MatchIndicator;
};

function matchPlayerLabel(
  night: LeagueNight,
  side: TeamSide,
  slot: number,
): string {
  const lineup = side === 'home' ? night.homeLineup : night.awayLineup;
  const playerName = lineup[slot - 1]?.name || 'Player not selected';
  return `${playerName} (${side === 'home' ? 'H' : 'V'}${slot})`;
}

function matchPlayersLabel(night: LeagueNight, match: (typeof SCHEDULE)[number]): string {
  return `${matchPlayerLabel(night, 'home', match.homeSlot)} vs ${matchPlayerLabel(night, 'away', match.awaySlot)}`;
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

function PlayerCells({
  night,
  side,
  player,
  summary,
  currentlyPlayingMatchIndicators,
}: {
  night: LeagueNight;
  side: TeamSide;
  player: LeagueNight['homeLineup'][number];
  summary: ReturnType<typeof calculateLeagueSummary>;
  currentlyPlayingMatchIndicators: ReadonlyMap<string, MatchIndicator>;
}) {
  const home = side === 'home';
  const playerScores = home ? summary.homePlayerScores : summary.awayPlayerScores;
  const playerTotals = home ? summary.homePlayerTotals : summary.awayPlayerTotals;
  const scores = playerScores[player.slot - 1];

  return (
    <>
      <td className={`paper-run-average${home ? '' : ' paper-half-start'}`}>
        {player.name ? player.runningAverage.toFixed(1) : ''}
      </td>
      <th className="paper-position">{home ? 'H' : 'V'}{player.slot}</th>
      <td className="paper-player-name">
        {player.name}{player.substitute ? ' (Sub)' : ''}
      </td>
      {[1, 2, 3, 4, 5].map((round) => {
        const match = SCHEDULE.find((candidate) =>
          candidate.round === round
          && (home
            ? candidate.homeSlot === player.slot
            : candidate.awaySlot === player.slot),
        );
        if (!match) return <td className="paper-score-cell" key={round} />;

        const opponentSlot = home ? match.awaySlot : match.homeSlot;
        const score = getMatchScores(night, match)[side];
        const breaks = match.breaker === side;
        const indicator = currentlyPlayingMatchIndicators.get(match.id);

        return (
          <td
            className={`paper-score-cell${breaks ? ' paper-break-cell' : ''}${indicator ? ` paper-currently-playing-${indicator.color}` : ''}`}
            key={round}
          >
            <div className="paper-score-layout">
              {indicator && (
                <span
                  aria-hidden="true"
                  className={`paper-match-badge paper-match-badge-${indicator.color}`}
                >
                  {indicator.code}
                </span>
              )}
              {indicator && (
                <span className="visually-hidden">
                  Currently playing match {indicator.code}: {matchPlayersLabel(night, match)}
                </span>
              )}
              <span
                className={`paper-score-value${score === undefined ? '' : ` paper-score-value-${side}`}`}
              >
                {score ?? ''}
              </span>
              <span className={`paper-break-label${breaks ? ' is-break' : ''}`}>
                {breaks ? 'Break' : ''}
              </span>
              <span className="paper-opponent">
                vs. {home ? 'V' : 'H'}{opponentSlot}
              </span>
            </div>
          </td>
        );
      })}
      <td className="paper-player-total">
        {player.name && scores.some((score) => score !== undefined)
          ? playerTotals[player.slot - 1]
          : ''}
      </td>
    </>
  );
}

function SummaryCells({
  side,
  summary,
  kind,
}: {
  side: TeamSide;
  summary: ReturnType<typeof calculateLeagueSummary>;
  kind: SummaryRowKind;
}) {
  const home = side === 'home';
  const totalForSide = (round: (typeof summary.rounds)[number]) =>
    home ? round.homeTotal : round.awayTotal;
  const adjustedTotalForSide = (round: (typeof summary.rounds)[number]) =>
    home ? round.homeTotalPlusHandicap : round.awayTotalPlusHandicap;
  const runningTotalForSide = (round: (typeof summary.rounds)[number]) =>
    home ? round.homeRunningTotal : round.awayRunningTotal;
  const handicap = home ? summary.homeHandicapPerRound : summary.awayHandicapPerRound;
  const roundWins = summary.rounds.filter((round) => round.winner === side).length;
  const hasAnyScores = summary.rounds.some((round) => round.hasRecordedScores);
  const lastRecordedRound = [...summary.rounds].reverse()
    .find((round) => round.hasRecordedScores);

  let label = '';
  let roundValues: (string | number)[];
  let total: string | number;

  switch (kind) {
    case 'run-average':
      label = '<< RUN AVG TOTAL';
      roundValues = ['', '', '', '', ''];
      total = '';
      break;
    case 'team-total':
      label = 'TOTAL:';
      roundValues = summary.rounds.map((round) =>
        round.hasRecordedScores ? totalForSide(round) : '',
      );
      total = hasAnyScores
        ? summary.rounds.reduce((sum, round) => sum + totalForSide(round), 0)
        : '';
      break;
    case 'handicap':
      label = 'HANDICAP:';
      roundValues = summary.rounds.map(() => handicap);
      total = handicap * 5;
      break;
    case 'total-handicap':
      label = 'TOTAL + HANDICAP:';
      roundValues = hasAnyScores
        ? summary.rounds.map(adjustedTotalForSide)
        : ['', '', '', '', ''];
      total = hasAnyScores
        ? summary.rounds.reduce((sum, round) => sum + adjustedTotalForSide(round), 0)
        : '';
      break;
    case 'rounds-won':
      label = 'CIRCLE ROUNDS WON:';
      roundValues = summary.rounds.map((round) =>
        !round.complete ? '' : round.winner === side ? 'W' : round.winner ? 'X' : 'T',
      );
      total = roundWins;
      break;
    case 'running-total':
      label = 'RUNNING TOTAL:';
      roundValues = summary.rounds.map((round) =>
        round.hasRecordedScores ? runningTotalForSide(round) : '',
      );
      total = lastRecordedRound ? runningTotalForSide(lastRecordedRound) : '';
      break;
  }

  return (
    <>
      <th
        className={`paper-summary-label${home ? '' : ' paper-half-start'}`}
        colSpan={2}
      >
        {label}
      </th>
      {roundValues.map((value, index) => <td key={index}>{value}</td>)}
      <td className="paper-summary-total">{total}</td>
    </>
  );
}

function RosterCells({
  player,
  side,
}: {
  player: LeagueTeam['players'][number] | undefined;
  side: TeamSide;
}) {
  return (
    <>
      <td className={`paper-run-average${side === 'away' ? ' paper-half-start' : ''}`}>
        {player?.runningAverage.toFixed(1) ?? ''}
      </td>
      <td className="paper-roster-name">{player?.name ?? ''}</td>
      <td>{player?.wins ?? ''}</td>
      <td>{player?.losses ?? ''}</td>
      <td>{player?.average.toFixed(1) ?? ''}</td>
    </>
  );
}

function ScoresheetPage() {
  const { night } = useLeagueNight();
  const location = useLocation();
  const navigationState = location.state;
  const cameFromLeagueNight = typeof navigationState === 'object'
    && navigationState !== null
    && 'from' in navigationState
    && navigationState.from === '/league_night';
  const requestedWindowStart = typeof navigationState === 'object'
    && navigationState !== null
    && 'windowStart' in navigationState
    && typeof navigationState.windowStart === 'number'
    && Number.isInteger(navigationState.windowStart)
    ? navigationState.windowStart
    : undefined;
  const requestedVisibleMatchIndexes: number[] | undefined = typeof navigationState === 'object'
    && navigationState !== null
    && 'visibleMatchIndexes' in navigationState
    && isVisibleMatchIndexes(navigationState.visibleMatchIndexes)
    ? navigationState.visibleMatchIndexes
    : undefined;
  if (!night) return <Navigate to="/" replace />;

  const homeTeam = leagueData.teams.find((team) => team.id === night.homeTeamId);
  const awayTeam = leagueData.teams.find((team) => team.id === night.awayTeamId);
  if (!homeTeam || !awayTeam) return <Navigate to="/" replace />;

  const summary = calculateLeagueSummary(night);
  const homeRoundWins = summary.rounds.filter((round) => round.winner === 'home').length;
  const awayRoundWins = summary.rounds.filter((round) => round.winner === 'away').length;
  const rosterRowCount = Math.max(10, homeTeam.players.length, awayTeam.players.length);
  const returnPath = cameFromLeagueNight ? '/league_night' : '/players';
  const returnLabel = cameFromLeagueNight ? 'Back to league night' : 'Back to players';
  const currentlyPlayingMatchIndicators = new Map<string, MatchIndicator>();
  const activeMatchKeys: ActiveMatchKey[] = [];
  if (cameFromLeagueNight && requestedVisibleMatchIndexes) {
    requestedVisibleMatchIndexes.forEach((index, position) => {
      const match = SCHEDULE[index];
      if (
        !isMatchComplete(night, match)
        && !(
          night.homeLineup[match.homeSlot - 1]?.missingPlayer
          && night.awayLineup[match.awaySlot - 1]?.missingPlayer
        )
      ) {
        const indicator: MatchIndicator = position === 0
          ? { code: 'A', color: 'red' }
          : { code: 'B', color: 'blue' };
        currentlyPlayingMatchIndicators.set(match.id, indicator);
        activeMatchKeys.push({ match, indicator });
      }
    });
  }
  const returnState = cameFromLeagueNight && requestedWindowStart !== undefined
    ? {
      windowStart: requestedWindowStart,
      ...(requestedVisibleMatchIndexes
        ? { visibleMatchIndexes: requestedVisibleMatchIndexes }
        : {}),
    }
    : undefined;

  return (
    <main className="page scoresheet-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{night.season}</p>
          <h2>Scoresheet</h2>
          <p>{homeTeam.name} vs. {awayTeam.name}</p>
        </div>
        <Link className="text-link" to={returnPath} state={returnState}>
          {returnLabel}
        </Link>
      </div>

      {activeMatchKeys.length > 0 && (
        <p className="scoresheet-current-match-key">
          <strong>Currently playing:</strong>
          {activeMatchKeys.map(({ match, indicator }) => (
            <span className="scoresheet-current-match-key-item" key={match.id}>
              <span className="visually-hidden">Match {indicator.code}: </span>
              <span
                aria-hidden="true"
                className={`paper-match-badge paper-match-badge-${indicator.color}`}
              >
                {indicator.code}
              </span>
              <span>{matchPlayersLabel(night, match)}</span>
            </span>
          ))}
        </p>
      )}

      <div className="paper-table-scroll">
        <table className="physical-score-table" aria-label="League night scoresheet">
          <colgroup>
            <col className="paper-col-average" />
            <col className="paper-col-position" />
            <col className="paper-col-name" />
            <col className="paper-col-round" />
            <col className="paper-col-round" />
            <col className="paper-col-round" />
            <col className="paper-col-round" />
            <col className="paper-col-round" />
            <col className="paper-col-total" />
          </colgroup>
          <colgroup>
            <col className="paper-col-average" />
            <col className="paper-col-position" />
            <col className="paper-col-name" />
            <col className="paper-col-round" />
            <col className="paper-col-round" />
            <col className="paper-col-round" />
            <col className="paper-col-round" />
            <col className="paper-col-round" />
            <col className="paper-col-total" />
          </colgroup>
          <thead>
            <tr className="paper-team-headings">
              <th colSpan={9}>HOME TEAM · {homeTeam.name}</th>
              <th className="paper-half-start" colSpan={9}>
                AWAY TEAM · {awayTeam.name}
              </th>
            </tr>
            <tr className="paper-column-headings">
              <th className="paper-run-average">Run<br />Avg</th>
              <th>Pos</th>
              <th>Full name</th>
              {[1, 2, 3, 4, 5].map((round) => <th key={`home-${round}`}>{round}</th>)}
              <th>TOT</th>
              <th className="paper-run-average paper-half-start">Run<br />Avg</th>
              <th>Pos</th>
              <th>Full name</th>
              {[1, 2, 3, 4, 5].map((round) => <th key={`away-${round}`}>{round}</th>)}
              <th>TOT</th>
            </tr>
          </thead>
          <tbody>
            {night.homeLineup.map((homePlayer, index) => {
              const awayPlayer = night.awayLineup[index];
              return (
                <tr className="paper-player-row" key={homePlayer.slot}>
                  <PlayerCells
                    night={night}
                    side="home"
                    player={homePlayer}
                    summary={summary}
                    currentlyPlayingMatchIndicators={currentlyPlayingMatchIndicators}
                  />
                  {awayPlayer && (
                    <PlayerCells
                      night={night}
                      side="away"
                      player={awayPlayer}
                      summary={summary}
                      currentlyPlayingMatchIndicators={currentlyPlayingMatchIndicators}
                    />
                  )}
                </tr>
              );
            })}
            <tr className="paper-summary-row">
              <td className="paper-run-average">{summary.homeRunAverageTotal.toFixed(1)}</td>
              <SummaryCells side="home" summary={summary} kind="run-average" />
              <td className="paper-run-average paper-half-start">
                {summary.awayRunAverageTotal.toFixed(1)}
              </td>
              <SummaryCells side="away" summary={summary} kind="run-average" />
            </tr>
            {([
              ['team-total', 'paper-team-total-row'],
              ['handicap', ''],
              ['total-handicap', ''],
              ['rounds-won', ''],
              ['running-total', ''],
            ] as const).map(([kind, className]) => (
              <tr className={`paper-summary-row ${className}`} key={kind}>
                {kind === 'team-total' && (
                  <td className="paper-use-these" rowSpan={6}>USE THESE</td>
                )}
                <SummaryCells side="home" summary={summary} kind={kind} />
                {kind === 'team-total' && (
                  <td className="paper-use-these paper-half-start" rowSpan={6}>USE THESE</td>
                )}
                <SummaryCells side="away" summary={summary} kind={kind} />
              </tr>
            ))}
            <tr className="paper-signature-row">
              <td colSpan={8}>
                <div className="paper-signature-content">
                  <span>Visiting Team Signature</span>
                  <strong>WON: {homeRoundWins > 0 ? homeRoundWins : '____'}</strong>
                  <strong>LOST: {awayRoundWins > 0 ? awayRoundWins : '____'}</strong>
                </div>
              </td>
              <td colSpan={8}>
                <div className="paper-signature-content">
                  <span>Home Team Signature</span>
                  <strong>WON: {awayRoundWins > 0 ? awayRoundWins : '____'}</strong>
                  <strong>LOST: {homeRoundWins > 0 ? homeRoundWins : '____'}</strong>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="paper-table-scroll">
        <table className="physical-roster-table" aria-label="Season roster and statistics">
          <colgroup>
            <col className="paper-roster-average" />
            <col className="paper-roster-name-col" />
            <col className="paper-roster-stat" />
            <col className="paper-roster-stat" />
            <col className="paper-roster-stat" />
          </colgroup>
          <colgroup>
            <col className="paper-roster-average" />
            <col className="paper-roster-name-col" />
            <col className="paper-roster-stat" />
            <col className="paper-roster-stat" />
            <col className="paper-roster-stat" />
          </colgroup>
          <thead>
            <tr className="paper-team-headings">
              <th colSpan={5}>HOME TEAM · {homeTeam.name}</th>
              <th className="paper-half-start" colSpan={5}>
                AWAY TEAM · {awayTeam.name}
              </th>
            </tr>
            <tr className="paper-column-headings">
              <th className="paper-run-average">Running<br />Average</th>
              <th>Player Names &amp; Stats</th>
              <th>Season<br />Wins</th>
              <th>Season<br />Losses</th>
              <th>Season<br />Average</th>
              <th className="paper-run-average paper-half-start">Running<br />Average</th>
              <th>Player Names &amp; Stats</th>
              <th>Season<br />Wins</th>
              <th>Season<br />Losses</th>
              <th>Season<br />Average</th>
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: rosterRowCount }, (_, index) => (
              <tr key={index}>
                <RosterCells player={homeTeam.players[index]} side="home" />
                <RosterCells player={awayTeam.players[index]} side="away" />
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <section className="outcome-panel panel" aria-live="polite">
        <h3>Match result</h3>
        <p>
          {!summary.complete
            ? 'League night in progress'
            : summary.overallWinner === 'home'
              ? `${homeTeam.name} won`
              : summary.overallWinner === 'away'
                ? `${awayTeam.name} won`
                : 'No team winner'}
        </p>
      </section>

      <div className="page-actions">
        <Link className="button button-secondary" to={returnPath} state={returnState}>
          {returnLabel}
        </Link>
        <Link className="button button-primary" to="/">Home</Link>
      </div>
    </main>
  );
}

export default ScoresheetPage;
