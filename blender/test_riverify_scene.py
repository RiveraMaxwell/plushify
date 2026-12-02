"""End-to-end check of the Riverify scene add-on: add markers, export, import, re-export.

Needs a real Blender 4.2 or newer (the glTF exporter is not a plain-Python dependency). Run headless:

  "<Blender install>\\blender.exe" --background --factory-startup ^
      --python blender\\test_riverify_scene.py

Prints one line per check and ends with ROUNDTRIP OK or ROUNDTRIP FAILED (exit code 1).
"""

import importlib.util
import json
import math
import sys
import tempfile
import zipfile
from pathlib import Path

import bpy

HERE = Path(__file__).resolve().parent
TMP = Path(tempfile.gettempdir())
failures = []
module = None


def check(name, ok, detail=""):
    print("%s %s%s" % ("ok  " if ok else "FAIL", name, "" if ok else " -- " + str(detail)))
    if not ok:
        failures.append(name)


def load_addon():
    spec = importlib.util.spec_from_file_location("riverify_scene_test", HERE / "riverify_scene.py")
    loaded = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = loaded
    spec.loader.exec_module(loaded)
    loaded.register()
    return loaded


def package_json(path):
    with zipfile.ZipFile(path) as archive:
        return json.loads(archive.read("scene.json"))


def glb_nodes(path):
    """The GLB's nodes as the exporter wrote them: markers are ordinary objects, so they are here."""
    with zipfile.ZipFile(path) as archive:
        glb = archive.read("scene.glb")
    chunk = int.from_bytes(glb[12:16], "little")
    return json.loads(glb[20 : 20 + chunk].decode("utf-8")).get("nodes", [])


def close(a, b, tol=1e-4):
    return abs(a - b) <= tol


def same(values, expected):
    return len(values) == len(expected) and all(close(a, b) for a, b in zip(values, expected))


def markers(config):
    """Every marker in scene.json, name-sorted: the default position, then props, then spots."""
    plush = config.get("plush")
    rows = [("plush", plush)] if isinstance(plush, dict) else []
    rows += [("custom", row) for row in config.get("customObjects", [])]
    rows += [("spot", row) for row in config.get("plushPositions", [])]
    return sorted(rows, key=lambda row: row[1].get("name", ""))


def compare_markers(before, after):
    """The re-export has to carry the same markers with the same transforms, name for name."""
    names = lambda rows: [row.get("name") for _, row in rows]
    if names(before) != names(after):
        return "different markers: %s vs %s" % (names(before), names(after))
    for (_, a), (_, b) in zip(before, after):
        for field in ("position", "rotation"):
            if not all(close(x, y) for x, y in zip(a.get(field, []), b.get(field, []))):
                return "%s.%s: %r != %r" % (a.get("name"), field, a.get(field), b.get(field))
    return ""


def scene_json(formatVersion=3, name="Hand edited", **overrides):
    document = {
        "format": "riverify-scene",
        "formatVersion": formatVersion,
        "exportedAt": "2026-01-01T00:00:00",
        "blender": "test",
        "name": name,
        "plush": None,
        "customObjects": [],
        "plushPositions": [],
    }
    document.update(overrides)
    return json.dumps(document)


def run_operator(operator, **arguments):
    """bpy.ops raises as soon as an operator refuses (a failed poll reports the same way)."""
    try:
        return operator(**arguments)
    except RuntimeError:
        return {"CANCELLED"}


def clear_objects():
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)


def build_marked_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.mesh.primitive_cube_add(size=6, location=(0, 0, 0))
    bpy.context.active_object.name = "Floor"  # scenery, no marker

    bpy.ops.mesh.primitive_cube_add(size=1, location=(2, 0, 0.5))  # a prop
    prop = bpy.context.active_object
    prop.name = "Mushroom.custom"
    prop.rotation_euler = (0, 0, math.radians(30))

    # Markers are added, not marked: each one lands at the 3D cursor.
    bpy.context.scene.cursor.location = (1.0, -2.0, 0.25)
    run_operator(bpy.ops.riverify.add_default_spot)
    bpy.context.scene.cursor.location = (0.0, 2.0, 1.5)
    run_operator(bpy.ops.riverify.add_plush_spot)
    bpy.context.scene.cursor.location = (-1.0, 0.0, 0.5)
    run_operator(bpy.ops.riverify.add_plush_spot)


