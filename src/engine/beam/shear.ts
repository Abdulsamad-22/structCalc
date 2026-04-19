// Builds the Shear Force Diagram (SFD) for a beam.
//
// Method: Section method — at each point x along the beam,
// sum all vertical forces to the LEFT of x.
//
// Sign convention (BS 8110 / standard UK practice):
//   Upward forces to the left  of section = POSITIVE shear
//   Downward forces to the left of section = NEGATIVE shear
//
// The diagram is built by:
//   1. Collecting all critical x positions (reactions, load boundaries)
//   2. Adding intermediate points for smooth curves under distributed loads
//   3. At discontinuities (point loads, reactions) adding x− and x+
//      so the vertical jump is captured correctly

import { BeamInput, ReactionResult, Load } from "@/src/types";

// SHEAR AT A SINGLE POINT x
// Sums all vertical forces strictly to the LEFT of x
// function shearAtPoint(
//   x: number,
//   beamInput: BeamInput,
//   reactions: ReactionResult[],
// ): number {
//   let V = 0;

//   // Add contributions from reactions to the LEFT of x
//   // A reaction is upward (+ve) so it increases shear
//   for (const reaction of reactions) {
//     if (reaction.position < x) {
//       V += reaction.vertical;
//     }
//   }

//   // Add contributions from loads to the LEFT of x
//   for (const load of beamInput.loads) {
//     V += shearContributionOfLoad(load, x);
//   }

//   return V;
// }

function shearAtPoint(
  x: number,
  beamInput: BeamInput,
  reactions: ReactionResult[],
): number {
  let V = 0;

  // Include reactions at positions strictly less than x
  // For x values like 0.0001 (our "after" points), this correctly
  // includes a reaction sitting at position 0
  // For x values like -0.0001 (our "before" points), this correctly
  // excludes a reaction sitting at position 0
  for (const reaction of reactions) {
    if (reaction.position < x) {
      V += reaction.vertical;
    }
  }

  for (const load of beamInput.loads) {
    V += shearContributionOfLoad(load, x);
  }

  return V;
}

// Shear contribution of a single load at position x
// Returns the net vertical force this load applies
// to the left free body at cut position x
function shearContributionOfLoad(load: Load, x: number): number {
  switch (load.type) {
    case "point": {
      // Point load only contributes if it is strictly LEFT of x
      if (load.position >= x) return 0;
      // Downward load reduces shear, upward increases it
      return load.direction === "down" ? -load.magnitude : load.magnitude;
    }

    case "udl": {
      // Only the portion of the UDL to the left of x contributes
      if (load.endPosition <= x === false && load.startPosition >= x) return 0;

      // How much of the UDL is to the left of x
      const coveredEnd = Math.min(x, load.endPosition);
      const coveredStart = load.startPosition;

      if (coveredEnd <= coveredStart) return 0;

      const coveredLength = coveredEnd - coveredStart;
      const resultant = load.magnitude * coveredLength;

      return load.direction === "down" ? -resultant : resultant;
    }

    case "triangular": {
      // Triangular load — the intensity varies linearly
      // w(position) = w1 + (w2 - w1) × (position - startPosition) / L
      // Resultant of the portion from startPosition to min(x, endPosition)
      if (load.startPosition >= x) return 0;

      const L = load.endPosition - load.startPosition;
      const coveredEnd = Math.min(x, load.endPosition);
      const coveredLength = coveredEnd - load.startPosition;

      // Intensity at the cut point within the load
      const wAtCut =
        load.startMagnitude +
        (load.endMagnitude - load.startMagnitude) * (coveredLength / L);

      // Area of trapezoid from startPosition to coveredEnd
      // = 0.5 × (w1 + wAtCut) × coveredLength
      const resultant = 0.5 * (load.startMagnitude + wAtCut) * coveredLength;

      return load.direction === "down" ? -resultant : resultant;
    }

    case "moment": {
      // Applied moments do not contribute to shear
      return 0;
    }
  }
}

// CRITICAL X POSITIONS
// These are the positions where shear changes abruptly or
// where we need exact values for the diagram

