"""Check an exported revision with independent CAD and PDF readers."""
import csv
import hashlib
import json
import sys
from io import BytesIO, StringIO
from pathlib import Path
from xml.etree import ElementTree
from zipfile import ZipFile

import ezdxf
from pypdf import PdfReader


def inspect(data):
    doc = ezdxf.read(StringIO(data.decode("utf-8"), newline=None))
    audit = doc.audit()
    assert not audit.errors and not audit.fixes, (audit.errors, audit.fixes)
    assert doc.units == 4 and doc.layers.get("A-GRID").is_locked()
    model = doc.modelspace()
    assert len(model) == 35 and len(model.query("ELLIPSE")) == 1
    assert [t.dxf.text for t in doc.layout().query("TEXT")] == ["Meeting"]
    outlets = {e.get_attrib("MARK").dxf.text: e for e in model.query('INSERT[name=="SOCKET"]')}
    assert sorted(outlets) == ["P01", "P02", "P03"]
    return model, outlets


def check(root):
    archive = (root / "DXF-revision.zip").read_bytes()
    with ZipFile(BytesIO(archive)) as z:
        assert z.testzip() is None and len(z.namelist()) == 10
        assert set(z.namelist()) == {"original.dxf", "revised.dxf", "overview.pdf", "original.svg",
                                     "drawing.svg", "changes.svg", "changes.csv", "issues.csv",
                                     "report.json", "NOTES.txt"}
        original, revised = z.read("original.dxf"), z.read("revised.dxf")
        assert original == Path(__file__).with_name("examples").joinpath("retrofit.dxf").read_bytes()
        assert revised == (root / "revised.dxf").read_bytes()
        before, after = original.splitlines(keepends=True), revised.splitlines(keepends=True)
        assert len(before) == len(after)
        changes = [(before[i-1].strip(), a.strip(), b.strip())
                   for i, (a, b) in enumerate(zip(before, after)) if a != b]
        assert len(changes) == 4 and changes[0] == (b"1", b"Meeting", b"Studio")
        assert all(float(b)-float(a) == -300 for _, a, b in changes[1:])
        old, prev = inspect(original)
        new, curr = inspect(revised)
        assert [e.dxf.handle for e in old] == [e.dxf.handle for e in new]
        assert [t.dxf.text for t in new.query("TEXT")] == ["Studio", "Studio B", "Store", "L02  /  OFFICE"]
        for key, obj in prev.items():
            shift = (-300, 0, 0) if key == "P03" else (0, 0, 0)
            assert tuple(curr[key].dxf.insert - obj.dxf.insert) == shift
            a, b = obj.get_attrib("MARK"), curr[key].get_attrib("MARK")
            assert tuple(b.dxf.insert - a.dxf.insert) == shift
            assert tuple(b.dxf.align_point - a.dxf.align_point) == shift
        assert tuple(curr["P03"].dxf.insert) == (10300, 6800, 0)
        pdf = z.read("overview.pdf")
        assert pdf == (root / "DXF-review.pdf").read_bytes()
        pages = PdfReader(BytesIO(pdf)).pages
        assert len(pages) == 1 and tuple(pages[0].mediabox) == (0, 0, 1191, 842)
        text = pages[0].extract_text()
        assert "Meeting" not in text and text.count("Studio") == 2 and "P03" in text
        for name in ["original", "changes", "drawing"]:
            svg = ElementTree.fromstring(z.read(name + ".svg"))
            assert len(svg.findall(".//*[@data-change]")) == (2 if name == "changes" else 0)
            assert ("Meeting" in "".join(svg.itertext())) == (name == "original")
        rows = list(csv.DictReader(StringIO(z.read("changes.csv").decode())))
        assert len(rows) == 2 and rows[0]["dx_mm"] == "-300" and rows[1]["new_text"] == "Studio"
        report = json.loads(z.read("report.json"))
        issues = list(csv.DictReader(StringIO(z.read("issues.csv").decode())))
        assert [(r["issue"], r["status"]) for r in issues] == [
            (i["id"], i["status"]) for i in report["routing"]["issues"]
        ]
        assert report["changedFields"] == 4 and report["omitted"] == {"ELLIPSE": 1}
        assert b"ELLIPSE" in z.read("NOTES.txt")
    print("Both DXFs audited cleanly. 35 objects, four changed fields, A3, SVGs and schedules verified.")
    print("SHA-256", hashlib.sha256(archive).hexdigest())


if __name__ == "__main__":
    check(Path(sys.argv[1]))
