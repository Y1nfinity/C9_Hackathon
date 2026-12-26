# T03a: Curated kit tags

**Where:** WebStorm · **Agent:** Claude · **Status:** automated audit updates applied Dec 26; human review still to do

## What's there now
- **Source:** `data/champion_tags.json`: 29 tags on 173 champions. Edit this file, never the generated one.
- **Generated:** `apps/web/src/data/kitTags.json`, by `pnpm import-tags`.
- **In the app:** icons show core tags only. Minor tags appear in the tooltip, in "Edit tags" and in the filter. Nine of the tags are judgment calls and are marked "opinion".
- **Left out:** the source's "relations" (beats, pairs with), which are opinion too. One points to a tag that doesn't exist.

## How to review
1. Work down the table. These 60 champions make up 86% of all picks in the data, with 192 core tags between them.
2. Fix mistakes in `data/champion_tags.json`.
3. Add `"reviewed": true` next to the champion's `"name"`. The app stops showing "haven't been reviewed yet".
4. Run `pnpm import-tags`, then `pnpm test`.

The Dec 26 automated audit corrected assignments and added clear minor mechanics; no champion was marked reviewed. Alex's manual check remains pending.

## Check these first
- **The ten champions below** had no core tag, and now have the suggested ones.
- **Both Scaling and Early game:** Corki, Irelia, Kindred, Lulu, Samira, Tristana.
- **Shyvana:** Hard engage is minor. Her 2026 rework gave her ultimate a fear, so it may be core.
- **CC immunity:** Sion's ultimate counts, but Malphite's and Vi's don't. Pick one rule.

- **Fixed Dec 15:** Zilean has AoE CC (Q), and Jarvan IV's dash lists E, Q and R.

### Core tags added for the ten blank champions
Applied Dec 15, not reviewed. Each was already a minor tag; to undo one, change `"core": true` back to `false` and run `pnpm import-tags`. \* = opinion.

| Champion | Core | Why |
| --- | --- | --- |
| Aatrox | AoE CC (Q), Early game* | Knock-ups in every fight, drafted to win lane |
| Viego | Tank shred (Q), Scaling* | Percent-health hits and resets that grow with items |
| Zaahen | Scaling*, Frontline* | Sustained fighter whose stacks and revive pay off in long fights |
| Kled | Hard engage (E R), Early game* | His ultimate is a team charge, and he wants a lane lead |
| Swain | Zone control (R), Frontline* | Drains and holds ground in the middle of a fight |
| Garen | Tank shred (E R), Frontline* | Durable, with a true-damage finisher |
| Urgot | Early game*, Frontline* | Lane strength, then a durable body |
| Udyr | Early game*, Frontline* | Early tempo, then a durable body |
| Illaoi | Zone control (R), Split push* | Wins ground she has set up, best in a side lane |
| Kayn | Untargetable (R), Burst* | Hides inside a target, then kills. Depends on his form |

## Review list
Letters are the abilities behind the tag (P = passive). \* = opinion.

