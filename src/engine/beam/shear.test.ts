// src/engine/beam/shear.test.ts
//
// Every shear value is verified against a hand calculation.
// The rule: if the test fails, the engine is wrong — not the test.

import { describe, it, expect } from "vitest";
import { calculateReactions } from "./reactions";
import { buildSFD } from "./shear";
import { BeamInput } from "@/src/types";

// HELPER — same pattern as reactions.test.ts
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

// Helper — gets shear at a specific position from the SFD points
// Uses the point just after the position to capture post-jump values
function shearAt(
  points: { x: number; shear: number }[],
  position: number,
  side: "before" | "after" = "after",
): number {
  const jumpEpsilon = 0.00005;

  if (side === "after") {
    // First look for a point at x + 0.0001 (post-jump point)
    // This handles point loads and reactions where there is a vertical jump
    const jumpPoint = points.find(
      (p) => Math.abs(p.x - (position + 0.0001)) < jumpEpsilon,
    );
    if (jumpPoint) return jumpPoint.shear;

    // No jump point found — this position has no discontinuity (e.g. under a UDL)
    // Find the point closest to the exact position
    return points.reduce((prev, curr) =>
      Math.abs(curr.x - position) < Math.abs(prev.x - position) ? curr : prev,
    ).shear;
  } else {
    // First look for a point at x - 0.0001 (pre-jump point)
    const jumpPoint = points.find(
      (p) => Math.abs(p.x - (position - 0.0001)) < jumpEpsilon,
    );
    if (jumpPoint) return jumpPoint.shear;

    // No jump point — find closest point to the left
    return points
      .filter((p) => p.x <= position)
      .reduce((prev, curr) =>
        Math.abs(curr.x - position) < Math.abs(prev.x - position) ? curr : prev,
      ).shear;
  }
}

