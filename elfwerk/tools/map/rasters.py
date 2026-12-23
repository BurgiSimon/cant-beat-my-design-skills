"""Step 2: one raster each of the surface (dsm), the terrain (dtm) and the photograph, in the local frame.

dsm1, dtm1: 1 m over 7 x 7 km. dsm05, dtm05: 0.5 m over the town. photo05: 0.5 m over 3 x 3 km, photo2: 2 m over 20 x 22 km.
"""
import numpy as np
from geo import RAW, Raster, tiles

for kind in ("dsm", "dtm"):
    r = tiles(kind, 0.5)
    c, i = int((-800 - r.x0) / 0.5), int((r.y1 - 800) / 0.5)
    Raster(r.a[i : i + 3200, c : c + 3200], -800, 800, 0.5).save(kind + "05")
    h, w = r.a.shape
    Raster(r.a.reshape(h // 2, 2, w // 2, 2).mean((1, 3)), r.x0, r.y1, 1).save(kind + "1")
    print(kind, r.a.shape, "holes", np.isnan(r.a).mean())
for name, folder, st in (("photo05", "photo10", 0.5), ("photo2", "photo2", 2)):
    r = tiles(folder, st)
    Raster(np.clip(np.nan_to_num(r.a[:3]), 0, 255).astype(np.uint8), r.x0, r.y1, st).save(name)
    print(name, r.a.shape)
