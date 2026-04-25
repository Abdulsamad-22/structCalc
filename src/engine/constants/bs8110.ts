import type { LoadCase, Load } from "@/src/types/loads";

// Partial safety factors for loads at ULS
// BS 8110-1:1997 Table 2.1
export const ULS_LOAD_FACTORS: Record<LoadCase, number> = {
  dead: 1.4, // γf for dead load (adverse)
  imposed: 1.6, // γf for imposed load
  wind: 1.4, // γf for wind load
  factored: 1.0, // already factored — apply no further factor
};

// SLS load factors — serviceability limit state
// Used for deflection checks
export const SLS_LOAD_FACTORS: Record<LoadCase, number> = {
  dead: 1.0,
  imposed: 1.0,
  wind: 1.0,
  factored: 1.0,
};

// Apply a load factor to a single load magnitude
export function applyLoadFactor(
  magnitude: number,
  loadCase: LoadCase,
  limitState: "ULS" | "SLS" = "ULS",
): number {
  const factors = limitState === "ULS" ? ULS_LOAD_FACTORS : SLS_LOAD_FACTORS;
  return magnitude * factors[loadCase];
}

// Factor all loads in a beam for a given limit state
// Returns a new array of loads with factored magnitudes
export function factorLoads(
  loads: Load[],
  limitState: "ULS" | "SLS" = "ULS",
): Load[] {
  return loads.map((load) => {
    const factor =
      limitState === "ULS"
        ? ULS_LOAD_FACTORS[load.loadCase]
        : SLS_LOAD_FACTORS[load.loadCase];

    switch (load.type) {
      case "point":
        return { ...load, magnitude: load.magnitude * factor };
      case "udl":
        return { ...load, magnitude: load.magnitude * factor };
      case "triangular":
        return {
          ...load,
          startMagnitude: load.startMagnitude * factor,
          endMagnitude: load.endMagnitude * factor,
        };
      case "moment":
        return { ...load, magnitude: load.magnitude * factor };
    }
  });
}

export const LOAD_FACTORS = {
  // Adverse dead load — when dead load increases the effect
  DEAD_ADVERSE: 1.4,

  // Beneficial dead load — when dead load reduces the effect
  // e.g. dead load acting as a stabilising force
  DEAD_BENEFICIAL: 1.0,

  // Imposed load / Live load — always adverse in BS 8110
  IMPOSED_ADVERSE: 1.6,

  // Wind load
  WIND_ADVERSE: 1.4,

  // Combined dead + imposed (used for pattern loading checks)
  // 1.2 × (Gk + Qk + Wk)
  COMBINED: 1.2,
} as const;

// PARTIAL SAFETY FACTORS FOR MATERIALS
export const MATERIAL_FACTORS = {
  // Concrete — ultimate limit state
  CONCRETE_ULS: 1.5,

  // Steel reinforcement — ultimate limit state
  STEEL_ULS: 1.15,

  // Concrete — serviceability limit state
  CONCRETE_SLS: 1.0,

  // Steel — serviceability limit state
  STEEL_SLS: 1.0,
} as const;

// CONCRETE PROPERTIES
export function getConcreteDesignStrength(fcu: number): number {
  return (0.67 * fcu) / MATERIAL_FACTORS.CONCRETE_ULS;
}

// Standard characteristic cube strengths used in practice — N/mm²
// BS 8110-1:1997 Table 5.1
export const STANDARD_FCU_VALUES = [20, 25, 30, 35, 40, 45, 50] as const;
export type StandardFcu = (typeof STANDARD_FCU_VALUES)[number];

// Concrete density — kN/m³
// BS 8110-1:1997 Cl. 2.4.2.4
export const CONCRETE_DENSITY = 24; // kN/m³ for normal weight concrete

// Elastic modulus of concrete — short term — N/mm²
// BS 8110-2:1985 Table 7.2 — approximate values by fcu
export const CONCRETE_ELASTIC_MODULUS: Record<number, number> = {
  20: 24000,
  25: 25000,
  30: 26000,
  35: 27000,
  40: 28000,
  45: 29000,
  50: 30000,
};

