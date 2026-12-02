import re

lines = open("blender/riverify_scene.py").read().splitlines()
for i, line in enumerate(lines):
    if re.search(r"^def |^Y_UP|blender_point|gltf_point|blender_matrix|gltf_matrix|inverted", line):
        print(i + 1, line)
