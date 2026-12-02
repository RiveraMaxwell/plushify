# Riverify scene exporter — a Blender add-on that places the markers a backdrop scene needs, exports
# the whole thing as a ZIP the Riverify workbench imports, and reopens an exported package so the
# scene can be edited and exported again.
#
# The package is scene.glb (geometry, materials, embedded textures and the markers themselves) plus
# scene.json (a copy of every marker's transform, in the space the app reads it in). A marker is an
# object whose name declares it, and markers are ordinary objects that stay in the GLB — that is how
# the app draws them, and how it knows which one to hide while the plush stands on it:
#   default.spot   the default plush position — added as a sphere. Singleton.
#   N.spot         an extra plush position — added as a cone, numbered 1, 2, 3, …
#   <name>.custom  a resizable prop — the selected object is marked with this suffix.
#
# Markers carry position and rotation only — the app owns prop sizing, so scale is never exported.
# scene.json writes those transforms in glTF's Y-up space (see Y_UP below), the space the app reads;
# the GLB's own copy of them is already in that space because Blender's exporter converts it, so the
# two have to agree — which is what test_riverify_scene.py and check_package.py pin down.
#
# Import is the same trip backwards: scene.glb brings the geometry and every marker with it, and
# scene.json is only the format gate (and the app's copy of the markers).

bl_info = {
    "name": "Riverify Scene",
    "author": "Riverify",
    "version": (3, 0, 0),
    "blender": (4, 2, 0),
    "location": "View3D > Sidebar > Riverify",
    "description": "Mark plush positions and resizable props, export a Riverify scene package, or reopen one to edit",
    "category": "Import-Export",
}

import bpy
import json
import math
import os
import re
import tempfile
import zipfile
from datetime import datetime
from bpy.props import StringProperty
from bpy_extras.io_utils import ExportHelper, ImportHelper

SCENE_FORMAT = "riverify-scene"
SCENE_FORMAT_VERSION = 3

# Marker names — the suffix on the object's own name *is* the marker.
DEFAULT_SPOT = "default.spot"
SPOT_SUFFIX = ".spot"
CUSTOM_SUFFIX = ".custom"
MARKER_NAMES = {DEFAULT_SPOT: "default plush position", SPOT_SUFFIX: "plush spot", CUSTOM_SUFFIX: "custom object"}

# A marker name with Blender's own collision suffix pushed after it ("1.spot.001"): the importer
# moves the marker back to the end, or the object is quietly dropped from the panel.
DISPLACED_MARKER = re.compile(r"^(?P<base>.*?)(?P<suffix>\.spot|\.custom)(?P<index>\.\d+)$")

# Blender's default unit is the metre and a marker is a landmark, not scenery: small enough to sit
# inside a plush's footprint, big enough to grab in the viewport.
MARKER_RADIUS = 0.08
MARKER_DEPTH = 0.16
DEFAULT_SPOT_COLOR = (0.937, 0.49, 0.376, 1.0)
SPOT_COLOR = (0.56, 0.82, 0.75, 1.0)


def marker_kind(obj):
    """Which marker this object's name declares, or None when it declares none."""
    if obj.name == DEFAULT_SPOT:
        return DEFAULT_SPOT
    if obj.name.endswith(CUSTOM_SUFFIX):
        return CUSTOM_SUFFIX
    if obj.name.endswith(SPOT_SUFFIX):
        return SPOT_SUFFIX
    return None


def objects_by_kind(context, kind):
    return [obj for obj in context.scene.objects if marker_kind(obj) == kind]


from mathutils import Matrix

# Blender is Z-up; glTF — and therefore the GLB the app loads and every marker number in
# scene.json — is Y-up. The exporter swizzles every point as (x, y, z)_gltf = (x, z, -y)_blender,
# which is exactly this basis change; markers are read straight into three.js, so they need the
# same one. Without it the surface pick reads Blender's depth axis and the plush lands at the
# marker's depth instead of on top of it.
Y_UP = Matrix.Rotation(math.radians(-90), 4, "X")


def gltf_point(point):
    """A Blender-space point in the Y-up space the app reads."""
    return Y_UP @ point


