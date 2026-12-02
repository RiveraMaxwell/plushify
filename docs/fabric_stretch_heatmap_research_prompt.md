# Fabric Stretch Heatmap

## UV-Driven Research, Algorithm Development, Validation & Three.js Implementation

**Project type:** Research-first algorithm development\
**Target environment:** Three.js\
**Geometry source:** UV-mapped 3D geometry\
**Primary application:** Fabric and clothing analysis\
**Algorithm scope:** Existing algorithm evaluation and potential novel
algorithm development\
**Workflow:** Supervised, approval required at major milestones

------------------------------------------------------------------------

# 1. Project Mission

Develop a physically meaningful Fabric Stretch Heatmap algorithm for a
Three.js application.

The system must analyze UV-mapped 3D geometry to measure, interpret, and
visualize distortion between a 3D surface and its corresponding 2D
representation.

The objective is not simply to create a colorful heatmap. The objective
is to develop a mathematically defensible, physically meaningful,
numerically stable, and performant measurement system.

First learn the relevant concepts, investigate existing algorithms,
compare their mathematical properties, and determine the most
appropriate approach.

You may:

-   Reuse an existing algorithm.
-   Improve an existing algorithm.
-   Combine multiple existing algorithms.
-   Develop an entirely new algorithm.

Do not invent a new algorithm unnecessarily. Its mathematical validity
and experimental performance must justify its development.

# 2. Confirmed Project Requirements

  -----------------------------------------------------------------------
  Category                            Requirement
  ----------------------------------- -----------------------------------
  Application                         Fabric and clothing

  Geometry source                     UV-mapped 3D model

  Primary measurement                 Combined physical distortion

  Measurement channels                Length, area, angle, directional
                                      stretch, shear

  Reference mode A                    UV-calibrated reference

  Reference mode B                    Original flat-pattern reference

  Calibration                         Automatic RCSS reference-density
                                      calibration

  Algorithm scope                     Existing or novel, based on
                                      research

  Validation                          Synthetic and real-world models

  Visualization                       Three.js heatmap

  Deliverables                        Research, mathematics, prototype,
                                      implementation architecture

  Workflow                            Approval at each major phase
  -----------------------------------------------------------------------

# 3. Critical Concept: Two Independent Reference Modes

The system must support two separate measurement modes. They must not be
treated as interchangeable.

## Mode A: UV-Calibrated Reference

**Purpose:** Measure distortion between the 3D surface and its UV
representation.

Input:

-   3D vertex positions.
-   UV coordinates.
-   Triangle topology.

Research and implement a method that compares the local 3D surface
metric with the corresponding UV metric.

Investigate automatic RCSS reference-density calibration.

Determine how much of the measured difference represents actual local
distortion rather than arbitrary UV scale, rotation, or normalization.

Important considerations:

-   UV coordinates can have arbitrary scale.
-   UV islands can have different scales.
-   UV coordinates can be rotated or translated.
-   UV layouts can contain seams.
-   UV islands can overlap.
-   UV coordinates do not automatically represent physical fabric
    dimensions.

Determine how reference calibration should work without hiding genuine
local distortion.

This mode measures UV parameterization distortion. It must not
automatically claim to measure physical fabric strain.

## Mode B: Flat-Pattern Reference

**Purpose:** Measure physical deformation relative to the original flat
fabric pattern.

Input:

-   Current 3D geometry.
-   UV coordinates.
-   Original flat-pattern geometry or equivalent reference data.
-   Correspondence information between the pattern and the 3D surface.

Investigate how to compare the original flat fabric dimensions against
the corresponding deformed 3D surface.

Research:

-   Original pattern dimensions.
-   Correspondence between pattern coordinates and 3D vertices.
-   Reference triangle construction.
-   Reference edge lengths.
-   Reference area.
-   Directional deformation.
-   Shear deformation.
-   Pattern-to-surface mapping.

The system must identify what additional data is necessary.

Do not assume that the original flat pattern can always be reconstructed
accurately from UV coordinates.

If the reference pattern is unavailable, explain what can and cannot be
measured.

This mode should provide actual deformation measurements only when the
reference configuration is sufficiently defined.

## Mode Separation

Both modes should use a shared mathematical measurement engine where
appropriate, but retain independent reference definitions and
calibration.

Their outputs must be clearly identified.

Do not silently convert a UV distortion measurement into a physical
strain measurement.

