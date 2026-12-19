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


def parse(data):
    doc = ezdxf.read(StringIO(data.decode("utf8"), newline=None))
    audit = doc.audit()
    assert not audit.errors and not audit.fixes
    assert doc.units == 4 and len(doc.modelspace()) == 20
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


if __name__ == "__main__":
    verify(Path(sys.argv[1]))
