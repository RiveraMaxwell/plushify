import json
import zipfile

for path in ("blender/test1.zip", "blender/test1.zip"):
    with zipfile.ZipFile(path) as archive:
        names = archive.namelist()
        print(path, names)
        if "scene.json" in names:
            config = json.loads(archive.read("scene.json"))
            print("  plush:", config.get("plush"))
            for spot in config.get("plushPositions") or []:
                print("  spot:", spot.get("name"), spot.get("position"), spot.get("rotation"))
            for prop in config.get("customObjects") or []:
                print("  prop:", prop.get("name"), prop.get("position"), prop.get("rotation"))
