//! Local routing for a terminal connected to a cable segment. The graph
//! supplies a free elbow only when that node is shared by exactly two legs.
const FIXED: u32 = 1;
const SLIDE_X: u32 = 2;
const SLIDE_Y: u32 = 3;
const DIRECT: u32 = 4;

/// x,y is the original terminal-to-neighbour vector. u,v is the outgoing
/// vector at a movable bend, or (0,0) for a fixed neighbour.
#[cfg_attr(target_arch = "wasm32", no_mangle)]
pub extern "C" fn wire_bend(x: f64, y: f64, u: f64, v: f64, dx: f64, dy: f64) -> u32 {
    if ![x, y, u, v, dx, dy].iter().all(|n| n.is_finite()) || x == 0. && y == 0. {
        return 0;
    }
    if x == 0. && dx != 0. && u != 0. && v == 0. {
        SLIDE_X
    } else if y == 0. && dy != 0. && v != 0. && u == 0. {
        SLIDE_Y
    } else if x == 0. && dx == 0. || y == 0. && dy == 0. {
        FIXED
    } else {
        DIRECT
    }
}

/// Reject zero-length and reversed legs before writing the file. A straight
/// terminal with a fixed far end may become diagonal.
#[cfg_attr(target_arch = "wasm32", no_mangle)]
pub extern "C" fn wire_length(x: f64, y: f64, next_x: f64, next_y: f64) -> f64 {
    let length = next_x.hypot(next_y);
    if !length.is_finite() || x * next_x + y * next_y <= 0. {
        return -1.;
    }
    length
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn slides_only_a_perpendicular_elbow() {
        assert_eq!(wire_bend(0., -800., -2400., 0., -300., 0.), SLIDE_X);
        assert_eq!(wire_bend(100., 0., 0., 300., 0., 80.), SLIDE_Y);
        assert_eq!(wire_bend(100., 0., 0., 0., 0., 80.), DIRECT);
        assert_eq!(wire_bend(0., -800., -2400., 0., 0., -50.), FIXED);
        assert_eq!(wire_bend(0., 0., 0., 0., 0., 100.), 0);
    }
    #[test]
    fn checks_reversed_and_collapsed_segments() {
        assert_eq!(wire_length(3., 0., 3., 4.), 5.);
        assert_eq!(wire_length(-3., 0., 3., 4.), -1.);
        assert_eq!(wire_length(0., 5., 0., 0.), -1.);
    }
}
