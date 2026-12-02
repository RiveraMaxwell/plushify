"""Reproduce the plush-spot Y/Z flip: anchor at the user's coordinates,
export, dump scene.json, re-import into an empty file, dump the result."""
import importlib.util
import json
import sys
import tempfile
import zipfile
from pathlib import Path

import bpy

HERE = Path(r"d:\source_code\plushify\blender")
spec = importlib.util.spec_from_file_location("riverify_scene_repro", HERE / "riverify_scene.py")
mod = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = mod
spec.loader.exec_module(mod)
mod.register()

bpy.ops.wm.read_factory_settings(use_empty=True)
plush = bpy.data.objects.new("Plush.riverify:1", None)
plush.location = (0.0, 0.0, 0.0)
bpy.context.collection.objects.link(plush)
anchor = bpy.data.objects.new("Cube.004.riverify:3", None)
anchor.location = (-1.57717, -0.429187, 1.0)
bpy.context.collection.objects.link(anchor)

pkg = Path(tempfile.gettempdir()) / "riverify_repro.zip"
pkg.unlink(missing_ok=True)
print("export:", bpy.ops.riverify.export_scene(filepath=str(pkg)))
with zipfile.ZipFile(pkg) as archive:
    config = json.loads(archive.read("scene.json"))
print("JSON_PLUSH:", json.dumps(config.get("plush")))
print("JSON_SPOT:", json.dumps(config.get("plushPositions")))

bpy.ops.wm.read_factory_settings(use_empty=True)
print("import:", bpy.ops.riverify.import_scene(filepath=str(pkg)))
for obj in sorted(bpy.data.objects, key=lambda o: o.name):
    print("OBJ:", obj.name, tuple(round(v, 5) for v in obj.location))
mod.unregister()
