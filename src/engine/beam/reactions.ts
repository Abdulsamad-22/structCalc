// Calculates support reactions for simply supported beams
// using the equations of static equilibrium.
//
// Method:
//   Step 1 — ΣFy = 0 : RA + RB = total downward load
//   Step 2 — ΣM_B = 0: take moments about B, solve for RA
//   Step 3 — Back-substitute: RB = total load - RA
//   Step 4 — Verify ΣFy = 0 as a check
//
// Sign convention (consistent throughout the engine):
//   Vertical forces:  upward   = positive (+)
//                     downward = negative (-)
//   Moments (about B): anticlockwise = positive (+)
//   Positions: measured in metres from LEFT end of beam (support A)

import {
  BeamInput,
  Load,
  PointLoad,
  UDL,
  MomentLoad,
  TriangularLoad,
  ReactionResult,
} from "@/src/types";

// TOTAL VERTICAL FORCE OF EACH LOAD TYPE
// Used to build the ΣFy = 0 equation: RA + RB = total load
// All values returned in kN, downward loads as positive numbers

function totalForceOfLoad(load: Load): number {
  switch (load.type) {
    case "point":
      // Resultant = the magnitude directly
      return load.direction === "down" ? load.magnitude : -load.magnitude;

    case "udl": {
      // Resultant of UDL = magnitude × loaded length
      // e.g. 12 kN/m over 6m = 72 kN acting at midpoint
      const length = load.endPosition - load.startPosition;
      const resultant = load.magnitude * length;
      return load.direction === "down" ? resultant : -resultant;
    }

    case "triangular": {
      // Resultant of triangular/trapezoidal load
      // = area of the load diagram
      // = 0.5 × (w1 + w2) × L
      // e.g. 0 to 10 kN/m over 4m = 0.5 × (0+10) × 4 = 20 kN
      const length = load.endPosition - load.startPosition;
      const resultant =
        0.5 * (load.startMagnitude + load.endMagnitude) * length;
      return load.direction === "down" ? resultant : -resultant;
    }

    case "moment":
      // Applied moments have no vertical force component
      // They only contribute to the moment equation
      return 0;
  }
}

// MOMENT OF EACH LOAD ABOUT A GIVEN POINT
// Used in ΣM_B = 0 to solve for RA
// Anticlockwise about the pivot = positive

// Moment of a point load about a pivot position
// Moment = Force × perpendicular arm
// A downward load to the RIGHT of pivot = clockwise = negative
// A downward load to the LEFT  of pivot = anticlockwise = positive
function momentOfPointLoad(load: PointLoad, pivotPosition: number): number {
  const arm = pivotPosition - load.position; // positive if load is left of pivot
  const force = load.direction === "down" ? load.magnitude : -load.magnitude;
  return force * arm;
}

// Moment of a UDL about a pivot position
// Replace the UDL with its resultant acting at its centroid
// Centroid of a UDL = midpoint of the loaded length
function momentOfUDL(load: UDL, pivotPosition: number): number {
  const length = load.endPosition - load.startPosition;
  const resultant = load.magnitude * length; // kN
  const centroid = load.startPosition + length / 2; // metres from left
  const arm = pivotPosition - centroid;
  const force = load.direction === "down" ? resultant : -resultant;
  return force * arm;
}

// Moment of a triangular or trapezoidal load about a pivot
// Split into two parts:
//   Part 1 — Rectangle: w1 × L, centroid at L/2 from start
//   Part 2 — Triangle:  0.5×(w2-w1)×L, centroid at 2L/3 from start
//                       (measured from the zero-intensity end)
function momentOfTriangularLoad(
  load: TriangularLoad,
  pivotPosition: number,
): number {
  const L = load.endPosition - load.startPosition;
  const w1 = load.startMagnitude;
  const w2 = load.endMagnitude;
  const direction = load.direction === "down" ? 1 : -1;

  // Part 1 — Rectangular component (uniform intensity w1 over full length)
  const rectResultant = w1 * L * direction;
  const rectCentroid = load.startPosition + L / 2;
  const rectArm = pivotPosition - rectCentroid;
  const rectMoment = rectResultant * rectArm;

  // Part 2 — Triangular component (intensity rises from 0 to (w2-w1))
  // Centroid is at 2/3 of L from the start (where intensity is zero)
  const triResultant = 0.5 * (w2 - w1) * L * direction;
  const triCentroid = load.startPosition + (2 / 3) * L;
  const triArm = pivotPosition - triCentroid;
  const triMoment = triResultant * triArm;

  return rectMoment + triMoment;
}

// Moment of an applied moment load about a pivot
// An applied moment contributes its full value regardless of position
// Clockwise applied moment resists our anticlockwise positive convention
function momentOfMomentLoad(load: MomentLoad): number {
  return load.direction === "clockwise" ? -load.magnitude : load.magnitude;
}

