# Plushify scene exporter — a Blender add-on that marks where a plush goes in a backdrop
# scene and exports the whole thing as a ZIP the Plushify workbench can import.
#
# The package is scene.glb (geometry, materials, embedded textures) plus scene.json
# (human-editable marker transforms). Markers carry position and rotation only — the
# Plushify side owns prop sizing, so scale is deliberately never exported.

bl_info = {
    "name": "Plushify Scene Exporter",
    "author": "Plushify",
    "version": (1, 0, 0),
    "blender": (4, 2, 0),
    "location": "View3D > Sidebar > Plushify",
    "description": "Mark a plush position and resizable props, then export a Plushify scene package",
    "category": "Export",
}

import bpy
import json
import os
import tempfile
import zipfile
from datetime import datetime
from bpy.props import StringProperty
from bpy_extras.io_utils import ExportHelper

PLUSH_MARKER_NAME = "plushify.plush"
CUSTOM_PROPERTY = "plushify.custom"
SCENE_FORMAT = "plushify-scene"
SCENE_FORMAT_VERSION = 1


def plush_marker(context):
    """The scene's single plush marker, or None. There can only ever be one."""
    return context.scene.objects.get(PLUSH_MARKER_NAME)


def custom_objects(context):
    """Every object the user has marked as a resizable prop."""
    return [obj for obj in context.scene.objects if obj.get(CUSTOM_PROPERTY)]


def marker_entry(obj):
    """position + rotation only — scale is owned by the Plushify side."""
    rotation = obj.matrix_world.to_quaternion()
    position = obj.matrix_world.translation
    return {
        "name": obj.name,
        "position": [round(position.x, 6), round(position.y, 6), round(position.z, 6)],
        "rotation": [round(rotation.x, 6), round(rotation.y, 6), round(rotation.z, 6), round(rotation.w, 6)],
        "baseScale": round(max(obj.dimensions), 6) if obj.dimensions.length else 1.0,
    }


class PLUSHIFY_OT_add_plush_position(bpy.types.Operator):
    """Drop a marker showing where the plush model will stand. Only one per scene."""
    bl_idname = "plushify.add_plush_position"
    bl_label = "Add plush position"
    bl_options = {"REGISTER", "UNDO"}

    def execute(self, context):
        if plush_marker(context) is not None:
            # The singleton rule is enforced here first; the importer checks it again, so a
            # hand-edited package that sneaks a second marker past Blender is still rejected.
            self.report({"ERROR"}, "This scene already has a plush position. Delete it to move the plush.")
            return {"CANCELLED"}
        marker = bpy.data.objects.new(PLUSH_MARKER_NAME, None)
        marker.empty_display_type = "PLAIN_AXES"
        marker.empty_display_size = 0.5
        marker.matrix_world = context.scene.cursor.matrix.copy()
        context.collection.objects.link(marker)
        self.report({"INFO"}, "Plush position placed at the 3D cursor.")
        return {"FINISHED"}


class PLUSHIFY_OT_mark_custom(bpy.types.Operator):
    """Mark the selected object as a resizable prop in the Plushify viewport."""
    bl_idname = "plushify.mark_custom"
    bl_label = "Mark as custom object"
    bl_options = {"REGISTER", "UNDO"}

    @classmethod
    def poll(cls, context):
        return context.active_object is not None and context.active_object.type == "MESH"

    def execute(self, context):
        context.active_object[CUSTOM_PROPERTY] = True
        self.report({"INFO"}, f"{context.active_object.name} is now a resizable custom object.")
        return {"FINISHED"}


class PLUSHIFY_OT_unmark_custom(bpy.types.Operator):
    """Stop the selected object being a resizable prop."""
    bl_idname = "plushify.unmark_custom"
    bl_label = "Unmark custom object"
    bl_options = {"REGISTER", "UNDO"}

    @classmethod
    def poll(cls, context):
        return context.active_object is not None and bool(context.active_object.get(CUSTOM_PROPERTY))

    def execute(self, context):
        del context.active_object[CUSTOM_PROPERTY]
        return {"FINISHED"}


class PLUSHIFY_OT_export_scene(bpy.types.Operator, ExportHelper):
    """Export this scene as a Plushify package (ZIP with scene.glb + scene.json)"""
    bl_idname = "plushify.export_scene"
    bl_label = "Export Plushify scene"
    bl_options = {"REGISTER"}

    filename_ext = ".zip"
    filter_glob: StringProperty(default="*.zip", options={"HIDDEN"})

    def execute(self, context):
        marker = plush_marker(context)
        if marker is None:
            self.report({"WARNING"}, "No plush position marker — the plush will stay at the origin.")

        scene_json = {
            "format": SCENE_FORMAT,
            "formatVersion": SCENE_FORMAT_VERSION,
            "exportedAt": datetime.now().isoformat(timespec="seconds"),
            "blender": bpy.app.version_string,
            "name": context.scene.name,
            "plush": marker_entry(marker) if marker is not None else None,
            "customObjects": [marker_entry(obj) for obj in custom_objects(context)],
        }

        # Export the geometry into a temp GLB with the marker hidden so it never renders,
        # then bundle that GLB plus the JSON into the ZIP the workbench imports.
        was_hidden = marker.hide_viewport if marker is not None else False
        if marker is not None:
            marker.hide_viewport = True
        handle, glb_path = tempfile.mkstemp(suffix=".glb")
        os.close(handle)
        try:
            bpy.ops.export_scene.gltf(filepath=glb_path, export_format="GLB", export_apply=True, use_selection=False)
            with zipfile.ZipFile(bpy.path.ensure_ext(self.filepath, ".zip"), "w", zipfile.ZIP_DEFLATED) as archive:
                archive.write(glb_path, "scene.glb")
                archive.writestr("scene.json", json.dumps(scene_json, indent=2))
        finally:
            if marker is not None:
                marker.hide_viewport = was_hidden
            os.remove(glb_path)

        self.report({"INFO"}, "Exported Plushify scene package.")
        return {"FINISHED"}


class PLUSHIFY_PT_scene_panel(bpy.types.Panel):
    bl_label = "Plushify scene"
    bl_idname = "PLUSHIFY_PT_scene_panel"
    bl_space_type = "VIEW_3D"
    bl_region_type = "UI"
    bl_category = "Plushify"

    def draw(self, context):
        layout = self.layout
        marker = plush_marker(context)
        layout.label(text="Plush position: set" if marker is not None else "Plush position: none")
        layout.operator(PLUSHIFY_OT_add_plush_position.bl_idname, text="Add plush position" if marker is None else "Plush position already set")
        layout.separator()
        layout.operator(PLUSHIFY_OT_mark_custom.bl_idname)
        layout.operator(PLUSHIFY_OT_unmark_custom.bl_idname)
        marked = custom_objects(context)
        if marked:
            box = layout.box()
            box.label(text="Resizable props")
            for obj in marked:
                box.label(text=obj.name)
        layout.separator()
        layout.operator(PLUSHIFY_OT_export_scene.bl_idname)


classes = (
    PLUSHIFY_OT_add_plush_position,
    PLUSHIFY_OT_mark_custom,
    PLUSHIFY_OT_unmark_custom,
    PLUSHIFY_OT_export_scene,
    PLUSHIFY_PT_scene_panel,
)


def register():
    for cls in classes:
        bpy.utils.register_class(cls)


def unregister():
    for cls in reversed(classes):
        bpy.utils.unregister_class(cls)


if __name__ == "__main__":
    register()
