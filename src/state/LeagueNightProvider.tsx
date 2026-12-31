import { useState, type ReactNode } from 'react';
import type { LeagueNight } from '../models/leagueNight';
import { LeagueNightContext } from './leagueNightContext';
import {
  LEAGUE_NIGHT_STORAGE_KEY,
  loadLeagueNight,
  saveLeagueNight,
} from './leagueNightStorage';

export function LeagueNightProvider({ children }: { children: ReactNode }) {
  const [night, setNightState] = useState<LeagueNight | null>(() => loadLeagueNight());

  function setNight(nextNight: LeagueNight | null) {
    if (nextNight) {
      saveLeagueNight(nextNight);
    } else {
      window.localStorage.removeItem(LEAGUE_NIGHT_STORAGE_KEY);
    }
    setNightState(nextNight);
  }

  return (
    <LeagueNightContext.Provider value={{ night, setNight }}>
      {children}
    </LeagueNightContext.Provider>
  );
}
