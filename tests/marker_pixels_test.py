"""Verify helpers/pixels.py draw_marker produces a visible red ring/crosshair at
the requested (x, y) in the client-pixel space, without touching other pixels.
Requires no window: synthesises a flat RGB buffer and inspects the overlay.
Run with the plugin's bundled python:
  python tests/marker_pixels_test.py
"""
import sys, os, io, importlib.util

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'helpers'))
import pixels


def sample_rgb(rgb, w, h):
    # quick per-pixel probe without PIL: return a dict of every (x,y)->(r,g,b)
    out = {}
    stride = 3
    for y in range(h):
        base = y * w * stride
        for x in range(w):
            o = base + x * stride
            out[(x, y)] = (rgb[o], rgb[o+1], rgb[o+2])
    return out


W, H = 200, 150
CX, CY = 100, 75
base = bytes((240, 240, 240)) * (W * H)

marked = pixels.draw_marker(W, H, base, CX, CY, r=12)
grid_ = pixels.draw_grid(W, H, base)  # sanity that grid still compiles/works
assert grid_ and len(grid_) == W*H*3, "draw_grid regression"

before = sample_rgb(base, W, H)
after = sample_rgb(marked, W, H)

# centre should be ring-red (crosshair is white on top of red dot at centre)
centre = after[(CX, CY)]
assert centre == pixels.MARK_RING, f"centre not ring red: {centre}"

# find any changed pixels
changed = {(x, y) for (x, y), c in after.items() if c != before[(x, y)]}
assert changed, "draw_marker changed nothing"
# changed pixels should be near the centre (within r + a couple px w/ anti nothing)
far = sum(1 for (x, y) in changed if abs(x-CX) > 20 or abs(y-CY) > 20)
assert far == 0, f"{far} changed pixels far from centre"
# a ring pixel near the rim should be red
ring_probe = after[(CX, CY-12)]
# exactly on rim: diag, check one vertical point at r
assert ring_probe == pixels.MARK_RING, f"rim point not ring: {ring_probe}"

print("draw_marker OK: ring+centre+proximity all verified")
print("changed px count:", len(changed))
# emit a small png for eyeball too
probe_path = os.path.join(os.path.dirname(__file__), '..', 'out', 'marker-sanity.png')
os.makedirs(os.path.dirname(probe_path), exist_ok=True)
pixels.write_png(probe_path, W, H, marked)
print("wrote", probe_path)
