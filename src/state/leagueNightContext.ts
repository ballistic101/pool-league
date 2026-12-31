import { createContext, useContext } from 'react';
import type { LeagueNight } from '../models/leagueNight';

export interface LeagueNightContextValue {
  night: LeagueNight | null;
  setNight: (night: LeagueNight | null) => void;
}

export const LeagueNightContext = createContext<LeagueNightContextValue | null>(null);

export function useLeagueNight(): LeagueNightContextValue {
  const context = useContext(LeagueNightContext);
  if (!context) {
    throw new Error('useLeagueNight must be used within a LeagueNightProvider.');
  }
  return context;
}
