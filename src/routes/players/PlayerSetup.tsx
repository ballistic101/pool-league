import { useNavigate, Navigate, Link } from 'react-router-dom';
import leagueData from '../../data/league-data.json';
import {
  calculateLeagueSummary,
  getSubstituteAverage,
  updateLineup,
} from '../../domain/leagueRules';
import { useLeagueNight } from '../../state/leagueNightContext';
import LineupEditor from './LineupEditor';

function PlayerSetup() {
  const { night, setNight } = useLeagueNight();
  const navigate = useNavigate();
  if (!night) return <Navigate to="/" replace />;

  const homeTeam = leagueData.teams.find((team) => team.id === night.homeTeamId);
  const awayTeam = leagueData.teams.find((team) => team.id === night.awayTeamId);
  if (!homeTeam || !awayTeam) return <Navigate to="/" replace />;

  const summary = calculateLeagueSummary(night);
  const substituteAverage = getSubstituteAverage(night.homeLineup, night.awayLineup);
  const handicapText = summary.homeHandicapPerRound > 0
    ? `${homeTeam.name}: ${summary.homeHandicapPerRound}`
    : summary.awayHandicapPerRound > 0
      ? `${awayTeam.name}: ${summary.awayHandicapPerRound}`
      : 'Equal. Both teams get 0';
  const handicapClass = summary.homeHandicapPerRound > 0
    ? 'handicap-value-home'
    : summary.awayHandicapPerRound > 0
      ? 'handicap-value-away'
      : 'handicap-value-equal';
  const completeLineups = [...night.homeLineup, ...night.awayLineup]
    .every((player) => player.name.trim().length > 0);

  return (
    <main className="page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{night.season}</p>
          <h2>Choose tonight&apos;s players</h2>
          <p>Select five players in playing order for each team.</p>
        </div>
        <Link className="text-link" to="/">Change teams</Link>
      </div>

      <div className="lineups">
        <LineupEditor
          side="home"
          team={homeTeam}
          lineup={night.homeLineup}
          substituteAverage={substituteAverage}
          onChange={(lineup) => setNight(updateLineup(night, 'home', lineup))}
        />
        <LineupEditor
          side="away"
          team={awayTeam}
          lineup={night.awayLineup}
          substituteAverage={substituteAverage}
          onChange={(lineup) => setNight(updateLineup(night, 'away', lineup))}
        />
      </div>

      <section className="handicap-summary panel" aria-label="Team average and handicap">
        <div>
          <span className="team-name-chip team-name-chip-home">{homeTeam.name}</span>
          <span>Run average total</span>
          <strong>{summary.homeRunAverageTotal.toFixed(1)}</strong>
        </div>
        <div>
          <span className="team-name-chip team-name-chip-away">{awayTeam.name}</span>
          <span>Run average total</span>
          <strong>{summary.awayRunAverageTotal.toFixed(1)}</strong>
        </div>
        <div className="handicap-result">
          <span>Handicap per round</span>
          <strong className={`handicap-value ${handicapClass}`}>{handicapText}</strong>
        </div>
      </section>

      <div className="page-actions">
        <Link
          className="button button-secondary"
          to="/scoresheet"
          state={{ from: '/players' }}
        >
          View scoresheet
        </Link>
        <button
          className="button button-primary"
          disabled={!completeLineups}
          onClick={() => navigate('/league_night')}
        >
          Start match
        </button>
      </div>
      {!completeLineups && (
        <p className="helper-text action-help">
          Fill all ten player slots before starting the match.
        </p>
      )}
    </main>
  );
}

export default PlayerSetup;