// STEEL REINFORCEMENT PROPERTIES
export const STEEL_TYPES = {
  // High yield deformed bars — the standard in practice
  HIGH_YIELD: {
    fy: 460, // N/mm²
    label: "Y", // Y prefix on bar notation e.g. Y20
    Es: 200000, // N/mm² — elastic modulus (Cl. 2.4.2.4)
  },
  // Mild steel — rarely used now but included for completeness
  MILD_STEEL: {
    fy: 250,
    label: "R", // R prefix e.g. R8 for links
    Es: 200000,
  },
} as const;

// Design strength of steel at ULS — N/mm²
// fy / γms
export function getSteelDesignStrength(fy: number): number {
  return fy / MATERIAL_FACTORS.STEEL_ULS;
}

// STANDARD BAR SIZES AND AREAS
export const BAR_AREAS: Record<number, number> = {
  6: 28.3,
  8: 50.3,
  10: 78.5,
  12: 113.1,
  16: 201.1,
  20: 314.2,
  25: 490.9,
  32: 804.2,
  40: 1256.6,
};

// Standard bar diameters available — mm
export const STANDARD_BAR_SIZES = [6, 8, 10, 12, 16, 20, 25, 32, 40] as const;
export type BarSize = (typeof STANDARD_BAR_SIZES)[number];

// Area of n bars of a given diameter — mm²
export function barArea(diameter: BarSize, count: number): number {
  return BAR_AREAS[diameter] * count;
}

// Given a required area, find the most efficient bar combination
export function selectBars(
  asRequired: number,
  fy: 460 | 250 = 460,
): { count: number; diameter: BarSize; label: string; area: number } {
  const prefix = fy === 460 ? "Y" : "R";

  // Try from largest bar downward — engineers prefer fewer larger bars
  // unless spacing rules prevent it (spacing checked separately)
  const sizes = [...STANDARD_BAR_SIZES].reverse() as BarSize[];

  for (const diameter of sizes) {
    const areaPerBar = BAR_AREAS[diameter];
    const count = Math.ceil(asRequired / areaPerBar);

    // Practical limit — no more than 6 bars in a layer for typical widths
    if (count <= 6) {
      return {
        count,
        diameter,
        label: `${count}${prefix}${diameter}`,
        area: areaPerBar * count,
      };
    }
  }

  // Fallback — should never reach here for sensible inputs
  // but TypeScript requires a return
  const diameter: BarSize = 40;
  const count = Math.ceil(asRequired / BAR_AREAS[diameter]);
  return {
    count,
    diameter,
    label: `${count}${prefix}${diameter}`,
    area: BAR_AREAS[diameter] * count,
  };
}

// LEVER ARM AND NEUTRAL AXIS
export function calculateK(
  moment: number, // N·mm
  fcu: number, // N/mm²
  width: number, // mm
  effectiveDepth: number, // mm
): number {
  return moment / (fcu * width * effectiveDepth ** 2);
}

// K' — maximum K for singly reinforced section
// BS 8110-1:1997 Cl. 3.4.4.4
// Redistribution ≤ 10% (which is typical for first design)
// K' = 0.156 limits x/d ≤ 0.5 — ensures ductile failure
export const K_PRIME = 0.156;

// Lever arm z from K value
// z = d × [0.5 + √(0.25 - K/0.9)]
// BS 8110-1:1997 Cl. 3.4.4.4
// z is capped at 0.95d — the code upper limit
export function calculateLeverArm(K: number, effectiveDepth: number): number {
  const z = effectiveDepth * (0.5 + Math.sqrt(0.25 - K / 0.9));
  return Math.min(z, 0.95 * effectiveDepth); // BS 8110 Cl. 3.4.4.4 cap
}

