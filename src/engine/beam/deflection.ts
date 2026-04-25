// src/engine/beam/deflection.ts
//
// Checks beam deflection per BS 8110-1:1997 Cl. 3.4.6
//
// Method: Span/effective depth ratio
//   Allowable L/d = Basic ratio × Tension factor × Compression factor
//
// This is the method BS 8110 intends for design.
// It is simple, reliable, and what every practising engineer uses.
//
// Units:
//   Lengths:  mm for section dimensions, metres for span
//   Stress:   N/mm²
//   Moment:   kN·m

import type { BeamInput } from "@/src/types";
import {
  BASIC_SPAN_DEPTH_RATIOS,
  getTensionModificationFactor,
  getAllowableSpanDepthRatio,
} from "../constants";
// import {
//   BASIC_SPAN_DEPTH_RATIOS,
//   getTensionModificationFactor,
//   getAllowableSpanDepthRatio,
// } from "../constants/bs8110";

// SECTION 1 — RESULT TYPE
export interface DeflectionResult {
  // Inputs shown in working
  span: number; // metres
  effectiveDepth: number; // mm
  actualSpanDepthRatio: number; // L/d — dimensionless

  // Modification factors
  basicRatio: number; // BS 8110 Table 3.9
  tensionFactor: number; // BS 8110 Table 3.10
  compressionFactor: number; // BS 8110 Table 3.11 — 1.0 until comp steel designed
  allowableRatio: number; // basic × tension × compression

  // Allowable deflection in mm for information
  // span/250 — total deflection limit per BS 8110 Cl. 3.2.1.2
  allowableDeflectionMm: number;

  // Result
  status: "pass" | "warn" | "fail";
  utilisation: number; // actual/allowable — < 1.0 = pass
  message: string;
  clause: string;

  // Full working shown line by line
  working: string[];
}

// SECTION 2 — EFFECTIVE DEPTH
// d = h - cover - link diameter - half main bar diameter

export function calculateEffectiveDepth(
  totalDepth: number, // h — mm
  cover: number, // nominal cover — mm
  linkDiameter: number, // mm — typically 8 or 10
  mainBarDiameter: number, // mm — diameter of main tension bar
): number {
  return totalDepth - cover - linkDiameter - mainBarDiameter / 2;
}

// SECTION 3 — MAIN CHECK FUNCTION

