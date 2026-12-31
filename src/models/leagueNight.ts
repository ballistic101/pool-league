export type TeamSide = 'home' | 'away';
export type GameScore = 'B' | 'R' | 10 | 7 | 6 | 5 | 4 | 3 | 2 | 1 | 0;
export type MatchScores = Partial<Record<TeamSide, GameScore>>;

export interface LineupPlayer {
  slot: number;
  playerId: number | null;
  name: string;
  runningAverage: number;
  substitute: boolean;
  missingPlayer?: boolean;
}

export interface LeagueNight {
  season: string;
  homeTeamId: number;
  awayTeamId: number;
  homeLineup: LineupPlayer[];
  awayLineup: LineupPlayer[];
  scores: Record<string, MatchScores>;
  skippedMatchIds?: string[];
  updatedAt: number;
}

export interface ScheduledMatch {
  id: string;
  round: number;
  homeSlot: number;
  awaySlot: number;
  breaker: TeamSide;
}

export interface RoundSummary {
  round: number;
  homeTotal: number;
  awayTotal: number;
  homeTotalPlusHandicap: number;
  awayTotalPlusHandicap: number;
  homeWins: number;
  awayWins: number;
  hasRecordedScores: boolean;
  complete: boolean;
  winner: TeamSide | null;
  homeRunningTotal: number;
  awayRunningTotal: number;
}

export interface LeagueSummary {
  homeRunAverageTotal: number;
  awayRunAverageTotal: number;
  homeHandicapPerRound: number;
  awayHandicapPerRound: number;
  homePlayerScores: (GameScore | undefined)[][];
  awayPlayerScores: (GameScore | undefined)[][];
  homePlayerTotals: number[];
  awayPlayerTotals: number[];
  rounds: RoundSummary[];
  overallWinner: TeamSide | null;
  complete: boolean;
}
