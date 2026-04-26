// src/engine/beam/design.ts
//
// BS 8110-1:1997 Beam Design
//
// Performs the complete ultimate limit state (ULS) design
// of a singly or doubly reinforced rectangular beam section.
//
// Design sequence:
//   1. Effective depth
//   2. K = M / (fcu × b × d²)
//   3. Lever arm z
//   4. Tension steel As
//   5. Minimum and maximum steel checks
//   6. Bar selection
//   7. Shear design
//   8. Deflection check
//   9. Cracking check
//
// Units:
//   Forces:   kN
//   Moments:  kN·m
//   Lengths:  mm for section, metres for span
//   Stress:   N/mm²
//   Areas:    mm²

import {
  BeamInput,
  BeamDesignResult,
  ReactionResult,
  CodeCheck,
} from "@/src/types";
import { calculateReactions } from "./reactions";
import { buildSFD } from "./shear";
import { buildBMD } from "./moment";
import { factorLoads } from "../constants/bs8110";
import {
  K_PRIME,
  calculateK,
  calculateLeverArm,
  calculateNeutralAxis,
  getConcreteDesignStrength,
  getSteelDesignStrength,
  getMinReinforcement,
  getMaxReinforcement,
  getConcreteShearCapacity,
  calculateShearStress,
  getMaxShearStress,
  getShearLinkRequirement,
  BAR_AREAS,
  STANDARD_BAR_SIZES,
  selectBars,
  type BarSize,
} from "../constants/bs8110";
import { checkDeflection, calculateEffectiveDepth } from "./deflection";
import type { BMDResult } from "./moment";
import type { SFDResult } from "./shear";

// SECTION 1 — LINK SELECTION
// Select shear links given required Asv/sv ratio
// Returns spacing and bar size as a formatted string
// e.g. "Y8@175"

interface LinkResult {
  barSize: BarSize;
  spacing: number; // mm centre to centre
  asvProvided: number; // mm²/mm — area per unit length provided
  label: string; // e.g. "Y8@175"
}

function selectLinks(
  asvRequired: number, // mm²/mm — required area per unit length
  beamWidth: number, // mm — to check max spacing
): LinkResult {
  // Links are always two-legged for rectangular beams
  // Area of two legs = 2 × area of one bar
  const legs = 2;

  // Try link sizes from smallest to largest
  // Engineers prefer smaller links at closer spacing for practical fixing
  const linkSizes: BarSize[] = [8, 10, 12];

  for (const barSize of linkSizes) {
    const areaPerBar = BAR_AREAS[barSize];
    const areaPerPair = legs * areaPerBar; // mm²

    // Required spacing: sv = Asv / (Asv/sv required)
    // Asv = area of two legs = areaPerPair mm²
    const spacingRequired = areaPerPair / asvRequired; // mm

    // Round down to nearest 25mm for practical spacing
    const spacing = Math.floor(spacingRequired / 25) * 25;

    // BS 8110 maximum link spacing = 0.75d
    // We use beamWidth as a proxy here — refined in design function
    // Minimum practical spacing = 75mm
    if (spacing >= 75) {
      const asvProvided = areaPerPair / spacing;
      return {
        barSize,
        spacing,
        asvProvided,
        label: `Y${barSize}@${spacing}`,
      };
    }
  }

  // Fallback — Y12 at minimum spacing
  const barSize: BarSize = 12;
  const areaPerPair = legs * BAR_AREAS[barSize];
  const spacing = 75;
  return {
    barSize,
    spacing,
    asvProvided: areaPerPair / spacing,
    label: `Y${barSize}@${spacing}`,
  };
}

// SECTION 2 — CODE CHECK BUILDER
// Creates a CodeCheck object with all fields populated

function makeCheck(
  status: "pass" | "warn" | "fail",
  computed: number,
  limit: number,
  unit: string,
  message: string,
  clause: string,
): CodeCheck {
  return {
    status,
    utilisation: limit > 0 ? computed / limit : 0,
    computed,
    limit,
    unit,
    message,
    clause,
  };
}

// SECTION 3 — BENDING DESIGN
// BS 8110-1:1997 Cl. 3.4.4

interface BendingDesignResult {
  // Section properties
  effectiveDepth: number; // d — mm
  K: number; // M / (fcu × b × d²)
  KPrime: number; // 0.156 — limit for singly reinforced
  isDoublyReinforced: boolean; // K > K' requires compression steel

