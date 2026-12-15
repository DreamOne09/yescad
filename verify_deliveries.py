"""Optional independent readers for the four public acceptance ZIPs."""
import csv
from io import BytesIO, StringIO
import json
from pathlib import Path
import sys
from xml.etree import ElementTree
from zipfile import ZipFile

import ezdxf
from pypdf import PdfReader


def inspect(root, name, expected):
    with ZipFile(root / (name + ".zip")) as z:
        assert z.testzip() is None
        assert len(z.namelist()) == (12 if name in ("Classroom-revision", "Classroom-storage") else 8)
        files = {f: z.read(f) for f in z.namelist()}
    report = json.loads(files["report.json"])
    summary = report["delivery"]
    assert report["unit"] == "mm"
    assert len(report["seats"]) == (16 if name == "Office-16" else 18)
    assert "No elevation" in files["NOTES.txt"].decode()
    assert report["length"] == dict(zip(("power", "water", "drain"), expected))
    plan = files["drawing.plan"].decode().splitlines()
    assert f'sheet {report["width"]} {report["height"]}' in plan
    for seat in report["seats"]:
        assert plan[seat["line"] - 1].split() == ["seat", *map(str, seat["bounds"])]

    reader = PdfReader(BytesIO(files["overview.pdf"]), strict=True)
    assert len(reader.pages) == 1
    page = reader.pages[0]
    assert tuple(page.mediabox) == (0, 0, 1191, 842)
    text = page.extract_text()
    assert "YesCAD" in text
    assert "Not for construction" in text
    assert f'{report["width"] // 1000} x 9 m' in text
    assert all(note in text for note in summary["notes"])
    if name == "Classroom-storage":
        assert text.count("Storage") == 2
    svg = ElementTree.fromstring(files["drawing.svg"])
    ns = "{http://www.w3.org/2000/svg}"
    plotted = {g.attrib["data-point"]: g.find(ns + "circle").attrib
               for g in svg.iter(ns + "g") if "data-point" in g.attrib}

    doc = ezdxf.read(StringIO(files["drawing.dxf"].decode("ascii"), newline=None))
    audit = doc.audit()
    assert not audit.errors and not audit.fixes
    entities = list(doc.modelspace())
    if name == "Classroom-storage":
        edges = {frozenset(((e.dxf.start.x, e.dxf.start.y), (e.dxf.end.x, e.dxf.end.y)))
                 for e in entities if e.dxftype() == "LINE" and e.dxf.layer == "A-FURN"}
        for x in (1125, 9075):
            corners = [(x, 8400), (x + 1800, 8400), (x + 1800, 9000), (x, 9000)]
            for a, b in zip(corners, corners[1:] + corners[:1]):
                assert frozenset((a, b)) in edges
    routes = list(csv.DictReader(StringIO(files["routes.csv"].decode())))
    points = list(csv.DictReader(StringIO(files["points.csv"].decode())))
    assert len(routes) == report["links"] == len(report["routes"])
    assert len(points) == len(report["points"]) == len(plotted)
    for row, route in zip(routes, report["routes"]):
        assert (row["system"], row["from_id"], row["to_id"], row["first_axis"], int(row["length_mm"])) == (
            route["system"], route["from"], route["to"], route["first"], route["length"])
    for row, point in zip(points, report["points"]):
        key, x, y = point["id"], point["x"], point["y"]
        assert (row["id"], row["system"], int(row["x_mm"]), int(row["y_mm"]), row["connected"]) == (
            key, point["system"], x, y, "true")
        assert f'point {key} {point["system"]} {x} {y}' in plan
        assert (int(plotted[key]["cx"]), int(plotted[key]["cy"])) == (x, y)
        assert key in text.split()
    for system, layer in [("power", "E-POWER"), ("water", "P-WATER"), ("drain", "P-DRAIN")]:
        mm = sum(e.dxf.start.distance(e.dxf.end) for e in entities
                 if e.dxftype() == "LINE" and e.dxf.layer == layer)
        assert mm == report["length"][system] == sum(
            int(r["length_mm"]) for r in routes if r["system"] == system)
        assert f"{system.title()} {mm / 1000:g} m" in text
        # The water symbol uses two concentric circles per endpoint.
        circles = sorted({(e.dxf.center.x, e.dxf.center.y) for e in entities
                          if e.dxftype() == "CIRCLE" and e.dxf.layer == layer + "-PT"})
        assert circles == sorted((p["x"], p["y"]) for p in report["points"] if p["system"] == system)
    print(name, len(points), "points,", len(entities), "DXF entities,", report["length"])
    return files


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Run without -O so assertions are enabled.")
    folder = Path(sys.argv[1])
    inspect(folder, "Office-16", (48830, 3350, 2660))
    original = inspect(folder, "Classroom-18", (37246, 0, 0))
    storage = inspect(folder, "Classroom-storage", (37246, 0, 0))
    revised = inspect(folder, "Classroom-revision", (35446, 0, 0))
    assert storage["original.plan"] == original["drawing.plan"]
    assert storage["drawing.plan"].startswith(original["drawing.plan"])
    for pack, expected in [(storage, 2), (revised, 12)]:
        assert b'data-changes=' not in pack['drawing.svg']
        overlay = ElementTree.fromstring(pack["changes.svg"]).find('.//*[@data-changes="true"]')
        assert len(overlay) == expected
        diff = json.loads(pack["changes.json"])
        assert diff == json.loads(pack["report.json"])["delivery"]["revision"]
        assert diff["action"] in pack["changes.txt"].decode()
        regions = [item["bounds"] for item in diff["added"]] if "added" in diff else [
            desk[k] for desk in diff["desks"] for k in ("from", "to")]
        for rect, (x, y, u, v) in zip(overlay, regions):
            assert [int(rect.attrib[k]) for k in ("x", "y", "width", "height")] == [x, y, u-x, v-y]
    assert revised["original.plan"] == original["drawing.plan"]
    changes = json.loads(revised["changes.json"])
    assert changes == json.loads(revised["report.json"])["delivery"]["revision"]
    assert len(changes["desks"]) == len(changes["points"]) == 6
    assert changes["delta"] == {"power": -1800, "water": 0, "drain": 0}
    assert changes["action"] in revised["changes.txt"].decode()
    print("ZIP, A3 PDF, PLAN, DXF, SVG, CSV, JSON and revision checks passed.")
