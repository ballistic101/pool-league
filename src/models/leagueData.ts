export interface LeaguePlayer {
  id: number;
  name: string;
  runningAverage: number;
  wins: number;
  losses: number;
  average: number;
}

export interface LeagueTeam {
  id: number;
  name: string;
  players: LeaguePlayer[];
}

export interface LeagueData {
  season: string;
  source: string;
  teams: LeagueTeam[];
}