  // Lever arm
  z: number; // mm
  zOverD: number; // z/d ratio

  // Neutral axis
  x: number; // mm
  xOverD: number; // x/d — must be ≤ 0.5

  // Steel
  asRequired: number; // mm²
  asMin: number; // mm²
  asMax: number; // mm²
  barsBottom: ReturnType<typeof selectBars>;

  // Compression steel (doubly reinforced only)
  asCompressionRequired: number; // mm²
  barsTop: ReturnType<typeof selectBars> | null;

  // Checks
  kCheck: CodeCheck;
  neutralAxisCheck: CodeCheck;
  minSteelCheck: CodeCheck;
  maxSteelCheck: CodeCheck;

  // Working lines
  working: string[];
}

function designBending(
  beamInput: BeamInput,
  designMoment: number, // kN·m — factored design moment
  linkDiameter: number = 8,
  mainBarDiameter: number = 20,
): BendingDesignResult {
  const { section, materials } = beamInput;
  const { width, depth, cover } = section;
  const { fcu, fy } = materials;
  const working: string[] = [];

  // Effective depth
  const d = calculateEffectiveDepth(
    depth,
    cover,
    linkDiameter,
    mainBarDiameter,
  );

  working.push(
    `Bending design to BS 8110-1:1997 Cl. 3.4.4`,
    ``,
    `Section: ${width} × ${depth}mm, cover = ${cover}mm`,
    `fcu = ${fcu} N/mm², fy = ${fy} N/mm²`,
    `Design moment M = ${designMoment.toFixed(2)} kN·m`,
    ``,
    `Effective depth:`,
    `d = h - c - φ_link - φ_bar/2`,
    `d = ${depth} - ${cover} - ${linkDiameter} - ${mainBarDiameter / 2}`,
    `d = ${d} mm`,
  );

  // K value
  // Convert moment to N·mm for K formula
  const momentNmm = designMoment * 1e6;
  const K = calculateK(momentNmm, fcu, width, d);

  working.push(
    ``,
    `K = M / (fcu × b × d²)`,
    `K = ${momentNmm.toFixed(0)} / (${fcu} × ${width} × ${d}²)`,
    `K = ${momentNmm.toFixed(0)} / ${(fcu * width * d ** 2).toFixed(0)}`,
    `K = ${K.toFixed(4)}`,
  );

  const isDoublyReinforced = K > K_PRIME;

  // K check
  const kCheck = makeCheck(
    isDoublyReinforced ? "fail" : "pass",
    K,
    K_PRIME,
    "",
    isDoublyReinforced
      ? `K = ${K.toFixed(4)} > K' = ${K_PRIME} — doubly reinforced section required`
      : `K = ${K.toFixed(4)} ≤ K' = ${K_PRIME} — singly reinforced section OK`,
    "BS 8110-1:1997 Cl. 3.4.4.4",
  );

  working.push(``, `K' = ${K_PRIME} (redistribution ≤ 10%)`, kCheck.message);

  // Lever arm
  // Use K' if doubly reinforced to get lever arm for compression zone
  const KForZ = isDoublyReinforced ? K_PRIME : K;
  const z = calculateLeverArm(KForZ, d);
  const zOverD = z / d;

  working.push(
    ``,
    `Lever arm:`,
    `z = d × [0.5 + √(0.25 - K/0.9)]`,
    `z = ${d} × [0.5 + √(0.25 - ${KForZ.toFixed(4)}/0.9)]`,
    `z = ${z.toFixed(1)} mm`,
    `z/d = ${zOverD.toFixed(3)} ${zOverD >= 0.95 ? "(capped at 0.95d)" : ""}`,
  );

  // Neutral axis
  const x = calculateNeutralAxis(d, z);
  const xOverD = x / d;

  working.push(
    ``,
    `Neutral axis depth:`,
    `x = (d - z) / 0.45`,
    `x = (${d} - ${z.toFixed(1)}) / 0.45`,
    `x = ${x.toFixed(1)} mm`,
    `x/d = ${xOverD.toFixed(3)} ${xOverD <= 0.5 ? "≤ 0.5 ✓" : "> 0.5 — ductility concern"}`,
  );

  const neutralAxisCheck = makeCheck(
    xOverD <= 0.5 ? "pass" : "fail",
    xOverD,
    0.5,
    "",
    xOverD <= 0.5
      ? `x/d = ${xOverD.toFixed(3)} ≤ 0.5 — ductile failure mode assured`
      : `x/d = ${xOverD.toFixed(3)} > 0.5 — section will fail in brittle manner`,
    "BS 8110-1:1997 Cl. 3.4.4.4",
  );

  // Tension steel
  const fyd = getSteelDesignStrength(fy);

  // As = M / (0.87 × fy × z)
  // M in N·mm, z in mm → As in mm²
  const asRequired = momentNmm / (fyd * z);

  working.push(
    ``,
    `Tension steel required:`,
    `As = M / (0.87 × fy × z)`,
    `As = ${momentNmm.toFixed(0)} / (${fyd.toFixed(1)} × ${z.toFixed(1)})`,
    `As = ${asRequired.toFixed(1)} mm²`,
  );

  // Compression steel (if doubly reinforced)
  let asCompressionRequired = 0;
  let barsTop: ReturnType<typeof selectBars> | null = null;

  if (isDoublyReinforced) {
    // Additional moment beyond K'fcu bd²
    const momentExcess = momentNmm - K_PRIME * fcu * width * d ** 2;

    // Compression steel depth d' = cover + link + half bar
    const dPrime = cover + linkDiameter + mainBarDiameter / 2;

    // Compression steel stress — assume yielding if d'/d ≤ 0.2
    const dPrimeOverD = dPrime / d;
    const fsc = dPrimeOverD <= 0.2 ? fyd : fyd * (1 - dPrimeOverD / 0.45);

    asCompressionRequired = momentExcess / (fsc * (d - dPrime));

    barsTop = selectBars(asCompressionRequired, fy === 460 ? 460 : 250);

    working.push(
      ``,
      `Doubly reinforced section required (K > K'):`,
      `d' = ${dPrime.toFixed(1)} mm`,
      `d'/d = ${dPrimeOverD.toFixed(3)}`,
      `Compression steel As' = ${asCompressionRequired.toFixed(1)} mm²`,
      `Provided: ${barsTop.label} (${barsTop.area.toFixed(0)} mm²)`,
    );
  }

  // Bar selection
  const barsBottom = selectBars(asRequired, fy === 460 ? 460 : 250);

  working.push(
    ``,
    `Tension steel provided:`,
    `As,req = ${asRequired.toFixed(1)} mm²`,
    `Provided: ${barsBottom.label} (${barsBottom.area.toFixed(0)} mm²)`,
  );

  // Minimum steel
  // BS 8110 Table 3.25
  const asMin = getMinReinforcement(width, depth, fy);
  const minSteelCheck = makeCheck(
    barsBottom.area >= asMin ? "pass" : "fail",
    barsBottom.area,
    asMin,
    "mm²",
    barsBottom.area >= asMin
      ? `As,prov = ${barsBottom.area.toFixed(0)} mm² ≥ As,min = ${asMin.toFixed(0)} mm² ✓`
      : `As,prov = ${barsBottom.area.toFixed(0)} mm² < As,min = ${asMin.toFixed(0)} mm² — increase steel`,
    "BS 8110-1:1997 Table 3.25",
  );

  working.push(
    ``,
    `Minimum steel check (BS 8110 Table 3.25):`,
    `As,min = 0.13% × b × h = 0.0013 × ${width} × ${depth} = ${asMin.toFixed(0)} mm²`,
    minSteelCheck.message,
  );

  // Maximum steel
  // BS 8110 Cl. 3.12.6.1
  const asMax = getMaxReinforcement(width, depth);
  const maxSteelCheck = makeCheck(
    barsBottom.area <= asMax ? "pass" : "fail",
    barsBottom.area,
    asMax,
    "mm²",
    barsBottom.area <= asMax
      ? `As,prov = ${barsBottom.area.toFixed(0)} mm² ≤ As,max = ${asMax.toFixed(0)} mm² ✓`
      : `As,prov = ${barsBottom.area.toFixed(0)} mm² > As,max = ${asMax.toFixed(0)} mm² — reduce steel`,
    "BS 8110-1:1997 Cl. 3.12.6.1",
  );

  working.push(
    ``,
    `Maximum steel check (BS 8110 Cl. 3.12.6.1):`,
    `As,max = 4% × b × h = 0.04 × ${width} × ${depth} = ${asMax.toFixed(0)} mm²`,
    maxSteelCheck.message,
  );

  return {
    effectiveDepth: d,
    K,
    KPrime: K_PRIME,
    isDoublyReinforced,
    z,
    zOverD,
    x,
    xOverD,
    asRequired,
    asMin,
    asMax,
    barsBottom,
    asCompressionRequired,
    barsTop,
    kCheck,
    neutralAxisCheck,
    minSteelCheck,
    maxSteelCheck,
    working,
  };
}

