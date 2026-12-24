import json, shutil, time
from playwright.sync_api import sync_playwright

# Builds apps/web/public/example/draftgraph-example.json by using the real app, then exporting.
# Run from the repo root after `pnpm build` and `pnpm --filter web preview --port 4173 --strictPort`:
#   pip install playwright && playwright install chromium
#   python scripts/make_example.py
# Regenerate it whenever the store format changes.
OUT = "apps/web/public/example/draftgraph-example.json"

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
    page.goto("http://localhost:4173/")
    page.wait_for_selector(".tl-container", timeout=20000); time.sleep(1.5)
    page.get_by_role("button", name="Start empty").click()
    page.get_by_role("tab", name="Reading").click()
    page.get_by_role("button", name="Add the example canvas").click(); time.sleep(1.5)
    page.locator(".overview button", has_text="Game 3 opening").click(); time.sleep(0.5)
    page.get_by_role("button", name="Promote to a playbook").click()
    page.locator(".promote select").nth(1).select_option("3")
    page.locator(".promote").get_by_role("button", name="Promote", exact=True).click()
    page.get_by_role("button", name="Open in Planner").click(); time.sleep(1)
    page.get_by_role("button", name="← Game 3").click(); time.sleep(0.4)
    page.locator(".series-name").first.fill("Cloud9 vs Team Liquid, Bo3")
    page.locator(".series-setup select").nth(1).select_option("47363"); time.sleep(1)

    def enter(n, row, picks, outcome):
        page.get_by_role("tab", name=f"Game {n}").click(); time.sleep(0.3)
        page.locator(".advisor tbody tr").nth(row).get_by_role("button", name="choose").click(); time.sleep(0.2)
        for c in picks:
            inp = page.locator(".entry-input input"); inp.fill(c); inp.press("Enter"); time.sleep(0.1)
        if page.get_by_text("Draft complete.").count() != 1:
            raise SystemExit(f"game {n}: the draft didn't complete; a champion name may not match")
        page.get_by_role("button", name=outcome).click()

    enter(1, 0, GAME1, "We won")   # blue, first
    enter(2, 3, GAME2, "We lost")  # red, second
    page.get_by_role("tab", name="Game 3").click(); time.sleep(0.3)
    page.locator(".advisor tbody tr").nth(0).get_by_role("button", name="choose").click(); time.sleep(0.3)
    if page.get_by_text("20 champions locked by earlier games.").count() != 1:
        raise SystemExit("game 3 doesn't show 20 locked champions")
    page.get_by_role("button", name="Lab", exact=True).click(); time.sleep(0.8)
    page.get_by_role("button", name="Planner", exact=True).click(); time.sleep(0.5)
    with page.expect_download() as d:
        page.get_by_role("button", name="Export").click()
    shutil.copy(d.value.path(), OUT)
    b.close()

data = json.load(open(OUT))
s = data["state"]
# The main line runs opening -> "Orianna first", the line the example is built around, so the
# post-series review has a real main line to hold or break.
names = {c["id"]: c["name"] for c in s["containers"].values()}
for pb in s["playbooks"].values():
    ori = next((i for i, n in names.items() if n == "Orianna first"), None)
    if ori:
        pb["mainLine"] = [pb["rootContainerId"], ori]
json.dump(data, open(OUT, "w"), separators=(",", ":"))
print("series", len(s["seriesPlans"]), "playbooks", len(s["playbooks"]), "containers", len(s["containers"]), "tokens", len(s["tokens"]), "bytes", len(json.dumps(data)))