def gltf_matrix(matrix):
    """A Blender-space transform in the Y-up space the app reads: points swizzle, rotations turn with them."""
    return Y_UP @ matrix @ Y_UP.inverted()


def marker_entry(obj):
    """A marker's transform as the app reads it — position and rotation only; scale is owned by the app.

    The marked object's own origin is the marker, verbatim. That point is where the app stands the
    plush and the pivot it turns the plush around, so a marker only survives an export/import round
    trip if nothing reinterprets it. A solid marker is no different: the plush's base lands on the
    origin you placed, not on the top of the mesh, so mark an empty (Add > Empty) or an object whose
    origin already sits where the plush should stand. All of it in glTF's Y-up space, the space the
    app reads — see Y_UP above.
    """
    world = obj.matrix_world
    position = gltf_point(world.translation)
    rotation = gltf_matrix(world).to_quaternion()
    return {
        "name": obj.name,
        "position": [round(position.x, 6), round(position.y, 6), round(position.z, 6)],
        "rotation": [round(rotation.x, 6), round(rotation.y, 6), round(rotation.z, 6), round(rotation.w, 6)],
    }


def bare_name(name):
    """A name without its marker suffix, so re-marking never stacks suffixes."""
    for suffix in (SPOT_SUFFIX, CUSTOM_SUFFIX):
        if name.endswith(suffix):
            return name[: -len(suffix)]
    return name


def apply_marker_name(obj, base, suffix):
    """Name an object for its marker, keeping the suffix last — the suffix *is* the marker.

    Blender answers a name that is taken by appending its own numeric suffix, which would push the
    marker out of the name and hide the object from the panel, so a free base is picked first: on a
    second import of the same package a prop comes back as `Mushroom.001.custom`, still marked.
    """
    base = bare_name(base)
    candidate = f"{base}{suffix}"
    index = 1
    while any(other != obj and other.name == candidate for other in bpy.data.objects):
        candidate = f"{base}.{index:03d}{suffix}"
        index += 1
    obj.name = candidate
    return candidate


def marker_material(name, color):
    """One flat color per marker kind, so a marker reads as a marker in the app as well as here."""
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    principled = material.node_tree.nodes.get("Principled BSDF")
    if principled:
        principled.inputs["Base Color"].default_value = color
    return material


def dress_marker(obj, name, material_name, color):
    """Make the object a primitive operator just created into the marker it was added for."""
    obj.name = name
    # An object outside this scene can already hold the name, and Blender answers that with its own
    # numeric suffix, which pushes the marker out of the name; put it back at the end.
    restore_marker_names([obj])
    obj.data.materials.clear()
    obj.data.materials.append(marker_material(material_name, color))
    return obj.name


def next_spot_name(context):
    """The lowest free `N.spot` — deleting a spot frees its number for the next one added."""
    taken = {obj.name for obj in context.scene.objects}
    index = 1
    while f"{index}{SPOT_SUFFIX}" in taken:
        index += 1
    return f"{index}{SPOT_SUFFIX}"


def restore_marker_names(added):
    """Put markers back at the end of names Blender's collision handling pushed them out of.

    Importing a package into a file that already holds its markers lands them as `1.spot.001`, which
    the panel would not read as a marker at all.
    """
    restored = 0
    for obj in added:
        match = DISPLACED_MARKER.match(obj.name)
        if not match:
            continue
        apply_marker_name(obj, match.group("base"), match.group("suffix"))
        restored += 1
    return restored


def add_marker_primitive(kind, location, rotation):
    """The primitive a marker of this kind is made of: a sphere for the plush position, a cone for a spot."""
    if kind == DEFAULT_SPOT:
        bpy.ops.mesh.primitive_uv_sphere_add(radius=MARKER_RADIUS, location=location, rotation=rotation)
    else:
        bpy.ops.mesh.primitive_cone_add(radius1=MARKER_RADIUS, depth=MARKER_DEPTH, location=location, rotation=rotation)


def marker_style(kind):
    """The material a marker of this kind carries, so a marker reads as a marker in the app as well."""
    return ("Riverify default spot", DEFAULT_SPOT_COLOR) if kind == DEFAULT_SPOT else ("Riverify spot", SPOT_COLOR)