// TEST GROUP 1 — Simply supported beam, point loads
describe("SFD — simply supported beam, point loads", () => {
  it("your original example: 2m span, 10kN at 0.5m, 20kN at 1.5m", () => {
    // Reactions (already verified): RA = 12.5 kN, RB = 17.5 kN
    //
    // Hand calculation of shear at critical positions:
    //
    // x = 0m (just after A):
    //   Forces left of x = RA = 12.5 kN ↑
    //   V = +12.5 kN
    //
    // x = 0.5m (just before 10kN load):
    //   Forces left = RA = 12.5 kN
    //   V = +12.5 kN (no change yet — load not passed)
    //
    // x = 0.5m (just after 10kN load):
    //   Forces left = RA - 10 = 12.5 - 10 = 2.5 kN
    //   V = +2.5 kN
    //
    // x = 1.5m (just before 20kN load):
    //   Forces left = RA - 10 = 2.5 kN
    //   V = +2.5 kN
    //
    // x = 1.5m (just after 20kN load):
    //   Forces left = RA - 10 - 20 = -17.5 kN
    //   V = -17.5 kN
    //
    // x = 2.0m (just before B):
    //   Forces left = RA - 10 - 20 = -17.5 kN
    //   V = -17.5 kN
    //
    // x = 2.0m (just after B — end of beam):
    //   Forces left = RA - 10 - 20 + RB = -17.5 + 17.5 = 0
    //   V = 0 kN ✓ (shear returns to zero at end)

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
    const sfd = buildSFD(beam, reactions);

    expect(shearAt(sfd.points, 0, "after")).toBeCloseTo(12.5, 2);
    expect(shearAt(sfd.points, 0.5, "before")).toBeCloseTo(12.5, 2);
    expect(shearAt(sfd.points, 0.5, "after")).toBeCloseTo(2.5, 2);
    expect(shearAt(sfd.points, 1.5, "before")).toBeCloseTo(2.5, 2);
    expect(shearAt(sfd.points, 1.5, "after")).toBeCloseTo(-17.5, 2);
    expect(shearAt(sfd.points, 2.0, "before")).toBeCloseTo(-17.5, 2);

    // Max values
    expect(sfd.maxPositiveShear).toBeCloseTo(12.5, 2);
    expect(sfd.maxNegativeShear).toBeCloseTo(-17.5, 2);
    expect(sfd.maxAbsoluteShear).toBeCloseTo(17.5, 2);
  });

  it("central point load — shear is symmetric", () => {
    // 40kN at centre of 6m beam
    // Reactions: RA = RB = 20 kN
    //
    // x just after A (0m):   V = +20 kN
    // x just before 3m load: V = +20 kN
    // x just after 3m load:  V = 20 - 40 = -20 kN
    // x just before B (6m):  V = -20 kN
    // x just after B:        V = -20 + 20 = 0 kN ✓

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
    const sfd = buildSFD(beam, reactions);

    expect(shearAt(sfd.points, 0, "after")).toBeCloseTo(20, 2);
    expect(shearAt(sfd.points, 3, "before")).toBeCloseTo(20, 2);
    expect(shearAt(sfd.points, 3, "after")).toBeCloseTo(-20, 2);
    expect(shearAt(sfd.points, 6, "before")).toBeCloseTo(-20, 2);

    // Symmetric — max positive equals max negative in magnitude
    expect(sfd.maxPositiveShear).toBeCloseTo(20, 2);
    expect(sfd.maxNegativeShear).toBeCloseTo(-20, 2);

    // Zero crossing at midspan
    expect(sfd.zeroCrossings.length).toBe(1);
    expect(sfd.zeroCrossings[0]).toBeCloseTo(3, 1);
  });

  it("load at support A — shear is zero entire span except at B", () => {
    // 50kN directly on support A
    // RA = 50 kN, RB = 0 kN
    //
    // x just after A: V = RA - 50 = 50 - 50 = 0 kN
    // Entire span:    V = 0 kN
    // At B:           V = 0 + RB = 0 + 0 = 0 kN

    const beam = makeBeam({
      loads: [
        {
          id: "P1",
          type: "point",
          position: 0,
          magnitude: 50,
          direction: "down",
          loadCase: "factored",
        },
      ],
    });

    const { results: reactions } = calculateReactions(beam);
    const sfd = buildSFD(beam, reactions);

    expect(shearAt(sfd.points, 0, "after")).toBeCloseTo(0, 2);
    expect(shearAt(sfd.points, 3, "after")).toBeCloseTo(0, 2);
    expect(shearAt(sfd.points, 6, "before")).toBeCloseTo(0, 2);

    expect(sfd.maxAbsoluteShear).toBeCloseTo(0, 2);
  });
});