// SECTION 4 — SHEAR DESIGN
// BS 8110-1:1997 Cl. 3.4.5

interface ShearDesignResult {
  // Shear stress
  v: number; // N/mm² — design shear stress
  vMax: number; // N/mm² — maximum allowable
  vc: number; // N/mm² — concrete shear capacity

  // Links
  asvRequired: number; // mm²/mm
  links: LinkResult;

  // Checks
  maxShearCheck: CodeCheck;
  shearCheck: CodeCheck;

  // Working
  working: string[];
}

function designShear(
  beamInput: BeamInput,
  maxShear: number, // kN — maximum design shear force
  effectiveDepth: number, // mm — from bending design
  asProvided: number, // mm² — tension steel provided
): ShearDesignResult {
  const { section, materials } = beamInput;
  const { width } = section;
  const { fcu, fy } = materials;
  const working: string[] = [];

  working.push(
    `Shear design to BS 8110-1:1997 Cl. 3.4.5`,
    ``,
    `Maximum shear force V = ${maxShear.toFixed(2)} kN`,
  );

  // Design shear stress
  // V in N (convert from kN), b and d in mm
  const VN = maxShear * 1000;
  const v = calculateShearStress(VN, width, effectiveDepth);

  working.push(
    ``,
    `Design shear stress:`,
    `v = V / (bv × d)`,
    `v = ${VN.toFixed(0)} / (${width} × ${effectiveDepth})`,
    `v = ${v.toFixed(3)} N/mm²`,
  );

  // Maximum shear stress check
  // BS 8110 Cl. 3.4.5.2 — v ≤ 0.8√fcu and ≤ 5 N/mm²
  const vMax = getMaxShearStress(fcu);
  const maxShearCheck = makeCheck(
    v <= vMax ? "pass" : "fail",
    v,
    vMax,
    "N/mm²",
    v <= vMax
      ? `v = ${v.toFixed(3)} N/mm² ≤ 0.8√fcu = ${vMax.toFixed(3)} N/mm² ✓`
      : `v = ${v.toFixed(3)} N/mm² EXCEEDS 0.8√fcu = ${vMax.toFixed(3)} N/mm² — increase section`,
    "BS 8110-1:1997 Cl. 3.4.5.2",
  );

  working.push(
    ``,
    `Maximum shear stress check:`,
    `0.8√fcu = 0.8 × √${fcu} = ${vMax.toFixed(3)} N/mm²`,
    maxShearCheck.message,
  );

  // Concrete shear capacity vc
  // BS 8110 Table 3.8
  const vc = getConcreteShearCapacity(asProvided, width, effectiveDepth, fcu);

  const steelRatio = Math.min(
    (100 * asProvided) / (width * effectiveDepth),
    3.0,
  );
  const depthFactor = Math.max((400 / effectiveDepth) ** 0.25, 1.0);
  const fcuFactor = (Math.min(fcu, 40) / 25) ** (1 / 3);

  working.push(
    ``,
    `Concrete shear capacity vc (BS 8110 Table 3.8):`,
    `100As/bvd = 100 × ${asProvided.toFixed(0)} / (${width} × ${effectiveDepth}) = ${steelRatio.toFixed(3)} (≤ 3.0)`,
    `(400/d)^0.25 = (400/${effectiveDepth})^0.25 = ${depthFactor.toFixed(3)} (≥ 1.0)`,
    `(fcu/25)^(1/3) = (${fcu}/25)^(1/3) = ${fcuFactor.toFixed(3)}`,
    `vc = 0.79 × ${steelRatio.toFixed(3)}^(1/3) × ${depthFactor.toFixed(3)} × ${fcuFactor.toFixed(3)} / 1.25`,
    `vc = ${vc.toFixed(3)} N/mm²`,
  );

  // Link requirement
  // BS 8110 Table 3.7
  const asvRequired = getShearLinkRequirement(v, vc, width, fy);
  const links = selectLinks(asvRequired, width);

  let shearRegion: string;
  if (v <= vc) {
    shearRegion = "v ≤ vc — minimum links required";
  } else if (v <= vc + 0.4) {
    shearRegion = "vc < v ≤ vc + 0.4 — minimum links";
  } else {
    shearRegion = "v > vc + 0.4 — designed links required";
  }

  working.push(
    ``,
    `Shear link requirement (BS 8110 Table 3.7):`,
    `vc = ${vc.toFixed(3)} N/mm²`,
    `v = ${v.toFixed(3)} N/mm²`,
    shearRegion,
    `Asv/sv required = ${asvRequired.toFixed(4)} mm²/mm`,
    ``,
    `Links provided: ${links.label}`,
    `Asv/sv provided = ${links.asvProvided.toFixed(4)} mm²/mm`,
  );

  // Maximum link spacing check — 0.75d
  const maxSpacing = 0.75 * effectiveDepth;
  const spacingOk = links.spacing <= maxSpacing;

  working.push(
    `Maximum link spacing = 0.75d = 0.75 × ${effectiveDepth} = ${maxSpacing.toFixed(0)} mm`,
    spacingOk
      ? `Link spacing ${links.spacing}mm ≤ ${maxSpacing.toFixed(0)}mm ✓`
      : `Link spacing ${links.spacing}mm > ${maxSpacing.toFixed(0)}mm — reduce spacing`,
  );

  const shearCheck = makeCheck(
    v <= vMax && links.asvProvided >= asvRequired ? "pass" : "fail",
    v,
    vMax,
    "N/mm²",
    v <= vMax
      ? `Shear design OK — ${links.label} links provided`
      : `Shear FAILS — section too small`,
    "BS 8110-1:1997 Cl. 3.4.5",
  );

  return {
    v,
    vMax,
    vc,
    asvRequired,
    links,
    maxShearCheck,
    shearCheck,
    working,
  };
}

