# ADR-003: Coordinate frame and scale

`SourceMesh.coordinateFrame` defines semantic orientation and `SourceMesh.modelToPhysicalScale` is the sole normal model-to-centimeter scale. Measurements and production calculations must not infer physical size from a canonical model axis.