def add_marker(context, kind, name, location, rotation=(0.0, 0.0, 0.0)):
    """Make a marker of this kind at a point, named and dressed. Returns the name it landed under."""
    add_marker_primitive(kind, location, rotation)
    material_name, color = marker_style(kind)
    return dress_marker(context.active_object, name, material_name, color)


def replace_with_marker(context, kind):
    """Replace the active object with a marker of this kind, on the transform it was placed with.

    Nothing of the replaced object carries over but where it stood and which way it faced: the plush's
    size is the app's to own, and the primitive — cone or sphere — is what makes a marker readable in
    the viewport. Undo brings the object back.
    """
    obj = context.active_object
    location, rotation, _scale = obj.matrix_world.decompose()
    # A spot being replaced keeps its own number, so swapping decorations for spots never renumbers
    # the ones already in the scene; everything else takes the next free spot name.
    if kind == DEFAULT_SPOT:
        name = DEFAULT_SPOT
    elif marker_kind(obj) == SPOT_SUFFIX:
        name = obj.name
    else:
        name = next_spot_name(context)
    replaced = obj.name
    bpy.data.objects.remove(obj, do_unlink=True)
    return replaced, add_marker(context, kind, name, location, rotation.to_euler())


class RIVERIFY_OT_add_default_spot(bpy.types.Operator):
    """Add the default plush position — a small sphere at the 3D cursor. Only one per scene."""
    bl_idname = "riverify.add_default_spot"
    bl_label = "Add default plush position"
    bl_options = {"REGISTER", "UNDO"}

    @classmethod
    def poll(cls, context):
        return not objects_by_kind(context, DEFAULT_SPOT)

    def execute(self, context):
        add_marker(context, DEFAULT_SPOT, DEFAULT_SPOT, context.scene.cursor.location)
        self.report({"INFO"}, "Added the default plush position at the 3D cursor.")
        return {"FINISHED"}


class RIVERIFY_OT_add_plush_spot(bpy.types.Operator):
    """Add a plush spot — a small cone at the 3D cursor that the plush can be moved to."""
    bl_idname = "riverify.add_plush_spot"
    bl_label = "Add plush spot"
    bl_options = {"REGISTER", "UNDO"}

    def execute(self, context):
        name = add_marker(context, SPOT_SUFFIX, next_spot_name(context), context.scene.cursor.location)
        self.report({"INFO"}, "Added %s at the 3D cursor." % name)
        return {"FINISHED"}


class RIVERIFY_OT_replace_default_spot(bpy.types.Operator):
    """Replace the selected object with the default plush position, on its own transform."""
    bl_idname = "riverify.replace_default_spot"
    bl_label = "Replace as default plush position"
    bl_options = {"REGISTER", "UNDO"}

    @classmethod
    def poll(cls, context):
        obj = context.active_object
        # Replacing the plush position with itself is the one case that adds no second one.
        return obj is not None and (marker_kind(obj) == DEFAULT_SPOT or not objects_by_kind(context, DEFAULT_SPOT))

    def execute(self, context):
        replaced, name = replace_with_marker(context, DEFAULT_SPOT)
        self.report({"INFO"}, "Replaced %s with the default plush position %s." % (replaced, name))
        return {"FINISHED"}


class RIVERIFY_OT_replace_plush_spot(bpy.types.Operator):
    """Replace the selected object with a plush spot, on its own transform."""
    bl_idname = "riverify.replace_plush_spot"
    bl_label = "Replace as plush spot"
    bl_options = {"REGISTER", "UNDO"}

    @classmethod
    def poll(cls, context):
        return context.active_object is not None

    def execute(self, context):
        replaced, name = replace_with_marker(context, SPOT_SUFFIX)
        self.report({"INFO"}, "Replaced %s with %s." % (replaced, name))
        return {"FINISHED"}


