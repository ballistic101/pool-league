import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const defaultInput = path.join(projectRoot, 'docs/league_stats.html');
const defaultOutput = path.join(projectRoot, 'src/data/league-data.json');

function decodeHtmlEntities(value) {
  const namedEntities = {
    amp: '&',
    apos: "'",
    gt: '>',
    lt: '<',
    nbsp: ' ',
    quot: '"',
  };

  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (entity, code) => {
    if (code.startsWith('#x')) {
      return String.fromCodePoint(Number.parseInt(code.slice(2), 16));
    }

    if (code.startsWith('#')) {
      return String.fromCodePoint(Number.parseInt(code.slice(1), 10));
    }

    return namedEntities[code.toLowerCase()] ?? entity;
  });
}

function htmlText(value) {
  return decodeHtmlEntities(value.replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function parseNumber(fields, fieldName, playerId, { integer = false } = {}) {
  const rawValue = fields[fieldName];
  const value = Number(rawValue);

  if (
    rawValue === undefined
    || rawValue.trim() === ''
    || !Number.isFinite(value)
    || (integer && !Number.isInteger(value))
  ) {
    throw new Error(`Player ${playerId} has an invalid ${fieldName} value.`);
  }

  return value;
}

function parseTeams(html) {
  const teamsById = new Map();
  const teamsByName = new Map();

  for (const [, attributes, content] of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const hrefMatch = attributes.match(/\bhref\s*=\s*(["'])(.*?)\1/i);
    if (!hrefMatch) continue;

    const href = decodeHtmlEntities(hrefMatch[2]);
    let url;
    try {
      url = new URL(href, 'https://inhouseleague.com');
    } catch {
      continue;
    }

    if (url.pathname !== '/teamstats.php') continue;

    const id = Number(url.searchParams.get('team'));
    const name = htmlText(content);
    if (!Number.isInteger(id) || id <= 0 || !name) continue;

    const existingId = teamsById.get(id);
    if (existingId && existingId.name !== name) {
      throw new Error(`Team ID ${id} is associated with multiple names.`);
    }

    const existingName = teamsByName.get(name);
    if (existingName !== undefined && existingName !== id) {
      throw new Error(`Team "${name}" is associated with multiple IDs.`);
    }

    teamsById.set(id, { id, name });
    teamsByName.set(name, id);
  }

  if (teamsById.size === 0) {
    throw new Error('No team links were found in the league stats HTML.');
  }

  return { teamsById, teamsByName };
}

export function parseLeagueStats(html, source) {
  const titleMatch = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? htmlText(titleMatch[1]) : '';
  const season = title.split(/\s+-\s+/).at(-1)?.trim();
  if (!season) {
    throw new Error('Could not determine the season from the page title.');
  }

  const { teamsById, teamsByName } = parseTeams(html);
  const playersById = new Set();
  const teams = new Map(
    [...teamsById.values()].map((team) => [
      team.id,
      { ...team, players: [] },
    ]),
  );
  let playerCount = 0;

  for (const [, comment] of html.matchAll(/<!--\s*(PID=[\s\S]*?)-->/g)) {
    const fields = Object.fromEntries(
      comment
        .split('|')
        .map((field) => field.trim())
        .filter(Boolean)
        .map((field) => {
          const separator = field.indexOf('=');
          if (separator < 1) return ['', ''];
          return [
            field.slice(0, separator).trim(),
            field.slice(separator + 1).trim(),
          ];
        })
        .filter(([key]) => key),
    );

    const id = parseNumber(fields, 'PID', 'unknown', { integer: true });
    if (id <= 0) throw new Error(`Player ID ${id} must be positive.`);
    if (playersById.has(id)) throw new Error(`Duplicate player ID ${id}.`);
    playersById.add(id);

    const firstName = fields.PFN?.trim();
    const lastName = fields.PLN?.trim();
    if (!firstName || !lastName) {
      throw new Error(`Player ${id} is missing a first or last name.`);
    }

    const teamId = teamsByName.get(fields.TN?.trim());
    if (teamId === undefined) {
      throw new Error(`Player ${id} refers to an unknown team "${fields.TN ?? ''}".`);
    }

    teams.get(teamId).players.push({
      id,
      name: `${firstName} ${lastName}`,
      runningAverage: parseNumber(fields, 'RA', id),
      wins: parseNumber(fields, 'W', id, { integer: true }),
      losses: parseNumber(fields, 'L', id, { integer: true }),
      average: parseNumber(fields, 'SA', id),
    });
    playerCount += 1;
  }

  if (playerCount === 0) {
    throw new Error('No player metadata comments were found in the league stats HTML.');
  }

  const resultTeams = [...teams.values()];
  const teamsWithoutPlayers = resultTeams
    .filter((team) => team.players.length === 0)
    .map((team) => team.name);
  if (teamsWithoutPlayers.length > 0) {
    throw new Error(`No players found for: ${teamsWithoutPlayers.join(', ')}.`);
  }

  return {
    season,
    source: path.basename(source),
    teams: resultTeams,
  };
}

async function main() {
  const [inputArgument, outputArgument, ...extraArguments] = process.argv.slice(2);
  if (extraArguments.length > 0) {
    throw new Error('Usage: npm run data:refresh -- [input-html] [output-json]');
  }

  const inputPath = path.resolve(inputArgument ?? defaultInput);
  const outputPath = path.resolve(outputArgument ?? defaultOutput);
  const html = await readFile(inputPath, 'utf8');
  const data = parseLeagueStats(html, inputPath);
  const playerCount = data.teams.reduce((total, team) => total + team.players.length, 0);

  await mkdir(path.dirname(outputPath), { recursive: true });
  await writeFile(outputPath, `${JSON.stringify(data, null, 2)}\n`);
  console.log(
    `Wrote ${playerCount} players across ${data.teams.length} teams for ${data.season} to ${path.relative(projectRoot, outputPath)}.`,
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(`League data refresh failed: ${error.message}`);
    process.exitCode = 1;
  });
}
