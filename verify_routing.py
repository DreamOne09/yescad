"""Read actual exported DXF paths independently with ezdxf and validate A3 output."""
import csv
import json
import sys
from io import StringIO, BytesIO
from math import dist
from pathlib import Path
from xml.etree import ElementTree as XML
from zipfile import ZipFile

import ezdxf
from pypdf import PdfReader


def parse(data, expected=20):
    doc = ezdxf.read(StringIO(data.decode("utf8"), newline=None))
    audit = doc.audit()
    assert not audit.errors and not audit.fixes
    assert doc.units == 4 and len(doc.modelspace()) == expected
    return doc.modelspace()


def path_of(model):
    (wire,) = model.query('LWPOLYLINE[layer=="E-WIRE"]')
    return [tuple(p) for p in wire.get_points("xy")]


def intersects(path, box):
    left, bottom, right, top = box
    for (x, y), (u, v) in zip(path, path[1:]):
        assert x == u or y == v
        if max(x, u) >= left and min(x, u) <= right and max(y, v) >= bottom and min(y, v) <= top:
            return True
    return False


def verify(root):
    for name, fixture in [("Routing", "routing"), ("Repair", "conflict")]:
        with ZipFile(root / f"{name}.zip") as z:
            assert z.testzip() is None
            original = z.read("original.dxf")
            assert original == Path(__file__).with_name("examples").joinpath(fixture + ".dxf").read_bytes()
            old = parse(original)
            new = parse(z.read("revised.dxf"))
            assert [(e.dxf.handle, e.dxf.layer, e.dxftype()) for e in old] == [
                (e.dxf.handle, e.dxf.layer, e.dxftype()) for e in new]
            (column,) = new.query('LWPOLYLINE[layer=="S-COLUMN"]')
            bounds = column.get_points("xy")
            xs, ys = zip(*bounds)
            keepout = (min(xs)-50, min(ys)-50, max(xs)+50, max(ys)+50)
            assert keepout == (6480, 3770, 7150, 4670)
            before, after = path_of(old), path_of(new)
            assert intersects(before, keepout) == (name == "Repair")
            assert not intersects(after, keepout)
            assert after == [(1050, 3400), (6479, 3400), (6479, 5200), (6850, 5200)]
            assert sum(dist(a, b) for a, b in zip(after, after[1:])) == 7600
            assert min(xs)-after[1][0] == 51
            assert after[0] == before[0]
            original_objects = {e.dxf.handle: e for e in old}
            for entity in new:
                if entity.dxftype() == "INSERT" and entity.get_attrib("MARK").dxf.text == "P03":
                    assert tuple(entity.dxf.insert)[:2] == after[-1]
                    assert tuple(entity.get_attrib("MARK").dxf.insert)[:2] == (7055, 5115)
                elif entity.dxftype() != "LWPOLYLINE" or entity.dxf.layer != "E-WIRE":
                    prev = original_objects[entity.dxf.handle]
                    assert entity.dxfattribs() == prev.dxfattribs()
                    if entity.dxftype() == "LWPOLYLINE":
                        assert prev.get_points() == entity.get_points()
            report = json.loads(z.read("report.json"))["routing"]
            assert report["conflicts"] == [] and report["skipped"] == []
            assert len(report["detected"]) == len(report["repairs"]) == 1
            assert intersects(report["repairs"][0]["candidate"], keepout)
            assert report["repairs"][0]["path"] == [list(p) for p in after]
            rows = list(csv.DictReader(StringIO(z.read("wiring.csv").decode())))
            assert len(rows) == 1 and rows[0]["after_mm"] == "7600"
            assert rows[0]["before_mm"] == ("9200" if name == "Routing" else "7600")
            for view in ["original", "conflict", "changes", "drawing"]:
                svg = XML.fromstring(z.read(view + ".svg"))
                assert "C1" in "".join(svg.itertext())
                if view == "conflict":
                    assert svg.find(".//*[@data-change='E20']").attrib["stroke"] == "#cf3b18"
            pages = PdfReader(BytesIO(z.read("overview.pdf"))).pages
            assert len(pages) == 1 and tuple(pages[0].mediabox) == (0, 0, 1191, 842)
            assert all(label in pages[0].extract_text() for label in ["P03", "C1", "DB-1"])
            if name == "Routing":
                assert (root / "routed.dxf").read_bytes() == z.read("revised.dxf")
                assert (root / "Routing-review.pdf").read_bytes() == z.read("overview.pdf")
            print(name, "20 objects, 7600 mm, C1 gap 51 mm, no CAD audit errors, overlays and PDF verified.")


def verify_audit(root):
    with ZipFile(root / "Audit.zip") as z:
        assert z.testzip() is None
        assert z.read("original.dxf") == Path(__file__).with_name("examples").joinpath("audit.dxf").read_bytes()
        before = parse(z.read("original.dxf"), 29)
        after = parse(z.read("revised.dxf"), 29)
        assert z.read("revised.dxf") == (root / "audited.dxf").read_bytes()
        assert z.read("issues.csv") == (root / "issues.csv").read_bytes()
        assert z.read("overview.pdf") == (root / "Audit-review.pdf").read_bytes()
        boxes = []
        for old, new in zip(before, after):
            assert (old.dxf.handle, old.dxf.layer, old.dxftype()) == (new.dxf.handle, new.dxf.layer, new.dxftype())
            if old.dxf.layer == "E-WIRE" and old.dxftype() == "LWPOLYLINE":
                continue
            assert old.dxfattribs() == new.dxfattribs()
            if new.dxftype() == "LWPOLYLINE":
                assert old.get_points() == new.get_points()
            if new.dxf.layer in ("S-COLUMN", "X13"):
                xs, ys = zip(*new.get_points("xy"))
                boxes.append((min(xs)-50, min(ys)-50, max(xs)+50, max(ys)+50))
        assert len(boxes) == 5
        paths = lambda model: [list(w.get_points("xy")) for w in model.query('LWPOLYLINE[layer=="E-WIRE"]')]
        a, b = paths(before), paths(after)
        assert len(a) == len(b) == 4
        assert all((p[0], p[-1]) == (q[0], q[-1]) for p, q in zip(a, b))
        assert sum(intersects(p, box) for p in a for box in boxes) == 5
        assert not any(intersects(p, box) for p in b for box in boxes)
        rows = list(csv.DictReader(StringIO(z.read("issues.csv").decode())))
        assert len(rows) == 7 and [r["status"] for r in rows] == ["fixed"] * 5 + ["review", "skipped"]
        assert [r["gap_mm"] for r in rows[:5]] == ["51"] * 4 + ["86"]
        assert rows[-2]["label"] == "P05" and rows[-1]["reason"] == "ARC"
        page, = PdfReader(BytesIO(z.read("overview.pdf"))).pages
        assert all(s in page.extract_text() for s in ["P05", "X13", "5 fixed", "0 open", "1 to review", "1 unchecked"])
        print("Audit verified, 29 objects, 4 pairs of fixed terminals, 5 clashes cleared, 2 follow-ups.")


if __name__ == "__main__":
    verify(Path(sys.argv[1]))
    verify_audit(Path(sys.argv[1]))
