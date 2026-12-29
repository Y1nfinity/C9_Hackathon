import json, shutil, sys, time
from playwright.sync_api import sync_playwright

# Builds apps/web/public/example/draftgraph-example.json by using the real app, then exporting.
# Run from the repo root after `pnpm build` and `pnpm --filter web preview --port 4173 --strictPort`:
#   pip install playwright && playwright install chromium
#   python scripts/make_example.py
#   python scripts/make_example.py [out.json]   (default: the example file itself)
# Regenerate it whenever the store format changes. The example's containers are drawn from code
# (lab/exampleCanvas); this script adds the series around them by clicking through the app.
OUT = sys.argv[1] if len(sys.argv) > 1 else "apps/web/public/example/draftgraph-example.json"

GAME1 = ["Azir", "Ambessa", "Kalista", "Corki", "Skarner", "Ahri",  # we draft first
         "Rumble", "Gnar", "Naafiri", "Xin Zhao", "Ryze", "Viktor",
         "Taliyah", "Renekton", "Sejuani", "Alistar",
         "Jhin", "Varus", "Karma", "Rakan"]
GAME2 = ["Azir", "Kalista", "Corki", "Ambessa", "Skarner", "Taliyah",  # we draft second
         "K'Sante", "Pantheon", "Ahri", "Sejuani", "Kai'Sa", "Caitlyn",
         "Renekton", "Alistar", "Braum", "Jayce",
         "Poppy", "Rell", "Aurora", "Leona"]

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 1440, "height": 900}, accept_downloads=True)
    page = ctx.new_page()
    # "Add the worked example" draws the containers, then adds the series from the old example
    # file. Blocking that file leaves just the containers, so the series is built fresh below.
    page.route("**/example/draftgraph-example.json", lambda route: route.abort())
    page.goto("http://localhost:4173/")
    page.wait_for_selector(".tl-container", timeout=20000); time.sleep(1.5)
    page.get_by_role("button", name="Start empty").click(); time.sleep(0.5)
    page.get_by_role("button", name="Help and theme").click(); time.sleep(0.3)
    page.locator("#help-menu").get_by_role("button", name="Add the worked example").click(); time.sleep(2)
    if page.locator(".container-name").count() != 4:
        raise SystemExit("the worked example didn't draw its four containers")
    page.get_by_role("tab", name="This draft").click(); time.sleep(0.3)
    page.locator(".overview button", has_text="Game 3 opening").click(); time.sleep(0.5)
    page.locator(".promote").get_by_role("button", name="Use for a game").click()
    page.locator(".promote select").nth(1).select_option("3")
    page.locator(".promote").get_by_role("button", name="Use for this game").click()
    page.get_by_role("button", name="Open in Planner").click(); time.sleep(1)
    page.get_by_role("button", name="← Game 3").click(); time.sleep(0.4)
    page.locator(".series-name").first.fill("Cloud9 vs Team Liquid, Bo3")
    page.locator(".series-setup select").nth(1).select_option("47363"); time.sleep(1)

    def enter(n, row, picks, outcome):
        page.locator(".game-tabs").get_by_role("tab", name=f"Game {n}").click(); time.sleep(0.3)
        page.locator(".advisor-options > li").nth(row).locator("button.advisor-option").click(); time.sleep(0.2)
        page.locator(".game-step", has_text="Live draft").click(); time.sleep(0.2)
        for c in picks:
            inp = page.locator(".entry-input input"); inp.fill(c); inp.press("Enter"); time.sleep(0.1)
        if page.get_by_text("Draft complete.").count() != 1:
            raise SystemExit(f"game {n}: the draft didn't complete; a champion name may not match")
        page.get_by_role("button", name=outcome).click()

    enter(1, 0, GAME1, "We won")   # blue, first
    enter(2, 3, GAME2, "We lost")  # red, second
    page.locator(".game-tabs").get_by_role("tab", name="Game 3").click(); time.sleep(0.3)
    page.locator(".advisor-options > li").nth(0).locator("button.advisor-option").click(); time.sleep(0.3)
    page.locator(".game-step", has_text="Live draft").click(); time.sleep(0.2)
    if page.get_by_text("20 champions locked by earlier games.").count() != 1:
        raise SystemExit("game 3 doesn't show 20 locked champions")
    page.get_by_role("button", name="Lab", exact=True).click(); time.sleep(0.8)
    page.get_by_role("button", name="Planner", exact=True).click(); time.sleep(0.5)
    page.get_by_role("button", name="Back up").click(); time.sleep(0.3)
    with page.expect_download() as d:
        page.get_by_role("button", name="Download backup").click()
    shutil.copy(d.value.path(), OUT)
    b.close()

data = json.load(open(OUT))
s = data["state"]
# Starting empty leaves a blank first board; the example ships only the board with its containers.
store = data["canvas"]["store"]
used = {r.get("parentId") for r in store.values() if r.get("typeName") == "shape"}
for pid in [k for k, r in store.items() if r.get("typeName") == "page" and k not in used]:
    del store[pid]
# The main line runs opening -> "Orianna first", the line the example is built around, so the
# post-series review has a real main line to hold or break.
names = {c["id"]: c["name"] for c in s["containers"].values()}
for pb in s["playbooks"].values():
    ori = next((i for i, n in names.items() if n == "Orianna first"), None)
    if ori:
        pb["mainLine"] = [pb["rootContainerId"], ori]
json.dump(data, open(OUT, "w"), separators=(",", ":"))
print("series", len(s["seriesPlans"]), "playbooks", len(s["playbooks"]), "containers", len(s["containers"]), "tokens", len(s["tokens"]), "bytes", len(json.dumps(data)))
