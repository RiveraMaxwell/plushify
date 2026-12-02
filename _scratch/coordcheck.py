"""Pure-math check of the export/import basis change, no Blender needed.

Y_UP is rotation about X by -90deg. For a rotation matrix R(t):
  Y_UP = [[1,0,0],[0,cos,-sin],[0,sin,cos]] with t=-90 -> cos=0, sin=-1
       = [[1,0,0],[0,0,1],[0,-1,0]]
So gltf_point((x,y,z)) = (x, z, -y). Correct: Blender (x, y, z=up) -> glTF (x, z, y'=up).

blender_point is the inverse change of basis: p -> Y_UP^-1 @ p.
Y_UP^-1 is rotation by +90: [[1,0,0],[0,0,-1],[0,1,0]], so (x,y,z) -> (x,-z,y).

Round trip: blender_point(gltf_point(p)) == p for any p.
Your case: Blender (-1.57717, -0.429187, 1) -> JSON should be (-1.57717, 1, 0.429187).
"""
import math

t = math.radians(-90)
c, s = math.cos(t), math.sin(t)
Y = [[1, 0, 0], [0, c, -s], [0, s, c]]
# inverse of a rotation = transpose
Yinv = [[Y[r][c_] for r in range(3)] for c_ in range(3)]


def matvec(m, v):
    return [m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
            m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
            m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2]]


print("Y_UP rows:", [[round(v, 3) for v in row] for row in Y])
print("Y_UP^-1 rows:", [[round(v, 3) for v in row] for row in Yinv])

gltf_point = lambda p: matvec(Y, p)
blender_point = lambda p: matvec(Yinv, p)

p = (-1.57717, -0.429187, 1.0)
exported = gltf_point(p)
back = blender_point(exported)
print("blender in: ", p)
print("json should:", tuple(round(v, 6) for v in exported))
print("json actual: (-1.577172, -0.429187, 1.0)  <- NO conversion, old v1 writer")
print("reimport:   ", tuple(round(v, 6) for v in back))
print("you saw:     (-1.57717, 1, -0.429187)    <- pure Y/Z swap, no sign change")

# Exhaust the suspect paths: naive swaps produce what?
print()
print("naive swap of raw json on reimport:", (p[0], p[2], p[1]))
print("transpose-style import on raw json:", (p[0], p[2], -p[1]))