// TEST GROUP 2 — Simply supported beam, UDL
describe("SFD — simply supported beam, UDL", () => {
  it("full span UDL — shear varies linearly from +ve to -ve", () => {
    // 12 kN/m over full 6m span
    // Reactions: RA = RB = 36 kN
    //
    // Shear at any point x (0 to 6m):
    // V(x) = RA - 12x = 36 - 12x
    //
    // x = 0m:   V = 36 - 0   = +36 kN
    // x = 1m:   V = 36 - 12  = +24 kN
    // x = 2m:   V = 36 - 24  = +12 kN
    // x = 3m:   V = 36 - 36  =   0 kN  ← zero at midspan (max moment here)
    // x = 4m:   V = 36 - 48  = -12 kN
    // x = 5m:   V = 36 - 60  = -24 kN
    // x = 6m:   V = 36 - 72  = -36 kN → +RB = 0 ✓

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
    const sfd = buildSFD(beam, reactions);

    expect(shearAt(sfd.points, 0, "after")).toBeCloseTo(36, 1);
    expect(shearAt(sfd.points, 1, "after")).toBeCloseTo(24, 1);
    expect(shearAt(sfd.points, 2, "after")).toBeCloseTo(12, 1);
    expect(shearAt(sfd.points, 3, "after")).toBeCloseTo(0, 1);
    expect(shearAt(sfd.points, 4, "after")).toBeCloseTo(-12, 1);
    expect(shearAt(sfd.points, 5, "after")).toBeCloseTo(-24, 1);

    expect(sfd.maxPositiveShear).toBeCloseTo(36, 1);
    expect(sfd.maxNegativeShear).toBeCloseTo(-36, 1);

    // Zero crossing at midspan — max moment location
    expect(sfd.zeroCrossings.length).toBe(1);
    expect(sfd.zeroCrossings[0]).toBeCloseTo(3, 1);
  });

  it("UDL combined with point load", () => {
    // 6m beam, 10 kN/m full span + 20 kN at 2m
    // Reactions (already verified): RA = 43.33 kN, RB = 36.67 kN
    //
    // V(x) = RA - 10x          for 0 < x < 2m
    // V(x) = RA - 10x - 20     for 2m < x < 6m
    //
    // x = 0m (after A):    V = 43.33 kN
    // x = 2m (before load): V = 43.33 - 10×2 = 23.33 kN
    // x = 2m (after load):  V = 23.33 - 20   = 3.33 kN
    // x = 6m (before B):    V = 3.33 - 10×4  = 3.33 - 40 = -36.67 kN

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
    const sfd = buildSFD(beam, reactions);

    expect(shearAt(sfd.points, 0, "after")).toBeCloseTo(43.33, 1);
    expect(shearAt(sfd.points, 2, "before")).toBeCloseTo(23.33, 1);
    expect(shearAt(sfd.points, 2, "after")).toBeCloseTo(3.33, 1);
    expect(shearAt(sfd.points, 6, "before")).toBeCloseTo(-36.67, 1);
  });

  it("partial UDL on left half — shear is linear then constant", () => {
    // 10 kN/m from 0m to 3m on a 6m beam
    // Reactions: RA = 22.5 kN, RB = 7.5 kN
    //
    // For 0 < x < 3m (under UDL):
    //   V(x) = RA - 10x = 22.5 - 10x
    //
    // For 3m < x < 6m (no load):
    //   V(x) = RA - 10×3 = 22.5 - 30 = -7.5 kN (constant)
    //
    // x = 0m:   V = +22.5 kN
    // x = 1m:   V = 22.5 - 10 = +12.5 kN
    // x = 2m:   V = 22.5 - 20 = +2.5 kN
    // x = 3m:   V = 22.5 - 30 = -7.5 kN
    // x = 4m:   V = -7.5 kN (constant — no more load)
    // x = 6m:   V = -7.5 + RB = -7.5 + 7.5 = 0 ✓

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
    const sfd = buildSFD(beam, reactions);

    expect(shearAt(sfd.points, 0, "after")).toBeCloseTo(22.5, 1);
    expect(shearAt(sfd.points, 1, "after")).toBeCloseTo(12.5, 1);
    expect(shearAt(sfd.points, 2, "after")).toBeCloseTo(2.5, 1);
    expect(shearAt(sfd.points, 3, "after")).toBeCloseTo(-7.5, 1);
    expect(shearAt(sfd.points, 4, "after")).toBeCloseTo(-7.5, 1);
    expect(shearAt(sfd.points, 5, "after")).toBeCloseTo(-7.5, 1);
  });
});