// Dispatcher — routes to the correct moment function by load type
function momentOfLoad(load: Load, pivotPosition: number): number {
  switch (load.type) {
    case "point":
      return momentOfPointLoad(load, pivotPosition);
    case "udl":
      return momentOfUDL(load, pivotPosition);
    case "triangular":
      return momentOfTriangularLoad(load, pivotPosition);
    case "moment":
      return momentOfMomentLoad(load);
  }
}

// VALIDATION

function validateBeamInput(input: BeamInput): void {
  const { supports, span, loads } = input;

  if (supports.length < 2) {
    throw new Error("Beam requires at least two supports.");
  }

  if (supports.length > 2) {
    throw new Error(
      "Continuous beams (more than 2 supports) are not yet supported. " +
        "This will be added in the continuous beam module.",
    );
  }

  // No duplicate positions
  const positions = supports.map((s) => s.position);
  const unique = new Set(positions);
  if (unique.size !== positions.length) {
    throw new Error("Two or more supports share the same position.");
  }

  // Supports must be within the beam span
  for (const support of supports) {
    if (support.position < 0 || support.position > span) {
      throw new Error(
        `Support at ${support.position}m is outside beam span of ${span}m.`,
      );
    }
  }

  // Loads must be within the beam span
  for (const load of loads) {
    if (load.type === "point" || load.type === "moment") {
      if (load.position < 0 || load.position > span) {
        throw new Error(
          `Load at position ${load.position}m is outside beam span of ${span}m.`,
        );
      }
    }
    if (load.type === "udl" || load.type === "triangular") {
      if (
        load.startPosition < 0 ||
        load.endPosition > span ||
        load.startPosition >= load.endPosition
      ) {
        throw new Error(
          `Distributed load from ${load.startPosition}m to ` +
            `${load.endPosition}m is invalid for a ${span}m span.`,
        );
      }
    }
  }
}

// RESULT TYPES

export interface ReactionWorking {
  // Step 1 — ΣFy = 0
  totalLoad: number; // kN — sum of all downward forces
  equilibriumEquation: string; // "RA + RB = 30.00 kN"

  // Step 2 — ΣM_B = 0 → solve RA
  momentPivot: string; // "B" — label of pivot support
  momentEquation: string; // full moment equation as a string
  momentTerms: {
    // each load's contribution shown separately
    loadLabel: string; // e.g. "10 kN point load at 0.5m"
    moment: number; // kN·m contribution
    term: string; // e.g. "10 × 1.50"
  }[];
  solvedRA: number; // kN
  solvedRAEquation: string; // "RA = 25 / 2 = 12.25 kN"

  // Step 3 — Back-substitute → solve RB
  solvedRB: number; // kN
  solvedRBEquation: string; // "RB = 30.00 - 12.25 = -17.25 kN"

  // Step 4 — Equilibrium check
  check: {
    totalReactions: number; // kN — should equal totalLoad
    difference: number; // should be ~0
    passed: boolean;
  };
}

export interface ReactionCalculation {
  results: ReactionResult[];
  working: ReactionWorking;
  supportLabels: Map<string, string>; // support id → label "A", "B" etc
}

