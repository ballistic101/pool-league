# Pool League

A browser-based scorekeeper for Shooters pool league nights. The app bundles
team and player stats locally and does not connect to the league website.

## Requirements

- Node.js 26.x (26.15 or newer)
- npm

## Development

```sh
npm install
npm run dev
```

The app guides you through selecting teams at `/`, choosing and ordering
players at `/players`, entering scores at `/league_night`, and viewing or
printing the scoresheet at `/scoresheet`.

## Checks

```sh
npm run build
npm run lint
npm test
```

`npm test` runs the application unit and integration tests plus the league-data
extractor tests.

## Refreshing the bundled league data

Data updates are a manual maintainer workflow: save a new league stats HTML
snapshot as `docs/league_stats.html`, then run `npm run data:refresh`. Review
and check in the generated `src/data/league-data.json`. See
[`docs/data-refresh.md`](./docs/data-refresh.md) for details.
