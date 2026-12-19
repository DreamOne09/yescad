"""Generate two synthetic R2010 coordination drawings with ezdxf."""
from pathlib import Path
import ezdxf
from ezdxf import units

folder = Path(__file__).parent
doc = ezdxf.new("R2010", units=units.MM)
for layer, color in [("A-WALL", 7), ("A-ROOM", 5), ("S-COLUMN", 30),
                     ("E-POWER", 1), ("E-WIRE", 6), ("E-PANEL", 1), ("E-IDENT", 1), ("A-GLAZ", 4)]:
    doc.layers.add(layer, color=color)
m = doc.modelspace()
def label(name, x, y, size=190, layer="A-ROOM"):
    m.add_text(name, height=size, dxfattribs={"layer": layer}).set_placement((x,y))
def line(x, y, u, v, layer="A-WALL"):
    m.add_line((x,y),(u,v),dxfattribs={"layer":layer})
def box(x, y, w, h, layer):
    m.add_lwpolyline([(x,y),(x+w,y),(x+w,y+h),(x,y+h)], close=True, dxfattribs={"layer":layer})

box(0,0,10000,6100,"A-WALL")
line(0,4200,3300,4200)
line(0,2250,4050,2250)
line(5100,2250,10000,2250)
line(4050,2250,4050,1200)
m.add_arc((4050,2250),1050,270,360,dxfattribs={"layer":"A-GLAZ"})
line(4750,5930,9400,5930,"A-GLAZ")
label("SERVICE BAY",450,5450,280)
label("L01  /  WORKSHOP",0,-570,260)
label("UTILITIES",460,1410,245)
label("PACKING",7540,1410,245)
box(6530,3820,570,800,"S-COLUMN")
label("C1",6680,4130,160,"S-COLUMN")
box(730,3080,320,640,"E-PANEL")
label("DB-1",1210,2840,180,"E-IDENT")
socket=doc.blocks.new("SOCKET")
socket.add_circle((0,0),140)
for x in (-45,45):
    socket.add_line((x,-62),(x,62))
socket.add_attdef("MARK",(205,-85),height=175,dxfattribs={"layer":"E-IDENT"})
for key,xy in [("P01",(1550,660)),("P02",(7980,660)),("P03",(8450,5200))]:
    ref=m.add_blockref("SOCKET",xy,dxfattribs={"layer":"E-POWER"})
    ref.add_auto_attribs({"MARK":key})
line(1550,660,7980,660,"E-WIRE")
wire=m.add_lwpolyline([(1050,3400),(8450,3400),(8450,5200)],dxfattribs={"layer":"E-WIRE"})
doc.saveas(folder/"routing.dxf")
# The same customer file already containing the clash, for standalone repair.
ref.dxf.insert=(6850,5200,0)
mark=ref.get_attrib("MARK")
mark.dxf.insert=(7055,5115,0)
mark.dxf.align_point=(7055,5115,0)
wire.set_points([(1050,3400),(6850,3400),(6850,5200)])
doc.saveas(folder/"conflict.dxf")
