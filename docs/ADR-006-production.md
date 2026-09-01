# ADR-006: Production compiler

Production is a staged compiler with separate geometry, allowance, nesting, and tiling ports. It must reject invalid contours and document numerical and join policies before output is trusted.