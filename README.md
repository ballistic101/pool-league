# Pool League

A browser-based scorekeeper for Shooters pool league nights. The app bundles
team and player stats locally and does not connect to the league website.

## Requirements

- Node.js 26.x (26.15 or newer)
- npm

## Development

```sh
npm install
make serve
```

This starts the Vite development server on localhost (port 5173 by default).
You can also start it with `npm run dev`.
Run the test suite with `make test`.

The app guides you through selecting teams at `/`, choosing and ordering
players at `/players`, entering scores at `/league_night`, and viewing or
printing the scoresheet at `/scoresheet`. The team with the lower lineup run
average receives the rounded difference as a per-round handicap.

## Checks

```sh
npm run build
npm run lint
make test
```

`make test` runs the application unit and integration tests plus the league-data
extractor tests.

## Deploying to GitHub Pages

The `main` branch is built and deployed automatically to
https://ballistic101.github.io/pool-league/ by GitHub Actions. In the repository
settings, set **Pages → Build and deployment → Source** to **GitHub Actions**.
The deployment includes a `404.html` fallback so app routes continue to work
when opened directly or refreshed.

## Refreshing the bundled league data

Data updates are a manual maintainer workflow: save a new league stats HTML
snapshot as `docs/league_stats.html`, then run `npm run data:refresh`. Review
and check in the generated `src/data/league-data.json`. See
[`docs/data-refresh.md`](./docs/data-refresh.md) for details.
