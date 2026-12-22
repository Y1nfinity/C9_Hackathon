-- Two champions picked by the same team in the same game. With the team_id variable set, only that
-- team's pairs; with it NULL, every team's.
WITH picks AS (
    SELECT d.game_id, d.team_id, d.champion
    FROM drafts d JOIN win_games USING (game_id)
    WHERE d.action = 'pick' AND d.champion IS NOT NULL
      AND (getvariable('team_id') IS NULL OR d.team_id = getvariable('team_id'))
)
SELECT a.champion AS a, b.champion AS b, count(*) AS together
FROM picks a
JOIN picks b ON b.game_id = a.game_id AND b.team_id = a.team_id AND a.champion < b.champion
GROUP BY a.champion, b.champion
HAVING count(*) >= getvariable('min_pair_games')
ORDER BY together DESC, a, b;
