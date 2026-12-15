-- Players who played for the team in the window, with their main role and games played.
SELECT player_id, any_value(player_name) AS player_name, any_value(main_role) AS main_role,
       count(*) AS games
FROM player_games JOIN win_games USING (game_id)
WHERE team_id = getvariable('team_id')
GROUP BY player_id
ORDER BY CASE any_value(main_role)
           WHEN 'top' THEN 1 WHEN 'jungle' THEN 2 WHEN 'mid' THEN 3
           WHEN 'bot' THEN 4 WHEN 'support' THEN 5 ELSE 6 END,
         games DESC;
