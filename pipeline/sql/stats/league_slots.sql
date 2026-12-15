-- Picks and wins per champion per pick slot (B1-B5 first drafter, R1-R5 second drafter).
SELECT champion, label, count(*) AS picks, count(*) FILTER (WHERE won) AS wins
FROM drafts JOIN win_games USING (game_id)
WHERE action = 'pick'
GROUP BY champion, label
ORDER BY champion, label;
