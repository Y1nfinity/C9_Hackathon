-- Each player's champions in the window: games, wins, and the latest patch played on.
SELECT player_id, champion, count(*) AS games, count(*) FILTER (WHERE won) AS wins,
       arg_max(patch, patch_key) AS last_patch
FROM player_games JOIN win_games USING (game_id)
WHERE team_id = getvariable('team_id')
GROUP BY player_id, champion
ORDER BY player_id, games DESC, champion;
