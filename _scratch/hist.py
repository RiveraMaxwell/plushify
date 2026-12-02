import subprocess

for args in (
    ["git", "--no-pager", "log", "--oneline", "-6", "--", "blender/riverify_scene.py"],
    ["git", "--no-pager", "log", "-3", "--format=%h %ad %s", "--date=short", "--", "blender/riverify_scene.py"],
    ["git", "--no-pager", "diff", "--stat", "--", "blender/"],
):
    run = subprocess.run(args, capture_output=True, text=True, cwd=r"d:\source_code\plushify")
    print("$", " ".join(args[2:6]))
    print(run.stdout or "(empty)")
    print(run.stderr or "")
