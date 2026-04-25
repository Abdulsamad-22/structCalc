// src/engine/beam/moment.test.ts
//
// Every moment value is verified against a hand calculation.
// Sign convention: sagging = positive, hogging = negative

import { describe, it, expect } from "vitest";
import { calculateReactions } from "./reactions";
import { buildSFD } from "./shear";
import { buildBMD } from "./moment";
import { BeamInput } from "@/src/types";

// HELPER

function makeBeam(overrides: Partial<BeamInput>): BeamInput {
  return {
    id: "test-beam",
    name: "Test Beam",
    projectId: "test-project",
    span: 6,
    supports: [
      { id: "A", position: 0, type: "pin" },
      { id: "B", position: 6, type: "roller" },
    ],
    loads: [],
    section: { width: 300, depth: 500, cover: 25 },
    materials: { fcu: 30, fy: 460 },
    code: "BS8110",
    ...overrides,
  };
}

// Gets moment at a specific position from the BMD points
// Finds the closest point to the requested position
function momentAt(
  points: { x: number; moment: number }[],
  position: number,
): number {
  return points.reduce((prev, curr) =>
    Math.abs(curr.x - position) < Math.abs(prev.x - position) ? curr : prev,
  ).moment;
}

// TEST GROUP 1 — Point loads, simply supported
describe("BMD — simply supported beam, point loads", () => {
  it("your original example: 2m span, 10kN at 0.5m, 20kN at 1.5m", () => {
    // Reactions: RA = 12.5 kN, RB = 17.5 kN
    //
    // M(x) = sum of moments of forces to the LEFT of x
    //
    // At x = 0m:
    //   No forces to left → M = 0 kN·m
    //
    // At x = 0.5m (at first load):
    //   M = RA × 0.5 = 12.5 × 0.5 = 6.25 kN·m
    //
    // At x = 1.0m (between loads):
    //   M = RA × 1.0 − 10 × 0.5
    //     = 12.5 − 5.0 = 7.5 kN·m
    //
    // At x = 1.5m (at second load):
    //   M = RA × 1.5 − 10 × 1.0
    //     = 18.75 − 10 = 8.75 kN·m
    //
    // At x = 2.0m (at B):
    //   M = RA × 2.0 − 10 × 1.5 − 20 × 0.5
    //     = 25 − 15 − 10 = 0 kN·m ✓

    const beam = makeBeam({
      span: 2,
      supports: [
        { id: "A", position: 0, type: "pin" },
        { id: "B", position: 2, type: "roller" },
      ],
      loads: [
        {
          id: "P1",
          type: "point",
          position: 0.5,
          magnitude: 10,
          direction: "down",
          loadCase: "factored",
        },
        {
          id: "P2",
          type: "point",
          position: 1.5,
          magnitude: 20,
          direction: "down",
          loadCase: "factored",
        },
      ],
    });

    const { results: reactions } = calculateReactions(beam);
    const { zeroCrossings } = buildSFD(beam, reactions);
    const bmd = buildBMD(beam, reactions, zeroCrossings);

    expect(momentAt(bmd.points, 0)).toBeCloseTo(0, 2);
    expect(momentAt(bmd.points, 0.5)).toBeCloseTo(6.25, 2);
    expect(momentAt(bmd.points, 1.0)).toBeCloseTo(7.5, 2);
    expect(momentAt(bmd.points, 1.5)).toBeCloseTo(8.75, 2);
    expect(momentAt(bmd.points, 2.0)).toBeCloseTo(0, 2);

    // Maximum sagging moment
    expect(bmd.maxSaggingMoment).toBeCloseTo(8.75, 2);
    expect(bmd.maxSaggingPosition).toBeCloseTo(1.5, 1);
  });

  it("central point load — parabolic moment, max at midspan", () => {
    // 40kN at centre of 6m beam
    // Reactions: RA = RB = 20 kN
    //
    // At x = 0m:   M = 0
    // At x = 1m:   M = 20 × 1 = 20 kN·m
    // At x = 2m:   M = 20 × 2 = 40 kN·m
    // At x = 3m:   M = 20 × 3 − 40 × 0 = 60 kN·m  ← max
    //              (load is AT x=3, not left of it yet)
    //              Actually: M = RA × 3 = 20 × 3 = 60 kN·m
    // At x = 4m:   M = 20 × 4 − 40 × 1 = 80 − 40 = 40 kN·m
    // At x = 5m:   M = 20 × 5 − 40 × 2 = 100 − 80 = 20 kN·m
    // At x = 6m:   M = 20 × 6 − 40 × 3 = 120 − 120 = 0 kN·m ✓

    const beam = makeBeam({
      loads: [
        {
          id: "P1",
          type: "point",
          position: 3,
          magnitude: 40,
          direction: "down",
          loadCase: "factored",
        },
      ],
    });

    const { results: reactions } = calculateReactions(beam);
    const { zeroCrossings } = buildSFD(beam, reactions);
    const bmd = buildBMD(beam, reactions, zeroCrossings);

    expect(momentAt(bmd.points, 0)).toBeCloseTo(0, 2);
    expect(momentAt(bmd.points, 1)).toBeCloseTo(20, 2);
    expect(momentAt(bmd.points, 2)).toBeCloseTo(40, 2);
    expect(momentAt(bmd.points, 3)).toBeCloseTo(60, 2);
    expect(momentAt(bmd.points, 4)).toBeCloseTo(40, 2);
    expect(momentAt(bmd.points, 5)).toBeCloseTo(20, 2);
    expect(momentAt(bmd.points, 6)).toBeCloseTo(0, 2);

    expect(bmd.maxSaggingMoment).toBeCloseTo(60, 2);
    expect(bmd.maxSaggingPosition).toBeCloseTo(3, 1);

    // Simply supported — no hogging
    expect(bmd.maxHoggingMoment).toBeCloseTo(0, 2);
  });

  it("two point loads symmetrically placed", () => {
    // 30kN at 2m and 30kN at 4m on a 6m beam
    // Reactions: RA = RB = 30 kN
    //
    // At x = 0m:   M = 0
    // At x = 1m:   M = 30 × 1 = 30 kN·m
    // At x = 2m:   M = 30 × 2 = 60 kN·m
    // At x = 3m:   M = 30 × 3 − 30 × 1 = 90 − 30 = 60 kN·m
    // At x = 4m:   M = 30 × 4 − 30 × 2 = 120 − 60 = 60 kN·m
    // At x = 5m:   M = 30 × 5 − 30 × 3 − 30 × 1 = 150 − 90 − 30 = 30 kN·m
    // At x = 6m:   M = 30 × 6 − 30 × 4 − 30 × 2 = 180 − 120 − 60 = 0 ✓
    //
    // Note: moment is constant (flat) between 2m and 4m = 60 kN·m
    // This is because shear is zero in that region

    const beam = makeBeam({
      loads: [
        {
          id: "P1",
          type: "point",
          position: 2,
          magnitude: 30,
          direction: "down",
          loadCase: "factored",
        },
        {
          id: "P2",
          type: "point",
          position: 4,
          magnitude: 30,
          direction: "down",
          loadCase: "factored",
        },
      ],
    });

    const { results: reactions } = calculateReactions(beam);
    const { zeroCrossings } = buildSFD(beam, reactions);
    const bmd = buildBMD(beam, reactions, zeroCrossings);

    expect(momentAt(bmd.points, 0)).toBeCloseTo(0, 2);
    expect(momentAt(bmd.points, 1)).toBeCloseTo(30, 2);
    expect(momentAt(bmd.points, 2)).toBeCloseTo(60, 2);
    expect(momentAt(bmd.points, 3)).toBeCloseTo(60, 2);
    expect(momentAt(bmd.points, 4)).toBeCloseTo(60, 2);
    expect(momentAt(bmd.points, 5)).toBeCloseTo(30, 2);
    expect(momentAt(bmd.points, 6)).toBeCloseTo(0, 2);

    expect(bmd.maxSaggingMoment).toBeCloseTo(60, 2);
  });
});

