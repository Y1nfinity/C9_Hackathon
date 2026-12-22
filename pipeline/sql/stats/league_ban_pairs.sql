-- Two champions banned by opposite teams in the first ban phase. `expected` is how many games that
-- would happen in if each team's bans ignored the other's, since popular bans overlap anyway.
WITH bans AS (
    SELECT d.game_id, d.drafter, d.champion
    FROM drafts d JOIN win_games USING (game_id)
    WHERE d.action = 'ban' AND d.step <= 6 AND d.champion IS NOT NULL
),
n AS (SELECT count(*) AS games FROM win_games),
k AS (
    SELECT champion,
           count(*) FILTER (WHERE drafter = 'first')  AS by_first,
           count(*) FILTER (WHERE drafter = 'second') AS by_second
    FROM bans GROUP BY champion
),
pairs AS (
    SELECT least(x.champion, y.champion) AS a, greatest(x.champion, y.champion) AS b, count(*) AS together
    FROM bans x JOIN bans y ON y.game_id = x.game_id AND x.drafter = 'first' AND y.drafter = 'second'
    GROUP BY 1, 2
)
SELECT p.a, p.b, p.together,
       (ka.by_first * kb.by_second + ka.by_second * kb.by_first) / n.games AS expected
FROM pairs p JOIN k ka ON ka.champion = p.a JOIN k kb ON kb.champion = p.b CROSS JOIN n
WHERE p.together >= getvariable('min_pair_games')
ORDER BY p.together DESC, p.a, p.b;