# 4. Research Phase 1: Fundamental Understanding

Start by learning the underlying mathematics and geometry. Do not
implement anything.

## 4.1 UV Mapping Fundamentals

Research:

-   What UV coordinates represent.
-   How 3D positions correspond to UV coordinates.
-   Triangle-to-triangle mapping.
-   UV islands.
-   UV seams.
-   Overlapping UVs.
-   UV normalization.
-   UV scaling and rotation.
-   Indexed and non-indexed geometry.
-   UV discontinuities.
-   UV topology versus mesh topology.

Explain the relationship between a 3D surface and its 2D UV
parameterization.

## 4.2 Distortion Fundamentals

Investigate:

-   Length distortion.
-   Area distortion.
-   Angular distortion.
-   Directional distortion.
-   Anisotropic distortion.
-   Compression.
-   Expansion.
-   Shear.

Explain how these types of distortion can coexist.

## 4.3 Fabric Behavior

Research:

-   Warp direction.
-   Weft direction.
-   Bias direction.
-   Fabric stretching.
-   Fabric compression.
-   Shear deformation.
-   Anisotropic material behavior.
-   Fabric simulation.
-   Flat pattern versus 3D garment geometry.

Distinguish geometric measurements from actual material behavior.

A geometric algorithm cannot automatically determine the material
properties of an unknown fabric.

## 4.4 Mathematical Foundations

Investigate:

-   Surface parameterization.
-   First fundamental form.
-   Metric tensors.
-   Jacobian matrices.
-   Singular value decomposition.
-   Principal stretches.
-   Deformation gradients.
-   Strain tensors.

Explain which mathematical concepts are most appropriate for each
reference mode.

**Deliverable:** Fundamental Research Report.

Stop and request approval.

# 5. Research Phase 2: Existing Algorithm Investigation

Investigate existing methods.

At minimum, examine:

1.  UV texel density.
2.  Triangle edge-length comparison.
3.  Area distortion.
4.  Angular distortion.
5.  Conformal distortion.
6.  LSCM-related distortion measurements.
7.  Jacobian-based distortion.
8.  Singular-value-based distortion.
9.  Metric tensor comparison.
10. Deformation gradient and strain tensor methods.

For each method, provide:

-   Mathematical formula.
-   Variable definitions.
-   What it measures.
-   Advantages.
-   Disadvantages.
-   Accuracy limitations.
-   Mesh-resolution sensitivity.
-   Triangle-quality sensitivity.
-   Seam handling.
-   Computational complexity.
-   Three.js compatibility.
-   Fabric-analysis suitability.
-   Applicability to Mode A and Mode B.

Create a comparison matrix.

Identify which methods are suitable for the UV-calibrated mode and which
require an original physical reference pattern.

Do not assume that all methods are interchangeable.

## Existing Project Investigation

If source code is available:

-   Inspect the existing heatmap.
-   Identify its calculation method.
-   Inspect its geometry-processing pipeline.
-   Identify existing reference-density calculations.
-   Identify reusable components.
-   Identify implementation limitations.

Do not modify existing application files during research.

**Deliverable:** Existing Algorithm Comparison Report.

Stop and request approval.

# 6. Research Phase 3: Mathematical Design

Develop a complete mathematical specification.

The following are required research directions, not predetermined final
formulas.

## 6.1 Local Surface Mapping

Establish the relationship between 3D geometry and UV coordinates.

Investigate how to calculate local derivatives and mapping Jacobians.

Explain how to handle degenerate triangles and singular mappings.

## 6.2 Length Distortion

Investigate physical length ratios.

For a reference length L0 and measured length L:

εL = (L - L0) / L0

Explain how the reference length differs between Mode A and Mode B.

## 6.3 Area Distortion

Investigate surface area ratios.

For reference area A0 and measured area A:

εA = (A - A0) / A0

Investigate signed logarithmic ratios and other appropriate
representations.

## 6.4 Angular Distortion

Measure angular differences between corresponding directions.

Investigate:

-   Triangle angle distortion.
-   Local basis comparisons.
-   Shear.
-   Conformal distortion.

## 6.5 Directional Distortion

Investigate singular values of appropriate mapping or deformation
Jacobians.

Determine how to extract:

-   Maximum principal stretch.
-   Minimum principal stretch.
-   Principal directions.
-   Anisotropy.
-   Directional compression and expansion.

Explain how these measurements should be interpreted in both reference
modes.

