// Builds the Bending Moment Diagram (BMD) for a beam.
//
// Method: Section method — at each point x along the beam,
// sum the moments of all forces to the LEFT of x about x.
//
// Sign convention (BS 8110 / standard UK practice — sagging positive):
//   Sagging moment (beam bends downward, tension at bottom) = POSITIVE
//   Hogging moment (beam bends upward, tension at top)      = NEGATIVE
//
// Relationship to shear:
//   dM/dx = V(x)
//   Moment is the integral of shear along the beam
//   Maximum moment occurs where shear = 0

import { BeamInput, Load, ReactionResult } from "@/src/types";

function momentAtPoint(
  x: number,
  beamInput: BeamInput,
  reactions: ReactionResult[],
): number {
  let M = 0;

  // Moment contribution from each reaction to the LEFT of x
  // An upward reaction to the left creates a sagging (positive) moment
  // Moment = Force × distance from x
  // Distance = x - reaction.position (positive because reaction is left of x)
  for (const reaction of reactions) {
    if (reaction.position < x) {
      M += reaction.vertical * (x - reaction.position);
    }
  }

  // Moment contribution from each load to the LEFT of x
  for (const load of beamInput.loads) {
    M += momentContributionOfLoad(load, x);
  }

  return M;
}

// Moment contribution of a single load at cut position x
function momentContributionOfLoad(load: Load, x: number): number {
  switch (load.type) {
    case "point": {
      // Only contributes if strictly left of x
      if (load.position >= x) return 0;

      const arm = x - load.position;
      // Downward load to the left creates hogging — wait, let's be careful:
      // A downward load to the LEFT of x creates a SAGGING moment
      // Think of it: the left part of the beam is being pushed down
      // by the load, the reaction pushes up — net effect is sagging
      // So downward load = NEGATIVE contribution (reduces M)
      // because our reactions give positive M and loads oppose them
      //
      // Actually let us be explicit with sign convention:
      // Taking moments about x from the LEFT free body:
      // Upward forces (reactions) × arm = positive (anticlockwise = sagging)
      // Downward forces (loads)   × arm = negative (clockwise = hogging)
      return load.direction === "down"
        ? -load.magnitude * arm
        : load.magnitude * arm;
    }

    case "udl": {
      // Only the portion to the LEFT of x contributes
      if (load.startPosition >= x) return 0;

      const coveredEnd = Math.min(x, load.endPosition);
      const coveredStart = load.startPosition;
      if (coveredEnd <= coveredStart) return 0;

      const coveredLength = coveredEnd - coveredStart;
      const resultant = load.magnitude * coveredLength;

      // Resultant acts at centroid of the covered portion
      const centroid = coveredStart + coveredLength / 2;
      const arm = x - centroid;

      return load.direction === "down" ? -resultant * arm : resultant * arm;
    }

    case "triangular": {
      if (load.startPosition >= x) return 0;

      const L = load.endPosition - load.startPosition;
      const coveredEnd = Math.min(x, load.endPosition);
      const coveredLength = coveredEnd - load.startPosition;

      // Intensity at the cut point
      const wAtCut =
        load.startMagnitude +
        (load.endMagnitude - load.startMagnitude) * (coveredLength / L);

      // Split into rectangle + triangle (same as shear calculation)
      // Rectangle: w1 × coveredLength at coveredLength/2 from start
      const rectResultant = load.startMagnitude * coveredLength;
      const rectCentroid = load.startPosition + coveredLength / 2;
      const rectArm = x - rectCentroid;
      const rectMoment = rectResultant * rectArm;

      // Triangle: 0.5 × (wAtCut - w1) × coveredLength at 2/3 from start
      const triResultant = 0.5 * (wAtCut - load.startMagnitude) * coveredLength;
      const triCentroid = load.startPosition + (2 / 3) * coveredLength;
      const triArm = x - triCentroid;
      const triMoment = triResultant * triArm;

      const total = rectMoment + triMoment;

      return load.direction === "down" ? -total : total;
    }

    case "moment": {
      // Applied moment contributes directly if it is left of x
      // Clockwise applied moment = hogging = negative
      if (load.position >= x) return 0;
      return load.direction === "clockwise" ? -load.magnitude : load.magnitude;
    }
  }
}

// SECTION 2 — MAXIMUM MOMENT FINDER
// Finds the position and value of maximum sagging moment
// by evaluating moment at all critical positions plus
// at zero shear crossings (where moment is maximum)

function findMaxMoments(
  beamInput: BeamInput,
  reactions: ReactionResult[],
  allPositions: number[],
  zeroCrossings: number[],
): {
  maxSagging: { value: number; position: number };
  maxHogging: { value: number; position: number };
} {
  // Evaluate moment at all positions plus zero shear crossings
  const checkPositions = [...allPositions, ...zeroCrossings].filter(
    // Remove positions outside beam
    (x) => x >= 0 && x <= beamInput.span,
  );

  let maxSagging = { value: 0, position: 0 };
  let maxHogging = { value: 0, position: 0 };

  for (const x of checkPositions) {
    const M = momentAtPoint(x, beamInput, reactions);

    if (M > maxSagging.value) {
      maxSagging = { value: M, position: x };
    }
    if (M < maxHogging.value) {
      maxHogging = { value: M, position: x };
    }
  }

  return { maxSagging, maxHogging };
}

// SECTION 3 — CRITICAL POSITIONS
// Same logic as shear — we need x± around point loads
// and reactions to capture the kinks in the BMD
// (BMD has kinks where SFD has jumps)

