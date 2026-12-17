//! Apply only the explicitly selected DXF value lines. Keep all other bytes,
//! including comments, unknown records, padding and original line endings.
use std::collections::BTreeMap;

const LIMIT: usize = 4_000_000;
const MAX_PATCH: usize = 524_288;

pub fn patch(source: &str, instructions: &str) -> Result<String, &'static str> {
    if source.len() > LIMIT || instructions.len() > MAX_PATCH || source.contains('\0') {
        return Err("DXF or edit list exceeds the supported size");
    }
    let mut targets = BTreeMap::new();
    for instruction in instructions.lines() {
        let mut parts = instruction.splitn(3, '\t');
        let line: usize = parts
            .next()
            .and_then(|s| s.parse().ok())
            .ok_or("Invalid edit index")?;
        let kind = parts.next().ok_or("Missing edit type")?;
        let value = parts.next().ok_or("Missing edit value")?;
        if line.is_multiple_of(2)
            || value.chars().any(char::is_control)
            || targets.insert(line, (kind, value)).is_some()
        {
            return Err("Invalid or duplicate DXF edit");
        }
    }
    if targets.is_empty() {
        return Err("No DXF changes requested");
    }
    let mut out = String::with_capacity(source.len());
    let mut code = "";
    for (i, raw) in source.split_inclusive('\n').enumerate() {
        if i % 2 == 0 {
            code = raw.trim();
        }
        let Some((kind, value)) = targets.remove(&i) else {
            out.push_str(raw);
            continue;
        };
        let body = raw.trim_end_matches(['\n', '\r']);
        let replacement = match (kind, code) {
            ("move", "10" | "20" | "11" | "21") => {
                let old: f64 = body.trim().parse().map_err(|_| "Invalid coordinate")?;
                let delta: f64 = value.parse().map_err(|_| "Invalid translation")?;
                let new = old + delta;
                if !new.is_finite()
                    || new.abs() > 1e12
                    || new == old
                    || ((new - old) - delta).abs() > 1e-8 * delta.abs().max(1.0)
                {
                    return Err("Coordinate outside supported precision");
                }
                let start = body.len() - body.trim_start().len();
                let end = body.trim_end().len();
                format!("{}{}{}", &body[..start], new, &body[end..])
            }
            ("label", "1") if !value.trim().is_empty() && value.len() <= 250 => value.to_owned(),
            _ => return Err("Unsupported DXF field edit"),
        };
        out.push_str(&replacement);
        out.push_str(&raw[body.len()..]);
    }
    if !targets.is_empty() || out.len() > LIMIT {
        return Err("Missing field or oversized result");
    }
    Ok(out)
}

#[cfg(target_arch = "wasm32")]
pub mod wasm {
    use std::cell::RefCell;
    thread_local! {
        static BYTES:RefCell<Vec<u8>>=const {RefCell::new(Vec::new())};
    }
    #[no_mangle]
    pub extern "C" fn edit_buffer(len: usize) -> *mut u8 {
        if len > super::LIMIT + super::MAX_PATCH {
            return std::ptr::null_mut();
        }
        BYTES.with(|b| {
            let mut bytes = b.borrow_mut();
            bytes.resize(len, 0);
            bytes.as_mut_ptr()
        })
    }
    #[no_mangle]
    pub extern "C" fn edit_dxf(split: usize) -> i32 {
        BYTES.with(|b| {
            let mut bytes = b.borrow_mut();
            let result = std::str::from_utf8(&bytes)
                .ok()
                .and_then(|s| s.split_at_checked(split))
                .ok_or("Expected UTF-8 DXF text")
                .and_then(|(src, commands)| super::patch(src, commands));
            match result {
                Ok(out) => {
                    *bytes = out.into_bytes();
                    bytes.len() as i32
                }
                Err(msg) => {
                    *bytes = msg.as_bytes().to_vec();
                    -(bytes.len() as i32)
                }
            }
        })
    }
    #[no_mangle]
    pub extern "C" fn edit_result() -> *const u8 {
        BYTES.with(|b| b.borrow().as_ptr())
    }
}
#[cfg(test)]
mod tests {
    use super::patch;
    #[test]
    fn retains_opaque_bytes() {
        assert_eq!(
            patch(
                " 10\r\n  -25.5 \r\n999\nunchanged\n1\nold",
                "1\tmove\t3.5\n5\tlabel\t新"
            )
            .unwrap(),
            " 10\r\n  -22 \r\n999\nunchanged\n1\n新"
        );
    }
    #[test]
    fn guards_tags_and_unselected_fields() {
        for c in [
            "0\tmove\t1",
            "1\tmove\tNaN",
            "1\tmove\t4\n1\tmove\t3",
            "3\tmove\t1",
            "5\tlabel\tbad\rvalue",
        ] {
            assert!(patch("10\n12\n8\n0\n1\nold", c).is_err());
        }
    }
}
