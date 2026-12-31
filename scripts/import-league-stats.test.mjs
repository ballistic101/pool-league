import assert from 'node:assert/strict';
import test from 'node:test';
import { parseLeagueStats } from './import-league-stats.mjs';

const validHtml = `
  <title>League Stats - Example Billiards - 2026 Winter Thursday</title>
  <a href="/teamstats.php?league=227&amp;team=12">Example &amp; Friends</a>
  <!--PID=41|PFN=Alex|PLN=Player|TN=Example & Friends|RA=6.5|W=3|L=2|SA=7.1|-->
`;

test('parses team and player fields from the league stats snapshot', () => {
  assert.deepEqual(parseLeagueStats(validHtml, '/tmp/league_stats.html'), {
    season: '2026 Winter Thursday',
    source: 'league_stats.html',
    teams: [{
      id: 12,
      name: 'Example & Friends',
      players: [{
        id: 41,
        name: 'Alex Player',
        runningAverage: 6.5,
        wins: 3,
        losses: 2,
        average: 7.1,
      }],
    }],
  });
});

test('rejects players whose team is missing from the team list', () => {
  const html = validHtml.replace('TN=Example & Friends', 'TN=Unknown Team');

  assert.throws(
    () => parseLeagueStats(html, 'league_stats.html'),
    /refers to an unknown team/,
  );
});

test('rejects duplicate player IDs', () => {
  const duplicatePlayer = '<!--PID=41|PFN=Sam|PLN=Player|TN=Example & Friends|RA=5.0|W=1|L=4|SA=5.2|-->';

  assert.throws(
    () => parseLeagueStats(`${validHtml}\n${duplicatePlayer}`, 'league_stats.html'),
    /Duplicate player ID 41/,
  );
});