export function checkDeflection(
  beamInput: BeamInput,
  maxMoment: number, // kN·m — maximum design moment at midspan
  asRequired: number, // mm² — tension steel area required by design
  asProvided: number, // mm² — tension steel area actually provided
  linkDiameter: number = 8, // mm — shear link diameter
  mainBarDiameter: number = 20, // mm — main tension bar diameter
  supportCondition:
    | "simply_supported"
    | "continuous"
    | "cantilever" = "simply_supported",
): DeflectionResult {
  const { section, span } = beamInput;
  const working: string[] = [];

  // Step 1 — Effective depth
  const d = calculateEffectiveDepth(
    section.depth,
    section.cover,
    linkDiameter,
    mainBarDiameter,
  );

  working.push(
    `Effective depth:`,
    `d = h - cover - φ_link - φ_bar/2`,
    `d = ${section.depth} - ${section.cover} - ${linkDiameter} - ${mainBarDiameter / 2}`,
    `d = ${d} mm`,
  );

  // Step 2 — Actual span/d ratio
  const spanMm = span * 1000;
  const actualRatio = spanMm / d;

  working.push(
    ``,
    `Actual span/effective depth ratio:`,
    `L/d = ${spanMm} / ${d} = ${actualRatio.toFixed(2)}`,
  );

  // Step 3 — Basic ratio from BS 8110 Table 3.9
  const basicRatio =
    supportCondition === "cantilever"
      ? BASIC_SPAN_DEPTH_RATIOS.CANTILEVER
      : supportCondition === "continuous"
        ? BASIC_SPAN_DEPTH_RATIOS.CONTINUOUS
        : BASIC_SPAN_DEPTH_RATIOS.SIMPLY_SUPPORTED;

  working.push(
    ``,
    `Basic span/depth ratio (BS 8110 Table 3.9):`,
    `Support condition: ${supportCondition.replace("_", " ")}`,
    `Basic ratio = ${basicRatio}`,
  );

  // Step 4 — Tension modification factor
  // BS 8110 Table 3.10
  // Converts moment to N·mm for the formula
  const momentNmm = maxMoment * 1e6;
  const tensionFactor = parseFloat(
    getTensionModificationFactor(
      momentNmm,
      asRequired,
      asProvided,
      d,
      section.width,
    ).toFixed(2),
  );

  // Show the service stress fs calculation in working
  const fs = (2 * 460 * asRequired) / (3 * asProvided);
  const mbd2 = momentNmm / (section.width * d ** 2);

  working.push(
    ``,
    `Tension modification factor (BS 8110 Table 3.10):`,
    `fs = (2 × fy × As,req) / (3 × As,prov)`,
    `fs = (2 × 460 × ${asRequired.toFixed(0)}) / (3 × ${asProvided.toFixed(0)})`,
    `fs = ${fs.toFixed(1)} N/mm²`,
    `M/bd² = ${momentNmm.toFixed(0)} / (${section.width} × ${d}²)`,
    `M/bd² = ${mbd2.toFixed(3)} N/mm²`,
    `Tension factor = 0.55 + (477 - ${fs.toFixed(1)}) / (120 × (0.9 + ${mbd2.toFixed(3)}))`,
    `Tension factor = ${tensionFactor.toFixed(2)} (capped between 0.2 and 2.0)`,
  );

  // Step 5 — Compression modification factor
  // BS 8110 Table 3.11
  // 1.0 until compression steel is designed — noted in working
  const compressionFactor = 1.0;

  working.push(
    ``,
    `Compression modification factor (BS 8110 Table 3.11):`,
    `No compression steel designed — factor = ${compressionFactor.toFixed(2)}`,
  );

  // Step 6 — Allowable ratio
  const allowableRatio = getAllowableSpanDepthRatio(
    supportCondition,
    tensionFactor,
    compressionFactor,
  );

  working.push(
    ``,
    `Allowable span/depth ratio:`,
    `Allowable L/d = ${basicRatio} × ${tensionFactor.toFixed(2)} × ${compressionFactor.toFixed(2)}`,
    `Allowable L/d = ${allowableRatio.toFixed(2)}`,
  );

  // Step 7 — Check
  const utilisation = actualRatio / allowableRatio;

  // Allowable deflection in mm for display — span/250
  // BS 8110 Cl. 3.2.1.2
  const allowableDeflectionMm = spanMm / 250;

  let status: "pass" | "warn" | "fail";
  let message: string;

  if (utilisation <= 0.9) {
    // Well within limit
    status = "pass";
    message =
      `L/d = ${actualRatio.toFixed(1)} < allowable ${allowableRatio.toFixed(1)} — ` +
      `PASS (${(utilisation * 100).toFixed(0)}% utilised)`;
  } else if (utilisation <= 1.0) {
    // Within limit but close — warn the engineer
    status = "warn";
    message =
      `L/d = ${actualRatio.toFixed(1)} is close to allowable ` +
      `${allowableRatio.toFixed(1)} — ` +
      `PASS but consider increasing depth ` +
      `(${(utilisation * 100).toFixed(0)}% utilised)`;
  } else {
    // Exceeds limit
    status = "fail";
    message =
      `L/d = ${actualRatio.toFixed(1)} EXCEEDS allowable ` +
      `${allowableRatio.toFixed(1)} — ` +
      `FAIL: increase depth or provide more tension steel`;
  }

  working.push(
    ``,
    `Deflection check:`,
    `Actual L/d = ${actualRatio.toFixed(2)}`,
    `Allowable L/d = ${allowableRatio.toFixed(2)}`,
    `Utilisation = ${actualRatio.toFixed(2)} / ${allowableRatio.toFixed(2)} = ${utilisation.toFixed(3)}`,
    ``,
    `Indicative allowable deflection = span/250 = ${allowableDeflectionMm.toFixed(1)} mm`,
    ``,
    message,
  );

  return {
    span,
    effectiveDepth: d,
    actualSpanDepthRatio: actualRatio,
    basicRatio,
    tensionFactor,
    compressionFactor,
    allowableRatio,
    allowableDeflectionMm,
    status,
    utilisation,
    message,
    clause: "BS 8110-1:1997 Cl. 3.4.6, Table 3.9 and 3.10",
    working,
  };
}
