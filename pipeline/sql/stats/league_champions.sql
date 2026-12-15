-- Per champion in the window: presence, picks and bans by side, wins, and when it gets picked.
WITH n AS (SELECT count(*) AS games FROM win_games),
d AS (SELECT d.* FROM drafts d JOIN win_games USING (game_id))
SELECT champion,
       count(DISTINCT game_id)                                        AS games_present,
       (SELECT games FROM n)                                          AS games,
       count(*) FILTER (WHERE action = 'pick')                        AS picks,
       count(*) FILTER (WHERE action = 'ban')                         AS bans,
       count(*) FILTER (WHERE action = 'pick' AND side = 'blue')      AS picks_blue,
       count(*) FILTER (WHERE action = 'pick' AND side = 'red')       AS picks_red,
       count(*) FILTER (WHERE action = 'ban' AND side = 'blue')       AS bans_blue,
       count(*) FILTER (WHERE action = 'ban' AND side = 'red')        AS bans_red,
       count(*) FILTER (WHERE action = 'pick' AND won)                AS pick_wins,
       count(*) FILTER (WHERE action = 'pick' AND step BETWEEN 7 AND 12) AS first_rotation_picks,
       count(*) FILTER (WHERE action = 'pick' AND label IN ('B1', 'R1', 'R2')) AS early_picks,
       count(*) FILTER (WHERE action = 'pick' AND step >= 17)            AS late_picks
FROM d
GROUP BY champion
ORDER BY games_present DESC, champion;
