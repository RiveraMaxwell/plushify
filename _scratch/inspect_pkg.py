"""Dump marker positions from a package to diagnose the Y/Z flip."""
import json
import sys
import zipfile

path = sys.argv[1] if len(sys.argv) > 1 else r"d:\source_code\plushify\blender\test1.zip"
with zipfile.ZipFile(path) as archive:
    print("FILES:", archive.namelist())
    config = json.loads(archive.read("scene.json"))
print("FORMAT:", config.get("format"), config.get("formatVersion"))
print("BLENDER:", config.get("blender"))
print("PLUSH:", json.dumps(config.get("plush")))
for spot in config.get("plushPositions") or []:
    print("SPOT:", json.dumps(spot))
for prop in config.get("customObjects") or []:
    print("PROP:", json.dumps(prop))