// SECTION 5 — CRACKING CHECK
// BS 8110-1:1997 Cl. 3.12.11
// Clear spacing between bars ≤ 160mm for fy = 460

interface CrackingCheck {
  clearSpacing: number; // mm — actual clear spacing between bars
  maxSpacing: number; // mm — BS 8110 limit
  check: CodeCheck;
  working: string[];
}

function checkCracking(
  beamWidth: number, // mm
  cover: number, // mm
  linkDiameter: number, // mm
  barCount: number, // number of tension bars
  barDiameter: number, // mm
  fy: number,
): CrackingCheck {
  const working: string[] = [];

  // Available width for bars
  // = total width - 2×cover - 2×link diameter - (n bars × bar diameter)
  const availableWidth =
    beamWidth - 2 * cover - 2 * linkDiameter - barCount * barDiameter;

  // BS 8110 Cl. 3.12.11.2 — maximum clear spacing
  // 160mm for fy = 460 N/mm²
  // 210mm for fy = 250 N/mm²
  const maxSpacing = fy === 460 ? 160 : 210;

  // Clear spacing = available width / (number of gaps between bars)
  // Number of gaps = barCount - 1
  const gaps = barCount - 1;
  const clearSpacing = gaps > 0 ? availableWidth / gaps : maxSpacing;

  working.push(
    `Cracking check (BS 8110 Cl. 3.12.11.2):`,
    `Available width = b - 2c - 2φ_link - n×φ_bar`,
    `= ${beamWidth} - ${2 * cover} - ${2 * linkDiameter} - ${barCount * barDiameter}`,
    `= ${availableWidth.toFixed(1)} mm`,
    `Clear spacing = ${availableWidth.toFixed(1)} / ${gaps} = ${clearSpacing.toFixed(1)} mm`,
    `Maximum spacing for fy = ${fy} N/mm² = ${maxSpacing} mm`,
    clearSpacing <= maxSpacing
      ? `Clear spacing ${clearSpacing.toFixed(1)}mm ≤ ${maxSpacing}mm ✓`
      : `Clear spacing ${clearSpacing.toFixed(1)}mm > ${maxSpacing}mm — reduce bar size or split into two layers`,
  );

  const check = makeCheck(
    clearSpacing <= maxSpacing ? "pass" : "fail",
    clearSpacing,
    maxSpacing,
    "mm",
    clearSpacing <= maxSpacing
      ? `Bar spacing OK — ${clearSpacing.toFixed(1)}mm ≤ ${maxSpacing}mm`
      : `Bar spacing FAILS — ${clearSpacing.toFixed(1)}mm > ${maxSpacing}mm`,
    "BS 8110-1:1997 Cl. 3.12.11.2",
  );

  return { clearSpacing, maxSpacing, check, working };
}

