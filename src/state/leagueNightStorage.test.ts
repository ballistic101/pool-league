import { describe, expect, it } from 'vitest';
import { createLeagueNight, SCHEDULE } from '../domain/leagueRules';
import type { LeagueNight } from '../models/leagueNight';
import {
  LEAGUE_NIGHT_MAX_AGE_MS,
  LEAGUE_NIGHT_STORAGE_KEY,
  loadLeagueNight,
  saveLeagueNight,
} from './leagueNightStorage';

describe('league night persistence', () => {
  it('restores a valid saved night', () => {
    const storage = window.localStorage;
    const night = createLeagueNight(1, 2, '2026 Winter Thursday', 1000);
    saveLeagueNight(night, storage);

    expect(loadLeagueNight(storage, 2000)).toEqual(night);
  });

  it('persists skipped matches and accepts nights saved before skip tracking existed', () => {
    const storage = window.localStorage;
    const night = {
      ...createLeagueNight(1, 2, '2026 Winter Thursday', 1000),
      skippedMatchIds: [SCHEDULE[0].id],
    };
    saveLeagueNight(night, storage);
    expect(loadLeagueNight(storage, 2000)?.skippedMatchIds).toEqual([SCHEDULE[0].id]);

    const legacyNight: LeagueNight = { ...night };
    delete legacyNight.skippedMatchIds;
    storage.setItem(LEAGUE_NIGHT_STORAGE_KEY, JSON.stringify(legacyNight));
    expect(loadLeagueNight(storage, 2000)).toEqual(legacyNight);
  });

  it('persists Missing Player selections and accepts lineups saved before the option existed', () => {
    const storage = window.localStorage;
    const night = createLeagueNight(1, 2, '2026 Winter Thursday', 1000);
    const selectedNight = {
      ...night,
      homeLineup: night.homeLineup.map((player, index) => index === 0
        ? { ...player, name: 'Missing Player', missingPlayer: true }
        : player),
    };
    saveLeagueNight(selectedNight, storage);
    expect(loadLeagueNight(storage, 2000)).toEqual(selectedNight);

    storage.setItem(LEAGUE_NIGHT_STORAGE_KEY, JSON.stringify(night));
    expect(loadLeagueNight(storage, 2000)).toEqual(night);
  });

  it('discards expired or malformed state', () => {
    const storage = window.localStorage;
    const night = createLeagueNight(1, 2, '2026 Winter Thursday', 1000);
    saveLeagueNight(night, storage);

    expect(loadLeagueNight(storage, 1000 + LEAGUE_NIGHT_MAX_AGE_MS + 1)).toBeNull();
    expect(storage.getItem(LEAGUE_NIGHT_STORAGE_KEY)).toBeNull();

    storage.setItem(LEAGUE_NIGHT_STORAGE_KEY, '{bad json');
    expect(loadLeagueNight(storage, 2000)).toBeNull();
    expect(storage.getItem(LEAGUE_NIGHT_STORAGE_KEY)).toBeNull();
  });
});
