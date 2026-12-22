-- Games in the window by game of the series: game 1, game 2, or game 3 and later.
SELECT CASE WHEN game_number = 1 THEN 'G1' WHEN game_number = 2 THEN 'G2' ELSE 'G3+' END AS bucket,
       count(*) AS games
FROM valid_games JOIN win_games USING (game_id)
GROUP BY bucket
ORDER BY bucket;