// SECTION 6 — MAIN DESIGN FUNCTION

export function designBeam(
  beamInput: BeamInput,
  reactions: ReactionResult[],
  sfdResult: SFDResult,
  bmdResult: BMDResult,
): BeamDesignResult {
  const { materials, section } = beamInput;

  // ── Design values ─────────────────────────────────────────
  // Use maximum sagging moment for bending design
  // Use maximum absolute shear for shear design
  const designMoment = bmdResult.maxSaggingMoment;
  const designShearForce = sfdResult.maxAbsoluteShear;

  // Assume simply supported for deflection
  // Extended to continuous when we build that module
  const supportCondition = "simply_supported";

  // ── Step 1 — Bending design ──────────────────────────────
  const bending = designBending(beamInput, designMoment);

  // ── Step 2 — Shear design ────────────────────────────────
  const shear = designShear(
    beamInput,
    designShearForce,
    bending.effectiveDepth,
    bending.barsBottom.area,
  );

  // ── Step 3 — Deflection check ────────────────────────────
  const deflection = checkDeflection(
    beamInput,
    designMoment,
    bending.asRequired,
    bending.barsBottom.area,
    8,
    bending.barsBottom.diameter,
    supportCondition,
  );

  // ── Step 4 — Cracking check ──────────────────────────────
  const cracking = checkCracking(
    section.width,
    section.cover,
    8,
    bending.barsBottom.count,
    bending.barsBottom.diameter,
    materials.fy,
  );

  // ── Overall status ────────────────────────────────────────
  // Worst of all checks
  const allStatuses = [
    bending.kCheck.status,
    bending.neutralAxisCheck.status,
    bending.minSteelCheck.status,
    bending.maxSteelCheck.status,
    shear.maxShearCheck.status,
    shear.shearCheck.status,
    deflection.status,
    cracking.check.status,
  ];

  const overallStatus = allStatuses.includes("fail")
    ? "fail"
    : allStatuses.includes("warn")
      ? "warn"
      : "pass";

  // ── Assemble result ───────────────────────────────────────
  return {
    beamId: beamInput.id,
    timestamp: Date.now(),
    status: overallStatus,

    reactions,

    // Diagram data passed through from analysis
    diagram: bmdResult.points.map((p) => ({
      x: p.x,
      shear:
        sfdResult.points.find((s) => Math.abs(s.x - p.x) < 0.001)?.shear ?? 0,
      moment: p.moment,
      deflection: 0, // populated by actual deflection calc if needed
    })),

    maxSaggingMoment: bmdResult.maxSaggingMoment,
    maxHoggingMoment: bmdResult.maxHoggingMoment,
    maxShear: sfdResult.maxAbsoluteShear,
    maxDeflection: 0,

    reinforcement: {
      asRequired: bending.asRequired,
      asProvided: bending.barsBottom.area,
      barsBottom: bending.barsBottom.label,
      barsTop: bending.barsTop?.label ?? `2T${bending.barsBottom.diameter}`,
      asTopRequired: bending.asCompressionRequired,
      asTopProvided: bending.barsTop?.area ?? 0,
      linksRequired: shear.asvRequired,
      linksProvided: shear.links.label,
      minSteel: bending.minSteelCheck.status === "pass",
      maxSteel: bending.maxSteelCheck.status === "pass",
    },

    checks: {
      bendingCapacity: bending.kCheck,
      shearCapacity: shear.shearCheck,
      deflection: makeCheck(
        deflection.status,
        deflection.actualSpanDepthRatio,
        deflection.allowableRatio,
        "",
        deflection.message,
        deflection.clause,
      ),
      cracking: cracking.check,
      minReinforcement: bending.minSteelCheck,
      maxReinforcement: bending.maxSteelCheck,
      neutralAxis: bending.neutralAxisCheck,
    },
  };
}
