import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import App from './App';
import leagueData from './data/league-data.json';
import { createLeagueNight, SCHEDULE } from './domain/leagueRules';
import type { LeagueNight } from './models/leagueNight';
import { LeagueNightProvider } from './state/LeagueNightProvider';
import {
  LEAGUE_NIGHT_MAX_AGE_MS,
  LEAGUE_NIGHT_STORAGE_KEY,
  saveLeagueNight,
} from './state/leagueNightStorage';

function renderApp(initialPath: string | { pathname: string; state?: unknown } = '/') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <LeagueNightProvider>
        <App />
      </LeagueNightProvider>
    </MemoryRouter>,
  );
}

async function selectTeamLineup(
  user: ReturnType<typeof userEvent.setup>,
  labelPrefix: 'H' | 'V',
  teamId: number,
) {
  const team = leagueData.teams.find((candidate) => candidate.id === teamId);
  if (!team) throw new Error(`Unknown test team ${teamId}.`);

  for (const [index, player] of team.players.entries()) {
    await user.selectOptions(
      screen.getByRole('combobox', { name: `${labelPrefix}${index + 1} player` }),
      String(player.id),
    );
  }
}

function makeSavedNight(updatedAt = Date.now()): LeagueNight {
  const night = createLeagueNight(2246, 2248, leagueData.season, updatedAt);
  const homeTeam = leagueData.teams.find((team) => team.id === night.homeTeamId);
  const awayTeam = leagueData.teams.find((team) => team.id === night.awayTeamId);
  if (!homeTeam || !awayTeam) throw new Error('Test teams are missing from the fixture.');

  return {
    ...night,
    homeLineup: homeTeam.players.map((player, index) => ({
      slot: index + 1,
      playerId: player.id,
      name: player.name,
      runningAverage: player.runningAverage,
      substitute: false,
    })),
    awayLineup: awayTeam.players.map((player, index) => ({
      slot: index + 1,
      playerId: player.id,
      name: player.name,
      runningAverage: player.runningAverage,
      substitute: false,
    })),
  };
}

