-- Results by map side and by pick order (First Selection splits them in 2026).
SELECT side, drafter, count(*) AS team_games, count(*) FILTER (WHERE won) AS wins
FROM team_games JOIN win_games USING (game_id)
GROUP BY side, drafter
ORDER BY side, drafter;