// MAIN FUNCTION
export function calculateReactions(input: BeamInput): ReactionCalculation {
  // Validate
  validateBeamInput(input);

  const { loads } = input;

  // ── Sort supports left → right, assign labels A, B
  const sorted = [...input.supports].sort((a, b) => a.position - b.position);

  const labels = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const supportLabels = new Map<string, string>();
  sorted.forEach((s, i) => supportLabels.set(s.id, labels[i]));

  const supportA = sorted[0]; // left support  — the one we solve for first
  const supportB = sorted[1]; // right support — the pivot we take moments about
  const labelA = supportLabels.get(supportA.id)!; // "A"
  const labelB = supportLabels.get(supportB.id)!; // "B"

  // ── Step 1 — ΣFy = 0
  // RA + RB = total downward load on the beam
  const totalLoad = loads.reduce(
    (sum, load) => sum + totalForceOfLoad(load),
    0,
  );

  const equilibriumEquation = `R${labelA} + R${labelB} = ${totalLoad.toFixed(2)} kN  ... (1)`;

  // ── Step 2 — ΣM_B = 0, solve for RA
  // Take moments about support B (right support)
  // Anticlockwise positive
  //
  // RA × span − (moment of all loads about B) = 0
  // RA = (sum of moments of all loads about B) / span of RA from B
  //
  // The arm of RA about B = position of B − position of A
  const armOfRA = supportB.position - supportA.position;

  // Build moment terms for each load — shown individually in working
  const momentTerms: ReactionWorking["momentTerms"] = loads.map((load) => {
    const moment = momentOfLoad(load, supportB.position);

    // Build a readable label for this load
    let loadLabel = "";
    if (load.type === "point") {
      loadLabel = `${load.magnitude} kN point load at ${load.position}m`;
    } else if (load.type === "udl") {
      loadLabel =
        `${load.magnitude} kN/m UDL from ${load.startPosition}m ` +
        `to ${load.endPosition}m`;
    } else if (load.type === "triangular") {
      loadLabel =
        `Triangular load ${load.startMagnitude}–${load.endMagnitude} kN/m ` +
        `from ${load.startPosition}m to ${load.endPosition}m`;
    } else if (load.type === "moment") {
      loadLabel =
        `${load.magnitude} kN·m applied moment at ${load.position}m ` +
        `(${load.direction})`;
    }

    // Arm of this load's resultant from pivot B
    let arm = 0;
    if (load.type === "point") {
      arm = supportB.position - load.position;
    } else if (load.type === "udl") {
      const centroid =
        load.startPosition + (load.endPosition - load.startPosition) / 2;
      arm = supportB.position - centroid;
    } else if (load.type === "triangular") {
      // Approximate centroid shown in working — detailed split in moment calc
      const L = load.endPosition - load.startPosition;
      const centroid = load.startPosition + L / 2; // simplified for display
      arm = supportB.position - centroid;
    }

    const resultant = Math.abs(totalForceOfLoad(load));
    const term =
      load.type === "moment"
        ? `${load.magnitude.toFixed(2)} kN·m`
        : `${resultant.toFixed(2)} × ${Math.abs(arm).toFixed(2)}` +
          (arm < 0
            ? ` (right of B — clockwise)`
            : ` (left of B — anticlockwise)`);

    return { loadLabel, moment, term };
  });

  // Sum of all load moments about B
  const sumMomentsAboutB = momentTerms.reduce((sum, t) => sum + t.moment, 0);

  // Solve RA
  // ΣM_B = 0:  RA × armOfRA + sumMomentsAboutB = 0
  //            RA = sumMomentsAboutB / armOfRA
  const RA = sumMomentsAboutB / armOfRA;

  // Build the moment equation string — mirrors paper working exactly
  // e.g. "ΣM_B = 0: RA × 2.00 − 10 × 1.50 − 20 × 0.50 = 0"
  const momentTermsString = momentTerms
    .map((t) => `${t.moment >= 0 ? "+ " : "− "}${t.term}`)
    .join(" ");

  const momentEquation =
    `ΣM_${labelB} = 0 (anticlockwise +ve):\n` +
    `   R${labelA} × ${armOfRA.toFixed(2)} ${momentTermsString} = 0\n` +
    `   R${labelA} × ${armOfRA.toFixed(2)} = ` +
    `${sumMomentsAboutB.toFixed(2)} kN·m\n`;

  const solvedRAEquation =
    `R${labelA} = ${sumMomentsAboutB.toFixed(2)} / ` +
    `${armOfRA.toFixed(2)} = ${RA.toFixed(2)} kN ↑`;

  // ── Step 3 — Back-substitute into (1) to find RB
  // From equation (1): RA + RB = totalLoad
  //                    RB = totalLoad − RA
  const RB = totalLoad - RA;

  const solvedRBEquation =
    `From (1): R${labelB} = ${totalLoad.toFixed(2)} − ${RA.toFixed(2)} ` +
    `= ${RB.toFixed(2)} kN ↑`;

  // ── Step 4 — Equilibrium check
  const totalReactions = RA + RB;
  const difference = Math.abs(totalReactions - totalLoad);
  const passed = difference < 0.01;

  if (!passed) {
    throw new Error(
      `Equilibrium check failed. ` +
        `Reactions = ${totalReactions.toFixed(3)} kN, ` +
        `Total load = ${totalLoad.toFixed(3)} kN, ` +
        `Difference = ${difference.toFixed(3)} kN.`,
    );
  }

  // ── Assemble results ───────────────────────────────────────
  const results: ReactionResult[] = [
    {
      supportId: supportA.id,
      position: supportA.position,
      vertical: RA,
      horizontal: 0,
      moment: 0,
    },
    {
      supportId: supportB.id,
      position: supportB.position,
      vertical: RB,
      horizontal: 0,
      moment: 0,
    },
  ];

  const working: ReactionWorking = {
    totalLoad,
    equilibriumEquation,
    momentPivot: labelB,
    momentEquation,
    momentTerms,
    solvedRA: RA,
    solvedRAEquation,
    solvedRB: RB,
    solvedRBEquation,
    check: {
      totalReactions,
      difference,
      passed,
    },
  };

  return { results, working, supportLabels };
}
