import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import leagueData from '../../data/league-data.json';
import { createLeagueNight } from '../../domain/leagueRules';
import { useLeagueNight } from '../../state/leagueNightContext';

function Main() {
  const [homeTeamId, setHomeTeamId] = useState('');
  const [awayTeamId, setAwayTeamId] = useState('');
  const [selectionError, setSelectionError] = useState('');
  const { setNight } = useLeagueNight();
  const navigate = useNavigate();

  function startLeagueNight() {
    if (!homeTeamId || !awayTeamId) {
      setSelectionError('Choose both a Home and an Away team to continue.');
      return;
    }

    if (homeTeamId === awayTeamId) {
      setSelectionError('Choose two different teams.');
      return;
    }

    setNight(createLeagueNight(
      Number(homeTeamId),
      Number(awayTeamId),
      leagueData.season,
    ));
    navigate('/players');
  }

  return (
    <main className="page">
      <section className="panel home-panel">
        <p className="eyebrow">{leagueData.season}</p>
        <h2>Start a league night</h2>
        <p>Choose the teams playing tonight, then set the order for each lineup.</p>
        <div className="team-selectors">
          <label>
            Home team
            <select
              aria-label="Home team"
              value={homeTeamId}
              onChange={(event) => {
                setHomeTeamId(event.target.value);
                setSelectionError('');
              }}
            >
              <option value="">Choose a team</option>
              {leagueData.teams.map((team) => (
                <option key={team.id} value={team.id}>{team.name}</option>
              ))}
            </select>
          </label>
          <label>
            Away team
            <select
              aria-label="Away team"
              value={awayTeamId}
              onChange={(event) => {
                setAwayTeamId(event.target.value);
                setSelectionError('');
              }}
            >
              <option value="">Choose a team</option>
              {leagueData.teams.map((team) => (
                <option key={team.id} value={team.id}>{team.name}</option>
              ))}
            </select>
          </label>
        </div>
        {selectionError && <p className="error-message" role="alert">{selectionError}</p>}
        <button className="button button-primary" onClick={startLeagueNight}>
          Start league night
        </button>
      </section>
    </main>
  );
}

export default Main;