// TEST GROUP 2 — UDL, simply supported
describe("BMD — simply supported beam, UDL", () => {
  it("full span UDL — parabolic BMD, max at midspan", () => {
    // 12 kN/m over full 6m span
    // Reactions: RA = RB = 36 kN
    //
    // M(x) = RA × x − 12 × x × x/2
    //       = 36x − 6x²
    //
    // At x = 0m:   M = 0
    // At x = 1m:   M = 36 − 6    = 30 kN·m
    // At x = 2m:   M = 72 − 24   = 48 kN·m
    // At x = 3m:   M = 108 − 54  = 54 kN·m  ← max (midspan)
    // At x = 4m:   M = 144 − 96  = 48 kN·m
    // At x = 5m:   M = 180 − 150 = 30 kN·m
    // At x = 6m:   M = 216 − 216 = 0 kN·m  ✓
    //
    // General formula for max moment of UDL on SS beam:
    // M_max = wL²/8 = 12 × 36 / 8 = 54 kN·m ✓

    const beam = makeBeam({
      loads: [
        {
          id: "W1",
          type: "udl",
          startPosition: 0,
          endPosition: 6,
          magnitude: 12,
          direction: "down",
          loadCase: "factored",
        },
      ],
    });

    const { results: reactions } = calculateReactions(beam);
    const { zeroCrossings } = buildSFD(beam, reactions);
    const bmd = buildBMD(beam, reactions, zeroCrossings);

    expect(momentAt(bmd.points, 0)).toBeCloseTo(0, 1);
    expect(momentAt(bmd.points, 1)).toBeCloseTo(30, 1);
    expect(momentAt(bmd.points, 2)).toBeCloseTo(48, 1);
    expect(momentAt(bmd.points, 3)).toBeCloseTo(54, 1);
    expect(momentAt(bmd.points, 4)).toBeCloseTo(48, 1);
    expect(momentAt(bmd.points, 5)).toBeCloseTo(30, 1);
    expect(momentAt(bmd.points, 6)).toBeCloseTo(0, 1);

    // wL²/8 formula check
    expect(bmd.maxSaggingMoment).toBeCloseTo(54, 1);
    expect(bmd.maxSaggingPosition).toBeCloseTo(3, 1);
  });

  it("partial UDL on left half", () => {
    // 10 kN/m from 0m to 3m on a 6m beam
    // Reactions: RA = 22.5 kN, RB = 7.5 kN
    //
    // For 0 ≤ x ≤ 3m (under UDL):
    //   M(x) = 22.5x − 10x²/2 = 22.5x − 5x²
    //
    // For 3m ≤ x ≤ 6m (beyond UDL):
    //   M(x) = 22.5x − 10×3×(x − 1.5)
    //         = 22.5x − 30x + 45
    //         = 45 − 7.5x
    //
    // At x = 0m:   M = 0
    // At x = 1m:   M = 22.5 − 5    = 17.5 kN·m
    // At x = 2m:   M = 45 − 20     = 25 kN·m
    // At x = 2.25m: M = 22.5×2.25 − 5×2.25² = 50.625 − 25.3125 = 25.31 kN·m ← max
    //   (zero shear at x = 22.5/10 = 2.25m)
    // At x = 3m:   M = 45 − 7.5×3  = 45 − 22.5 = 22.5 kN·m
    // At x = 4m:   M = 45 − 30     = 15 kN·m
    // At x = 6m:   M = 45 − 45     = 0 kN·m ✓

    const beam = makeBeam({
      loads: [
        {
          id: "W1",
          type: "udl",
          startPosition: 0,
          endPosition: 3,
          magnitude: 10,
          direction: "down",
          loadCase: "factored",
        },
      ],
    });

    const { results: reactions } = calculateReactions(beam);
    const { zeroCrossings } = buildSFD(beam, reactions);
    const bmd = buildBMD(beam, reactions, zeroCrossings);

    expect(momentAt(bmd.points, 0)).toBeCloseTo(0, 1);
    expect(momentAt(bmd.points, 1)).toBeCloseTo(17.5, 1);
    expect(momentAt(bmd.points, 2)).toBeCloseTo(25, 1);
    expect(momentAt(bmd.points, 3)).toBeCloseTo(22.5, 1);
    expect(momentAt(bmd.points, 4)).toBeCloseTo(15, 1);
    expect(momentAt(bmd.points, 6)).toBeCloseTo(0, 1);

    // Max moment at zero shear position x = 2.25m
    expect(bmd.maxSaggingMoment).toBeCloseTo(25.31, 1);
    expect(bmd.maxSaggingPosition).toBeCloseTo(2.25, 1);
  });

  it("UDL combined with point load", () => {
    // 6m beam, 10 kN/m full span + 20 kN at 2m
    // Reactions: RA = 43.33 kN, RB = 36.67 kN
    //
    // For 0 ≤ x ≤ 2m:
    //   M(x) = 43.33x − 10x²/2 = 43.33x − 5x²
    //
    // For 2m ≤ x ≤ 6m:
    //   M(x) = 43.33x − 5x² − 20(x − 2)
    //         = 43.33x − 5x² − 20x + 40
    //         = 23.33x − 5x² + 40
    //
    // At x = 0m:   M = 0
    // At x = 2m:   M = 43.33×2 − 5×4 = 86.67 − 20 = 66.67 kN·m
    // At x = 3m:   M = 23.33×3 − 5×9 + 40 = 70 − 45 + 40 = 65 kN·m
    //
    // Zero shear in 2m < x < 6m region:
    // V(x) = 43.33 − 10x − 20 = 0
    // 23.33 = 10x → x = 2.333m
    //
    // M(2.333) = 23.33×2.333 − 5×2.333² + 40
    //          = 54.44 − 27.22 + 40 = 67.22 kN·m ← max
    //
    // At x = 6m:   M = 23.33×6 − 5×36 + 40 = 140 − 180 + 40 = 0 ✓

    const beam = makeBeam({
      loads: [
        {
          id: "W1",
          type: "udl",
          startPosition: 0,
          endPosition: 6,
          magnitude: 10,
          direction: "down",
          loadCase: "factored",
        },
        {
          id: "P1",
          type: "point",
          position: 2,
          magnitude: 20,
          direction: "down",
          loadCase: "factored",
        },
      ],
    });

    const { results: reactions } = calculateReactions(beam);
    const { zeroCrossings } = buildSFD(beam, reactions);
    const bmd = buildBMD(beam, reactions, zeroCrossings);

    expect(momentAt(bmd.points, 0)).toBeCloseTo(0, 1);
    expect(momentAt(bmd.points, 2)).toBeCloseTo(66.67, 1);
    expect(momentAt(bmd.points, 6)).toBeCloseTo(0, 1);

    expect(bmd.maxSaggingMoment).toBeCloseTo(67.22, 1);
    expect(bmd.maxSaggingPosition).toBeCloseTo(2.333, 1);
  });
});

