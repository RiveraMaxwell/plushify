"""Check the add-on's marker names without Blender — the convention lives entirely in the name.

A marker is the suffix on the object's own name, so the names are the whole format: which ones read as
markers, what re-marking does to them, and what an import does to the names Blender's own collision
handling pushed a suffix out of. Also the two replace operators, which keep an object's transform and
drop the object, and the gates on import, which are version and plush checks against a package on disk.

  python blender/check_names.py

bpy is stood up from the outside here (the classes below), so this runs anywhere. Transform math is
deliberately not faked beyond what the replace path hands through: blender/check_package.py checks a
marker against its own node in a real export, and blender/test_riverify_scene.py checks the whole
round trip inside Blender.
"""

import importlib.util
import json
import pathlib
import sys
import tempfile
import types
import zipfile


class Quaternion:
    """A rotation that knows its own Euler — the one thing the replace path asks of it."""

    def __init__(self, euler):
        self.euler = euler

    def to_euler(self):
        return self.euler


class MatrixWorld:
    """Stands in for matrix_world: the marker code only decomposes it."""

    def __init__(self, location=(0.0, 0.0, 0.0), euler=(0.0, 0.0, 0.0)):
        self.location, self.euler = location, euler

    def decompose(self):
        return self.location, Quaternion(self.euler), (1.0, 1.0, 1.0)


class Materials:
    def __init__(self):
        self.items = []

    def clear(self):
        self.items = []

    def append(self, material):
        self.items.append(material)


class Data:
    """An object's data, as far as dressing a marker touches it."""

    def __init__(self):
        self.materials = Materials()


class Material:
    """A material with no node tree: the add-on paints a base colour if it finds one."""

    def __init__(self, name):
        self.name = name
        self.use_nodes = False
        self.node_tree = types.SimpleNamespace(nodes=types.SimpleNamespace(get=lambda name: None))


class Obj:
    """A Blender object: a name, its data, and the matrix the marker is read off."""

    def __init__(self, name, location=(0.0, 0.0, 0.0), euler=(0.0, 0.0, 0.0)):
        self.name = name
        self.data = Data()
        self.matrix_world = MatrixWorld(location, euler)

    def __repr__(self):
        return f"<{self.name}>"


class Objects(list):
    """bpy.data.objects: iterable, and removable with the add-on's arguments."""

    def remove(self, obj, do_unlink=True):
        while obj in self:
            list.remove(self, obj)


# Every primitive the marker code adds, as (which, arguments).
calls = []


def primitive(which, name):
    def add(**kwargs):
        calls.append((which, kwargs))
        marker = Obj(name)
        bpy.data.objects.append(marker)
        bpy.context.active_object = marker
    return add


mathutils = types.ModuleType("mathutils")
mathutils.Matrix, mathutils.Vector, mathutils.Quaternion = type("Matrix", (), {"Rotation": classmethod(lambda cls, *a: cls())}), types.SimpleNamespace, Quaternion

bpy = types.ModuleType("bpy")
bpy.types = types.SimpleNamespace(Operator=type("Operator", (), {}), Panel=type("Panel", (), {}))
props_module = types.ModuleType("bpy.props")
props_module.StringProperty = lambda *args, **kwargs: None
bpy.props = props_module
bpy.data = types.SimpleNamespace(objects=Objects(), materials=types.SimpleNamespace(new=Material))
bpy.context = types.SimpleNamespace(active_object=None)
bpy.ops = types.SimpleNamespace(
    import_scene=types.SimpleNamespace(gltf=lambda **kwargs: None),
    mesh=types.SimpleNamespace(primitive_cone_add=primitive("cone", "Cone"), primitive_uv_sphere_add=primitive("sphere", "Sphere")),
)

io_utils = types.ModuleType("bpy_extras.io_utils")
io_utils.ExportHelper = type("ExportHelper", (), {"filepath": ""})
io_utils.ImportHelper = type("ImportHelper", (), {"filepath": ""})
bpy_extras = types.ModuleType("bpy_extras")
bpy_extras.io_utils = io_utils