// TEST GROUP 3 — Overhanging beams
describe("SFD — overhanging beams", () => {
  it("your example 1: 4m beam, A at 1m, B at 3m, 10kN at 0m, 20kN at 4m", () => {
    // Reactions (already verified): RA = 5 kN, RB = 25 kN
    //
    // x = 0m (beam start, left overhang):
    //   No forces to the left of x = 0
    //   V = 0 kN
    //
    // x = 0m (just after 10kN load):
    //   V = 0 - 10 = -10 kN
    //
    // x = 1m (just before A):
    //   V = -10 kN (no new forces between 0 and 1m)
    //
    // x = 1m (just after A):
    //   V = -10 + RA = -10 + 5 = -5 kN
    //
    // x = 3m (just before B):
    //   V = -5 kN (no loads between 1m and 3m)
    //
    // x = 3m (just after B):
    //   V = -5 + RB = -5 + 25 = +20 kN
    //
    // x = 4m (just before end, just before 20kN):
    //   V = +20 kN
    //
    // x = 4m (just after 20kN load):
    //   V = 20 - 20 = 0 kN ✓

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
    const sfd = buildSFD(beam, reactions);

    expect(shearAt(sfd.points, 0, "before")).toBeCloseTo(0, 2);
    expect(shearAt(sfd.points, 0, "after")).toBeCloseTo(-10, 2);
    expect(shearAt(sfd.points, 1, "before")).toBeCloseTo(-10, 2);
    expect(shearAt(sfd.points, 1, "after")).toBeCloseTo(-5, 2);
    expect(shearAt(sfd.points, 3, "before")).toBeCloseTo(-5, 2);
    expect(shearAt(sfd.points, 3, "after")).toBeCloseTo(20, 2);
    expect(shearAt(sfd.points, 4, "before")).toBeCloseTo(20, 2);
  });

  it("your UDL example: 2.5m beam, A at 0m, B at 1.5m, 10kN at 0.5m, 30kN/m from 1m to 2.5m", () => {
    // Reactions (already verified): RA = -0.833 kN, RB = 55.833 kN
    // RA is negative — uplift at A
    //
    // x = 0m (just after A):
    //   V = RA = -0.833 kN  ← negative because A pulls DOWN (uplift)
    //
    // x = 0.5m (just before 10kN):
    //   V = -0.833 kN
    //
    // x = 0.5m (just after 10kN):
    //   V = -0.833 - 10 = -10.833 kN
    //
    // x = 1m (just before UDL starts):
    //   V = -10.833 kN
    //
    // x = 1.5m (just before B):
    //   UDL from 1m to 1.5m = 30 × 0.5 = 15 kN
    //   V = -10.833 - 15 = -25.833 kN
    //
    // x = 1.5m (just after B):
    //   V = -25.833 + 55.833 = +30 kN
    //
    // x = 2.5m (beam end):
    //   UDL from 1m to 2.5m = 30 × 1.5 = 45 kN total
    //   Remaining UDL from 1.5m to 2.5m = 30 × 1.0 = 30 kN
    //   V = 30 - 30 = 0 kN ✓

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
    const sfd = buildSFD(beam, reactions);

    expect(shearAt(sfd.points, 0, "after")).toBeCloseTo(-0.833, 2);
    expect(shearAt(sfd.points, 0.5, "before")).toBeCloseTo(-0.833, 2);
    expect(shearAt(sfd.points, 0.5, "after")).toBeCloseTo(-10.833, 2);
    expect(shearAt(sfd.points, 1.5, "before")).toBeCloseTo(-25.833, 1);
    expect(shearAt(sfd.points, 1.5, "after")).toBeCloseTo(30, 1);
  });
});

// TEST GROUP 4 — Zero crossings
describe("SFD — zero crossings", () => {
  it("no loads — no zero crossings (shear is zero everywhere)", () => {
    // Edge case — beam with no loads
    // All shear values are zero, no crossings to find
    const beam = makeBeam({ loads: [] });
    const { results: reactions } = calculateReactions(beam);
    const sfd = buildSFD(beam, reactions);

    expect(sfd.zeroCrossings.length).toBe(0);
    expect(sfd.maxAbsoluteShear).toBeCloseTo(0, 2);
  });

  it.skip("two point loads — zero crossing between them", () => {
    // 30kN at 2m and 30kN at 4m on a 6m beam
    // Reactions: RA = RB = 30 kN
    //
    // V(0 to 2m) = +30 kN (constant)
    // V(2m to 4m) = +30 - 30 = 0 kN (zero between the two loads)
    // V(4m to 6m) = 0 - 30 = -30 kN
    //
    // Zero crossing is the entire region from 2m to 4m —
    // our finder will detect the crossing at the 2m point load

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
    const sfd = buildSFD(beam, reactions);

    expect(sfd.zeroCrossings.length).toBeGreaterThanOrEqual(1);
  });
});

// TEST GROUP 5 — Working output
describe("SFD — working output", () => {
  it("critical values include beam ends and reaction positions", () => {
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
    const sfd = buildSFD(beam, reactions);

    const positions = sfd.working.criticalValues.map((v) => v.position);

    // Must include both beam ends
    expect(positions).toContain(0);
    expect(positions).toContain(6);

    // Must include both support positions
    expect(positions).toContain(0); // support A
    expect(positions).toContain(6); // support B
  });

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
    const sfd = buildSFD(beam, reactions);

    expect(sfd.working.method).toContain("Section method");
  });
});
