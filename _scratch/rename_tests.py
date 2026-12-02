import pathlib

pkg = pathlib.Path("app/src/features/preview/scenePackage.test.ts")
text = pkg.read_text(encoding="utf-8")
text = text.replace("'shelf.riverify:1'", "'default.spot'")
text = text.replace("'Mushroom.riverify:2'", "'Mushroom.custom'")
text = text.replace("'Stump.riverify:3'", "'1.spot'")
text = text.replace("formatVersion: 2,", "formatVersion: 3,")
pkg.write_text(text, encoding="utf-8")
print("pkg leftovers", text.count("riverify:"))

model = pathlib.Path("app/src/features/preview/SceneModel.test.ts")
text = model.read_text(encoding="utf-8")
text = text.replace(".riverify:2", ".custom").replace("Mushroomriverify2", "Mushroomcustom")
model.write_text(text, encoding="utf-8")
print("model leftovers", text.count("riverify:"))