sys.modules.update({"bpy": bpy, "bpy.props": props_module, "bpy_extras": bpy_extras, "bpy_extras.io_utils": io_utils, "mathutils": mathutils})

spec = importlib.util.spec_from_file_location("riverify_scene_stub", pathlib.Path("blender/riverify_scene.py"))
module = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = module
spec.loader.exec_module(module)


class Context:
    """What the add-on reads off a Blender context: the file's objects and the active one."""

    def __init__(self, listed):
        self.scene = types.SimpleNamespace(objects=listed)

    @property
    def active_object(self):
        return bpy.context.active_object


def file(*objects, active=None):
    """A .blend holding these objects, one of them active — what an operator is handed."""
    listed = Objects(objects)
    bpy.data.objects = listed
    bpy.context.active_object = active if active is not None else (objects[0] if objects else None)
    return Context(listed)


def scene(*names):
    """A file holding objects of these names, as both bpy.data.objects and a context see them."""
    return file(*(Obj(name) for name in names))


failures = []


def check(label, got, want):
    ok = got == want
    if not ok:
        failures.append(label)
    print("%s %s: %r%s" % ("ok  " if ok else "FAIL", label, got, "" if ok else " != %r" % (want,)))


# --- Names ---------------------------------------------------------------------------------------

check("default spot reads as the default spot", module.marker_kind(Obj("default.spot")), module.DEFAULT_SPOT)
check("a numbered spot reads as a spot", module.marker_kind(Obj("1.spot")), module.SPOT_SUFFIX)
check("a prop reads as a prop", module.marker_kind(Obj("Mushroom.custom")), module.CUSTOM_SUFFIX)
check("scenery reads as nothing", module.marker_kind(Obj("Floor")), None)
check("a version 2 name reads as nothing", module.marker_kind(Obj("Mushroom.riverify:2")), None)

check("the spot suffix comes off", module.bare_name("1.spot"), "1")
check("the prop suffix comes off", module.bare_name("Mushroom.custom"), "Mushroom")
check("a bare name is left alone", module.bare_name("Floor"), "Floor")

check("re-marking never stacks suffixes", module.apply_marker_name(Obj("x"), "Mushroom.custom", module.CUSTOM_SUFFIX), "Mushroom.custom")
scene("1.spot")
check("a taken name takes Blender's number before the marker", module.apply_marker_name(Obj("1.spot.001"), "1", module.SPOT_SUFFIX), "1.001.spot")
scene("1.spot", "Mushroom.custom", "default.spot", "Floor")
added = [Obj("1.spot.001"), Obj("Mushroom.custom.001"), Obj("Floor.001"), Obj("default.spot")]
check("displaced markers are counted", module.restore_marker_names(added), 2)
check("a spot got its suffix back at the end", added[0].name, "1.001.spot")
check("a prop got its suffix back at the end", added[1].name, "Mushroom.001.custom")
check("scenery keeps Blender's own suffix", added[2].name, "Floor.001")
check("a free marker name is left alone", added[3].name, "default.spot")

check("a gap in the spot numbers is reused", module.next_spot_name(scene("default.spot", "2.spot", "3.spot")), "1.spot")
check("the next free number follows the taken ones", module.next_spot_name(scene("default.spot", "1.spot", "Mushroom.custom")), "2.spot")

check("a doubled suffix reads as the last one", module.DISPLACED_MARKER.match("1.spot.001").group("suffix"), ".spot")
check("a plain marker name is not displaced", module.DISPLACED_MARKER.match("1.spot"), None)


# --- Replace as ----------------------------------------------------------------------------------

