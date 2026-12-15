-- Picks per champion per role, using the role inferred for that player in that game.
SELECT d.champion, pg.game_role AS role, count(*) AS picks
FROM drafts d
JOIN win_games USING (game_id)
JOIN player_games pg ON pg.game_id = d.game_id AND pg.team_id = d.team_id AND pg.champion = d.champion
WHERE d.action = 'pick' AND pg.game_role IS NOT NULL
GROUP BY d.champion, pg.game_role
ORDER BY d.champion, picks DESC;
