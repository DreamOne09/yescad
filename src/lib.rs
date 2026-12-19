pub mod dxf;
mod render;
pub mod route;
pub mod wire;
use render::Drawing;
use std::collections::{BTreeMap, BTreeSet};
use std::fmt::Write;
type Pos = (i32, i32);
type Check<T> = Result<T, &'static str>;
const SYSTEMS: [&str; 3] = ["power", "water", "drain"];
struct Point {
    system: usize,
    pos: Pos,
    line: usize,
}
struct Sheet<'a> {
    size: Pos,
    items: Drawing,
    points: BTreeMap<&'a str, Point>,
    ids: BTreeSet<&'a str>,
    links: BTreeSet<(&'a str, &'a str)>,
    routes: Vec<String>,
    seats: Vec<String>,
    objects: Vec<String>,
    tags: Vec<String>,
    totals: [i64; 3],
}
fn number(s: &str) -> Check<i32> {
    s.parse::<i32>()
        .ok()
        .filter(|x| (0..=100000).contains(x))
        .ok_or("Expected an integer in millimetres (0 to 100000)")
}
fn position(x: &str, y: &str, (w, h): Pos) -> Check<Pos> {
    let p = (number(x)?, number(y)?);
    if p.0 > w || p.1 > h {
        return Err("Coordinate outside the sheet");
    }
    Ok(p)
}
impl<'a> Sheet<'a> {
    fn bounds(&mut self, kind: &str, line: usize, (x, y): Pos, (u, v): Pos) {
        self.objects.push(format!(
            r#"{{"kind":"{kind}","line":{line},"bounds":[{},{},{},{}]}}"#,
            x.min(u),
            y.min(v),
            x.max(u),
            y.max(v)
        ));
    }
    fn id(&mut self, s: &'a str) -> Check<()> {
        if s.is_empty()
            || s.len() > 12
            || !s
                .bytes()
                .all(|c| c.is_ascii_alphanumeric() || c == b'-' || c == b'_')
        {
            return Err("IDs must contain 1 to 12 ASCII letters, digits, underscores or hyphens");
        }
        if !self.ids.insert(s) {
            return Err("Duplicate ID");
        }
        Ok(())
    }
    fn parse(&mut self, line: usize, fields: &[&'a str]) -> Check<()> {
        if self.size.0 == 0 && fields[0] != "sheet" {
            return Err("Start with sheet width height");
        }
        let pos = |x: &str, y: &str| position(x, y, self.size);
        match *fields {
            ["sheet", w, h] => {
                if self.size.0 != 0 {
                    return Err("Only one sheet is allowed");
                }
                let (w, h) = (number(w)?, number(h)?);
                if w < 1000 || h < 1000 {
                    return Err("Sheet width and height must be at least 1000 mm");
                }
                self.size = (w, h);
                self.items = Drawing::new(w, h);
            }
            [kind @ ("wall" | "window" | "box" | "desk" | "seat"), x, y, u, v] => {
                let a = pos(x, y)?;
                let b = pos(u, v)?;
                if kind != "seat" {
                    self.bounds(kind, line, a, b);
                }
                if kind == "wall" || kind == "window" {
                    if (a.0 == b.0) == (a.1 == b.1) {
                        return Err(
                            "Walls and windows must be horizontal or vertical with nonzero length",
                        );
                    }
                    self.items.wall(a, b, kind == "window")
                } else {
                    if a.0 >= b.0 || a.1 >= b.1 {
                        return Err("Expected bottom left followed by top right");
                    }
                    if kind == "seat" {
                        self.seats.push(format!(
                            r#"{{"line":{line},"bounds":[{},{},{},{}]}}"#,
                            a.0, a.1, b.0, b.1
                        ));
                        self.items.seat(a, b);
                    } else {
                        self.items.furniture(a, b, kind == "desk")
                    }
                }
            }
            ["door", x, y, r, orientation] => {
                let (x, y) = pos(x, y)?;
                let r = number(r)?;
                if r == 0 || x + r > self.size.0 || y + r > self.size.1 {
                    return Err("Invalid door swing or radius outside sheet");
                }
                if !matches!(orientation, "NE" | "EN") {
                    return Err("Use NE or EN for door orientation");
                }
                self.bounds("door", line, (x, y), (x + r, y + r));
                self.items.door((x, y), r, orientation == "NE")
            }
            ["tag", x, y, id, label] => {
                let a = pos(x, y)?;
                self.id(id)?;
                if label.chars().count() > 24
                    || !label
                        .chars()
                        .all(|c| c.is_alphanumeric() || "-_".contains(c))
                {
                    return Err("Use up to 24 letters, digits, hyphens or underscores for a label");
                }
                // Both strings use the restricted identifier/label alphabets above.
                self.tags.push(format!(
                    r#"{{"id":"{id}","label":"{label}","line":{line},"x":{},"y":{}}}"#,
                    a.0, a.1
                ));
                self.items.tag(a, id, label)
            }
            ["point", id, system, x, y] => {
                let p = pos(x, y)?;
                self.id(id)?;
                let system = SYSTEMS
                    .iter()
                    .position(|s| *s == system)
                    .ok_or("System must be power, water or drain")?;
                if self.points.values().any(|node| node.pos == p) {
                    return Err("Two points cannot occupy the same position");
                }
                self.points.insert(
                    id,
                    Point {
                        pos: p,
                        system,
                        line,
                    },
                );
            }
            ["link", a, b, axis] => {
                if a == b {
                    return Err("A point cannot link to itself");
                }
                if !self.links.insert((a.min(b), a.max(b))) {
                    return Err("Duplicate link");
                }
                let start = self
                    .points
                    .get(a)
                    .ok_or("Unknown start point. Declare points before links")?;
                let end = self
                    .points
                    .get(b)
                    .ok_or("Unknown end point. Declare points before links")?;
                if start.system != end.system {
                    return Err("Points belong to different systems");
                }
                let p = start.pos;
                let q = end.pos;
                let corner = match axis {
                    "x" => (q.0, p.1),
                    "y" => (p.0, q.1),
                    _ => return Err("First axis must be x or y"),
                };
                let mm = (q.0 - p.0).abs() + (q.1 - p.1).abs();
                self.totals[start.system] += i64::from(mm);
                self.routes.push(format!(
                    r#"{{"from":"{a}","to":"{b}","system":"{}","first":"{axis}","length":{mm}}}"#,
                    SYSTEMS[start.system]
                ));
                self.items.trace(start.system, p, corner, q);
            }
            _ => return Err("Unknown command or wrong argument count"),
        }
        Ok(())
    }
}
pub struct Output {
    pub report: String,
    pub svg: String,
    pub dxf: String,
}
pub fn compile(src: &str) -> Result<Output, String> {
    if src.len() > 65536 {
        return Err("Plan exceeds 64 KiB".into());
    }
    let mut sheet = Sheet {
        size: (0, 0),
        items: Drawing::default(),
        points: BTreeMap::new(),
        ids: BTreeSet::new(),
        links: BTreeSet::new(),
        routes: Vec::new(),
        seats: Vec::new(),
        objects: Vec::new(),
        tags: Vec::new(),
        totals: [0; 3],
    };
    for (i, row) in src.lines().enumerate() {
        if i >= 1000 {
            return Err("Plan exceeds 1000 lines".into());
        }
        let fields: Vec<_> = row
            .split('#')
            .next()
            .unwrap_or("")
            .split_whitespace()
            .collect();
        if !fields.is_empty() {
            sheet
                .parse(i + 1, &fields)
                .map_err(|e| format!("Line {} - {}", i + 1, e))?
        }
    }
    let (w, h) = sheet.size;
    if w == 0 {
        return Err("Empty plan. Start with sheet width height".into());
    }
    let [power, water, drain] = sheet.totals;
    let mut report = format!(
        r#"{{"unit":"mm","width":{w},"height":{h},"length":{{"power":{power},"water":{water},"drain":{drain}}},"links":{},"points":["#,
        sheet.links.len()
    );
    for (i, (id, node)) in sheet.points.iter().enumerate() {
        let (x, y) = node.pos;
        let connected = sheet.links.iter().any(|(a, b)| id == a || id == b);
        if i > 0 {
            report.push(',')
        }
        write!(
            report,
            r#"{{"id":"{id}","system":"{}","x":{x},"y":{y},"line":{},"connected":{connected}}}"#,
            SYSTEMS[node.system], node.line
        )
        .unwrap();
        sheet.items.point(node.system, (x, y), id);
    }
    report.push_str("],\"routes\":[");
    report.push_str(&sheet.routes.join(","));
    report.push_str("],\"seats\":[");
    report.push_str(&sheet.seats.join(","));
    report.push_str("],\"objects\":[");
    report.push_str(&sheet.objects.join(","));
    report.push_str("],\"tags\":[");
    report.push_str(&sheet.tags.join(","));
    report.push_str("]}");
    let (svg, dxf) = sheet.items.finish(w, h);
    Ok(Output { report, svg, dxf })
}

// Two reusable buffers. The caller writes UTF-8, invokes draw, then copies
// the response before starting another job on this WebAssembly instance.
#[cfg(target_arch = "wasm32")]
mod wasm {
    use std::cell::RefCell;
    thread_local! {
        static INPUT:RefCell<Vec<u8>>=RefCell::new(vec![0;65536]);
        static OUTPUT:RefCell<String>=const{RefCell::new(String::new())};
    }
    #[no_mangle]
    pub extern "C" fn input() -> *mut u8 {
        INPUT.with(|b| b.borrow_mut().as_mut_ptr())
    }
    #[no_mangle]
    pub extern "C" fn output() -> *const u8 {
        OUTPUT.with(|b| b.borrow().as_ptr())
    }
    #[no_mangle]
    pub extern "C" fn draw(len: usize) -> usize {
        let result = INPUT.with(|v| {
            let data = v.borrow();
            let s = data
                .get(..len)
                .and_then(|x| std::str::from_utf8(x).ok())
                .ok_or("Expected UTF-8 input of at most 64 KiB")?;
            super::compile(s)
        });
        let reply = match result {
            Ok(doc) => format!("{}\0{}\0{}", doc.report, doc.svg, doc.dxf),
            Err(message) => message,
        };
        let size = reply.len();
        OUTPUT.with(|b| *b.borrow_mut() = reply);
        size
    }
}
