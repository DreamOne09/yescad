"""Build the synthetic four-bay DXF used by the issue navigator."""
from pathlib import Path
import ezdxf
from ezdxf import units

doc = ezdxf.new("R2010", units=units.MM)
for layer, color in [("A-WALL", 7), ("A-ROOM", 5), ("S-COLUMN", 30), ("X13", 30),
                     ("E-POWER", 1), ("E-WIRE", 6), ("E-IDENT", 1)]:
    doc.layers.add(layer, color=color)
m = doc.modelspace()

def label(name, x, y, size=165):
    m.add_text(name, height=size, dxfattribs={"layer":"A-ROOM"}).set_placement((x,y))

def box(x, y, w, h, layer):
    m.add_lwpolyline([(x,y),(x+w,y),(x+w,y+h),(x,y+h)], close=True, dxfattribs={"layer":layer})

def socket(i, x, y):
    ref = m.add_blockref("SOCKET", (x,y), dxfattribs={"layer":"E-POWER"})
    ref.add_auto_attribs({"MARK":f"P0{i}"})

sym = doc.blocks.new("SOCKET")
sym.add_circle((0,0),125)
for x in (-40,40):
    sym.add_line((x,-55),(x,55))
sym.add_attdef("MARK",(190,-70),height=165,dxfattribs={"layer":"E-IDENT"})
box(0,0,11000,6800,"A-WALL")
for i,x in enumerate([3850,6250,5030,7440],1):
    y = 7500-1500*i
    label(f"DB-{i}",335,y-80)
    label(f"C{i}",x-125,y+425)
    box(x-260,y-290,520,580,"S-COLUMN")
    socket(i,9520,y)
    m.add_lwpolyline([(1150,y),(9520,y)],dxfattribs={"layer":"E-WIRE"})
    if i<4:
        m.add_line((0,y-750),(11000,y-750),dxfattribs={"layer":"A-WALL"})
box(2600,1245,490,510,"X13")
label("X13",2660,1890)
socket(5,9520,530)
m.add_arc((1230,330),320,0,90,dxfattribs={"layer":"E-WIRE"})
label("L02  /  SERVICE BAYS",0,-560,260)
doc.saveas(Path(__file__).with_name("audit.dxf"))
