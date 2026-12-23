# Solothurn from open data

These scripts turn open geodata into `assets/solothurn.bin.gz`, the model of the town that `js/town/data.js` unpacks.
The site itself needs none of this; run it only to change the model.

## Run

    python3 -m venv venv
    venv/bin/pip install numpy scipy numba shapely pillow rasterio fiona pyogrio mapbox_earcut mapbox-vector-tile
    mkdir -p elfwerk/tools/out/map && cd elfwerk/tools/out/map        # git ignores this folder
    /path/to/venv/bin/python ../../map/make.py                        # all steps
    /path/to/venv/bin/python ../../map/make.py landmarks              # from one step on

Everything in between lands in the current folder: about 3 GB of raw data and 1 GB of rasters. Without the download
the whole run takes about ten minutes on four cores.

| Step | What it does |
|---|---|
| `fetch` | downloads the raw data; files that are there already are kept |
| `rasters` | surface, terrain and photograph in the local frame |
| `river` | the Aare: outline, course, widths, quay walls |
| `cover` | what the ground is made of, at 1, 4 and 16 m |
| `houses` | roof facets of every building, cut along the party walls, joined with the register |
| `dress` | kind, storeys, year, roof material (from the photograph), facade colour |
| `trees` | single trees from the surface model |
| `landmarks` | domes, onions, spires, stairs, dials, the eleven fountains; St. Ursen as a whole |
| `bridges` | decks, piers, railings |
| `lines` | streets, tracks, lamps |
| `relief` | three nested grids of heights and the ridges out to 130 km |
| `walls` | where a roof needs a wall and how far down; dormers, chimneys; plain bodies further out |
| `pack` | the file, with a list of what each part weighs |

`geo.py` (frame, rasters, readers) and `hm.py` are shared. The frame: metres, x east, y north from LV95 2607600 / 1228450,
z above the Aare at 426.1 m.

## Sources

| Data | From | Used for |
|---|---|---|
| swissBUILDINGS3D 3.0 | swisstopo | roofs and heights of buildings |
| swissSURFACE3D raster, swissALTI3D (0.5 m) | swisstopo | trees, bridge decks, dormers, terrain |
| swissALTIRegio (10 m) | swisstopo | the Jura, the plain, the Alps |
| SWISSIMAGE (10 cm, 2 m) | swisstopo | roof colours, kinds of trees, fields and rock |
| Base map, vector tiles | swisstopo | streets, railways, forests, the land outside the canton |
| Register of buildings and dwellings (GWR) | Federal Statistical Office | storeys, year, use |
| Official cadastral survey (MOpublic) | Canton of Solothurn | houses in a block, ground, river banks, piers, fountains |

All of it is open data that may be used freely if the source is named. This line has to be on the site:

> Geodaten: Bundesamt für Landestopografie swisstopo; Bundesamt für Statistik (GWR); Amtliche Vermessung, Kanton Solothurn

The file carries the same three names as `source`.

## Measured and made up

Measured: position, shape and height of buildings, trees, terrain, river, bridges, streets and tracks; roof colours; storeys and
years where the register has them (year 0 and storeys 0: it does not).

Set by hand from the surface model and photographs: everything round or slender on the landmarks, St. Ursen with its stairs, the
figures and bowls of the fountains, clock dials, the railings of the quays.

Plausible, not surveyed: facade colours (chosen by age, use and neighbours, apart from the landmarks), the places of the lamps, the
trees inside woods, and the roof shapes of plain bodies more than two kilometres out.
