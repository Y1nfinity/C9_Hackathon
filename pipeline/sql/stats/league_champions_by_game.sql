-- Per champion and game of the series: games present, picked and banned. Under Fearless the pool
-- shrinks as a series goes on, so these differ a lot between game 1 and game 3.
SELECT d.champion,
       CASE WHEN d.game_number = 1 THEN 'G1' WHEN d.game_number = 2 THEN 'G2' ELSE 'G3+' END AS bucket,
       count(DISTINCT d.game_id)                   AS games_present,
       count(*) FILTER (WHERE d.action = 'pick')   AS picks,
       count(*) FILTER (WHERE d.action = 'ban')    AS bans
FROM drafts d JOIN win_games USING (game_id)
WHERE d.champion IS NOT NULL
GROUP BY d.champion, bucket
ORDER BY d.champion, bucket;
