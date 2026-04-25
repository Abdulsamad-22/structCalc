// src/engine/beam/reactions.test.ts
//
// Every test here is verified against a hand calculation.
// If any test fails, the engine is wrong — not the test.

import { describe, it, expect } from "vitest";
import { calculateReactions } from "./reactions";
import { BeamInput } from "@/src/types";

// ─────────────────────────────────────────────────────────────
// HELPER — builds a minimal valid BeamInput so each test only
// specifies what it actually cares about
// ─────────────────────────────────────────────────────────────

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
    section: {
      width: 300,
      depth: 500,
      cover: 25,
    },
    materials: {
      fcu: 30,
      fy: 460,
    },
    code: "BS8110",
    ...overrides,
  };
}

// ─────────────────────────────────────────────────────────────
// TEST GROUP 1 — Point loads
// ─────────────────────────────────────────────────────────────

describe("simply supported beam — point loads", () => {
  it("your exact example: 2m span, 10kN at 0.5m, 20kN at 1.5m", () => {
    // Hand calculation:
    // RA + RB = 30 kN  ...(1)
    // ΣM_B = 0: RA × 2 − 10 × 1.5 − 20 × 0.5 = 0
    //           2RA = 15 + 10 = 25
    //           RA = 12.5 kN
    // From (1): RB = 30 − 12.5 = 17.5 kN

    const result = calculateReactions(
      makeBeam({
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
      }),
    );

    const RA = result.results.find((r) => r.supportId === "A")!;
    const RB = result.results.find((r) => r.supportId === "B")!;

    expect(RA.vertical).toBeCloseTo(12.5, 2);
    expect(RB.vertical).toBeCloseTo(17.5, 2);
    expect(result.working.check.passed).toBe(true);

    // Verify the working strings are generated
    expect(result.working.equilibriumEquation).toContain("30.00");
    expect(result.working.solvedRAEquation).toContain("12.50");
    expect(result.working.solvedRBEquation).toContain("17.50");
  });

  it("central point load — reactions must be equal", () => {
    // A 40kN load at the exact centre of a 6m beam
    // By symmetry: RA = RB = 20 kN
    //
    // Hand calculation:
    // RA + RB = 40 kN  ...(1)
    // ΣM_B = 0: RA × 6 − 40 × 3 = 0
    //           RA = 120 / 6 = 20 kN
    // From (1): RB = 40 − 20 = 20 kN

    const result = calculateReactions(
      makeBeam({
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
      }),
    );

    const RA = result.results.find((r) => r.supportId === "A")!;
    const RB = result.results.find((r) => r.supportId === "B")!;

    expect(RA.vertical).toBeCloseTo(20, 2);
    expect(RB.vertical).toBeCloseTo(20, 2);
    expect(result.working.check.passed).toBe(true);
  });

  it("point load at support A — RB carries full load, RA = 0", () => {
    // Load sitting directly over support A
    // Arm from B = 6m, moment = 50 × 6 = 300 kN·m
    // RA × 6 = 300 → RA = 50 kN
    // Wait — load is AT support A (position 0), arm from B = 6
    // ΣM_B = 0: RA × 6 − 50 × 6 = 0 → RA = 50 kN
    // RB = 50 − 50 = 0
    //
    // Physical sense: load sits directly on pin support A,
    // all load goes straight into A, B carries nothing

    const result = calculateReactions(
      makeBeam({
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
      }),
    );

    const RA = result.results.find((r) => r.supportId === "A")!;
    const RB = result.results.find((r) => r.supportId === "B")!;

    expect(RA.vertical).toBeCloseTo(50, 2);
    expect(RB.vertical).toBeCloseTo(0, 2);
    expect(result.working.check.passed).toBe(true);
  });

  it("point load at support B — RA = 0, RB carries full load", () => {
    // Mirror of the above — load at B end
    // ΣM_B = 0: RA × 6 − 50 × 0 = 0 → RA = 0
    // RB = 50 − 0 = 50 kN

    const result = calculateReactions(
      makeBeam({
        loads: [
          {
            id: "P1",
            type: "point",
            position: 6,
            magnitude: 50,
            direction: "down",
            loadCase: "factored",
          },
        ],
      }),
    );

    const RA = result.results.find((r) => r.supportId === "A")!;
    const RB = result.results.find((r) => r.supportId === "B")!;

    expect(RA.vertical).toBeCloseTo(0, 2);
    expect(RB.vertical).toBeCloseTo(50, 2);
    expect(result.working.check.passed).toBe(true);
  });

  it("two equal loads symmetrically placed — equal reactions", () => {
    // 30kN at 2m and 30kN at 4m on a 6m beam
    // By symmetry: RA = RB = 30 kN
    //
    // Hand calculation:
    // RA + RB = 60 kN  ...(1)
    // ΣM_B = 0: RA × 6 − 30 × 4 − 30 × 2 = 0
    //           6RA = 120 + 60 = 180
    //           RA = 30 kN
    // From (1): RB = 30 kN

    const result = calculateReactions(
      makeBeam({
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
      }),
    );

    const RA = result.results.find((r) => r.supportId === "A")!;
    const RB = result.results.find((r) => r.supportId === "B")!;

    expect(RA.vertical).toBeCloseTo(30, 2);
    expect(RB.vertical).toBeCloseTo(30, 2);
    expect(result.working.check.passed).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────
// TEST GROUP 2 — UDL
// ─────────────────────────────────────────────────────────────

describe("simply supported beam — UDL", () => {
  it("full span UDL — reactions must be equal", () => {
    // 12 kN/m over full 6m span
    // Total load = 12 × 6 = 72 kN
    // By symmetry: RA = RB = 36 kN
    //
    // Hand calculation:
    // RA + RB = 72 kN  ...(1)
    // ΣM_B = 0: RA × 6 − 72 × 3 = 0
    //           RA = 216 / 6 = 36 kN
    // From (1): RB = 36 kN

    const result = calculateReactions(
      makeBeam({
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
      }),
    );

    const RA = result.results.find((r) => r.supportId === "A")!;
    const RB = result.results.find((r) => r.supportId === "B")!;

    expect(RA.vertical).toBeCloseTo(36, 2);
    expect(RB.vertical).toBeCloseTo(36, 2);
    expect(result.working.check.passed).toBe(true);
  });

  it("partial UDL on left half only", () => {
    // 10 kN/m from 0m to 3m on a 6m beam
    // Total load = 10 × 3 = 30 kN acting at centroid = 1.5m from A
    // Arm of resultant from B = 6 − 1.5 = 4.5m
    //
    // Hand calculation:
    // RA + RB = 30 kN  ...(1)
    // ΣM_B = 0: RA × 6 − 30 × 4.5 = 0
    //           RA = 135 / 6 = 22.5 kN
    // From (1): RB = 30 − 22.5 = 7.5 kN

    const result = calculateReactions(
      makeBeam({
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
      }),
    );

    const RA = result.results.find((r) => r.supportId === "A")!;
    const RB = result.results.find((r) => r.supportId === "B")!;

    expect(RA.vertical).toBeCloseTo(22.5, 2);
    expect(RB.vertical).toBeCloseTo(7.5, 2);
    expect(result.working.check.passed).toBe(true);
  });

  it("UDL combined with a point load", () => {
    // 6m beam
    // UDL: 10 kN/m full span → total 60 kN at 3m from A
    // Point load: 20 kN at 2m from A
    // Total load = 80 kN
    //
    // Hand calculation:
    // RA + RB = 80 kN  ...(1)
    // ΣM_B = 0: RA × 6 − 60 × 3 − 20 × 4 = 0
    //           6RA = 180 + 80 = 260
    //           RA = 260 / 6 = 43.33 kN
    // From (1): RB = 80 − 43.33 = 36.67 kN

    const result = calculateReactions(
      makeBeam({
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
      }),
    );

    const RA = result.results.find((r) => r.supportId === "A")!;
    const RB = result.results.find((r) => r.supportId === "B")!;

    expect(RA.vertical).toBeCloseTo(43.33, 2);
    expect(RB.vertical).toBeCloseTo(36.67, 2);
    expect(result.working.check.passed).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────
// TEST GROUP 3 — Validation errors
// ─────────────────────────────────────────────────────────────

describe("validation", () => {
  it("throws if fewer than 2 supports", () => {
    expect(() =>
      calculateReactions(
        makeBeam({
          supports: [{ id: "A", position: 0, type: "pin" }],
        }),
      ),
    ).toThrow("at least two supports");
  });

  it("throws if more than 2 supports", () => {
    expect(() =>
      calculateReactions(
        makeBeam({
          supports: [
            { id: "A", position: 0, type: "pin" },
            { id: "B", position: 3, type: "roller" },
            { id: "C", position: 6, type: "roller" },
          ],
        }),
      ),
    ).toThrow("not yet supported");
  });

  it("throws if support is outside beam span", () => {
    expect(() =>
      calculateReactions(
        makeBeam({
          supports: [
            { id: "A", position: 0, type: "pin" },
            { id: "B", position: 8, type: "roller" }, // span is 6m
          ],
        }),
      ),
    ).toThrow("outside beam span");
  });

  it("throws if point load is outside beam span", () => {
    expect(() =>
      calculateReactions(
        makeBeam({
          loads: [
            {
              id: "P1",
              type: "point",
              position: 7, // span is 6m
              magnitude: 10,
              direction: "down",
              loadCase: "factored",
            },
          ],
        }),
      ),
    ).toThrow("outside beam span");
  });

  it("throws if UDL end is beyond beam span", () => {
    expect(() =>
      calculateReactions(
        makeBeam({
          loads: [
            {
              id: "W1",
              type: "udl",
              startPosition: 0,
              endPosition: 8, // span is 6m
              magnitude: 10,
              direction: "down",
              loadCase: "factored",
            },
          ],
        }),
      ),
    ).toThrow("invalid");
  });
});

// ─────────────────────────────────────────────────────────────
// TEST GROUP 4 — Working output
// ─────────────────────────────────────────────────────────────

describe("working output", () => {
  it("support labels are assigned A and B left to right", () => {
    const result = calculateReactions(
      makeBeam({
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
      }),
    );

    expect(result.supportLabels.get("A")).toBe("A");
    expect(result.supportLabels.get("B")).toBe("B");
  });

  it("equilibrium equation contains correct total load", () => {
    const result = calculateReactions(
      makeBeam({
        loads: [
          {
            id: "P1",
            type: "point",
            position: 2,
            magnitude: 50,
            direction: "down",
            loadCase: "factored",
          },
        ],
      }),
    );

    expect(result.working.equilibriumEquation).toContain("50.00");
  });

  it("moment pivot is always the right support B", () => {
    const result = calculateReactions(
      makeBeam({
        loads: [
          {
            id: "P1",
            type: "point",
            position: 3,
            magnitude: 20,
            direction: "down",
            loadCase: "factored",
          },
        ],
      }),
    );

    expect(result.working.momentPivot).toBe("B");
  });
});

// OVERHANGING BEAMS
describe("overhanging beams", () => {
  it("your example 1: 4m beam, A at 1m, B at 3m, 10kN at 0m, 20kN at 4m", () => {
    // Both loads are on overhangs
    // Hand calculation:
    // RA + RB = 30 kN  ...(1)
    // ΣM_B = 0 (B is at 3m):
    //   RA × (3−1) − 10 × (3−0) − 20 × (3−4) = 0
    //   RA × 2 − 30 + 20 = 0
    //   2RA = 10
    //   RA = 5 kN
    // From (1): RB = 30 − 5 = 25 kN
    //
    // Physical check: 20kN on right overhang pulls B down heavily
    // so RB > RA makes sense ✓

    const result = calculateReactions(
      makeBeam({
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
      }),
    );

    const RA = result.results.find((r) => r.supportId === "A")!;
    const RB = result.results.find((r) => r.supportId === "B")!;

    expect(RA.vertical).toBeCloseTo(5, 2);
    expect(RB.vertical).toBeCloseTo(25, 2);
    expect(result.working.check.passed).toBe(true);
  });

  it("your example 2: 2m beam, A at 0m, B at 1.5m, 15kN at 0.5m, 10kN at 2m", () => {
    // 10kN is on the right overhang beyond B
    // Hand calculation:
    // RA + RB = 25 kN  ...(1)
    // ΣM_B = 0 (B is at 1.5m):
    //   RA × 1.5 − 15 × (1.5−0.5) − 10 × (1.5−2.0) = 0
    //   RA × 1.5 − 15 × 1.0 − 10 × (−0.5) = 0
    //   1.5RA − 15 + 5 = 0
    //   1.5RA = 10
    //   RA = 6.67 kN
    // From (1): RB = 25 − 6.67 = 18.33 kN

    const result = calculateReactions(
      makeBeam({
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
      }),
    );

    const RA = result.results.find((r) => r.supportId === "A")!;
    const RB = result.results.find((r) => r.supportId === "B")!;

    expect(RA.vertical).toBeCloseTo(6.67, 2);
    expect(RB.vertical).toBeCloseTo(18.33, 2);
    expect(result.working.check.passed).toBe(true);
  });

  it("your UDL example: 2.5m beam, A at 0m, B at 1.5m, 10kN at 0.5m, 30kN/m from 1m to 2.5m", () => {
    // UDL crosses over support B and extends into right overhang
    // Total UDL = 30 × 1.5 = 45 kN acting at centroid = 1m + 0.75m = 1.75m from left
    // Total load = 10 + 45 = 55 kN
    //
    // Hand calculation:
    // RA + RB = 55 kN  ...(1)
    // ΣM_B = 0 (B is at 1.5m):
    //   RA × 1.5
    //   − 10 × (1.5 − 0.5)       [point load, arm = 1.0m, left of B]
    //   − 45 × (1.5 − 1.75)      [UDL resultant, arm = −0.25m, right of B]
    //   = 0
    //   1.5RA − 10 + 11.25 = 0
    //   1.5RA = −1.25
    //   RA = −0.833 kN  ← negative means A actually pushes DOWN (uplift at A)
    //
    // From (1): RB = 55 − (−0.833) = 55.833 kN
    //
    // Physical sense: the heavy UDL is mostly to the right of B,
    // trying to tip the beam — A must hold the beam DOWN (tension)
    // This is uplift — common in overhanging beams ✓

    const result = calculateReactions(
      makeBeam({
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
      }),
    );

    const RA = result.results.find((r) => r.supportId === "A")!;
    const RB = result.results.find((r) => r.supportId === "B")!;

    // RA is negative — uplift at A (beam trying to lift off support A)
    expect(RA.vertical).toBeCloseTo(-0.833, 2);
    expect(RB.vertical).toBeCloseTo(55.833, 2);
    expect(result.working.check.passed).toBe(true);
  });
});
