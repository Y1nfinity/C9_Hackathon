-- The team's picks in the first rotation (steps 7-12), by pick order.
SELECT drafter, champion, count(*) AS picks, count(*) FILTER (WHERE won) AS wins
FROM drafts JOIN win_games USING (game_id)
WHERE team_id = getvariable('team_id') AND action = 'pick' AND step BETWEEN 7 AND 12
GROUP BY drafter, champion
ORDER BY drafter, picks DESC, champion;
