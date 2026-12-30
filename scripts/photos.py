"""Find a freely licensed Wikimedia Commons photo for each player on the site.

Run: python3 scripts/photos.py   (writes public/photos.json)

Players are matched through Wikidata's MLB.com player ID, so two people with the
same name cannot be mixed up. Only links and credits are saved, not the images.
"""
import html
import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public/photos.json"
AGENT = {"User-Agent": "samalytics-photos/0.1"}


def ask(url, params):
    body = urllib.parse.urlencode(params).encode()
    for wait in (5, 20, 60, None):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, body, AGENT), timeout=90) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code != 429 or wait is None:
                raise
            time.sleep(max(wait, int(e.headers.get("Retry-After") or 0)))


def plain(text):
    return " ".join(html.unescape(re.sub(r"<[^>]+>", " ", text or "")).split())


def main():
    players = {}
    for name in ("pitchers", "players", "player_war"):
        for p in json.loads((ROOT / f"data/output/{name}.json").read_text()):
            if p.get("player_id"):
                players[str(p["player_id"])] = p["name"]

    files = {}
    ids = list(players)
    for i in range(0, len(ids), 200):
        values = " ".join(f'"{x}"' for x in ids[i:i + 200])
        query = f"SELECT ?id ?img WHERE {{ VALUES ?id {{ {values} }} ?p wdt:P3541 ?id; wdt:P18 ?img. }}"
        got = ask("https://query.wikidata.org/sparql", {"query": query, "format": "json"})
        for row in got["results"]["bindings"]:
            title = urllib.parse.unquote(row["img"]["value"].rsplit("/", 1)[1])
            files.setdefault(row["id"]["value"], "File:" + title.replace("_", " "))
        time.sleep(1)

    info = {}
    titles = sorted(set(files.values()))
    for i in range(0, len(titles), 40):
        got = ask("https://commons.wikimedia.org/w/api.php", {
            "action": "query", "format": "json", "formatversion": 2, "prop": "imageinfo",
            "iiprop": "url|extmetadata", "iiurlwidth": 250,
            "iiextmetadatafilter": "Artist|LicenseShortName", "titles": "|".join(titles[i:i + 40])})
        for page in got["query"]["pages"]:
            if "imageinfo" in page:
                info[page["title"]] = page["imageinfo"][0]
        time.sleep(1)

    photos = {}
    for pid, title in sorted(files.items()):
        i = info.get(title)
        if not i:
            continue
        meta = i.get("extmetadata", {})
        licence = plain(meta.get("LicenseShortName", {}).get("value"))
        if re.match(r"(CC|Public domain|No restrictions)", licence, re.I):
            photos[pid] = {"name": players[pid], "url": i["thumburl"],
                           "artist": plain(meta.get("Artist", {}).get("value"))[:80] or "unknown author",
                           "license": licence, "page": i["descriptionurl"]}
    OUT.write_text(json.dumps(photos, ensure_ascii=False, separators=(",", ":")))
    print(f"{len(photos)} of {len(players)} players have a photo")


if __name__ == "__main__":
    main()