def main():
    global module
    module = load_addon()
    build_marked_scene()

    names = {obj.name for obj in bpy.data.objects}
    check(
        "markers are named for what they are",
        {"Floor", "Mushroom.custom", "default.spot", "1.spot", "2.spot"} <= names,
        sorted(names),
    )
    check("a second default position is refused", run_operator(bpy.ops.riverify.add_default_spot) == {"CANCELLED"})

    package = TMP / "riverify_roundtrip.zip"
    package.unlink(missing_ok=True)
    result = bpy.ops.riverify.export_scene(filepath=str(package))
    check("export wrote a package", result == {"FINISHED"} and package.exists(), result)
    config = package_json(package)
    exported = markers(config)
    check(
        "every marker reached scene.json",
        [row["name"] for _, row in exported] == ["1.spot", "2.spot", "Mushroom.custom", "default.spot"],
        [row["name"] for _, row in exported],
    )

    # Blender is Z-up, glTF is Y-up: (x, y, z) reads as (x, z, -y). A marker is the object's own
    # transform — its origin, never a bounding box corner, which is what shifted the old format.
    check("the default position is its own transform", same(config["plush"]["position"], (1.0, 0.25, 2.0)), config["plush"]["position"])
    spots = sorted(row["position"] for row in config["plushPositions"])
    check(
        "the spots are their own transforms",
        len(spots) == 2 and same(spots[0], (-1.0, 0.5, 0.0)) and same(spots[1], (0.0, 1.5, -2.0)),
        spots,
    )
    check("the prop marker is its own transform", same(config["customObjects"][0]["position"], (2.0, 0.5, 0.0)), config["customObjects"][0]["position"])

    nodes = {node.get("name", ""): node.get("translation") or [0.0, 0.0, 0.0] for node in glb_nodes(package)}
    check(
        "the markers are objects in the GLB",
        {"default.spot", "1.spot", "2.spot", "Mushroom.custom"} <= set(nodes),
        sorted(nodes),
    )
    # The whole point of the object-marker format: the package and the geometry cannot disagree,
    # because the app reads the GLB and the add-on writes the same transform into both.
    drifted = [row["name"] for _, row in exported if row["name"] not in nodes or not same(row["position"], nodes[row["name"]])]
    check("every marker agrees with its own GLB node", not drifted, [(name, nodes.get(name)) for name in drifted])

    clear_objects()
    result = bpy.ops.riverify.import_scene(filepath=str(package))
    check("import ran", result == {"FINISHED"}, result)
    restored = {obj.name for obj in bpy.data.objects}
    check(
        "import rebuilt every object",
        restored == {"Floor", "Mushroom.custom", "default.spot", "1.spot", "2.spot"},
        sorted(restored),
    )
    kinds = {module.marker_kind(obj) for obj in bpy.data.objects if module.marker_kind(obj)}
    check(
        "the rebuilt markers still read as markers",
        kinds == {module.DEFAULT_SPOT, module.SPOT_SUFFIX, module.CUSTOM_SUFFIX},
        kinds,
    )
    placed = bpy.data.objects["default.spot"]
    check(
        "the default position came back on its own transform",
        placed.type == "MESH" and same(placed.location, (1.0, -2.0, 0.25)),
        (placed.type, tuple(placed.location)),
    )
    check("the prop came back where it was authored", same(bpy.data.objects["Mushroom.custom"].location, (2.0, 0.0, 0.5)))

    again = TMP / "riverify_roundtrip_again.zip"
    again.unlink(missing_ok=True)
    result = bpy.ops.riverify.export_scene(filepath=str(again))
    check("re-export ran", result == {"FINISHED"}, result)
    difference = compare_markers(exported, markers(package_json(again)))
    check("re-export matches what was imported", not difference, difference)

    # A second import has to add a marked copy. Blender answers a name that is taken with `.001`,
    # so the marker suffix has to end up at the end of the name, not buried before the number.
    bpy.data.objects.remove(bpy.data.objects["default.spot"], do_unlink=True)
    result = bpy.ops.riverify.import_scene(filepath=str(package))
    names = {obj.name for obj in bpy.data.objects}
    check(
        "a second import still lands markers",
        result == {"FINISHED"} and {"1.001.spot", "Mushroom.001.custom"} <= names,
        sorted(names),
    )

    # Replace as: the marker stands where the object stood, facing where it faced, and the object is
    # gone. Nothing of the object survives the swap but its transform — the plush's size, and what a
    # marker is made of, are the add-on's to own.
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.1, location=(3.0, 1.0, 0.5))
    bpy.context.active_object.rotation_euler = (0, 0, math.radians(45))
    result = run_operator(bpy.ops.riverify.replace_plush_spot)
    spot = bpy.data.objects.get("3.spot")
    check("replace-as ran", result == {"FINISHED"}, result)
    check("the object it replaced is gone", "Sphere" not in {obj.name for obj in bpy.data.objects})
    check("the marker took its place", spot is not None and same(spot.location, (3.0, 1.0, 0.5)), spot)
    check("the marker took its facing", spot is not None and close(spot.rotation_euler.z, math.radians(45)), spot)
    check("the new marker still reads as a spot", bool(spot) and module.marker_kind(spot) == module.SPOT_SUFFIX, spot)

    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.1, location=(0.5, 0.5, 0.5))
    bpy.context.view_layer.objects.active = bpy.data.objects["default.spot"]
    result = run_operator(bpy.ops.riverify.replace_default_spot)
    placed = bpy.data.objects.get("default.spot")
    check("replacing the plush position ran", result == {"FINISHED"}, result)
    check("the plush position stayed where it stood", placed is not None and same(placed.location, (1.0, -2.0, 0.25)), placed)
    check("the plush position is still the only one", len(module.objects_by_kind(bpy.context, module.DEFAULT_SPOT)) == 1)
    bpy.context.view_layer.objects.active = bpy.data.objects["Floor"]
    check("a second plush position is refused", run_operator(bpy.ops.riverify.replace_default_spot) == {"CANCELLED"})

    old = TMP / "riverify_old_format.zip"
    with zipfile.ZipFile(package) as source, zipfile.ZipFile(old, "w") as target:
        target.writestr("scene.glb", source.read("scene.glb"))
        target.writestr("scene.json", scene_json(formatVersion=2, name="Version 2 package"))
    ok, message = module.import_package(bpy.context, str(old))
    check("a version 2 package is refused by version", not ok and "version 3" in message, message)

    not_a_package = TMP / "riverify_not_a_package.txt"
    not_a_package.write_text("this is not a scene package", encoding="utf-8")
    ok, message = module.import_package(bpy.context, str(not_a_package))
    check("a file that is not a package is refused", not ok and "not a ZIP" in message, message)

    print("\n%s" % ("ROUNDTRIP OK" if not failures else "ROUNDTRIP FAILED: " + ", ".join(failures)))
    raise SystemExit(1 if failures else 0)


if __name__ == "__main__":
    main()
