"""Optional external CAD fixture generator. No client data. Requires ezdxf."""
from pathlib import Path
import ezdxf
from ezdxf import units

doc = ezdxf.new('R2010', units=units.MM)
for layer, color in [('A-WALL', 7), ('A-GLAZ', 4), ('A-ROOM', 5), ('A-FURN', 8),
                     ('E-POWER', 1), ('E-IDENT', 1), ('HVAC', 3), ('A-GRID', 8)]:
    doc.layers.add(layer, color=color)
doc.layers.get('A-GRID').lock()
m = doc.modelspace()
def line(a, b, layer='A-WALL'):
    m.add_line(a, b, dxfattribs={'layer':layer})
def box(x,y,w,h,layer='A-FURN'):
    m.add_lwpolyline([(x,y),(x+w,y),(x+w,y+h),(x,y+h)],close=True,dxfattribs={'layer':layer})
def text(s,x,y,h=260):
    m.add_text(s,height=h,dxfattribs={'layer':'A-ROOM'}).set_placement((x,y))

for x in (0,7200,12000):
    line((x,0),(x,7600))
for x,u in ((0,800),(1800,8500),(9500,12000)):
    line((x,0),(u,0))
line((0,7600),(12000,7600))
for x in (800,8500):
    line((x,0),(x,1000))
    m.add_arc((x,0),1000,0,90,dxfattribs={'layer':'A-GLAZ'})
line((7200,3250),(12000,3250))
line((1200,7420),(5900,7420),'A-GLAZ')
line((8200,7420),(10900,7420),'A-GLAZ')
text("Meeting",2600,5630,360)
text("Studio B",8570,5320,360)
text("Store",8800,1520,320)
text("L02  /  OFFICE",0,-870,260)
for x in (2200,3200,4200):
    for y in (2250,4200):
        m.add_circle((x+300,y),250,dxfattribs={'layer':'A-FURN'})
box(1800,2600,3600,1250)
for x in (8200,9700):
    box(x,3720,1240,790)
box(10000,300,1450,620)
block=doc.blocks.new(name='SOCKET')
block.add_circle((0,0),162)
for x in (-50,50):
    block.add_line((x,-64),(x,64))
block.add_attdef('MARK',(235,-90),height=185,dxfattribs={'layer':'E-IDENT'})
for i,(x,y) in enumerate([(1550,6800),(4760,6800),(10600,6800)],1):
    ref=m.add_blockref('SOCKET',(x,y), dxfattribs={'layer':'E-POWER'})
    ref.add_auto_attribs({'MARK':f'P0{i}'})
for x in (800,6340):
    m.add_circle((x,3800),150,dxfattribs={'layer':'HVAC'})
line((0,-260),(12000,-260),'A-GRID')
# An unsupported object and another label in paper space must survive edits.
m.add_ellipse((5800,950),major_axis=(510,0),ratio=0.42,dxfattribs={'layer':'A-FURN'})
doc.layout().add_text('Meeting',height=4).set_placement((12,12))
doc.saveas(Path(__file__).with_name('retrofit.dxf'))
