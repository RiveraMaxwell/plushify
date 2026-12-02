import pathlib, sys

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
for line in pathlib.Path(sys.argv[1]).read_text(encoding="utf-8", errors="replace").splitlines():
    if "Test Files" in line or "Tests " in line or "VITEST_EXIT" in line or "FAIL" in line:
        print(line)
