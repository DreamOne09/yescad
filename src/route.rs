//! Rectilinear path search over the endpoints and outer edges of keep-outs.
//! Each state remembers the incoming axis, so equal-length paths prefer
//! fewer bends. All obstacle extents already include the drawing margin.
use std::cmp::Reverse;
use std::collections::BinaryHeap;

type Point = [f64; 2];
type Rect = [f64; 4];
const MAX_RECTS: usize = 128;

fn blocked(a: Point, b: Point, boxes: &[Rect]) -> bool {
    boxes.iter().any(|r| {
        a[0].min(b[0]) <= r[2]
            && a[0].max(b[0]) >= r[0]
            && a[1].min(b[1]) <= r[3]
            && a[1].max(b[1]) >= r[1]
    })
}

pub fn route(start: Point, end: Point, gap: f64, boxes: &[Rect]) -> Option<Vec<Point>> {
    if boxes.len() > MAX_RECTS
        || !gap.is_finite()
        || gap <= 0.
        || start == end
        || start.iter().chain(&end).any(|v| !v.is_finite())
        || boxes
            .iter()
            .any(|r| r.iter().any(|v| !v.is_finite()) || r[0] > r[2] || r[1] > r[3])
        || blocked(start, start, boxes)
        || blocked(end, end, boxes)
    {
        return None;
    }
    let axis = |d: usize| {
        let mut values = vec![start[d], end[d]];
        for r in boxes {
            values.push(r[d] - gap);
            values.push(r[d + 2] + gap);
        }
        values.sort_by(f64::total_cmp);
        values.dedup();
        values
    };
    let xs = axis(0);
    let ys = axis(1);
    let width = xs.len();
    let size = width * ys.len();
    let index = |[x, y]: Point| {
        xs.iter().position(|v| *v == x).unwrap() + width * ys.iter().position(|v| *v == y).unwrap()
    };
    let point = |i: usize| [xs[i % width], ys[i / width]];
    let origin = index(start);
    let goal = index(end);
    // Distances are nonnegative. IEEE bits give a stable order in the heap.
    let mut best = vec![(u64::MAX, usize::MAX); size * 2];
    let mut parent = vec![usize::MAX; size * 2];
    let mut queue = BinaryHeap::new();
    for axis in 0..2 {
        let s = origin * 2 + axis;
        best[s] = (0, 0);
        queue.push(Reverse((0, 0, s)));
    }
    while let Some(Reverse((distance, turns, s))) = queue.pop() {
        if (distance, turns) != best[s] {
            continue;
        }
        let cell = s / 2;
        if cell == goal {
            let mut path = vec![end];
            let mut node = s;
            while parent[node] != usize::MAX {
                let prev = parent[node];
                if prev / 2 == origin || prev % 2 != node % 2 {
                    path.push(point(prev / 2));
                }
                node = prev;
            }
            path.reverse();
            return Some(path);
        }
        let here = point(cell);
        let neighbours = [
            (!cell.is_multiple_of(width)).then(|| cell - 1),
            (cell % width + 1 < width).then_some(cell + 1),
            cell.checked_sub(width),
            (cell + width < size).then_some(cell + width),
        ];
        for (direction, next) in neighbours.into_iter().enumerate() {
            let Some(next) = next else { continue };
            let axis = direction / 2;
            let target = next * 2 + axis;
            let there = point(next);
            let cost = f64::from_bits(distance) + (there[axis] - here[axis]).abs();
            let score = (cost.to_bits(), turns + usize::from(s % 2 != axis));
            if score < best[target] && !blocked(here, there, boxes) {
                best[target] = score;
                parent[target] = s;
                queue.push(Reverse((score.0, score.1, target)));
            }
        }
    }
    None
}

#[cfg(target_arch = "wasm32")]
mod wasm {
    use std::cell::RefCell;
    thread_local! {
        static BUFFER:RefCell<Vec<f64>>=const {RefCell::new(Vec::new())};
    }
    #[no_mangle]
    pub extern "C" fn route_buffer(count: usize) -> *mut f64 {
        if count > super::MAX_RECTS {
            return std::ptr::null_mut();
        }
        BUFFER.with(|b| {
            let mut data = b.borrow_mut();
            data.resize(5 + count * 4, 0.);
            data.as_mut_ptr()
        })
    }
    #[no_mangle]
    pub extern "C" fn search_route() -> usize {
        BUFFER.with(|b| {
            let mut data = b.borrow_mut();
            if data.len() < 5 {
                return 0;
            }
            let rects: Vec<_> = data[5..]
                .chunks_exact(4)
                .map(|r| [r[0], r[1], r[2], r[3]])
                .collect();
            let Some(points) =
                super::route([data[0], data[1]], [data[2], data[3]], data[4], &rects)
            else {
                return 0;
            };
            *data = points.into_iter().flatten().collect();
            data.len()
        })
    }
    #[no_mangle]
    pub extern "C" fn route_result() -> *const f64 {
        BUFFER.with(|b| b.borrow().as_ptr())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn clears_a_solid_and_keeps_both_terminals() {
        let obstacle = [[3., -1., 7., 2.]];
        let path = route([0., 0.], [10., 0.], 1., &obstacle).unwrap();
        assert_eq!(path, vec![[0., 0.], [0., -2.], [10., -2.], [10., 0.]]);
        assert!(path.windows(2).all(|p| !blocked(p[0], p[1], &obstacle)));
    }
    #[test]
    fn refuses_a_blocked_destination_and_an_enclosed_terminal() {
        let walls = [
            [-5., -5., 5., -4.],
            [-5., 4., 5., 5.],
            [-5., -5., -4., 5.],
            [4., -5., 5., 5.],
        ];
        assert!(route([0., 0.], [4., 1.], 1., &walls).is_none());
        assert!(route([0., 0.], [9., 1.], 1., &walls).is_none());
    }
    #[test]
    fn compresses_collinear_edges() {
        assert_eq!(
            route([1., 0.], [12., 0.], 0.5, &[[4., 2., 6., 3.]]).unwrap(),
            vec![[1., 0.], [12., 0.]]
        );
    }
}