function getCriticalPositions(
  beamInput: BeamInput,
  reactions: ReactionResult[],
): number[] {
  const positions = new Set<number>();

  // Always include beam ends
  positions.add(0);
  positions.add(beamInput.span);

  // Just before and just after each reaction (vertical jump)
  for (const reaction of reactions) {
    positions.add(Math.max(0, reaction.position - 0.0001));
    positions.add(reaction.position);
    positions.add(Math.min(beamInput.span, reaction.position + 0.0001));
  }

  // Just before and just after each point load (vertical jump)
  // Start and end of each distributed load
  for (const load of beamInput.loads) {
    if (load.type === "point" || load.type === "moment") {
      positions.add(Math.max(0, load.position - 0.0001));
      positions.add(load.position);
      positions.add(Math.min(beamInput.span, load.position + 0.0001));
    }

    if (load.type === "udl" || load.type === "triangular") {
      positions.add(load.startPosition);
      positions.add(load.endPosition);
    }
  }

  return [...positions].sort((a, b) => a - b);
}

// INTERMEDIATE POINTS
// Add evenly spaced points between critical positions
// so distributed load regions have smooth curves

function addIntermediatePoints(
  criticalPositions: number[],
  beamSpan: number,
  pointsPerMetre: number = 20, // 20 points per metre = smooth enough for display
): number[] {
  const allPositions = new Set(criticalPositions);

  for (let i = 0; i < criticalPositions.length - 1; i++) {
    const start = criticalPositions[i];
    const end = criticalPositions[i + 1];
    const segmentLength = end - start;

    // Number of intermediate points proportional to segment length
    const count = Math.max(2, Math.ceil(segmentLength * pointsPerMetre));

    for (let j = 1; j < count; j++) {
      const x = start + (segmentLength * j) / count;
      allPositions.add(parseFloat(x.toFixed(6)));
    }
  }

  // Also add the beam end
  allPositions.add(beamSpan);

  return [...allPositions].sort((a, b) => a - b);
}

// RESULT TYPES

export interface SFDPoint {
  x: number; // position along beam in metres
  shear: number; // kN — positive = upward force to left
  isCritical: boolean; // true at reactions, load positions, span ends
}

export interface SFDResult {
  points: SFDPoint[];

  // Key values extracted for results panel and design
  maxPositiveShear: number; // kN — largest positive value
  maxNegativeShear: number; // kN — largest negative value (most negative)
  maxAbsoluteShear: number; // kN — largest magnitude regardless of sign

  // Position where shear crosses zero — location of max moment
  // Multiple zero crossings possible (e.g. with overhang)
  zeroCrossings: number[]; // metres from left end

  // Working shown for calculation sheet
  working: {
    method: string;
    criticalValues: {
      position: number;
      shear: number;
      note: string;
    }[];
  };
}

// ZERO CROSSING FINDER
// Finds where shear passes through zero by linear interpolation
// between adjacent points — this is where maximum moment occurs

function findZeroCrossings(points: SFDPoint[]): number[] {
  const crossings: number[] = [];

  // Filter out the exact-zero points that sit at discontinuities
  // These are not real zero crossings — they are artifacts of the
  // three-point jump representation (x-0.0001, x, x+0.0001)
  // A real zero crossing is where shear smoothly passes through zero
  // under a UDL, not where it jumps from +ve to -ve through a point load
  const meaningfulPoints = points.filter((p) => {
    // Keep all points EXCEPT those at exactly zero that are
    // sandwiched between a positive and negative neighbour
    // (those are jump artifacts, not real crossings)
    const idx = points.indexOf(p);
    if (Math.abs(p.shear) > 0.001) return true; // not near zero — keep
    if (idx === 0 || idx === points.length - 1) return true; // beam ends — keep

    const prev = points[idx - 1];
    const next = points[idx + 1];

    // If neighbours have opposite signs, this zero point is a jump artifact
    if (prev && next && Math.sign(prev.shear) !== Math.sign(next.shear)) {
      return false; // exclude this artifact point
    }

    return true;
  });

  for (let i = 0; i < meaningfulPoints.length - 1; i++) {
    const p1 = meaningfulPoints[i];
    const p2 = meaningfulPoints[i + 1];

    if (p1.shear === 0 && p2.shear === 0) continue;
    if (Math.sign(p1.shear) === Math.sign(p2.shear)) continue;
    if (p1.shear === 0 || p2.shear === 0) continue;

    // Linear interpolation to find exact crossing
    const x =
      p1.x +
      (p2.x - p1.x) *
        (Math.abs(p1.shear) / (Math.abs(p1.shear) + Math.abs(p2.shear)));

    // Deduplicate with reasonable tolerance
    const isDuplicate = crossings.some((c) => Math.abs(c - x) < 0.05);
    if (!isDuplicate) {
      crossings.push(parseFloat(x.toFixed(4)));
    }
  }

  return crossings;
}