## 6.6 Combined Measurement

Develop a scientifically justified combined distortion score.

It must consider:

-   Length distortion.
-   Area distortion.
-   Angular distortion.
-   Directional distortion.
-   Shear distortion.

Do not arbitrarily average measurements.

Investigate normalization, dimensional consistency, weighting, and the
possibility of losing important information through aggregation.

The output must preserve independent measurement channels alongside the
combined score.

# 7. Research Phase 4: Automatic RCSS Calibration

Investigate and specify automatic RCSS reference-density calibration.

First, establish the exact definition and mathematical meaning of RCSS
within the project. Do not assume its meaning from the acronym alone.

Investigate:

-   Global reference density.
-   Local reference density.
-   Adaptive reference density.
-   UV island scale differences.
-   Triangle density differences.
-   Model-scale differences.
-   Robust statistical calibration.
-   Outlier handling.
-   Calibration stability.

Clearly distinguish:

1.  Reference calibration.
2.  Actual measured distortion.
3.  Heatmap display normalization.

These must remain separate operations.

Calibration must not hide actual distortion.

Specify how RCSS interacts with both reference modes, and identify any
limitations.

**Deliverable:** Mathematical Specification and Calibration Design.

Stop and request approval.

# 8. Research Phase 5: Algorithm Architecture

Design the complete processing architecture.

Proposed pipeline:

1.  Read Three.js geometry.
2.  Extract positions, UVs, and topology.
3.  Reconstruct triangle correspondence.
4.  Calculate 3D surface metrics.
5.  Calculate UV metrics.
6.  Calculate reference metrics.
7.  Calculate local distortion.
8.  Perform reference calibration.
9.  Calculate independent measurement channels.
10. Calculate combined distortion.
11. Interpolate measurements.
12. Produce heatmap-compatible output.

Investigate whether triangle-based, vertex-based, or hybrid calculations
are most appropriate.

## Three.js Compatibility

Investigate:

-   BufferGeometry.
-   Position attributes.
-   UV attributes.
-   Index buffers.
-   Non-indexed geometry.
-   Shared vertices.
-   UV seams.
-   Material groups.
-   Large meshes.
-   CPU computation.
-   GPU computation.
-   Web Workers.
-   Shader-based visualization.

The algorithm must support actual Three.js geometry.

## Numerical Stability

Handle:

-   Degenerate triangles.
-   Zero-length edges.
-   Very small UV areas.
-   Floating-point precision.
-   Division by zero.
-   Singular matrices.
-   Invalid UV coordinates.
-   Extreme distortion.
-   NaN and Infinity propagation.

Specify appropriate numerical safeguards.

**Deliverable:** Technical Architecture Document.

Stop and request approval.

# 9. Research Phase 6: Experimental Validation

Validation is mandatory. A visually attractive heatmap does not prove
mathematical correctness.

## 9.1 Synthetic Geometry

Create test cases with known mathematical results.

Include:

-   Undistorted plane.
-   Uniform expansion.
-   Uniform compression.
-   Anisotropic stretching.
-   Angular distortion.
-   Shear deformation.
-   Irregular triangulation.
-   Different triangle densities.
-   UV seams.
-   Overlapping UV islands.
-   Degenerate triangles.

For every test:

-   Establish expected results mathematically.
-   Run the proposed algorithm.
-   Compare actual and expected measurements.
-   Calculate measurement errors.
-   Document numerical stability.

Test both reference modes where applicable.

## 9.2 Real-World Geometry

Validate using real garment models and UV layouts.

Include different:

-   Garment shapes.
-   UV configurations.
-   Mesh resolutions.
-   Triangle distributions.
-   Reference patterns.
-   Deformation conditions.

For Mode B, compare against known flat-pattern dimensions or reliable
reference data whenever available.

Do not claim physical accuracy without appropriate reference
information.

## 9.3 Performance Validation

Measure:

-   Processing time.
-   Memory usage.
-   Triangle throughput.
-   Vertex throughput.
-   Scaling with mesh complexity.

Compare different implementation approaches where practical.

## 9.4 Validation Report

Provide:

-   Test inputs.
-   Expected results.
-   Actual results.
-   Error measurements.
-   Performance measurements.
-   Limitations.
-   Failed test cases.

**Deliverable:** Experimental Validation Report.

Stop and request approval.

# 10. Research Phase 7: Experimental Prototype

