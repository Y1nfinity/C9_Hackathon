-- DraftGraph shared views. The same file runs in Python (pipeline/src/pipeline/db.py) and in
-- DataGrip, so a query checked in one gives the same answer in the other.
--
-- Two DuckDB variables must be set first (forward slashes, no trailing slash):
--   SET VARIABLE data_dir    = 'C:/Users/azhao/stl-hackathon-2026-grid-starter';
--   SET VARIABLE derived_dir = 'C:/Users/azhao/C9_Hackathon/data/derived';
-- Python sets them from config.py. In DataGrip, run local_paths.sql (copy local_paths.example.sql).
-- Views store queries only; the licensed files stay where they are.

-- ---- GRID metadata -----------------------------------------------------------------------

CREATE OR REPLACE VIEW series AS
SELECT *, split_part(event, ' - ', 1) AS league
FROM read_csv(getvariable('data_dir') || '/lol/series.csv',
              auto_detect = true, types = {'series_id': 'VARCHAR'});

CREATE OR REPLACE VIEW games AS
SELECT * FROM read_csv(getvariable('data_dir') || '/meta/games.csv',
              auto_detect = true,
              types = {'series_id': 'VARCHAR', 'game_id': 'VARCHAR', 'patch': 'VARCHAR',
                       'winner_team_id': 'VARCHAR', 'team1_id': 'VARCHAR', 'team2_id': 'VARCHAR'})
WHERE title = 'lol';

-- Names are trimmed: some have stray spaces (e.g. "Loki ").
CREATE OR REPLACE VIEW rosters AS
SELECT * REPLACE (trim(player_name) AS player_name, trim(team_name) AS team_name,
                  trim(character_name) AS character_name)
FROM read_csv(getvariable('data_dir') || '/meta/rosters.csv',
              auto_detect = true,
              types = {'series_id': 'VARCHAR', 'game_id': 'VARCHAR', 'team_id': 'VARCHAR',
                       'player_id': 'VARCHAR'})
WHERE title = 'lol';

CREATE OR REPLACE VIEW teams AS
SELECT * REPLACE (trim(name) AS name)
FROM read_csv(getvariable('data_dir') || '/meta/teams.csv',
              auto_detect = true, types = {'team_id': 'VARCHAR'})
WHERE title = 'lol';

CREATE OR REPLACE VIEW players AS
SELECT * REPLACE (trim(name) AS name)
FROM read_csv(getvariable('data_dir') || '/meta/players.csv',
              auto_detect = true,
              types = {'player_id': 'VARCHAR', 'latest_team_id': 'VARCHAR', 'team_ids': 'VARCHAR'})
WHERE title = 'lol';

-- ---- Local extracts (pipeline.export_drafts) ----------------------------------------------

CREATE OR REPLACE VIEW draft_actions AS
SELECT * FROM read_parquet(getvariable('derived_dir') || '/draft_actions.parquet');

CREATE OR REPLACE VIEW game_players AS
SELECT * FROM read_parquet(getvariable('derived_dir') || '/game_players.parquet');

-- ---- Analysis views ----------------------------------------------------------------------

-- Valid, finished games with league and a patch sort key (16.10 sorts after 16.9).
CREATE OR REPLACE VIEW valid_games AS
SELECT g.*, s.league, s.event, s.stage,
       split_part(g.patch, '.', 1)::INT * 100 + split_part(g.patch, '.', 2)::INT AS patch_key
FROM games g JOIN series s USING (series_id)
WHERE g.session_valid AND g.finished;

-- One row per team per valid game: side, drafter (first/second pick), result.
CREATE OR REPLACE VIEW team_games AS
WITH first_pick AS (
    SELECT game_id, team_id AS first_team_id FROM draft_actions WHERE step = 7
)
SELECT g.game_id, g.series_id, g.league, g.patch, g.patch_key, g.game_number, g.started_at,
       t.team_id, t.side,
       CASE WHEN t.team_id = f.first_team_id THEN 'first' ELSE 'second' END AS drafter,
       (t.team_id = g.winner_team_id) AS won
FROM valid_games g
JOIN first_pick f USING (game_id)
CROSS JOIN LATERAL (VALUES (g.team1_id, g.team1_side), (g.team2_id, g.team2_side)) AS t(team_id, side);

-- Every pick and ban in valid games, with context and the B1-R5 label for picks.
-- `step` is the real draft step (GRID drops skipped bans, so `sequence` is not the step).
CREATE OR REPLACE VIEW drafts AS
SELECT a.game_id, a.step, a.drafter, a.action, a.team_id, a.champion, a.alignment,
       tg.series_id, tg.league, tg.patch, tg.patch_key, tg.game_number, tg.side, tg.won,
       CASE WHEN a.action = 'pick'
            THEN (CASE a.drafter WHEN 'first' THEN 'B' ELSE 'R' END)
                 || row_number() OVER (PARTITION BY a.game_id, a.drafter, a.action ORDER BY a.step)
       END AS label
FROM draft_actions a
JOIN team_games tg ON tg.game_id = a.game_id AND tg.team_id = a.team_id
WHERE a.step IS NOT NULL;

-- Each player's main role: the role they were inferred to play most often.
CREATE OR REPLACE VIEW player_roles AS
SELECT player_id,
       arg_max(role, n) AS main_role,
       max(n) / sum(n) AS main_role_share,
       sum(n)::INT AS games_with_role
FROM (SELECT player_id, role, count(*) AS n FROM game_players WHERE role IS NOT NULL GROUP BY 1, 2)
GROUP BY 1;

-- Players per valid game: champion from rosters.csv (complete), role inferred from game signals.
CREATE OR REPLACE VIEW player_games AS
SELECT r.game_id, r.team_id, r.player_id, r.player_name, r.character_name AS champion,
       gp.role AS game_role, pr.main_role,
       tg.league, tg.patch, tg.patch_key, tg.side, tg.drafter, tg.won, tg.started_at
FROM rosters r
JOIN team_games tg ON tg.game_id = r.game_id AND tg.team_id = r.team_id
LEFT JOIN game_players gp ON gp.game_id = r.game_id AND gp.player_id = r.player_id
LEFT JOIN player_roles pr ON pr.player_id = r.player_id
WHERE r.participation_status = 'active';