class RIVERIFY_OT_mark_custom(bpy.types.Operator):
    """Mark the selected object as a resizable prop in the Riverify viewport."""
    bl_idname = "riverify.mark_custom"
    bl_label = "Mark as custom object"
    bl_options = {"REGISTER", "UNDO"}

    @classmethod
    def poll(cls, context):
        return context.active_object is not None

    def execute(self, context):
        obj = context.active_object
        if marker_kind(obj) == CUSTOM_SUFFIX:
            self.report({"ERROR"}, "%s is already a custom object." % obj.name)
            return {"CANCELLED"}
        self.report({"INFO"}, "Marked as a custom object: %s" % apply_marker_name(obj, obj.name, CUSTOM_SUFFIX))
        return {"FINISHED"}


class RIVERIFY_OT_unmark(bpy.types.Operator):
    """Remove the custom-object suffix from the selected object."""
    bl_idname = "riverify.unmark"
    bl_label = "Unmark object"
    bl_options = {"REGISTER", "UNDO"}

    @classmethod
    def poll(cls, context):
        return context.active_object is not None and marker_kind(context.active_object) == CUSTOM_SUFFIX

    def execute(self, context):
        context.active_object.name = bare_name(context.active_object.name)
        self.report({"INFO"}, "Unmarked: %s" % context.active_object.name)
        return {"FINISHED"}


class RIVERIFY_OT_export_scene(bpy.types.Operator, ExportHelper):
    """Export this scene as a Riverify package (ZIP with scene.glb + scene.json)"""
    bl_idname = "riverify.export_scene"
    bl_label = "Export Riverify scene"
    bl_options = {"REGISTER"}

    filename_ext = ".zip"
    filter_glob: StringProperty(default="*.zip", options={"HIDDEN"})

    def execute(self, context):
        defaults = objects_by_kind(context, DEFAULT_SPOT)
        customs = objects_by_kind(context, CUSTOM_SUFFIX)
        spots = objects_by_kind(context, SPOT_SUFFIX)
        if not defaults and not spots:
            self.report({"WARNING"}, "No plush position — the plush will stay at the origin.")

        scene_json = {
            "format": SCENE_FORMAT,
            "formatVersion": SCENE_FORMAT_VERSION,
            "exportedAt": datetime.now().isoformat(timespec="seconds"),
            "blender": bpy.app.version_string,
            "name": context.scene.name,
            "plush": marker_entry(defaults[0]) if defaults else None,
            "customObjects": [marker_entry(obj) for obj in customs],
            "plushPositions": [marker_entry(obj) for obj in spots],
        }

        # Nothing leaves the scene for the export: the markers are ordinary objects, so the GLB carries
        # them and their transforms — already in the app's Y-up space, because the exporter converts
        # them — right alongside the geometry. scene.json repeats them for the app's marker list and
        # for the format gate the importer checks.
        handle, glb_path = tempfile.mkstemp(suffix=".glb")
        os.close(handle)
        try:
            bpy.ops.export_scene.gltf(filepath=glb_path, export_format="GLB", export_apply=True, use_selection=False)
            with zipfile.ZipFile(bpy.path.ensure_ext(self.filepath, ".zip"), "w", zipfile.ZIP_DEFLATED) as archive:
                archive.write(glb_path, "scene.glb")
                archive.writestr("scene.json", json.dumps(scene_json, indent=2))
        finally:
            os.remove(glb_path)

        self.report({"INFO"}, "Exported Riverify scene package.")
        return {"FINISHED"}


# --- Import -------------------------------------------------------------------------------------
#
# Reopen a package so a scene can be edited and exported again. Everything comes back from
# scene.glb — the geometry (props keep the transforms baked into it; modifiers were applied on the
# way out and cannot come back) and the markers, which are ordinary objects now. scene.json is read
# for the format gate alone. Import only adds: it never clears what the file already holds.


