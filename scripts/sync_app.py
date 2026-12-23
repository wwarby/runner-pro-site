#!/usr/bin/env python3
"""Copies what the site and the watch must agree on out of a checkout of the app.

    python3 scripts/sync_app.py ../runner-pro

Writes assets/js/setup-code.js, assets/js/catalogue.js, assets/js/icons.js, assets/js/watches.js, _data/catalogue.json,
_data/watches.json, tests/codes.json and tests/setup-codes-*.json. All of them are generated: change the app, then run this.
"""
import json
import re
import sys
from pathlib import Path

SITE = Path(__file__).resolve().parent.parent
MADE = "// Made by scripts/sync_app.py: do not edit by hand\n"


def write(path: str, text: str) -> None:
    (SITE / path).write_text(text, encoding="utf-8")


def module(value) -> str:
    return f"{MADE}export default {json.dumps(value, ensure_ascii=False, separators=(',', ':'))};\n"


def symbols(name: str, svg: str) -> "tuple[str, str]":
    """An icon as two <symbol>s, c-<name> in colour and p-<name> plain in one colour. Black parts become the background."""
    stops = re.findall(r'stop-color="(#\w+)"', svg)
    box = re.search(r'viewBox="([^"]+)"', svg)[1]
    body = re.sub(r"<defs>.*?</defs>", "", svg, flags=re.S)
    body = re.sub(r"^.*?<svg[^>]*>|</svg>\s*$", "", body, flags=re.S).strip().replace("#000000", "var(--behind)")
    gradient = ""
    if stops:
        marks = "".join(f'<stop offset="{i / max(1, len(stops) - 1):g}" stop-color="{c}"/>' for i, c in enumerate(stops))
        gradient = (f'<linearGradient id="g-{name}" x1="0" y1="2" x2="0" y2="22" gradientUnits="userSpaceOnUse">'
                    f"{marks}</linearGradient>")
    plain = re.sub(r'(fill|stroke)="(url\(#g\)|#[0-9A-Fa-f]{3,6})"', r'\1="currentColor"', body)
    coloured = body.replace("url(#g)", f"url(#g-{name})")
    return (f'{gradient}<symbol id="c-{name}" viewBox="{box}" overflow="visible">{coloured}</symbol>'
            f'<symbol id="p-{name}" viewBox="{box}" overflow="visible">{plain}</symbol>')


def main() -> None:
    app = Path(sys.argv[1]).resolve()
    catalogue = json.loads((app / "docs/catalogue.json").read_text())
    write("assets/js/setup-code.js", (app / "web/setup-code.js").read_text())
    write("assets/js/catalogue.js", module(catalogue))
    write("_data/catalogue.json", json.dumps(catalogue, ensure_ascii=False, indent=1) + "\n")

    icons = "".join(symbols(name, (app / f"design/icons/{name}.svg").read_text()) for name in catalogue["icons"])
    write("assets/js/icons.js", module(icons))

    wanted = re.findall(r'<iq:product id="([^"]+)"', (app / "manifest.xml").read_text())
    known = {d["id"]: d for d in json.loads((app / "data/devices.json").read_text())["devices"]}
    density = json.loads((app / "data/legibility.json").read_text())["devices"]
    watches = []
    for watch in wanted:
        device = known[watch]
        pixels = int(device["screen_resolution"].split("x")[0])
        watches.append({"id": watch, "name": device["name"], "round": device["screen_shape"] == "round",
                        "mm": round(pixels / density[watch]["px_per_mm"], 1), "touch": device["touch"]})
    watches.sort(key=lambda w: w["name"].lower())
    write("assets/js/watches.js", module(watches))
    write("_data/watches.json", json.dumps(watches, ensure_ascii=False, indent=1) + "\n")

    # Codes made by the reference encoder, and the frozen ones from every release
    sys.path.insert(0, str(app / "scripts"))
    import setup_code
    write("tests/codes.json", json.dumps({name: {"code": setup_code.encode(values), "values": values}
                                          for name, values in setup_code.examples().items()}) + "\n")
    for fixture in (app / "tests/fixtures").glob("setup-codes-*.json"):
        write(f"tests/{fixture.name}", fixture.read_text())
    print(f"{len(catalogue['fields'])} fields, {len(catalogue['icons'])} icons, {len(watches)} watches")


if __name__ == "__main__":
    main()