Only after mathematical design and validation strategy are approved,
develop a standalone prototype.

The prototype must:

-   Accept Three.js BufferGeometry.
-   Read positions and UV coordinates.
-   Calculate distortion measurements.
-   Support Mode A and Mode B where reference data is available.
-   Support automatic RCSS calibration.
-   Generate combined measurements.
-   Preserve independent measurement channels.
-   Handle invalid geometry.
-   Produce heatmap-compatible data.

Keep the measurement engine independent of rendering.

Do not integrate into production application code yet.

Compare the prototype with any existing implementation.

**Deliverable:** Working Prototype and Test Suite.

Stop and request approval.

# 11. Heatmap Visualization Specification

Design a visualization system that represents meaningful numerical
measurements.

Investigate visualization of:

-   No distortion.
-   Expansion.
-   Compression.
-   High distortion.
-   Anisotropy.
-   Shear.

Specify:

-   Heatmap color mapping.
-   Numerical value interpretation.
-   Thresholds.
-   Combined visualization.
-   Independent measurement visualization.
-   Display normalization.
-   Directional visualization.

Avoid misleading color normalization.

The same physical measurement should remain interpretable across
different models and reference configurations.

# 12. Final Implementation Specification

Prepare a complete implementation plan for the Three.js application.

Include:

-   Module architecture.
-   Proposed file structure.
-   Data structures.
-   Input/output definitions.
-   Geometry-processing pipeline.
-   Reference-mode selection.
-   Calibration system.
-   Measurement engine.
-   Interpolation.
-   Heatmap rendering.
-   Performance considerations.
-   Testing requirements.

Keep algorithm logic modular so individual measurement methods can be
improved independently.

# 13. Final Deliverables

## A. Research Documentation

-   UV fundamentals.
-   Physical fabric deformation fundamentals.
-   Existing algorithm comparison.
-   Mathematical references.
-   Research conclusions.

## B. Mathematical Specification

-   Equations.
-   Variable definitions.
-   Reference modes.
-   RCSS calibration.
-   Combined scoring.
-   Interpolation.
-   Numerical stability.

## C. Architecture

-   Processing pipeline.
-   Three.js integration.
-   Module responsibilities.
-   Performance design.

## D. Experimental Prototype

-   Working calculations.
-   Synthetic test suite.
-   Real-world validation.
-   Performance results.

## E. Implementation Specification

-   File structure.
-   Interfaces.
-   Integration plan.
-   Development sequence.

## F. Final Technical Report

-   Selected algorithm.
-   Mathematical justification.
-   Alternatives considered.
-   Accuracy.
-   Limitations.
-   Performance.
-   Production recommendations.

# 14. Strict Development Rules

1.  Research before implementation.
2.  Do not invent formulas without mathematical justification.
3.  Support important claims with reputable sources.
4.  Distinguish established facts from hypotheses.
5.  Do not confuse UV distortion with physical strain.
6.  Do not assume UV coordinates contain the original flat pattern.
7.  Do not hide distortion through automatic calibration.
8.  Preserve individual measurement channels.
9.  Validate against mathematically known results.
10. Do not modify production code during research.
11. Request approval at every major milestone.
12. Reconsider earlier assumptions when evidence contradicts them.
13. Document unsuccessful approaches and their limitations.
14. Make experiments reproducible.

# 15. Initial Execution Instructions

Begin with Phase 1 only.

Your first task is to investigate:

1.  How 3D geometry relates to UV coordinates.
2.  How to measure distortion between a 3D surface and its UV
    representation.
3.  How physical fabric deformation differs from UV distortion.
4.  What information is required to compare a 3D garment against an
    original flat pattern.
5.  How fabric direction and anisotropic behavior affect measurements.
6.  Which mathematical concepts will be most important for this project.

Do not implement anything.

Do not modify project files.

Inspect the project only if access is available, and keep all
investigation read-only.

Produce a structured research report with mathematical explanations,
diagrams where useful, reputable references, and unresolved questions.

At the end:

-   Summarize your findings.
-   Identify critical assumptions.
-   Explain what information is still missing.
-   Recommend the next research phase.
-   Request explicit approval before proceeding.

**Ultimate objective:** Build a reliable UV-driven Fabric Stretch
Analysis system for Three.js that can distinguish UV parameterization
distortion from actual physical fabric deformation, with mathematically
justified measurements, automatic reference calibration, and validated
heatmap output.
