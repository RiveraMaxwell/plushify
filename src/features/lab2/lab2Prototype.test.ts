import { describe, it, expect } from "vitest"
import { buildFaceTables } from "./lab2GeometryInput"
import { measure } from "./lab2Measurement"
import { calibrate, calibratedArea } from "./lab2Calibration"
import type { ProjectModel, MeshFace } from "../../types/project"

function undistortedQuad(): ProjectModel {
  const vertices: [number, number, number][] = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]]
  const uvs: [number, number][] = [[0, 0], [1, 0], [1, 1], [0, 1]]
  const faces: MeshFace[] = [
    { vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 0, seamMask: 0 },
    { vertices: [0, 2, 3], uvs: [0, 2, 3], pieceId: 0, seamMask: 0 },
  ]
  return { vertices, uvs, faces, originalSize: [1, 1, 0] }
}

function stretchedQuad(): ProjectModel {
  const model = undistortedQuad()
  return { ...model, vertices: model.vertices.map(([x, y, z]) => [x * 2, y, z]) as [number, number, number][] }
}

function degenerateFace(): ProjectModel {
  const vertices: [number, number, number][] = [[0, 0, 0], [1, 0, 0], [2, 0, 0]]
  const uvs: [number, number][] = [[0, 0], [1, 0], [2, 0]]
  const faces: MeshFace[] = [{ vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 0, seamMask: 0 }]
  return { vertices, uvs, faces, originalSize: [2, 0, 0] }
}

const reference = { kind: "uv-chart" as const, id: "test", basis: "uv-chart" as const, calibration: "none" as const }

describe("lab2 measurement prototype", () => {
  it("flat undistorted quad: area ratio 1", () => {
    const model = undistortedQuad()
    const tables = buildFaceTables(model, "piece")
    const result = measure(tables, reference)
    expect(result.faceCount).toBe(2)
    expect(result.coverage.flagged).toBe(0)
    expect(result.coverage.measurable).toBe(2)
    result.flags.forEach((flag) => expect(flag).toBe("measurable"))
    result.channels.area.values.forEach((value) => expect(value).toBeCloseTo(1, 5))
    // Regression: the transposed-inverse bug made every shape channel report
    // distortion on this perfect quad (length ~= 0.481, directional ~= 1).
    result.channels.length.values.forEach((value) => expect(value).toBeCloseTo(0, 10))
    result.channels.directional.values.forEach((value) => expect(value).toBeCloseTo(0, 10))
    result.channels.shear.values.forEach((value) => expect(value).toBeCloseTo(0, 10))
    result.channels.angle.values.forEach((value) => expect(value).toBeCloseTo(0, 10))
  })
  it("stretched quad: area 2, length, directional", () => {
    const model = stretchedQuad()
    const tables = buildFaceTables(model, "piece")
    const result = measure(tables, reference)
    result.channels.area.values.forEach((v) => expect(v).toBeCloseTo(2, 5))
    // s1 = 2, s2 = 1 for a 2x1 quad over a 1x1 UV quad.
    expect(result.channels.length.values[0]).toBeCloseTo(0.5 * Math.log(2), 10)
    expect(result.channels.directional.values[0]).toBeCloseTo(Math.log(2), 10)
    expect(result.channels.shear.values[0]).toBeCloseTo(1 / 3, 10)
    // Angle must be non-zero here; the old signed-sum form always returned 0.
    expect(result.channels.angle.values[0]).toBeGreaterThan(0.1)
  })
  it("degenerate face flagged", () => {
    const model = degenerateFace()
    const tables = buildFaceTables(model, "piece")
    const result = measure(tables, reference)
    expect(result.flags[0]).toBe("degenerate3d")
    expect(result.coverage.flagged).toBe(1)
    expect(result.coverage.measurable).toBe(0)
    expect(Number.isFinite(result.channels.area.values[0])).toBe(false)
    expect(result.channels.area.worst).toBeUndefined()
  })
  it("per-group calibration", () => {
    const model = stretchedQuad()
    const tables = buildFaceTables(model, "piece")
    const result = measure(tables, reference)
    const calib = calibrate(tables, result, "per-group-scale")
    expect(calib.mode).toBe("per-group-scale")
    const calibrated = calibratedArea(tables, result, calib)
    calibrated.forEach((v) => expect(v).toBeCloseTo(1, 5))
  })
  it("none calibration leaves raw area", () => {
    const model = stretchedQuad()
    const tables = buildFaceTables(model, "piece")
    const result = measure(tables, reference)
    const calib = calibrate(tables, result, "none")
    expect(calib.mode).toBe("none")
    const calibrated = calibratedArea(tables, result, calib)
    calibrated.forEach((v) => expect(v).toBeCloseTo(2, 5))
  })

  it("uniformly scaled UV reads zero on every shape channel", () => {
    const base = undistortedQuad()
    const model: ProjectModel = { ...base, uvs: base.uvs.map(([x, y]) => [x * 0.25 + 3, y * 0.25 - 2]) as [number, number][] }
    const result = measure(buildFaceTables(model, "piece"), reference)
    result.channels.area.values.forEach((v) => expect(v).toBeCloseTo(16, 8))
    result.channels.length.values.forEach((v) => expect(v).toBeCloseTo(0, 10))
    result.channels.directional.values.forEach((v) => expect(v).toBeCloseTo(0, 10))
    result.channels.shear.values.forEach((v) => expect(v).toBeCloseTo(0, 10))
    result.channels.angle.values.forEach((v) => expect(v).toBeCloseTo(0, 10))
    const calibrated = calibratedArea(buildFaceTables(model, "piece"), result, calibrate(buildFaceTables(model, "piece"), result, "per-group-scale"))
    calibrated.forEach((v) => expect(v).toBeCloseTo(1, 10))
  })
});

