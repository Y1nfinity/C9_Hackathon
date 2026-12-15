-- The team's games by side and pick order.
SELECT side, drafter, count(*) AS games, count(*) FILTER (WHERE won) AS wins
FROM team_games JOIN win_games USING (game_id)
WHERE team_id = getvariable('team_id')
GROUP BY side, drafter
ORDER BY side, drafter;