def import_package(context, filepath):
    """Rebuild a marked scene from an exported package. Returns (ok, message)."""
    if not zipfile.is_zipfile(filepath):
        return False, "That file is not a Riverify scene package: it is not a ZIP."
    before = set(context.scene.objects)
    with zipfile.ZipFile(filepath) as archive:
        try:
            config = json.loads(archive.read("scene.json"))
        except KeyError:
            return False, "That package has no scene.json."
        except ValueError:
            return False, "scene.json in that package is not valid JSON."
        if config.get("format") != SCENE_FORMAT or config.get("formatVersion") != SCENE_FORMAT_VERSION:
            return False, "That package is not a %s version %s file." % (SCENE_FORMAT, SCENE_FORMAT_VERSION)
        if config.get("plush") and objects_by_kind(context, DEFAULT_SPOT):
            return False, "This file already has a plush position; import into an empty file to keep the package's."
        handle, glb_path = tempfile.mkstemp(suffix=".glb")
        os.close(handle)
        try:
            with open(glb_path, "wb") as file:
                file.write(archive.read("scene.glb"))
            bpy.ops.import_scene.gltf(filepath=glb_path)
        except KeyError:
            return False, "That package has no scene.glb."
        except (AttributeError, RuntimeError) as error:
            return False, "Could not read the package's geometry: %s" % error
        finally:
            if os.path.exists(glb_path):
                os.remove(glb_path)

    restored = restore_marker_names([obj for obj in context.scene.objects if obj not in before])
    counts = [(MARKER_NAMES[kind], len(objects_by_kind(context, kind))) for kind in (DEFAULT_SPOT, SPOT_SUFFIX, CUSTOM_SUFFIX)]
    summary = ", ".join("%d %s" % (count, name) for name, count in counts if count)
    if not summary:
        return True, "Imported the package's geometry; it has no markers."
    if restored:
        return True, "Imported %s; %d marker name(s) had Blender's own suffix moved back to the end." % (summary, restored)
    return True, "Imported %s." % summary


class RIVERIFY_OT_import_scene(bpy.types.Operator, ImportHelper):
    """Open an exported Riverify package back into Blender so it can be edited and exported again."""
    bl_idname = "riverify.import_scene"
    bl_label = "Import Riverify scene"
    bl_options = {"REGISTER", "UNDO"}

    filename_ext = ".zip"
    filter_glob: StringProperty(default="*.zip", options={"HIDDEN"})

    def execute(self, context):
        ok, message = import_package(context, self.filepath)
        self.report({"INFO" if ok else "ERROR"}, message)
        return {"FINISHED"} if ok else {"CANCELLED"}


class RIVERIFY_PT_scene_panel(bpy.types.Panel):
    bl_label = "Riverify scene"
    bl_idname = "RIVERIFY_PT_scene_panel"
    bl_space_type = "VIEW_3D"
    bl_region_type = "UI"
    bl_category = "Riverify"

    def draw(self, context):
        layout = self.layout
        defaults = objects_by_kind(context, DEFAULT_SPOT)
        spots = objects_by_kind(context, SPOT_SUFFIX)
        customs = objects_by_kind(context, CUSTOM_SUFFIX)
        layout.label(text="Plush position: set" if defaults else "Plush position: none")
        layout.operator(RIVERIFY_OT_add_default_spot.bl_idname)
        layout.operator(RIVERIFY_OT_add_plush_spot.bl_idname)
        layout.operator(RIVERIFY_OT_replace_default_spot.bl_idname)
        layout.operator(RIVERIFY_OT_replace_plush_spot.bl_idname)
        layout.separator()
        layout.operator(RIVERIFY_OT_mark_custom.bl_idname)
        layout.operator(RIVERIFY_OT_unmark.bl_idname)
        for kind, group in ((SPOT_SUFFIX, spots), (CUSTOM_SUFFIX, customs)):
            if group:
                box = layout.box()
                box.label(text=f"{MARKER_NAMES[kind]}s")
                for obj in group:
                    box.label(text=obj.name)
        layout.separator()
        layout.operator(RIVERIFY_OT_export_scene.bl_idname)
        layout.operator(RIVERIFY_OT_import_scene.bl_idname)


classes = (
    RIVERIFY_OT_add_default_spot,
    RIVERIFY_OT_add_plush_spot,
    RIVERIFY_OT_replace_default_spot,
    RIVERIFY_OT_replace_plush_spot,
    RIVERIFY_OT_mark_custom,
    RIVERIFY_OT_unmark,
    RIVERIFY_OT_export_scene,
    RIVERIFY_OT_import_scene,
    RIVERIFY_PT_scene_panel,
)


def register():
    for cls in classes:
        bpy.utils.register_class(cls)


def unregister():
    for cls in reversed(classes):
        bpy.utils.unregister_class(cls)


if __name__ == "__main__":
    register()
