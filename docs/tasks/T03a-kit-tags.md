# T03a: Curated kit tags

**Where:** WebStorm · **Agent:** Claude Agent or Junie, **human review required** · **Status:** todo

## Goal
Fill `apps/web/src/data/kitTags.json` so the palette can filter by what champions do (dash, global, engage...). The format and the tag manager already exist (T03).

## Read first
- `apps/web/src/data/kitTags.json` (tag list and empty `champions` map), `src/data/tags.ts`
- Champions to cover: the ~130 picked at least 5 times in the data (DataGrip: `SELECT champion, count(*) FROM drafts WHERE action = 'pick' GROUP BY 1 HAVING count(*) >= 5 ORDER BY 2 DESC`)

## Build
1. For each champion, list kit tag ids under `"champions"`, keyed by display name exactly as the bundles write it ("K'Sante", "Wukong", "Renata Glasc").
2. Keep each tag factual and checkable: `dash` = has a dash, leap or blink; `global` = an ability that reaches across the map; avoid opinions ("strong", "meta").
3. A test that every key matches a champion in the bundles and every tag id exists in `tags`.

## Done when
- [ ] ~130 champions tagged; **the coach reviewed every line** (AI-written kit facts are easy to get subtly wrong)
- [ ] Test passes; palette filter shows sensible results for each tag
- [ ] `BUILD_LOG.md` and `docs/STATUS.md` updated