calls.clear()
stump = Obj("Stump", location=(1.5, -2.0, 0.25), euler=(0.0, 0.0, 0.3))
context = file(stump, Obj("1.spot"), active=stump)
check("replace-as reports what it replaced", module.replace_with_marker(context, module.SPOT_SUFFIX), ("Stump", "2.spot"))
check("the replaced object is gone", [obj.name for obj in bpy.data.objects], ["1.spot", "2.spot"])
check("a spot is made of a cone", calls[-1][0], "cone")
check("the marker keeps the replaced location", tuple(calls[-1][1]["location"]), (1.5, -2.0, 0.25))
check("the marker keeps the replaced rotation", calls[-1][1]["rotation"], (0.0, 0.0, 0.3))

calls.clear()
existing = Obj("2.spot", location=(0.0, 1.0, 0.5))
context = file(existing, active=existing)
check("a replaced spot keeps its own number", module.replace_with_marker(context, module.SPOT_SUFFIX), ("2.spot", "2.spot"))

calls.clear()
lamp = Obj("Lamp", location=(0.0, 0.0, 1.0))
context = file(lamp, active=lamp)
check("the plush position takes the one name it has", module.replace_with_marker(context, module.DEFAULT_SPOT), ("Lamp", module.DEFAULT_SPOT))
check("the plush position is made of a sphere", calls[-1][0], "sphere")

calls.clear()
decor = Obj("Decor", location=(4.0, 0.0, 0.0))
context = file(decor, Obj("default.spot"), active=decor)
check("adding a marker keeps the name it is given", module.add_marker(context, module.SPOT_SUFFIX, "3.spot", (4.0, 0.0, 0.0)), "3.spot")
calls.clear()
module.add_marker_primitive(module.DEFAULT_SPOT, (0.0, 0.0, 0.0), (0.0, 0.0, 0.0))
module.add_marker_primitive(module.SPOT_SUFFIX, (0.0, 0.0, 0.0), (0.0, 0.0, 0.0))
check("the plush position and a spot are different primitives", [which for which, _ in calls], ["sphere", "cone"])


# --- Import gates --------------------------------------------------------------------------------

def package(path, version=3, glb=True):
    """A scene package on disk, laid out as the add-on writes it."""
    with zipfile.ZipFile(path, "w") as archive:
        if glb:
            archive.writestr("scene.glb", b"glTF")
        if version:
            archive.writestr("scene.json", json.dumps({
                "format": "riverify-scene",
                "formatVersion": version,
                "name": "Hand edited",
                "plush": {"name": "default.spot", "position": [0, 0, 0], "rotation": [0, 0, 0, 1]},
                "customObjects": [],
                "plushPositions": [],
            }))
    return path


tmp = pathlib.Path(tempfile.mkdtemp())
current = package(tmp / "current.zip")
old = package(tmp / "old.zip", version=2)
headless = package(tmp / "headless.zip", glb=False)
jsonless = package(tmp / "jsonless.zip", version=None)
not_a_package = tmp / "notes.txt"
not_a_package.write_text("not a package", encoding="utf-8")

check("a file that is not a package is refused", module.import_package(scene(), str(not_a_package)), (False, "That file is not a Riverify scene package: it is not a ZIP."))
check("a package with no scene.json is refused", module.import_package(scene(), str(jsonless)), (False, "That package has no scene.json."))
check("a version 2 package is refused by version", module.import_package(scene(), str(old)), (False, "That package is not a riverify-scene version 3 file."))
check("a package with no scene.glb is refused", module.import_package(scene(), str(headless)), (False, "That package has no scene.glb."))
check("a second plush position is refused", module.import_package(scene("default.spot"), str(current)), (False, "This file already has a plush position; import into an empty file to keep the package's."))
check("an import the stub cannot fill reports no markers", module.import_package(scene(), str(current)), (True, "Imported the package's geometry; it has no markers."))

print("\n%s" % ("NAMES OK" if not failures else "NAMES FAILED: " + ", ".join(failures)))
raise SystemExit(1 if failures else 0)
