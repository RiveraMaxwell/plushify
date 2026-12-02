import json
import zipfile

with zipfile.ZipFile("blender/test1.zip") as archive:
    config = json.loads(archive.read("scene.json"))
for key in ("plush", "plushPositions", "customObjects"):
    rows = config.get(key)
    if isinstance(rows, dict):
        rows = [rows]
    for row in rows or []:
        print(key, row["name"], row["position"], row["rotation"])