// CRITICAL VALUE NOTES
// Human readable description of what is happening at each
// critical point — used in the calculation sheet working

function buildCriticalNotes(
  beamInput: BeamInput,
  reactions: ReactionResult[],
  points: SFDPoint[],
): SFDResult["working"]["criticalValues"] {
  const criticalValues: SFDResult["working"]["criticalValues"] = [];

  // At beam start
  criticalValues.push({
    position: 0,
    shear: points.find((p) => p.x === 0)?.shear ?? 0,
    note: "Left end of beam",
  });

  // At each reaction
  for (const reaction of reactions) {
    const pointBefore = points.find(
      (p) => Math.abs(p.x - (reaction.position - 0.0001)) < 0.0002,
    );
    const pointAfter = points.find(
      (p) => Math.abs(p.x - (reaction.position + 0.0001)) < 0.0002,
    );
    criticalValues.push({
      position: reaction.position,
      shear: pointAfter?.shear ?? 0,
      note:
        `Reaction R = ${reaction.vertical.toFixed(2)} kN ↑ — ` +
        `shear jumps from ${pointBefore?.shear.toFixed(2) ?? "0"} to ` +
        `${pointAfter?.shear.toFixed(2) ?? "0"} kN`,
    });
  }

  // At each point load
  for (const load of beamInput.loads) {
    if (load.type === "point") {
      const pointAfter = points.find(
        (p) => Math.abs(p.x - (load.position + 0.0001)) < 0.0002,
      );
      criticalValues.push({
        position: load.position,
        shear: pointAfter?.shear ?? 0,
        note:
          `${load.magnitude} kN point load (${load.direction}) — ` +
          `shear drops by ${load.magnitude} kN`,
      });
    }
  }

  // At beam end
  criticalValues.push({
    position: beamInput.span,
    shear: points.find((p) => p.x === beamInput.span)?.shear ?? 0,
    note: "Right end of beam — shear should return to 0",
  });

  return criticalValues.sort((a, b) => a.position - b.position);
}

// MAIN FUNCTION
export function buildSFD(
  beamInput: BeamInput,
  reactions: ReactionResult[],
): SFDResult {
  // 1. Get all critical x positions
  const criticalPositions = getCriticalPositions(beamInput, reactions);

  // 2. Add intermediate points for smooth curves
  const allPositions = addIntermediatePoints(criticalPositions, beamInput.span);

  // 3. Calculate shear at every position
  const points: SFDPoint[] = allPositions.map((x) => ({
    x,
    shear: parseFloat(shearAtPoint(x, beamInput, reactions).toFixed(4)),
    isCritical: criticalPositions.some((cp) => Math.abs(cp - x) < 0.0002),
  }));

  // 4. Extract key values
  const shearValues = points.map((p) => p.shear);
  const maxPositiveShear = Math.max(...shearValues, 0);
  const maxNegativeShear = Math.min(...shearValues, 0);
  const maxAbsoluteShear = Math.max(
    Math.abs(maxPositiveShear),
    Math.abs(maxNegativeShear),
  );

  // 5. Find zero crossings — locations of maximum moment
  const zeroCrossings = findZeroCrossings(points);

  // 6. Build working notes
  const criticalValues = buildCriticalNotes(beamInput, reactions, points);

  return {
    points,
    maxPositiveShear,
    maxNegativeShear,
    maxAbsoluteShear,
    zeroCrossings,
    working: {
      method:
        "Section method: V(x) = sum of all vertical forces to the left of x. " +
        "Upward forces positive, downward forces negative.",
      criticalValues,
    },
  };
}
