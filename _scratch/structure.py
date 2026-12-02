import re

source = open("blender/riverify_scene.py", encoding="utf-8").read()
print("lines", len(source.splitlines()), "chars", len(source))
for index, line in enumerate(source.splitlines(), 1):
    if re.match(r"^(def |class |from |import |[A-Z_]+ = )", line):
        print(index, line)
print("--- leftovers ---")
for word in ("objects_by_type", "PLUSH", "SUFFIX.search", "Quaternion", "Vector(", "blender_point", "blender_matrix", "marker_type", "readable_markers", "imported_object", "riverify:"):
    print(word, source.count(word))
