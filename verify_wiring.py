"""Reopen both delivered wiring revisions independently of the YesCAD engine."""
from pathlib import Path
from io import BytesIO, StringIO
from math import dist
from zipfile import ZipFile
from xml.etree import ElementTree
import csv
import hashlib
import json
import sys

import ezdxf
from pypdf import PdfReader


def inspect(data, xy, mm):
    doc = ezdxf.read(StringIO(data.decode("utf8"), newline=None))
    audit = doc.audit()
    assert not audit.errors and not audit.fixes
    m = doc.modelspace()
    assert doc.units == 4 and len(m) == 40 and doc.layers.get("A-GRID").is_locked()
    sockets = {s.get_attrib("MARK").dxf.text: s for s in m.query('INSERT[name=="SOCKET"]')}
    point = sockets["P03"]
    assert tuple(point.dxf.insert) == (*xy, 0)
    tag = point.get_attrib("MARK")
    assert tuple(tag.dxf.insert) == tuple(tag.dxf.align_point) == (xy[0]+235, xy[1]-90, 0)
    assert tuple(sockets["P01"].dxf.insert) == (1550, 6800, 0)
    assert tuple(sockets["P02"].dxf.insert) == (4760, 6800, 0)
    lines = m.query('LINE[layer=="E-WIRE"]')
    assert len(lines) == 3 and sum(dist(e.dxf.start, e.dxf.end) for e in lines) == 4070
    cables = m.query('LWPOLYLINE[layer=="E-WIRE"]')
    assert len(cables) == 1
    path = cables[0].get_points("xy")
    assert path == [(8450, 6000), (xy[0], 6000), xy]
    assert sum(dist(a, b) for a, b in zip(path, path[1:])) == mm
    assert tuple(point.dxf.insert)[:2] == path[-1]
    return [e.dxf.handle for e in m]


def verify(root):
    base = Path(__file__).with_name("examples").joinpath("wiring.dxf").read_bytes()
    handles = inspect(base, (10600, 6800), 2950)
    previous = base
    for index, xy, old, new, fields in [(1, (10300, 6800), 2950, 2650, 5), (2, (10300, 6750), 2650, 2600, 4)]:
        name = f"Wiring-R{index:02}.zip"
        archive = (root / name).read_bytes()
        with ZipFile(BytesIO(archive)) as z:
            assert z.testzip() is None
            assert z.read("original.dxf") == previous
            revised = z.read("revised.dxf")
            assert inspect(revised, xy, new) == handles
            a, b = previous.splitlines(keepends=True), revised.splitlines(keepends=True)
            assert len(a) == len(b)
            changed = [i for i in range(len(a)) if a[i] != b[i]]
            assert len(changed) == fields
            assert all(a[i-1].strip() in ((b"10", b"11") if index == 1 else (b"20", b"21")) for i in changed)
            assert all(float(b[i])-float(a[i]) == new-old for i in changed)
            report = json.loads(z.read("report.json"))
            assert report["revision"] == index and not report["omitted"] and not report["unmatched"]
            assert report["changes"][0]["to"] == list(xy)
            assert report["wires"][0]["after"][-1] == list(xy)
            rows = list(csv.DictReader(StringIO(z.read("wiring.csv").decode())))
            assert len(rows) == 1 and rows[0]["outlets"] == report["focus"]
            assert [int(rows[0][k]) for k in ["before_mm", "after_mm", "delta_mm"]] == [old, new, new-old]
            svg = ElementTree.fromstring(z.read("changes.svg"))
            assert {r.attrib["data-change"] for r in svg.findall(".//*[@data-change]")} == {"E31", "E35"}
            pdf = z.read("overview.pdf")
            page = PdfReader(BytesIO(pdf)).pages[0]
            assert tuple(page.mediabox) == (0, 0, 1191, 842)
            assert {"DB-1", "P03"} <= set(page.extract_text().split())
            if index == 2:
                assert z.read("initial.dxf") == base
                assert [r["wires"][0]["deltaMm"] for r in json.loads(z.read("history.json"))] == [-300, -50]
                assert revised == (root / "wiring-revised.dxf").read_bytes()
                assert pdf == (root / "Wiring-review.pdf").read_bytes()
            previous = revised
        print(name, "P03", xy, old, "->", new, "mm", hashlib.sha256(archive).hexdigest())


if __name__ == "__main__":
    verify(Path(sys.argv[1]))