// TEST GROUP 3 — Overhanging beams (hogging regions)
describe("BMD — overhanging beams", () => {
  it("your example 1: 4m beam, A at 1m, B at 3m, 10kN at 0m, 20kN at 4m", () => {
    // Reactions: RA = 5 kN, RB = 25 kN
    //
    // At x = 0m:
    //   No forces left of x → M = 0 kN·m
    //
    // At x = 0.5m (left overhang, between 0 and A):
    //   Forces left: 10kN at 0m
    //   M = −10 × 0.5 = −5 kN·m  ← hogging (beam tip being pulled down)
    //
    // At x = 1m (at support A):
    //   M = −10 × 1.0 = −10 kN·m  ← hogging
    //
    // At x = 2m (between supports):
    //   M = −10×2.0 + RA×(2−1) = −20 + 5 = −15 kN·m ← still hogging
    //
    // At x = 3m (at support B):
    //   M = −10×3 + RA×2 = −30 + 10 = −20 kN·m ← hogging
    //
    // At x = 3.5m (right overhang):
    //   M = −10×3.5 + RA×2.5 + RB×0.5
    //     = −35 + 12.5 + 12.5 = −10 kN·m ← hogging
    //
    // At x = 4m (right end):
    //   M = −10×4 + RA×3 + RB×1
    //     = −40 + 15 + 25 = 0 kN·m ✓
    //
    // This beam has NO sagging moment — entirely hogging
    // because both loads are on the overhangs

    const beam = makeBeam({
      span: 4,
      supports: [
        { id: "A", position: 1, type: "pin" },
        { id: "B", position: 3, type: "roller" },
      ],
      loads: [
        {
          id: "P1",
          type: "point",
          position: 0,
          magnitude: 10,
          direction: "down",
          loadCase: "factored",
        },
        {
          id: "P2",
          type: "point",
          position: 4,
          magnitude: 20,
          direction: "down",
          loadCase: "factored",
        },
      ],
    });

    const { results: reactions } = calculateReactions(beam);
    const { zeroCrossings } = buildSFD(beam, reactions);
    const bmd = buildBMD(beam, reactions, zeroCrossings);

    expect(momentAt(bmd.points, 0)).toBeCloseTo(0, 2);
    expect(momentAt(bmd.points, 0.5)).toBeCloseTo(-5, 2);
    expect(momentAt(bmd.points, 1)).toBeCloseTo(-10, 2);
    expect(momentAt(bmd.points, 2)).toBeCloseTo(-15, 2);
    expect(momentAt(bmd.points, 3)).toBeCloseTo(-20, 2);
    expect(momentAt(bmd.points, 3.5)).toBeCloseTo(-10, 2);
    expect(momentAt(bmd.points, 4)).toBeCloseTo(0, 2);

    // Entirely hogging — no sagging moment
    expect(bmd.maxSaggingMoment).toBeCloseTo(0, 1);
    expect(bmd.maxHoggingMoment).toBeCloseTo(-20, 1);
    expect(bmd.maxHoggingPosition).toBeCloseTo(3, 1);
  });

  it("your example 2: 2m beam, A at 0m, B at 1.5m, 15kN at 0.5m, 10kN at 2m", () => {
    // Reactions: RA = 6.67 kN, RB = 18.33 kN
    //
    // At x = 0m:   M = 0
    // At x = 0.5m: M = RA × 0.5 = 6.67 × 0.5 = 3.33 kN·m  ← sagging
    // At x = 1.0m: M = 6.67×1.0 − 15×0.5 = 6.67 − 7.5 = −0.83 kN·m ← hogging
    // At x = 1.5m: M = 6.67×1.5 − 15×1.0 = 10 − 15 = −5 kN·m ← hogging
    // At x = 2.0m: M = 6.67×2 − 15×1.5 + 18.33×0.5
    //                = 13.33 − 22.5 + 9.17 = 0 kN·m ✓
    //
    // This beam has both sagging (left of load) and hogging (right overhang)

    const beam = makeBeam({
      span: 2,
      supports: [
        { id: "A", position: 0, type: "pin" },
        { id: "B", position: 1.5, type: "roller" },
      ],
      loads: [
        {
          id: "P1",
          type: "point",
          position: 0.5,
          magnitude: 15,
          direction: "down",
          loadCase: "factored",
        },
        {
          id: "P2",
          type: "point",
          position: 2,
          magnitude: 10,
          direction: "down",
          loadCase: "factored",
        },
      ],
    });

    const { results: reactions } = calculateReactions(beam);
    const { zeroCrossings } = buildSFD(beam, reactions);
    const bmd = buildBMD(beam, reactions, zeroCrossings);

    expect(momentAt(bmd.points, 0)).toBeCloseTo(0, 2);
    expect(momentAt(bmd.points, 0.5)).toBeCloseTo(3.33, 1);
    expect(momentAt(bmd.points, 1.0)).toBeCloseTo(-0.83, 1);
    expect(momentAt(bmd.points, 1.5)).toBeCloseTo(-5, 1);
    expect(momentAt(bmd.points, 2.0)).toBeCloseTo(0, 2);

    expect(bmd.maxHoggingMoment).toBeCloseTo(-5, 1);
  });

  it("your UDL example: 2.5m beam, A at 0m, B at 1.5m, 10kN at 0.5m, 30kN/m from 1m to 2.5m", () => {
    // Reactions: RA = −0.833 kN (uplift), RB = 55.833 kN
    //
    // At x = 0m:   M = 0
    //
    // At x = 0.5m:
    //   M = RA × 0.5 = −0.833 × 0.5 = −0.417 kN·m ← hogging
    //   (RA is pushing down due to uplift)
    //
    // At x = 1.0m:
    //   M = RA×1.0 − 10×0.5
    //     = −0.833 − 5 = −5.833 kN·m ← hogging
    //
    // At x = 1.5m (at B):
    //   UDL resultant from 1m to 1.5m = 30×0.5 = 15 kN at centroid 1.25m
    //   M = RA×1.5 − 10×1.0 − 15×(1.5−1.25)
    //     = −1.25 − 10 − 3.75 = −15 kN·m ← hogging
    //
    // At x = 2.5m (right end):
    //   M = 0 kN·m ✓

    const beam = makeBeam({
      span: 2.5,
      supports: [
        { id: "A", position: 0, type: "pin" },
        { id: "B", position: 1.5, type: "roller" },
      ],
      loads: [
        {
          id: "P1",
          type: "point",
          position: 0.5,
          magnitude: 10,
          direction: "down",
          loadCase: "factored",
        },
        {
          id: "W1",
          type: "udl",
          startPosition: 1,
          endPosition: 2.5,
          magnitude: 30,
          direction: "down",
          loadCase: "factored",
        },
      ],
    });

    const { results: reactions } = calculateReactions(beam);
    const { zeroCrossings } = buildSFD(beam, reactions);
    const bmd = buildBMD(beam, reactions, zeroCrossings);

    expect(momentAt(bmd.points, 0)).toBeCloseTo(0, 1);
    expect(momentAt(bmd.points, 0.5)).toBeCloseTo(-0.417, 1);
    expect(momentAt(bmd.points, 1.0)).toBeCloseTo(-5.833, 1);
    expect(momentAt(bmd.points, 1.5)).toBeCloseTo(-15, 1);
    expect(momentAt(bmd.points, 2.5)).toBeCloseTo(0, 1);
  });
});

