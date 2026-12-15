-- Bans by the team ("by") and by its opponents against it ("against"), split by the team's side.
SELECT CASE WHEN d.team_id = getvariable('team_id') THEN 'by' ELSE 'against' END AS direction,
       tg.side AS team_side, d.champion, count(*) AS bans
FROM drafts d
JOIN win_games USING (game_id)
JOIN team_games tg ON tg.game_id = d.game_id AND tg.team_id = getvariable('team_id')
WHERE d.action = 'ban' AND d.champion IS NOT NULL
GROUP BY 1, 2, 3
ORDER BY direction, team_side, bans DESC, champion;
