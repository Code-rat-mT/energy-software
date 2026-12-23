"""
Convert geoBoundaries-ZMB-ADM1_simplified.geojson -> data/zambia_geojson.js

Because browsers block fetch() from file:// URLs, we wrap the GeoJSON inside
a .js file that sets window.ZAMBIA_GEOJSON. <script src> works on file://,
fetch() does not.

Usage:
    python convert_geojson.py
    python convert_geojson.py "C:\path\to\geoBoundaries-ZMB-ADM1_simplified.geojson"
"""
import json
import sys
from pathlib import Path

# ---------------------------------------------------------------
# Paths — EDIT these if you keep the source somewhere else.
# If you pass a path as argv[1], it overrides SRC.
# ---------------------------------------------------------------
BASE = Path(__file__).resolve().parent
DEFAULT_SRC = BASE / "geoBoundaries-ZMB-ADM1_simplified.geojson"
OUT = BASE / "data" / "zambia_geojson.js"

# Also try these common fallback locations for the source file.
FALLBACK_SRCS = [
    BASE / "geoBoundaries-ZMB-ADM1_simplified.geojson",
    BASE / "data" / "geoBoundaries-ZMB-ADM1_simplified.geojson",
    BASE.parent / "geoBoundaries-ZMB-ADM1_simplified.geojson",
]

def find_source():
    if len(sys.argv) > 1:
        p = Path(sys.argv[1]).expanduser()
        if p.exists():
            return p
        print(f"❌ Path from command line not found: {p}")
    for p in [DEFAULT_SRC] + FALLBACK_SRCS:
        if p.exists():
            return p
    print("❌ Could not find geoBoundaries-ZMB-ADM1_simplified.geojson.")
    print("   Tried:")
    for p in [DEFAULT_SRC] + FALLBACK_SRCS:
        print(f"     - {p}")
    print("\n   Either copy the file into zambia-dashboard/ or run:")
    print(r'     python convert_geojson.py "C:\path\to\geoBoundaries-ZMB-ADM1_simplified.geojson"')
    sys.exit(1)

def main():
    src = find_source()
    print(f"📖 Reading: {src}")

    raw_text = src.read_text(encoding="utf-8")
    try:
        gj = json.loads(raw_text)
    except json.JSONDecodeError as e:
        print(f"❌ Not valid JSON: {e}")
        sys.exit(1)

    features = gj.get("features", [])
    print(f"📊 Features found: {len(features)}")
    if len(features) == 0:
        print("❌ No features in the GeoJSON — wrong file?")
        sys.exit(1)

    # Sanity-check the property name the JS code expects (shapeName).
    first_props = features[0].get("properties", {})
    if "shapeName" not in first_props:
        print("⚠️  WARNING: first feature has no 'shapeName' property.")
        print(f"    Properties present: {list(first_props.keys())}")
        print("    The choropleth in js/tabs/map.js uses featureidkey='properties.shapeName'.")
        print("    If the real property name differs, tell me and I'll patch map.js.")
    else:
        names = [f.get("properties", {}).get("shapeName") for f in features]
        print(f"✅ Provinces: {', '.join(str(n) for n in names)}")

    # Optional winding-order fix (matches config.py: orient(geom, sign=-1.0))
    try:
        from shapely.geometry import shape, mapping
        from shapely.ops import orient
        fixed = 0
        for feat in features:
            try:
                g = shape(feat["geometry"])
                feat["geometry"] = mapping(orient(g, sign=-1.0))
                fixed += 1
            except Exception:
                pass
        print(f"✅ Shapely applied — re-oriented {fixed}/{len(features)} features")
    except ImportError:
        print("ℹ️  Shapely not installed — skipping winding-order fix (usually fine for Plotly)")

    # Write the .js wrapper
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(
        "window.ZAMBIA_GEOJSON = " + json.dumps(gj, ensure_ascii=False) + ";\n",
        encoding="utf-8",
    )
    size_kb = OUT.stat().st_size / 1024
    print(f"\n✅ Wrote: {OUT}")
    print(f"   Size: {size_kb:,.1f} KB")

    # Verify: re-read and check the prefix
    first_chars = OUT.read_text(encoding="utf-8")[:60]
    print(f"   Starts with: {first_chars}…")

    print("\n👉 Next: make sure index.html contains this line BEFORE js/app.js:")
    print('   <script src="data/zambia_geojson.js"></script>')
    print("\n   Then hard-reload index.html (Ctrl+Shift+R).")

if __name__ == "__main__":
    main()