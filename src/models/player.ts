export interface Player {
    id: number;
    name: string;
    team_id: number;
    handicap: number;
    wins: number;
    losses: number;
    points: number;
    against: number;
    average: number;
    mvp: number;
    runouts_count: number;
    ten_zero_count: number;
    win_streak: number;
}