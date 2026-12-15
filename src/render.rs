use crate::Pos;
use std::fmt::Write;
const LAYERS: [(&str, &str, i32); 10] = [
    ("A-FURN", "#a5b3bb", 9),
    ("A-WALL", "#263749", 7),
    ("A-OPEN", "#64798a", 8),
    ("A-NOTE", "#516374", 8),
    ("E-POWER", "#ce4c19", 30),
    ("P-WATER", "#116dce", 5),
    ("P-DRAIN", "#008378", 3),
    ("E-POWER-PT", "#ce4c19", 30),
    ("P-WATER-PT", "#116dce", 5),
    ("P-DRAIN-PT", "#008378", 3),
];

#[derive(Default)]
pub struct Drawing {
    svg: [String; 10],
    entities: String,
}

impl Drawing {
    pub fn new(w: i32, h: i32) -> Self {
        let mut doc = Self::default();
        for x in [0, w] {
            doc.line(3, (x, h + 135), (x, h + 560), 14);
            doc.line(3, (x - 62, h + 335), (x + 62, h + 465), 22);
        }
        for y in [0, h] {
            doc.line(3, (-565, y), (-135, y), 14);
            doc.line(3, (-465, y - 62), (-335, y + 62), 22);
        }
        doc.line(3, (0, h + 400), (w, h + 400), 14);
        doc.line(3, (-400, 0), (-400, h), 14);
        doc.text(3, (w / 2, h + 400), &w.to_string(), &w.to_string(), 210);
        doc.text(3, (-400, h / 2), &h.to_string(), &h.to_string(), 210);
        doc
    }
    fn line(&mut self, k: usize, (x, y): Pos, (u, v): Pos, weight: i32) {
        if (x, y) == (u, v) {
            return;
        }
        writeln!(
            self.svg[k],
            r#"<path d="M{x} {y}L{u} {v}" stroke-width="{weight}"/>"#
        )
        .unwrap();
        writeln!(
            self.entities,
            "0\nLINE\n8\n{}\n10\n{x}\n20\n{y}\n30\n0\n11\n{u}\n21\n{v}\n31\n0",
            LAYERS[k].0
        )
        .unwrap();
    }
    fn circle(&mut self, k: usize, (x, y): Pos, r: i32, weight: i32) {
        writeln!(
            self.svg[k],
            r#"<circle cx="{x}" cy="{y}" r="{r}" fill="white" stroke-width="{weight}"/>"#
        )
        .unwrap();
        writeln!(
            self.entities,
            "0\nCIRCLE\n8\n{}\n10\n{x}\n20\n{y}\n30\n0\n40\n{r}",
            LAYERS[k].0
        )
        .unwrap()
    }
    fn text(&mut self, k: usize, (x, y): Pos, label: &str, ascii: &str, size: i32) {
        writeln!(self.svg[k],r#"<text transform="translate({x} {y}) scale(1 -1)" dy=".35em" stroke="white" stroke-width="66" paint-order="stroke" fill="{}" font-size="{size}" text-anchor="middle">{label}</text>"#,LAYERS[k].1).unwrap();
        let left = x - size * (ascii.len() as i32) * 3 / 10;
        writeln!(
            self.entities,
            "0\nTEXT\n8\n{}\n10\n{left}\n20\n{}\n30\n0\n40\n{size}\n1\n{ascii}",
            LAYERS[k].0,
            y - size / 2
        )
        .unwrap();
    }
    pub fn wall(&mut self, a: Pos, b: Pos, window: bool) {
        let (x, y) = a;
        let (u, v) = b;
        if window {
            for offset in [-42, 42] {
                let (dx, dy) = if x == u { (offset, 0) } else { (0, offset) };
                self.line(2, (x + dx, y + dy), (u + dx, v + dy), 24)
            }
            for i in 0..=4 {
                let p = x + (u - x) * i / 4;
                let q = y + (v - y) * i / 4;
                let (dx, dy) = if x == u { (65, 0) } else { (0, 65) };
                self.line(2, (p - dx, q - dy), (p + dx, q + dy), 42)
            }
        } else {
            self.line(1, a, b, 108)
        }
    }
    pub fn seat(&mut self, (x, y): Pos, (u, v): Pos) {
        let d = (v - y) / 3;
        let radius = d.min((u - x) / 2).min(218);
        self.rect(0, (x, y + d), (u, v), 24);
        if radius > 0 {
            self.circle(0, ((x + u) / 2, y + radius), radius, 22);
        }
    }
    pub fn furniture(&mut self, (x, y): Pos, (u, v): Pos, desk: bool) {
        self.rect(0, (x, y), (u, v), 24);
        if desk {
            let center = (v + y) / 2;
            self.line(0, (x, center), (u, center), 16);
            for p in [x + (u - x) / 4, u - (u - x) / 4] {
                let r = 140.min((u - x) / 9).min((v - y) / 7);
                for q in [y + r / 2, v - r / 2] {
                    self.circle(0, (p, q), r, 20)
                }
            }
        }
    }
    fn rect(&mut self, k: usize, (x, y): Pos, (u, v): Pos, weight: i32) {
        let vertices = [(x, y), (u, y), (u, v), (x, v), (x, y)];
        for pair in vertices.windows(2) {
            self.line(k, pair[0], pair[1], weight)
        }
    }
    pub fn door(&mut self, (x, y): Pos, r: i32, vertical: bool) {
        self.line(
            2,
            (x, y),
            if vertical { (x, y + r) } else { (x + r, y) },
            38,
        );
        writeln!(
            self.svg[2],
            r#"<path stroke-width="19" d="M{} {y}A{r} {r} 0 0 1 {x} {}"/>"#,
            x + r,
            y + r
        )
        .unwrap();
        writeln!(
            self.entities,
            "0\nARC\n8\nA-OPEN\n10\n{x}\n20\n{y}\n30\n0\n40\n{r}\n50\n0\n51\n90"
        )
        .unwrap();
    }
    pub fn tag(&mut self, a: Pos, id: &str, label: &str) {
        let text = format!("{id}  {label}");
        self.text(3, a, &text, if text.is_ascii() { &text } else { id }, 218);
    }
    pub fn trace(&mut self, system: usize, a: Pos, corner: Pos, b: Pos) {
        self.line(system + 4, a, corner, 48);
        self.line(system + 4, corner, b, 48);
    }
    pub fn point(&mut self, system: usize, (x, y): Pos, id: &str) {
        let k = 7 + system;
        write!(self.svg[k], r#"<g data-point="{id}">"#).unwrap();
        self.circle(k, (x, y), 116, 38);
        if system == 0 {
            for offset in [-31, 31] {
                self.line(k, (x + offset, y - 39), (x + offset, y + 39), 22)
            }
        } else if system == 1 {
            self.circle(k, (x, y), 25, 30);
        } else {
            for offset in [-44, 44] {
                self.line(k, (x - offset, y - 44), (x + offset, y + 44), 23)
            }
        }
        self.text(k, (x, if y < 370 { y + 298 } else { y - 294 }), id, id, 188);
        self.svg[k].push_str("</g>");
    }
    pub fn finish(self, w: i32, h: i32) -> (String, String) {
        let mut svg = format!(
            r#"<svg xmlns="http://www.w3.org/2000/svg" viewBox="-980 -970 {} {}" role="img" aria-label="Floor plan in millimetres"><g transform="translate(0 {h}) scale(1 -1)" font-family="Arial,Microsoft JhengHei,sans-serif" font-weight="600" fill="none" stroke-linecap="square">"#,
            w + 1600,
            h + 1510
        );
        let mut dxf=String::from("0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1009\n9\n$LUNITS\n70\n2\n9\n$EXTMIN\n10\n-980\n20\n-540\n30\n0\n");
        writeln!(dxf, "9\n$EXTMAX\n10\n{}\n20\n{}\n30\n0", w + 620, h + 970).unwrap();
        dxf.push_str("0\nENDSEC\n0\nSECTION\n2\nTABLES\n0\nTABLE\n2\nLTYPE\n70\n1\n0\nLTYPE\n2\nCONTINUOUS\n70\n0\n3\nSolid\n72\n65\n73\n0\n40\n0\n0\nENDTAB\n0\nTABLE\n2\nLAYER\n70\n11\n0\nLAYER\n2\n0\n70\n0\n62\n7\n6\nCONTINUOUS\n");
        for (i, (name, color, index)) in LAYERS.iter().enumerate() {
            writeln!(
                dxf,
                "0\nLAYER\n2\n{name}\n70\n0\n62\n{index}\n6\nCONTINUOUS"
            )
            .unwrap();
            writeln!(
                svg,
                r#"<g data-layer="{name}" stroke="{color}">{}</g>"#,
                self.svg[i]
            )
            .unwrap()
        }
        svg.push_str("</g></svg>");
        dxf.push_str(
            "0\nENDTAB\n0\nENDSEC\n0\nSECTION\n2\nBLOCKS\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n",
        );
        dxf.push_str(&self.entities);
        dxf.push_str("0\nENDSEC\n0\nEOF\n");
        (svg, dxf.replace('\n', "\r\n"))
    }
}
