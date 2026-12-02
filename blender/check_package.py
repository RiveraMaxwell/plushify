"""Check an exported package for the defect that silently bends every anchor: marker coordinates that
are not the marker object's own transform in the geometry's Y-up space.

A marker is an object in scene.glb under its own name and scene.json repeats that object's transform,
so the two have to agree on X, Y and Z. When they disagree, the package came from an exporter that
reinterpreted marker coordinates — a bounding box corner instead of the object origin, or Blender's
Z-up instead of glTF's Y-up (see Y_UP in riverify_scene.py) — and its anchors land wrong in the app.

  python blender/check_package.py blender/test1.zip

Prints a line per marker and ends with PACKAGE OK or PACKAGE FAILED (exit code 1).
"""

import json
import sys
import zipfile


def glb_document(blob):
    """The GLB's JSON chunk, which carries every node's name and translation."""
    chunk = int.from_bytes(blob[12:16], "little")
    return json.loads(blob[20 : 20 + chunk].decode("utf-8"))


def markers(config):
    plush = config.get("plush")
    rows = [plush] if isinstance(plush, dict) else []
    rows += config.get("customObjects") or []
    rows += config.get("plushPositions") or []
    return [row for row in rows if isinstance(row.get("position"), list)]


def main(path):
    with zipfile.ZipFile(path) as archive:
        config = json.loads(archive.read("scene.json"))
        translations = {
            node.get("name"): node.get("translation") or [0, 0, 0]
            for node in glb_document(archive.read("scene.glb")).get("nodes", [])
        }
    if config.get("format") != "riverify-scene" or config.get("formatVersion") != 3:
        print("PACKAGE FAILED -- %s version %s: markers are only objects in the GLB from version 3 on." % (config.get("format"), config.get("formatVersion")))
        return 1
    failures = []
    for marker in markers(config):
        name, position = str(marker.get("name")), marker["position"]
        node = translations.get(name)
        if node is None:
            failures.append(name)
            print("FAIL %s marker %s (no object of this name in the GLB)" % (name, position))
            continue
        # 1e-5 is looser than the export's six decimals and tighter than any real offset.
        ok = all(abs(a - b) < 1e-5 for a, b in zip(position, node))
        if not ok:
            failures.append(name)
        print("%s %s marker %s, GLB node %s" % ("ok  " if ok else "FAIL", name, position, node))
    if failures:
        print("PACKAGE FAILED -- %s: markers are not the object's own transform in the geometry's Y-up space." % ", ".join(failures))
        return 1
    print("PACKAGE OK")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else "blender/test1.zip"))
