# Stats queries

Each file is one query used by `pipeline.build_bundles`. They all read a table `win_games(game_id)`:
the games in the stat window. Team queries also read the variable `team_id`.

To run one in DataGrip, after `local_paths.sql` and `views.sql`:

```sql
CREATE OR REPLACE TEMP TABLE win_games AS
SELECT game_id FROM valid_games WHERE league = 'LCS' AND patch IN ('16.15', '16.16', '16.17');
SET VARIABLE team_id = '<team id from the teams view>';
```

Every count here is an aggregate. Never add a query that returns one row per game.