describe('league-night route integration', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it('sets up teams, records and revises scores, and reflects them on the scoresheet', async () => {
    const user = userEvent.setup();
    renderApp();

    await user.selectOptions(screen.getByRole('combobox', { name: 'Home team' }), '2246');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Away team' }), '2248');
    await user.click(screen.getByRole('button', { name: 'Start league night' }));
    expect(screen.getByRole('heading', { name: "Choose tonight's players" })).toBeInTheDocument();

    await selectTeamLineup(user, 'H', 2246);
    await selectTeamLineup(user, 'V', 2248);
    await user.click(screen.getByRole('link', { name: 'View scoresheet' }));
    const playerSetupLinks = screen.getAllByRole('link', { name: 'Back to players' });
    expect(playerSetupLinks).toHaveLength(2);
    await user.click(playerSetupLinks[0]);
    expect(screen.getByRole('heading', { name: "Choose tonight's players" }))
      .toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Start match' }));
    expect(screen.getByRole('heading', { name: 'League night' })).toBeInTheDocument();
    await user.click(screen.getByText('Score key'));
    const scoreKey = screen.getByRole('list');
    expect(within(scoreKey).getAllByRole('listitem')).toHaveLength(5);
    expect(within(scoreKey).getByText(/B.*only the breaker.*10 points/i)).toBeInTheDocument();
    expect(within(scoreKey).getByText(/R.*only the non-breaker.*10 points/i)).toBeInTheDocument();
    expect(within(scoreKey).getByText(/exactly one winner/i)).toBeInTheDocument();

    const homeScore = screen.getByRole<HTMLSelectElement>('combobox', { name: 'H1 score' });
    const awayScore = screen.getByRole<HTMLSelectElement>('combobox', { name: 'V1 score' });
    const homeOptions = Array.from(homeScore.options, (option) => option.value);
    const awayOptions = Array.from(awayScore.options, (option) => option.value);
    expect(homeOptions).not.toContain('B');
    expect(homeOptions).toContain('R');
    expect(awayOptions).toContain('B');
    expect(awayOptions).not.toContain('R');

    await user.selectOptions(awayScore, 'B');
    await user.selectOptions(homeScore, '10');
    expect(screen.getByRole('alert')).toHaveTextContent('already has a winning score');
    const runningTotals = screen.getByRole('region', { name: 'Round 1 running totals' });
    expect(within(runningTotals).queryByRole('heading', { level: 3 })).not.toBeInTheDocument();
    expect(within(runningTotals).getByText('Total + Handicap:')).toBeInTheDocument();
    const teamTotals = Array.from(
      runningTotals.querySelectorAll('.running-total-team > strong'),
      (element) => element.textContent?.replace(/\s+/g, ' ').trim(),
    );
    expect(teamTotals).toHaveLength(2);
    expect(teamTotals.every((value) => /^\d+ \(\d+\)$/.test(value ?? '')))
      .toBe(true);
    expect(Array.from(
      runningTotals.querySelectorAll('.running-total-detail'),
      (element) => element.getAttribute('title'),
    )).toEqual(['Running total: 0', 'Running total: 13']);
    expect(within(runningTotals).getByText('Home · Jump Dis')).toBeInTheDocument();
    expect(within(runningTotals).getByText('Away · Just 4 Kicks')).toBeInTheDocument();
    const advanceAfterMatch1 = screen.getByRole('button', {
      name: 'Next match after Round 1, Match 1',
    });
    expect(advanceAfterMatch1).toBeDisabled();
    await user.selectOptions(awayScore, '7');
    await user.selectOptions(homeScore, '3');
    expect(screen.getByRole('alert')).toHaveTextContent('must have exactly one winning score');
    await user.selectOptions(homeScore, 'R');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByText('Round in progress')).toBeInTheDocument();
    await user.selectOptions(awayScore, '3');
    await user.selectOptions(homeScore, '10');
    expect(homeScore.value).toBe('10');
    expect(awayScore.value).toBe('3');

    expect(advanceAfterMatch1).toBeEnabled();
    await user.click(advanceAfterMatch1);
    expect(screen.getByRole('combobox', { name: 'H2 score' })).toBeInTheDocument();
    expect(screen.getByText('Round 1 · Match 3')).toBeInTheDocument();
    await user.selectOptions(screen.getByRole('combobox', { name: 'H2 score' }), '10');
    await user.selectOptions(screen.getByRole('combobox', { name: 'V2 score' }), '3');
    await user.click(screen.getByRole('button', {
      name: 'Next match after Round 1, Match 2',
    }));
    expect(screen.getByText('Round 1 · Match 3')).toBeInTheDocument();
    expect(screen.getByText('Round 1 · Match 4')).toBeInTheDocument();
    await user.selectOptions(screen.getByRole('combobox', { name: 'H3 score' }), '7');
    await user.selectOptions(screen.getByRole('combobox', { name: 'V3 score' }), '10');
    await user.click(screen.getByRole('button', {
      name: 'Next match after Round 1, Match 3',
    }));
    expect(screen.getByText('Round 1 · Match 4')).toBeInTheDocument();
    expect(screen.getByText('Round 1 · Match 5')).toBeInTheDocument();
    expect(screen.getByRole<HTMLSelectElement>('combobox', { name: 'H4 score' }).value).toBe('');
    expect(screen.getByRole<HTMLSelectElement>('combobox', { name: 'V4 score' }).value).toBe('');
    await user.selectOptions(screen.getByRole('combobox', { name: 'H4 score' }), '3');
    await user.selectOptions(screen.getByRole('combobox', { name: 'V4 score' }), '10');
    await user.click(screen.getByRole('button', {
      name: 'Next match after Round 1, Match 4',
    }));
    expect(screen.getByText('Round 1 · Match 5')).toBeInTheDocument();
    expect(screen.getByText('Round 2 · Match 1')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Round 1 running totals' }))
      .toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Round 2 running totals' }))
      .toBeInTheDocument();
    await user.selectOptions(screen.getByRole('combobox', { name: 'H5 score' }), '3');
    await user.selectOptions(screen.getByRole('combobox', { name: 'V5 score' }), '10');
    await user.click(screen.getByRole('button', {
      name: 'Next match after Round 1, Match 5',
    }));
    const homeBreakerOptions = Array.from(
      screen.getByRole<HTMLSelectElement>('combobox', { name: 'H1 score' }).options,
      (option) => option.value,
    );
    const nonBreakerOptions = Array.from(
      screen.getByRole<HTMLSelectElement>('combobox', { name: 'V2 score' }).options,
      (option) => option.value,
    );
    expect(homeBreakerOptions).toContain('B');
    expect(homeBreakerOptions).not.toContain('R');
    expect(nonBreakerOptions).not.toContain('B');
    expect(nonBreakerOptions).toContain('R');

    await user.click(screen.getByRole('link', { name: 'View scoresheet' }));
    expect(screen.getByRole('heading', { name: 'Scoresheet' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Print scoresheet' })).not.toBeInTheDocument();
    expect(screen.getAllByText('Dave Strickland')).toHaveLength(2);
    const physicalTable = screen.getByRole('table', { name: 'League night scoresheet' });
    const homeTableHeading = within(physicalTable)
      .getByRole('columnheader', { name: 'HOME TEAM · Jump Dis' });
    const awayTableHeading = within(physicalTable)
      .getByRole('columnheader', { name: 'AWAY TEAM · Just 4 Kicks' });
    expect(homeTableHeading.closest('tr')).toBe(awayTableHeading.closest('tr'));
    const runAverageRow = screen.getByRole('row', { name: /<< RUN AVG TOTAL/ });
    const runAverageCells = within(runAverageRow).getAllByRole('cell');
    expect(runAverageCells[0]).toHaveClass('paper-run-average');
    expect(runAverageCells[0]).toHaveTextContent(/^\d+\.\d$/);
    expect(runAverageCells[6]).toBeEmptyDOMElement();
    expect(runAverageCells[7]).toHaveClass('paper-run-average');
    expect(runAverageCells[7]).toHaveTextContent(/^\d+\.\d$/);
    expect(runAverageCells[13]).toBeEmptyDOMElement();
    const homePlayerRow = screen.getByRole('row', { name: /H1 Lars Gerfast/ });
    const awayPlayerRow = screen.getByRole('row', { name: /V1 Dave Anderson/ });
    expect(within(homePlayerRow).getByText('10', { selector: 'span' }))
      .toHaveClass('paper-score-value-home');
    expect(within(awayPlayerRow).getByText('3', { selector: 'span' }))
      .toHaveClass('paper-score-value-away');
    const leagueNightLinks = screen.getAllByRole('link', { name: 'Back to league night' });
    expect(leagueNightLinks).toHaveLength(2);
    await user.click(leagueNightLinks[0]);
    expect(screen.getByRole('heading', { name: 'League night' })).toBeInTheDocument();
    expect(screen.getByText('Round 2 · Match 1')).toBeInTheDocument();
    expect(screen.getByText('Round 2 · Match 2')).toBeInTheDocument();
  });

  it('marks both players in visible incomplete matches and omits completed matches', () => {
    const night = makeSavedNight();
    saveLeagueNight({
      ...night,
      scores: {
        [SCHEDULE[2].id]: { home: 10, away: 3 },
        [SCHEDULE[5].id]: { home: 7 },
      },
    });
    renderApp({
      pathname: '/scoresheet',
      state: {
        from: '/league_night',
        windowStart: 2,
        visibleMatchIndexes: [2, 5],
      },
    });

    const scoreTable = screen.getByRole('table', { name: 'League night scoresheet' });
    const completedMatchRow = within(scoreTable).getByRole('row', {
      name: new RegExp(`H3 ${night.homeLineup[2].name}`),
    });
    const homeInProgressRow = within(scoreTable).getByRole('row', {
      name: new RegExp(`H1 ${night.homeLineup[0].name}`),
    });
    const awayInProgressRow = within(scoreTable).getByRole('row', {
      name: new RegExp(`V2 ${night.awayLineup[1].name}`),
    });

    expect(completedMatchRow.querySelectorAll('[class*="paper-currently-playing-"]'))
      .toHaveLength(0);
    expect(homeInProgressRow.querySelectorAll('.paper-currently-playing-blue'))
      .toHaveLength(1);
    expect(awayInProgressRow.querySelectorAll('.paper-currently-playing-blue'))
      .toHaveLength(1);
    expect(scoreTable.querySelectorAll('.paper-currently-playing-blue')).toHaveLength(2);
    expect(within(homeInProgressRow).getByText(/Currently playing match B:/))
      .toHaveTextContent(
        `${night.homeLineup[0].name} (H1) vs ${night.awayLineup[1].name} (V2)`,
      );
    const activeMatchKey = screen.getByText('Currently playing:').parentElement;
    const activeMatchItem = activeMatchKey?.querySelector('.scoresheet-current-match-key-item');
    expect(activeMatchKey?.querySelectorAll('.scoresheet-current-match-key-item'))
      .toHaveLength(1);
    expect(activeMatchItem?.querySelector('.visually-hidden')).toHaveTextContent('Match B:');
    expect(activeMatchItem?.querySelector('.paper-match-badge')).toHaveTextContent('B');
    expect(activeMatchItem).toHaveTextContent(
      `${night.homeLineup[0].name} (H1) vs ${night.awayLineup[1].name} (V2)`,
    );
  });

  it('shows distinct accessible badges for two active matches', () => {
    const night = makeSavedNight();
    saveLeagueNight(night);
    renderApp({
      pathname: '/scoresheet',
      state: {
        from: '/league_night',
        windowStart: 1,
        visibleMatchIndexes: [1, 5],
      },
    });

    const scoreTable = screen.getByRole('table', { name: 'League night scoresheet' });
    const homeH2Row = within(scoreTable).getByRole('row', {
      name: new RegExp(`H2 ${night.homeLineup[1].name}`),
    });
    const homeH1Row = within(scoreTable).getByRole('row', {
      name: new RegExp(`H1 ${night.homeLineup[0].name}`),
    });

    expect(homeH2Row.querySelectorAll('.paper-currently-playing-red')).toHaveLength(2);
    expect(homeH2Row.querySelectorAll('.paper-currently-playing-blue')).toHaveLength(1);
    expect(homeH1Row.querySelectorAll('.paper-currently-playing-blue')).toHaveLength(1);
    expect(scoreTable.querySelectorAll('.paper-currently-playing-red')).toHaveLength(2);
    expect(scoreTable.querySelectorAll('.paper-currently-playing-blue')).toHaveLength(2);
    expect(Array.from(
      homeH2Row.querySelectorAll('.paper-currently-playing-red .paper-match-badge'),
      (badge) => badge.textContent,
    )).toEqual(['A', 'A']);
    expect(within(homeH2Row).getByText(/Currently playing match B:/))
      .toHaveTextContent(
        `${night.homeLineup[0].name} (H1) vs ${night.awayLineup[1].name} (V2)`,
      );
    const activeMatchKey = screen.getByText('Currently playing:').parentElement;
    const keyItems = activeMatchKey?.querySelectorAll('.scoresheet-current-match-key-item');
    expect(keyItems).toHaveLength(2);
    expect(keyItems?.[0].querySelector('.visually-hidden')).toHaveTextContent('Match A:');
    expect(keyItems?.[0].querySelector('.paper-match-badge')).toHaveTextContent('A');
    expect(keyItems?.[0]).toHaveTextContent(
      `${night.homeLineup[1].name} (H2) vs ${night.awayLineup[1].name} (V2)`,
    );
    expect(keyItems?.[1].querySelector('.visually-hidden')).toHaveTextContent('Match B:');
    expect(keyItems?.[1].querySelector('.paper-match-badge')).toHaveTextContent('B');
    expect(keyItems?.[1]).toHaveTextContent(
      `${night.homeLineup[0].name} (H1) vs ${night.awayLineup[1].name} (V2)`,
    );
  });

  it('uses the highest selected player average across both teams for a substitute', async () => {
    const user = userEvent.setup();
    const homeTeam = leagueData.teams.find((team) => team.id === 2247);
    const awayTeam = leagueData.teams.find((team) => team.id === 2248);
    if (!homeTeam || !awayTeam) throw new Error('Test teams are missing from the fixture.');
    const highestAverage = Math.max(
      ...homeTeam.players.slice(0, 4).map((player) => player.runningAverage),
      ...awayTeam.players.map((player) => player.runningAverage),
    );
    renderApp();

    await user.selectOptions(screen.getByRole('combobox', { name: 'Home team' }), '2247');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Away team' }), '2248');
    await user.click(screen.getByRole('button', { name: 'Start league night' }));
    await selectTeamLineup(user, 'H', 2247);
    await user.selectOptions(screen.getByRole('combobox', { name: 'H5 player' }), 'substitute');
    await user.type(screen.getByRole('textbox', { name: 'H5 substitute name' }), 'Guest Player');
    await selectTeamLineup(user, 'V', 2248);

    expect(screen.getByText(`Run average: ${highestAverage.toFixed(1)}`)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Start match' }));
    await user.click(screen.getByRole('link', { name: 'View scoresheet' }));
    expect(screen.getByText('Guest Player (Sub)')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Back to league night' })).toHaveLength(2);
    const totalHandicapRow = screen.getByRole('row', { name: /TOTAL \+ HANDICAP:/ });
    expect(within(totalHandicapRow).getAllByRole('cell').every((cell) => cell.textContent === ''))
      .toBe(true);
    const signatureRow = screen.getByRole('row', { name: /Visiting Team Signature/ });
    for (const signatureContent of signatureRow.querySelectorAll('.paper-signature-content')) {
      const fields = [...signatureContent.children];
      expect(fields[0]).toHaveTextContent(/Team Signature$/);
      expect(fields[1]).toHaveTextContent(/^WON:\s*_+$/);
      expect(fields[2]).toHaveTextContent(/^LOST:\s*_+$/);
      expect(signatureContent).not.toHaveTextContent(/(?:WON|LOST):\s*0/);
    }
  });

  it('scores missing-player games automatically and shows them on the scoresheet', async () => {
    const night = makeSavedNight();
    const homeLineup = night.homeLineup.map((player, index) => index === 0
      ? { ...player, name: 'Missing Player', runningAverage: 0, missingPlayer: true }
      : player);
    saveLeagueNight({ ...night, homeLineup });
    renderApp({
      pathname: '/league_night',
      state: { visibleMatchIndexes: [0] },
    });

    expect(screen.getByText('5 of 25 matches recorded')).toBeInTheDocument();
    expect(screen.getByText('Missing Player automatically loses this game 10–0.'))
      .toBeInTheDocument();
    expect(screen.getByRole<HTMLSelectElement>('combobox', { name: 'H1 score' }))
      .toHaveValue('0');
    expect(screen.getByRole<HTMLSelectElement>('combobox', { name: 'V1 score' }))
      .toHaveValue('10');
    expect(screen.getByRole('combobox', { name: 'H1 score' })).toBeDisabled();
    expect(screen.getByRole('combobox', { name: 'V1 score' })).toBeDisabled();

    await userEvent.setup().click(screen.getByRole('link', { name: 'View scoresheet' }));
    const physicalTable = screen.getByRole('table', { name: 'League night scoresheet' });
    const homePlayerRow = within(physicalTable).getByRole('row', { name: /H1 Missing Player/ });
    const awayPlayerRow = within(physicalTable).getByRole('row', { name: /V1 Dave Anderson/ });
    const homeScores = within(homePlayerRow).getAllByText('0', { selector: 'span' });
    expect(homeScores).toHaveLength(5);
    expect(homeScores.every((score) => score.classList.contains('paper-score-value-home')))
      .toBe(true);
    expect(within(awayPlayerRow).getByText('10', { selector: 'span' }))
      .toHaveClass('paper-score-value-away');
  });

  it('prevents starting a match when an unselected slot has a stale player name', () => {
    const night = makeSavedNight();
    const homeLineup = night.homeLineup.map((player, index) => index === 0
      ? { ...player, playerId: null }
      : player);
    saveLeagueNight({ ...night, homeLineup });
    renderApp('/league_night');

    expect(screen.getByRole('heading', { name: "Choose tonight's players" }))
      .toBeInTheDocument();
    expect(screen.getByRole<HTMLSelectElement>('combobox', { name: 'H1 player' }))
      .toHaveValue('');
    expect(screen.getByRole('button', { name: 'Start match' })).toBeDisabled();
  });

  it('offers Missing Player as a lineup choice', async () => {
    const user = userEvent.setup();
    renderApp();

    await user.selectOptions(screen.getByRole('combobox', { name: 'Home team' }), '2246');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Away team' }), '2248');
    await user.click(screen.getByRole('button', { name: 'Start league night' }));

    const homePlayer = screen.getByRole<HTMLSelectElement>('combobox', { name: 'H1 player' });
    expect(within(homePlayer).getByRole('option', { name: 'Missing Player' }))
      .toBeInTheDocument();
    await user.selectOptions(homePlayer, 'missing-player');
    expect(homePlayer).toHaveValue('missing-player');
    expect(screen.getByText('Missing Player · 0.0')).toBeInTheDocument();
  });

  it('queues skipped matches and prioritizes them after an active match completes', async () => {
    const user = userEvent.setup();
    saveLeagueNight(makeSavedNight());
    renderApp('/league_night');

    await user.click(screen.getByRole('button', {
      name: 'Skip match Round 1, Match 1',
    }));
    expect(screen.queryByText('Round 1 · Match 1')).not.toBeInTheDocument();
    expect(screen.getByText('Round 1 · Match 2')).toBeInTheDocument();
    expect(screen.getByText('Round 1 · Match 3')).toBeInTheDocument();
    expect(JSON.parse(window.localStorage.getItem(LEAGUE_NIGHT_STORAGE_KEY) ?? '{}')
      .skippedMatchIds).toEqual(['1-1-1']);

    await user.selectOptions(screen.getByRole('combobox', { name: 'H2 score' }), '10');
    await user.selectOptions(screen.getByRole('combobox', { name: 'V2 score' }), '3');
    await user.click(screen.getByRole('button', {
      name: 'Next match after Round 1, Match 2',
    }));
    expect(screen.getByText('Round 1 · Match 1')).toBeInTheDocument();
    expect(screen.getByText('Round 1 · Match 3')).toBeInTheDocument();
    expect(JSON.parse(window.localStorage.getItem(LEAGUE_NIGHT_STORAGE_KEY) ?? '{}')
      .skippedMatchIds).toEqual([]);

    await user.selectOptions(screen.getByRole('combobox', { name: 'H1 score' }), '3');
    await user.selectOptions(screen.getByRole('combobox', { name: 'V1 score' }), 'B');
    await user.click(screen.getByRole('button', {
      name: 'Next match after Round 1, Match 1',
    }));
    expect(screen.queryByText('Round 1 · Match 1')).not.toBeInTheDocument();
    expect(screen.getByText('Round 1 · Match 3')).toBeInTheDocument();
    expect(screen.getByText('Round 1 · Match 4')).toBeInTheDocument();
  });

  it('advances to the earliest incomplete match even when it is in an earlier round', async () => {
    const user = userEvent.setup();
    const night = makeSavedNight();
    const scores = { ...night.scores };
    for (const match of SCHEDULE.slice(10, 12)) {
      scores[match.id] = { home: 10, away: 3 };
    }
    saveLeagueNight({ ...night, scores });
    renderApp({
      pathname: '/league_night',
      state: { visibleMatchIndexes: [10, 11] },
    });

    expect(screen.getByText('Round 3 · Match 1')).toBeInTheDocument();
    expect(screen.getByText('Round 3 · Match 2')).toBeInTheDocument();
    await user.click(screen.getByRole('button', {
      name: 'Next match after Round 3, Match 2',
    }));

    expect(screen.getByText('Round 1 · Match 1')).toBeInTheDocument();
    expect(screen.getByText('Round 3 · Match 1')).toBeInTheDocument();
  });

  it('awards the handicap to the lower-average team without a plus sign', async () => {
    const user = userEvent.setup();
    renderApp();

    await user.selectOptions(screen.getByRole('combobox', { name: 'Home team' }), '2246');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Away team' }), '2248');
    await user.click(screen.getByRole('button', { name: 'Start league night' }));
    await selectTeamLineup(user, 'H', 2246);
    await selectTeamLineup(user, 'V', 2248);

    const handicap = screen.getByText('Just 4 Kicks: 3');
    expect(handicap).toHaveClass('handicap-value-away');
    expect(handicap).not.toHaveTextContent('+');
  });

  it('shows the equal-teams handicap message', async () => {
    const user = userEvent.setup();
    renderApp();

    await user.selectOptions(screen.getByRole('combobox', { name: 'Home team' }), '2248');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Away team' }), '2245');
    await user.click(screen.getByRole('button', { name: 'Start league night' }));
    await selectTeamLineup(user, 'H', 2248);
    await selectTeamLineup(user, 'V', 2245);

    expect(screen.getByText('Equal. Both teams get 0')).toHaveClass('handicap-value-equal');
  });

  it('lets players reorder lineup slots by dragging on the handle', async () => {
    const user = userEvent.setup();
    renderApp();

    await user.selectOptions(screen.getByRole('combobox', { name: 'Home team' }), '2246');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Away team' }), '2248');
    await user.click(screen.getByRole('button', { name: 'Start league night' }));

    const firstTeam = leagueData.teams.find((team) => team.id === 2246);
    if (!firstTeam) throw new Error('Test team is missing from the fixture.');
    const firstPlayer = screen.getByRole('combobox', { name: 'H1 player' });
    const secondPlayer = screen.getByRole('combobox', { name: 'H2 player' });
    expect(within(firstPlayer).getByRole('option', { name: 'No player selected' }))
      .toBeInTheDocument();

    await user.selectOptions(firstPlayer, String(firstTeam.players[0].id));
    await user.selectOptions(secondPlayer, String(firstTeam.players[1].id));

    const h1Handle = screen.getByRole('button', { name: 'Drag to reorder H1' });
    const h1Position = screen.getByRole('group', { name: 'H1 lineup position' });
    const h2Position = screen.getByRole('group', { name: 'H2 lineup position' });
    const getBoundingClientRect = HTMLElement.prototype.getBoundingClientRect;
    HTMLElement.prototype.getBoundingClientRect = function mockedGetBoundingClientRect() {
      const slot = Number(this.dataset.lineupSlot);
      if (!Number.isInteger(slot) || slot < 1) return getBoundingClientRect.call(this);
      const top = (slot - 1) * 100;
      return {
        x: 0,
        y: top,
        top,
        bottom: top + 50,
        left: 0,
        right: 300,
        width: 300,
        height: 50,
        toJSON: () => ({}),
      } as DOMRect;
    };
    try {
      fireEvent.mouseDown(h1Handle, { button: 0, clientX: 10, clientY: 25 });
      fireEvent.mouseMove(document, { buttons: 1, clientX: 10, clientY: 40 });
      fireEvent.mouseMove(document, { buttons: 1, clientX: 10, clientY: 140 });
      expect(h1Position).toHaveClass('is-dragging');
      expect(h2Position.style.transform).not.toMatch(/translate3d\(0px, 0px,/);
      expect(h2Position.style.transition).toContain('transform');
      fireEvent.mouseUp(document, { button: 0, clientX: 10, clientY: 140 });
      expect(h1Position).not.toHaveClass('is-dragging');
    } finally {
      HTMLElement.prototype.getBoundingClientRect = getBoundingClientRect;
    }

    expect(screen.getByRole('combobox', { name: 'H1 player' })).toHaveValue(
      String(firstTeam.players[1].id),
    );
    expect(screen.getByRole('combobox', { name: 'H2 player' })).toHaveValue(
      String(firstTeam.players[0].id),
    );
  });

  it('restores a saved league night and redirects expired state to setup', async () => {
    const night = makeSavedNight();
    saveLeagueNight(night);
    const { unmount } = renderApp('/league_night');

    expect(screen.getByRole('heading', { name: 'League night' })).toBeInTheDocument();
    expect((screen.getByRole('combobox', { name: 'H1 score' }) as HTMLSelectElement).value)
      .toBe('');
    unmount();

    saveLeagueNight({
      ...night,
      updatedAt: Date.now() - LEAGUE_NIGHT_MAX_AGE_MS - 1,
    });
    renderApp('/players');
    expect(screen.getByRole('heading', { name: 'Start a league night' })).toBeInTheDocument();
    expect(window.localStorage.getItem(LEAGUE_NIGHT_STORAGE_KEY)).toBeNull();
  });
});