| Champion | Picks | Core tags | Checked |
| --- | --- | --- | --- |
| Xin Zhao | 487 | Disengage (R), Early game* | |
| Rumble | 467 | Zone control (R), Waveclear*, Early game* | |
| Ezreal | 413 | Global ult (R), Poke* | |
| Corki | 403 | Waveclear*, Poke* | |
| Azir | 394 | AoE CC (R), Disengage (R), Zone control (W R), Waveclear*, Scaling* | |
| Alistar | 384 | Hard engage (Q W), AoE CC (Q), Disengage (Q W), CC immunity (R), Frontline* | |
| Rell | 380 | Hard engage (W R), AoE CC (W R), Frontline* | |
| Rakan | 378 | Hard engage (W R), AoE CC (W R), Dash (W E), Dash-reliant (W E)*, Enabler (E) | |
| Ambessa | 370 | Hard engage (R), Pick threat (R), Dash (P), Dash-reliant (P)*, Early game* | |
| Taliyah | 368 | Anti-dash (E), Disengage (W E), Global presence (R), Zone control (E R), Waveclear*, Early game* | |
| Varus | 350 | Pick threat (R), Poke*, Tank shred (W) | |
| Vi | 344 | Hard engage (Q R), Pick threat (R), Point-and-click CC (R) | |
| Wukong | 334 | Hard engage (E R), AoE CC (R) | |
| Nautilus | 308 | Hard engage (Q R), Pick threat (Q), Point-and-click CC (P R), Early game*, Frontline* | |
| Ryze | 308 | Point-and-click CC (W), Global presence (R), Waveclear*, Scaling* | |
| K'Sante | 304 | Dash (W E R), Frontline* | |
| Pantheon | 297 | Point-and-click CC (W), Global presence (R), Early game* | |
| Sion | 295 | Hard engage (R), Waveclear*, Split push*, Frontline* | |
| Aurora | 283 | Dash (W E R) | |
| Kai'Sa | 282 | Scaling* | |
| Sejuani | 279 | Hard engage (Q R), Point-and-click CC (E), Frontline* | |
| Jayce | 272 | Waveclear*, Siege*, Poke*, Early game* | |
| Ahri | 265 | Pick threat (E), Dash (R) | |
| Jhin | 264 | Pick threat (W) | |
| Neeko | 264 | Hard engage (R), AoE CC (R) | |
| Viktor | 262 | Zone control (W R), Waveclear*, Scaling* | |
| Orianna | 248 | AoE CC (R), Zone control (Q W R), Waveclear* | |
| Renekton | 232 | Point-and-click CC (W), Dash (E), Early game* | |
| Leona | 227 | Hard engage (E R), AoE CC (R), Early game*, Frontline* | |
| Gwen | 223 | Untargetable (W), Split push*, Tank shred (P), Scaling* | |
| Braum | 221 | Disengage (Q R), Anti-projectile (E), Early game*, Frontline* | |
| Yone | 217 | AoE CC (R), Dash (Q E R) | |
| Poppy | 216 | Anti-dash (W), Disengage (E R), Isolate (R), Frontline* | |
| Skarner | 214 | Hard engage (E R), Pick threat (E R), AoE CC (R), Isolate (R), Frontline* | |
| Galio | 206 | Hard engage (E R), AoE CC (W R), Global presence (R), Frontline* | |
| Jarvan IV | 206 | Hard engage (E Q R), Dash-reliant (E Q)*, Early game* | |
| Gnar | 205 | AoE CC (R), Early game* | |
| Bard | 203 | Pick threat (Q), AoE CC (R), Disengage (R), Early game* | |
| Lucian | 200 | Early game* | |
| Miss Fortune | 198 | Zone control (R) | |
| Ashe | 187 | Hard engage (R), Pick threat (R), Global ult (R), Poke* | |
| Xayah | 180 | Untargetable (R), Waveclear* | |
| Yunara | 175 | Scaling* | |
| Annie | 165 | Hard engage (R), Point-and-click CC (Q), AoE CC (R), Burst* | |
| Maokai | 161 | Hard engage (W R), Point-and-click CC (W), AoE CC (Q R), Disengage (Q R), Frontline* | |
| Jax | 158 | Anti-auto (E), Split push*, Scaling* | |
| Aatrox | 157 | AoE CC (Q), Early game* | |
| Sivir | 156 | CC immunity (E), Waveclear*, Enabler (R) | |
| Trundle | 151 | Zone control (E), Split push*, Tank shred (R) | |
| Nocturne | 149 | Pick threat (R), Point-and-click CC (E), CC immunity (W), Global presence (R), Burst* | |
| Naafiri | 147 | Dash (E R), Burst* | |
| Sylas | 141 | Dash (E), Dash-reliant (E)* | |
| Lulu | 138 | Point-and-click CC (W), Disengage (W R), Ally save (R), Enabler (W E R) | |
| Karma | 135 | Waveclear*, Poke*, Early game*, Enabler (E) | |
| Nami | 124 | AoE CC (Q R), Disengage (Q R), Early game*, Enabler (W E) | |
| Kalista | 120 | Dash (P), Dash-reliant (P)*, Ally save (R), Objective secure (E), Early game* | |
| Renata Glasc | 119 | AoE CC (R), Disengage (R), Ally save (W), Enabler (W E) | |
| Caitlyn | 116 | Siege*, Poke*, Early game* | |
| Akali | 115 | Dash (E R), Dash-reliant (E R)*, Burst* | |
| Ornn | 100 | Hard engage (E R), AoE CC (R), Scaling*, Frontline* | |
