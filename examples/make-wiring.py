"""Build a synthetic wiring exercise from our unmodified external fixture."""
from pathlib import Path
import ezdxf

folder = Path(__file__).parent
doc = ezdxf.readfile(folder / "retrofit.dxf")
model = doc.modelspace()
for ellipse in list(model.query("ELLIPSE")):
    model.delete_entity(ellipse)
doc.layers.add("E-WIRE", color=6)
wire = {"layer": "E-WIRE"}
model.add_lwpolyline([(8450, 6000), (10600, 6000), (10600, 6800)], dxfattribs=wire)
model.add_circle((8450, 6000), 62, dxfattribs={"layer": "E-POWER"})
model.add_text("DB-1", height=175, dxfattribs={"layer": "E-IDENT"}).set_placement((7640, 5940))
# A second circuit drawn as three separate lines with shared endpoint pairs.
for a, b in [((1550, 6800), (1550, 6370)), ((1550, 6370), (4760, 6370)),
             ((4760, 6370), (4760, 6800))]:
    model.add_line(a, b, dxfattribs=wire)
doc.saveas(folder / "wiring.dxf")