// Neutral axis depth x
// x = (d - z) / 0.45
// BS 8110-1:1997 Cl. 3.4.4.4
export function calculateNeutralAxis(
  effectiveDepth: number,
  leverArm: number,
): number {
  return (effectiveDepth - leverArm) / 0.45;
}

// MINIMUM AND MAXIMUM REINFORCEMENT

// Minimum tension reinforcement for rectangular beams
// As,min = 0.13% × bh for fy = 460
// As,min = 0.24% × bh for fy = 250
export function getMinReinforcement(
  width: number, // b — mm
  depth: number, // h — overall depth — mm
  fy: number,
): number {
  const percentage = fy === 460 ? 0.0013 : 0.0024;
  return percentage * width * depth;
}

// Maximum reinforcement — both tension and compression
// As,max = 4% of gross cross-section area
export function getMaxReinforcement(width: number, depth: number): number {
  return 0.04 * width * depth;
}

// SHEAR

// Design shear stress
// v = V / (bv × d)
// BS 8110-1:1997 Cl. 3.4.5.2
export function calculateShearStress(
  shearForce: number, // N
  width: number, // bv — mm
  effectiveDepth: number, // d — mm
): number {
  return shearForce / (width * effectiveDepth);
}

// Maximum allowable shear stress — N/mm²
// BS 8110-1:1997 Cl. 3.4.5.2
// v must not exceed 0.8√fcu or 5 N/mm²
export function getMaxShearStress(fcu: number): number {
  return Math.min(0.8 * Math.sqrt(fcu), 5.0);
}

// Concrete shear capacity vc — N/mm²
// BS 8110-1:1997 Table 3.8
// This is the empirical formula — depends on steel percentage,
// effective depth, and concrete strength
export function getConcreteShearCapacity(
  as: number, // area of tension steel — mm²
  width: number, // mm
  effectiveDepth: number, // mm
  fcu: number,
): number {
  // Steel ratio — Table 3.8 note: 100As/bvd ≤ 3 for this formula
  const steelRatio = Math.min((100 * as) / (width * effectiveDepth), 3.0);

  // Depth factor — Table 3.8: (400/d)^0.25 ≥ 1.0
  const depthFactor = Math.max((400 / effectiveDepth) ** 0.25, 1.0);

  // Concrete strength factor — (fcu/25)^(1/3) — fcu ≤ 40 for this formula
  const fcuCapped = Math.min(fcu, 40);
  const fcuFactor = (fcuCapped / 25) ** (1 / 3);

  // vc formula — BS 8110-1:1997 Table 3.8
  const vc =
    (0.79 * steelRatio ** (1 / 3) * depthFactor * fcuFactor) /
    MATERIAL_FACTORS.STEEL_ULS;

  return vc;
}

// Required shear link area — mm²/mm (per unit length)
// Asv/sv = (v - vc) × bv / fyv
// BS 8110-1:1997 Cl. 3.4.5.3 Table 3.7
export function getShearLinkRequirement(
  v: number, // design shear stress — N/mm²
  vc: number, // concrete shear capacity — N/mm²
  width: number, // bv — mm
  fyv: number = 460, // link steel yield strength
): number {
  const fyvDesign = fyv / MATERIAL_FACTORS.STEEL_ULS;

  if (v <= vc + 0.4) {
    // Minimum links required — BS 8110 Table 3.7 row 1
    // Asv/sv = 0.4 × bv / (0.87 × fyv)
    return (0.4 * width) / (0.87 * fyv);
  }

  // Full link design
  // Asv/sv = (v - vc) × bv / (0.87 × fyv)
  return ((v - vc) * width) / (0.87 * fyv);
}

// DEFLECTION
// BS 8110-1:1997 Cl. 3.4.6 — Span/effective depth method

// Basic span/effective depth ratios
// BS 8110-1:1997 Table 3.9
export const BASIC_SPAN_DEPTH_RATIOS = {
  CANTILEVER: 7,
  SIMPLY_SUPPORTED: 20,
  CONTINUOUS: 26,
} as const;