function getCriticalPositions(
  beamInput: BeamInput,
  reactions: ReactionResult[],
): number[] {
  const positions = new Set<number>();

  positions.add(0);
  positions.add(beamInput.span);

  for (const reaction of reactions) {
    positions.add(reaction.position);
  }

  for (const load of beamInput.loads) {
    if (load.type === "point" || load.type === "moment") {
      positions.add(load.position);
    }
    if (load.type === "udl" || load.type === "triangular") {
      positions.add(load.startPosition);
      positions.add(load.endPosition);
    }
  }

  return [...positions].sort((a, b) => a - b);
}

function addIntermediatePoints(
  criticalPositions: number[],
  beamSpan: number,
  pointsPerMetre: number = 20,
): number[] {
  const allPositions = new Set(criticalPositions);

  for (let i = 0; i < criticalPositions.length - 1; i++) {
    const start = criticalPositions[i];
    const end = criticalPositions[i + 1];
    const segmentLength = end - start;
    const count = Math.max(2, Math.ceil(segmentLength * pointsPerMetre));

    for (let j = 1; j < count; j++) {
      const x = start + (segmentLength * j) / count;
      allPositions.add(parseFloat(x.toFixed(6)));
    }
  }

  allPositions.add(beamSpan);
  return [...allPositions].sort((a, b) => a - b);
}

// SECTION 4 — RESULT TYPES

export interface BMDPoint {
  x: number; // position along beam in metres
  moment: number; // kN·m — positive = sagging, negative = hogging
  isCritical: boolean;
}

export interface BMDResult {
  points: BMDPoint[];

  // Key values for results panel and design
  maxSaggingMoment: number; // kN·m — maximum positive moment
  maxSaggingPosition: number; // metres — where max sagging occurs
  maxHoggingMoment: number; // kN·m — maximum negative moment (over supports)
  maxHoggingPosition: number; // metres

  // Working for calculation sheet
  working: {
    method: string;
    criticalValues: {
      position: number;
      moment: number;
      note: string;
    }[];
  };
}

// SECTION 5 — WORKING NOTES

function buildCriticalNotes(
  beamInput: BeamInput,
  reactions: ReactionResult[],
  points: BMDPoint[],
): BMDResult["working"]["criticalValues"] {
  const criticalValues: BMDResult["working"]["criticalValues"] = [];

  // At beam ends — moment must be zero for simply supported beams
  criticalValues.push({
    position: 0,
    moment: 0,
    note: "Left end — moment = 0 (simply supported)",
  });

  criticalValues.push({
    position: beamInput.span,
    moment: 0,
    note: "Right end — moment = 0 (simply supported)",
  });

  // At each reaction position
  for (const reaction of reactions) {
    const point = points.find((p) => Math.abs(p.x - reaction.position) < 0.001);
    if (point && Math.abs(point.moment) > 0.001) {
      criticalValues.push({
        position: reaction.position,
        moment: point.moment,
        note: `At support — R = ${reaction.vertical.toFixed(2)} kN`,
      });
    }
  }

  // At each point load position
  for (const load of beamInput.loads) {
    if (load.type === "point") {
      const point = points.find((p) => Math.abs(p.x - load.position) < 0.001);
      if (point) {
        criticalValues.push({
          position: load.position,
          moment: point.moment,
          note:
            `At ${load.magnitude} kN point load — ` +
            `M = ${point.moment.toFixed(2)} kN·m`,
        });
      }
    }
  }

  // Maximum moment position
  const maxPoint = points.reduce((prev, curr) =>
    Math.abs(curr.moment) > Math.abs(prev.moment) ? curr : prev,
  );
  const alreadyIncluded = criticalValues.some(
    (v) => Math.abs(v.position - maxPoint.x) < 0.01,
  );
  if (!alreadyIncluded) {
    criticalValues.push({
      position: maxPoint.x,
      moment: maxPoint.moment,
      note: `Maximum moment — M = ${maxPoint.moment.toFixed(2)} kN·m`,
    });
  }

  return criticalValues.sort((a, b) => a.position - b.position);
}

// SECTION 6 — MAIN EXPORT

export function buildBMD(
  beamInput: BeamInput,
  reactions: ReactionResult[],
  zeroCrossings: number[] = [],
): BMDResult {
  // 1. Get critical positions
  const criticalPositions = getCriticalPositions(beamInput, reactions);

  // 2. Add intermediate points for smooth parabolic curves
  const allPositions = addIntermediatePoints(criticalPositions, beamInput.span);

  // 3. Calculate moment at every position
  const points: BMDPoint[] = allPositions.map((x) => ({
    x,
    moment: parseFloat(momentAtPoint(x, beamInput, reactions).toFixed(4)),
    isCritical: criticalPositions.some((cp) => Math.abs(cp - x) < 0.0002),
  }));

  // 4. Find maximum moments
  // Also check at zero shear crossings — these are always candidates
  // for maximum moment
  const { maxSagging, maxHogging } = findMaxMoments(
    beamInput,
    reactions,
    allPositions,
    zeroCrossings,
  );

  // 5. Build working notes
  const criticalValues = buildCriticalNotes(beamInput, reactions, points);

  return {
    points,
    maxSaggingMoment: maxSagging.value,
    maxSaggingPosition: maxSagging.position,
    maxHoggingMoment: maxHogging.value,
    maxHoggingPosition: maxHogging.position,
    working: {
      method:
        "Section method: M(x) = sum of moments of all forces to the left of x about x. " +
        "Sagging positive, hogging negative. " +
        "Maximum moment occurs where shear = 0.",
      criticalValues,
    },
  };
}
