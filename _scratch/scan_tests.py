import pathlib
import re

PATTERN = re.compile(r"scenePackage|sceneMarkerDisplayName|ScenePlushSpots|SceneSpotMarkers|SceneModel|sceneActive|plushPositions|customObjects|SCENE_FORMAT|formatVersion", re.I)
for path in sorted(pathlib.Path("app/src").rglob("*.test.*")):
    hits = [f"{line}: {text.strip()[:90]}" for line, text in enumerate(path.read_text(encoding="utf-8").splitlines(), 1) if PATTERN.search(text)]
    if hits:
        print("==", path.as_posix())
        for hit in hits[:6]:
            print("   ", hit)
