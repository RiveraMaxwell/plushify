"""Scratch: build the package the fixed exporter would write for the scene in blender/test1.zip, to
see the marker numbers before re-exporting. Anchors take the origins the user reported; props take
the transform the GLB already carries for them.
"""

import json
import zipfile

ORIGINS = {
    "Cube.riverify:1": (-0.028254, -0.429187, 0.0),
    "Cube.004.riverify:3": (-1.57717, -0.429187, 1.0),
}


def y_up(point):
    return [point[0], point[2], -point[1]]


with zipfile.ZipFile("blender/test1.zip") as archive:
    config = json.loads(archive.read("scene.json"))
    glb = archive.read("scene.glb")
chunk = int.from_bytes(glb[12:16], "little")
nodes = {node.get("name"): node.get("translation") or [0, 0, 0] for node in json.loads(glb[20 : 20 + chunk].decode("utf-8")).get("nodes", [])}

for key in ("plush", "customObjects", "plushPositions"):
    entry = config.get(key)
    for row in entry if isinstance(entry, list) else [entry] if isinstance(entry, dict) else []:
        if row["name"] in ORIGINS:
            row["position"] = [round(value, 6) for value in y_up(ORIGINS[row["name"]])]
        elif row["name"] in nodes:
            row["position"] = [round(value, 6) for value in nodes[row["name"]]]

with zipfile.ZipFile("_scratch/expected.zip", "w", zipfile.ZIP_DEFLATED) as archive:
    archive.writestr("scene.json", json.dumps(config, indent=2))
    archive.writestr("scene.glb", glb)
print(json.dumps(config, indent=1))
