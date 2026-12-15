-- DraftGraph: exploration queries for DataGrip. Run local_paths.sql and views.sql first,
-- then put the cursor in one query and press Ctrl+Enter.

-- 1. Valid finished games per league, and how often blue side wins
SELECT league, count(*) AS games,
       round(avg(CASE WHEN (team1_side = 'blue') = (winner_team_id = team1_id) THEN 1 ELSE 0 END), 3) AS blue_win_rate
FROM valid_games
GROUP BY 1 ORDER BY games DESC;

-- 2. Games per patch, newest first
SELECT patch, count(*) AS games, min(started_at)::DATE AS first_game, max(started_at)::DATE AS last_game
FROM valid_games GROUP BY 1 ORDER BY max(started_at) DESC;

-- 3. A team's player pools with inferred roles. Change the team name.
SELECT pg.player_name, pg.main_role, pg.champion, count(*) AS games, count(*) FILTER (WHERE pg.won) AS wins,
       arg_max(pg.patch, pg.patch_key) AS last_patch
FROM player_games pg JOIN teams t USING (team_id)
WHERE t.name = 'Cloud9 Kia'
GROUP BY 1, 2, 3 ORDER BY 2, 1, games DESC;

-- 4. Champion presence (picked or banned) by league, top 10, with n
SELECT league, champion, count(DISTINCT game_id) AS games_present,
       round(count(DISTINCT game_id) / any_value(league_games), 3) AS presence, any_value(league_games) AS n
FROM drafts
JOIN (SELECT league, count(*) AS league_games FROM valid_games GROUP BY 1) USING (league)
GROUP BY 1, 2
QUALIFY row_number() OVER (PARTITION BY league ORDER BY games_present DESC) <= 10
ORDER BY league, presence DESC;

-- 5. Where a champion gets picked (B1-R5) and its record in each slot. Change the champion.
SELECT label, count(*) AS picks, count(*) FILTER (WHERE won) AS wins
FROM drafts WHERE action = 'pick' AND champion = 'Azir'
GROUP BY 1 ORDER BY picks DESC;

-- 6. First Selection: how often the first-picking team is on red side, and how it does
SELECT league, count(*) AS games,
       count(*) FILTER (WHERE side = 'red') AS first_pick_on_red,
       round(avg(won::INT), 3) AS first_pick_win_rate
FROM team_games WHERE drafter = 'first'
GROUP BY 1 ORDER BY games DESC;

-- 7. One game's full draft, in order. Swap in a game_id, or use the skipped-ban example below.
SELECT d.step, d.drafter, d.side, t.name AS team, d.action, d.label, d.champion
FROM drafts d JOIN teams t USING (team_id)
WHERE d.game_id = (SELECT game_id FROM drafts GROUP BY 1 HAVING count(*) < 20 LIMIT 1)
ORDER BY d.step;

-- 8. Role inference check: players whose per-game role often differs from their main role
SELECT player_name, main_role, count(*) AS games, count(*) FILTER (WHERE game_role <> main_role) AS other_role_games
FROM player_games WHERE game_role IS NOT NULL
GROUP BY 1, 2 HAVING other_role_games > 0
ORDER BY other_role_games DESC;