// TEST GROUP 4 — Boundary conditions
describe("BMD — boundary conditions", () => {
  it("moment is always zero at both ends of simply supported beam", () => {
    // Regardless of loading, a simply supported beam
    // must have zero moment at both ends
    // This is a fundamental boundary condition

    const beam = makeBeam({
      loads: [
        {
          id: "P1",
          type: "point",
          position: 1,
          magnitude: 15,
          direction: "down",
          loadCase: "factored",
        },
        {
          id: "P2",
          type: "point",
          position: 4,
          magnitude: 25,
          direction: "down",
          loadCase: "factored",
        },
        {
          id: "W1",
          type: "udl",
          startPosition: 2,
          endPosition: 5,
          magnitude: 8,
          direction: "down",
          loadCase: "factored",
        },
      ],
    });

    const { results: reactions } = calculateReactions(beam);
    const { zeroCrossings } = buildSFD(beam, reactions);
    const bmd = buildBMD(beam, reactions, zeroCrossings);

    expect(momentAt(bmd.points, 0)).toBeCloseTo(0, 2);
    expect(momentAt(bmd.points, 6)).toBeCloseTo(0, 2);
  });

  it("no loads — moment is zero everywhere", () => {
    const beam = makeBeam({ loads: [] });

    const { results: reactions } = calculateReactions(beam);
    const { zeroCrossings } = buildSFD(beam, reactions);
    const bmd = buildBMD(beam, reactions, zeroCrossings);

    expect(bmd.maxSaggingMoment).toBeCloseTo(0, 2);
    expect(bmd.maxHoggingMoment).toBeCloseTo(0, 2);

    bmd.points.forEach((p) => {
      expect(p.moment).toBeCloseTo(0, 2);
    });
  });

  it("moment at end of overhanging beam is always zero", () => {
    // Free end of an overhang has no moment
    // regardless of what loads are on it

    const beam = makeBeam({
      span: 4,
      supports: [
        { id: "A", position: 1, type: "pin" },
        { id: "B", position: 3, type: "roller" },
      ],
      loads: [
        {
          id: "P1",
          type: "point",
          position: 0,
          magnitude: 10,
          direction: "down",
          loadCase: "factored",
        },
        {
          id: "P2",
          type: "point",
          position: 4,
          magnitude: 20,
          direction: "down",
          loadCase: "factored",
        },
      ],
    });

    const { results: reactions } = calculateReactions(beam);
    const { zeroCrossings } = buildSFD(beam, reactions);
    const bmd = buildBMD(beam, reactions, zeroCrossings);

    expect(momentAt(bmd.points, 0)).toBeCloseTo(0, 2);
    expect(momentAt(bmd.points, 4)).toBeCloseTo(0, 2);
  });
});

// TEST GROUP 5 — Working output
describe("BMD — working output", () => {
  it("working includes method description", () => {
    const beam = makeBeam({
      loads: [
        {
          id: "P1",
          type: "point",
          position: 3,
          magnitude: 40,
          direction: "down",
          loadCase: "factored",
        },
      ],
    });

    const { results: reactions } = calculateReactions(beam);
    const { zeroCrossings } = buildSFD(beam, reactions);
    const bmd = buildBMD(beam, reactions, zeroCrossings);

    expect(bmd.working.method).toContain("Section method");
    expect(bmd.working.method).toContain("Sagging positive");
  });

  it("critical values include beam ends", () => {
    const beam = makeBeam({
      loads: [
        {
          id: "P1",
          type: "point",
          position: 3,
          magnitude: 40,
          direction: "down",
          loadCase: "factored",
        },
      ],
    });

    const { results: reactions } = calculateReactions(beam);
    const { zeroCrossings } = buildSFD(beam, reactions);
    const bmd = buildBMD(beam, reactions, zeroCrossings);

    const positions = bmd.working.criticalValues.map((v) => v.position);
    expect(positions).toContain(0);
    expect(positions).toContain(6);
  });
});