// Modification factor for tension reinforcement
// BS 8110-1:1997 Table 3.10
// Accounts for the effect of steel stress on deflection
export function getTensionModificationFactor(
  moment: number, // N·mm — design moment at midspan
  as_required: number, // mm² — steel area required
  as_provided: number, // mm² — steel area actually provided
  effectiveDepth: number,
  width: number,
): number {
  // Service stress in steel fs — BS 8110 Table 3.10
  // fs = (2 × fy × As,req) / (3 × As,prov)
  const fs = (2 * 460 * as_required) / (3 * as_provided);

  // M/bd² — the stress parameter
  const mbd2 = moment / (width * effectiveDepth ** 2);

  // Modification factor formula — BS 8110-1:1997 Table 3.10
  const factor = 0.55 + (477 - fs) / (120 * (0.9 + mbd2));

  // Cap between 0.2 and 2.0 per BS 8110 Table 3.10 notes
  return Math.min(Math.max(factor, 0.2), 2.0);
}

// Allowable span/depth ratio after modifications
export function getAllowableSpanDepthRatio(
  supportCondition: "cantilever" | "simply_supported" | "continuous",
  tensionFactor: number,
  compressionFactor: number = 1.0, // for now — add compression factor later
): number {
  const basicRatio =
    supportCondition === "cantilever"
      ? BASIC_SPAN_DEPTH_RATIOS.CANTILEVER
      : supportCondition === "continuous"
        ? BASIC_SPAN_DEPTH_RATIOS.CONTINUOUS
        : BASIC_SPAN_DEPTH_RATIOS.SIMPLY_SUPPORTED;

  return basicRatio * tensionFactor * compressionFactor;
}

// NOMINAL COVER
// BS 8110-1:1997 Table 3.4 — exposure conditions

export type ExposureCondition =
  | "mild"
  | "moderate"
  | "severe"
  | "very_severe"
  | "most_severe";

// Minimum nominal cover in mm by exposure condition and fcu
// BS 8110-1:1997 Table 3.4
// [exposure]: { minFcu, cover }
export const NOMINAL_COVER: Record<
  ExposureCondition,
  { minFcu: number; cover: number }
> = {
  mild: { minFcu: 20, cover: 20 },
  moderate: { minFcu: 35, cover: 35 },
  severe: { minFcu: 40, cover: 40 },
  very_severe: { minFcu: 50, cover: 50 },
  most_severe: { minFcu: 50, cover: 60 },
};

// Validate that the cover and fcu combination meets exposure requirements
export function validateCover(
  cover: number,
  fcu: number,
  exposure: ExposureCondition,
): { valid: boolean; message: string } {
  const requirement = NOMINAL_COVER[exposure];

  if (fcu < requirement.minFcu) {
    return {
      valid: false,
      message: `fcu = ${fcu} N/mm² is below minimum ${requirement.minFcu} N/mm² for ${exposure} exposure (BS 8110 Table 3.4)`,
    };
  }

  if (cover < requirement.cover) {
    return {
      valid: false,
      message: `Cover = ${cover}mm is below minimum ${requirement.cover}mm for ${exposure} exposure (BS 8110 Table 3.4)`,
    };
  }

  return { valid: true, message: "Cover requirements satisfied" };
}

// EFFECTIVE SPAN
// Effective span for simply supported and continuous beams
// Lesser of: centre-to-centre of supports, or clear span + effective depth
export function getEffectiveSpan(
  clearSpan: number, // mm — clear distance between faces of supports
  effectiveDepth: number, // mm
  supportWidthA: number, // mm — width of support at left end
  supportWidthB: number, // mm — width of support at right end
): number {
  const centreTocentre = clearSpan + supportWidthA / 2 + supportWidthB / 2;
  const clearPlusDepth = clearSpan + effectiveDepth;
  return Math.min(centreTocentre, clearPlusDepth);
}
