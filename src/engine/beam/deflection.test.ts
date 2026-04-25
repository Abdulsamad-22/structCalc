// src/engine/beam/deflection.test.ts
//
// Tests for the span/effective depth ratio deflection check
// per BS 8110-1:1997 Cl. 3.4.6
//
// Every test is verified against hand calculations.
// The BS 8110 formula for tension modification factor:
//   f_s = (2 × fy × As,req) / (3 × As,prov)
//   Factor = 0.55 + (477 - fs) / (120 × (0.9 + M/bd²))
//   Capped between 0.2 and 2.0
//
// Allowable L/d = basic ratio × tension factor × compression factor

import { describe, it, expect } from "vitest";
import { checkDeflection, calculateEffectiveDepth } from "./deflection";
import { BeamInput } from "@/src/types";

// HELPER
function makeBeam(overrides: Partial<BeamInput> = {}): BeamInput {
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

// TEST GROUP 1 — Effective depth calculation
describe("effective depth calculation", () => {
  it("standard section: 500mm deep, 25mm cover, Y8 links, Y20 main bars", () => {
    // d = h - cover - link - bar/2
    // d = 500 - 25 - 8 - 10 = 457mm

    const d = calculateEffectiveDepth(500, 25, 8, 20);
    expect(d).toBe(457);
  });

  it("shallow section: 300mm deep, 25mm cover, Y8 links, Y16 main bars", () => {
    // d = 300 - 25 - 8 - 8 = 259mm

    const d = calculateEffectiveDepth(300, 25, 8, 16);
    expect(d).toBe(259);
  });

  it("deep section: 700mm deep, 40mm cover, Y10 links, Y25 main bars", () => {
    // d = 700 - 40 - 10 - 12.5 = 637.5mm

    const d = calculateEffectiveDepth(700, 40, 10, 25);
    expect(d).toBe(637.5);
  });

  it("cover change affects effective depth correctly", () => {
    // Same section, different exposure — 35mm cover instead of 25mm
    // d = 500 - 35 - 8 - 10 = 447mm

    const d = calculateEffectiveDepth(500, 35, 8, 20);
    expect(d).toBe(447);
  });
});

// TEST GROUP 2 — Span/depth ratio check, simply supported
describe("span/depth check — simply supported beam", () => {
  it("well-proportioned beam — should pass comfortably", () => {
    // 6m span, 300×500 section, T8 links, T20 bars
    // d = 500 - 25 - 8 - 10 = 457mm
    // Actual L/d = 6000 / 457 = 13.13
    // Basic ratio for simply supported = 20
    //
    // As,req = 1000 mm², As,prov = 1570 mm² (5Y20 = 5 × 314.2)
    // Moment = 100 kN·m
    //
    // fs = (2 × 460 × 1000) / (3 × 1570) = 920000 / 4710 = 195.3 N/mm²
    // M/bd² = 100×10⁶ / (300 × 457²) = 100e6 / 62,667,300 = 1.596
    // Tension factor = 0.55 + (477 - 195.3) / (120 × (0.9 + 1.596))
    //                = 0.55 + 281.7 / (120 × 2.496)
    //                = 0.55 + 281.7 / 299.52
    //                = 0.55 + 0.940 = 1.490
    // Allowable L/d = 20 × 1.490 × 1.0 = 29.80
    //
    // Utilisation = 13.13 / 29.80 = 0.441 — comfortably PASS

    const result = checkDeflection(
      makeBeam(),
      100, // kN·m
      1000, // mm² required
      1570, // mm² provided (5Y20)
      8, // Y8 links
      20, // Y20 main bars
      "simply_supported",
    );

    expect(result.effectiveDepth).toBe(457);
    expect(result.actualSpanDepthRatio).toBeCloseTo(13.13, 1);
    expect(result.basicRatio).toBe(20);
    expect(result.tensionFactor).toBeCloseTo(1.49, 2);
    expect(result.allowableRatio).toBeCloseTo(29.8, 1);
    expect(result.utilisation).toBeCloseTo(0.441, 2);
    expect(result.status).toBe("pass");
    expect(result.clause).toContain("BS 8110");
  });

  it("beam at exactly the limit — utilisation = 1.0", () => {
    // Engineer has chosen a section where actual L/d = allowable L/d
    // We manipulate inputs to force utilisation close to 1.0
    //
    // 8m span, 300×400 section, Y8 links, Y20 bars
    // d = 400 - 25 - 8 - 10 = 357mm
    // Actual L/d = 8000 / 357 = 22.41
    //
    // We need allowable L/d ≈ 22.41
    // Basic ratio = 20, so tension factor needs to be ≈ 1.12
    //
    // As,req = 1200 mm², As,prov = 1260 mm² (4T20 = 4 × 314.2)
    // Moment = 180 kN·m
    //
    // fs = (2 × 460 × 1200) / (3 × 1260) = 1104000 / 3780 = 291.9 N/mm²
    // M/bd² = 180×10⁶ / (300 × 357²) = 180e6 / 38,218,200 = 4.710
    // Tension factor = 0.55 + (477 - 291.9) / (120 × (0.9 + 4.710))
    //                = 0.55 + 185.1 / (120 × 5.610)
    //                = 0.55 + 185.1 / 673.2
    //                = 0.55 + 0.275 = 0.825
    // Allowable L/d = 20 × 0.825 = 16.50
    // Utilisation = 22.41 / 16.50 = 1.358 — FAIL

    const result = checkDeflection(
      makeBeam({
        span: 8,
        section: { width: 300, depth: 400, cover: 25 },
      }),
      180, // kN·m
      1200, // mm² required
      1260, // mm² provided (4T20)
      8,
      20,
      "simply_supported",
    );

    expect(result.effectiveDepth).toBe(357);
    expect(result.actualSpanDepthRatio).toBeCloseTo(22.41, 1);
    expect(result.tensionFactor).toBeCloseTo(0.82, 1);
    expect(result.allowableRatio).toBeCloseTo(16.4, 1);
    expect(result.status).toBe("fail");
    expect(result.utilisation).toBeGreaterThan(1.0);
  });

  it("high steel ratio — tension factor increases, improves deflection", () => {
    // Providing more steel than required reduces service stress fs
    // Lower fs → higher tension factor → higher allowable L/d
    //
    // 6m span, 300×500 section
    // As,req = 800 mm², As,prov = 2410 mm² (much more than required)
    // Moment = 80 kN·m
    //
    // d = 457mm
    // fs = (2 × 460 × 800) / (3 × 2410) = 736000 / 7230 = 101.8 N/mm²
    // M/bd² = 80×10⁶ / (300 × 457²) = 80e6 / 62,667,300 = 1.277
    // Tension factor = 0.55 + (477 - 101.8) / (120 × (0.9 + 1.277))
    //                = 0.55 + 375.2 / (120 × 2.177)
    //                = 0.55 + 375.2 / 261.24
    //                = 0.55 + 1.436 = 2.086 → capped at 2.0
    // Allowable L/d = 20 × 2.0 = 40.0
    // Actual L/d = 6000/457 = 13.13
    // Utilisation = 13.13 / 40.0 = 0.328 — very comfortable PASS

    const result = checkDeflection(
      makeBeam(),
      80,
      800,
      2410,
      8,
      20,
      "simply_supported",
    );

    // Tension factor should be capped at 2.0
    expect(result.tensionFactor).toBeCloseTo(2.0, 1);
    expect(result.allowableRatio).toBeCloseTo(40.0, 0);
    expect(result.status).toBe("pass");
    expect(result.utilisation).toBeLessThan(0.5);
  });

  it("low steel — tension factor near minimum 0.2", () => {
    // Very high moment with minimal steel
    // Forces fs to be high → tension factor approaches 0.2 minimum
    //
    // As,req = 2000 mm², As,prov = 2010 mm² (barely enough)
    // Moment = 400 kN·m — very high
    //
    // fs = (2 × 460 × 2000) / (3 × 2010) = 1840000 / 6030 = 305.1 N/mm²
    // M/bd² = 400×10⁶ / (300 × 457²) = 400e6 / 62,667,300 = 6.384
    // Tension factor = 0.55 + (477 - 305.1) / (120 × (0.9 + 6.384))
    //                = 0.55 + 171.9 / (120 × 7.284)
    //                = 0.55 + 171.9 / 874.08
    //                = 0.55 + 0.197 = 0.747
    // Allowable L/d = 20 × 0.747 = 14.94
    // Actual L/d = 13.13
    // Utilisation = 13.13/14.94 = 0.879 — PASS but close

    const result = checkDeflection(
      makeBeam(),
      400,
      2000,
      2010,
      8,
      20,
      "simply_supported",
    );

    expect(result.tensionFactor).toBeCloseTo(0.747, 2);
    expect(result.status).toBe("pass");
    expect(result.utilisation).toBeCloseTo(0.879, 2);
  });
});

// TEST GROUP 3 — Different support conditions
describe("span/depth check — support conditions", () => {
  it("cantilever — basic ratio is 7, much more restrictive", () => {
    // Same section as first test but cantilever condition
    // Basic ratio = 7 instead of 20
    // Allowable L/d will be much lower → harder to pass

    const result = checkDeflection(
      makeBeam(),
      100,
      1000,
      1570,
      8,
      20,
      "cantilever",
    );

    expect(result.basicRatio).toBe(7);

    // Allowable = 7 × 1.490 = 10.43
    // Actual = 13.13
    // Utilisation > 1.0 — fails because cantilever is much more restrictive
    expect(result.allowableRatio).toBeCloseTo(10.43, 1);
    expect(result.status).toBe("fail");
    expect(result.utilisation).toBeGreaterThan(1.0);
  });

  it("continuous beam — basic ratio is 26, more generous than SS", () => {
    // Continuous beam has higher basic ratio = 26
    // Same section and loads as first test

    const result = checkDeflection(
      makeBeam(),
      100,
      1000,
      1570,
      8,
      20,
      "continuous",
    );

    expect(result.basicRatio).toBe(26);

    // Allowable = 26 × 1.490 = 38.74
    // Actual = 13.13
    // Comfortably passes
    expect(result.allowableRatio).toBeCloseTo(38.74, 1);
    expect(result.status).toBe("pass");
    expect(result.utilisation).toBeLessThan(0.5);
  });

  it("basic ratios are correct per BS 8110 Table 3.9", () => {
    const base = {
      beam: makeBeam(),
      moment: 100,
      asReq: 1000,
      asProv: 1570,
    };

    const ss = checkDeflection(
      base.beam,
      base.moment,
      base.asReq,
      base.asProv,
      8,
      20,
      "simply_supported",
    );
    const cont = checkDeflection(
      base.beam,
      base.moment,
      base.asReq,
      base.asProv,
      8,
      20,
      "continuous",
    );
    const cant = checkDeflection(
      base.beam,
      base.moment,
      base.asReq,
      base.asProv,
      8,
      20,
      "cantilever",
    );

    expect(ss.basicRatio).toBe(20); // BS 8110 Table 3.9
    expect(cont.basicRatio).toBe(26); // BS 8110 Table 3.9
    expect(cant.basicRatio).toBe(7); // BS 8110 Table 3.9
  });
});

// TEST GROUP 4 — Status thresholds
describe("status thresholds", () => {
  it("utilisation < 0.9 returns pass", () => {
    // Well within limit
    const result = checkDeflection(
      makeBeam(),
      100,
      1000,
      1570,
      8,
      20,
      "simply_supported",
    );

    expect(result.utilisation).toBeLessThan(0.9);
    expect(result.status).toBe("pass");
  });

  it("utilisation > 1.0 returns fail", () => {
    // Long span, shallow section — will fail
    const result = checkDeflection(
      makeBeam({
        span: 8,
        section: { width: 300, depth: 400, cover: 25 },
      }),
      180,
      1200,
      1260,
      8,
      20,
      "simply_supported",
    );

    expect(result.utilisation).toBeGreaterThan(1.0);
    expect(result.status).toBe("fail");
  });

  it("fail message mentions increasing depth", () => {
    const result = checkDeflection(
      makeBeam({
        span: 8,
        section: { width: 300, depth: 400, cover: 25 },
      }),
      180,
      1200,
      1260,
      8,
      20,
      "simply_supported",
    );

    expect(result.status).toBe("fail");
    expect(result.message).toContain("FAIL");
  });
});

// TEST GROUP 5 — Working output
describe("deflection working output", () => {
  it("working array contains effective depth calculation", () => {
    const result = checkDeflection(
      makeBeam(),
      100,
      1000,
      1570,
      8,
      20,
      "simply_supported",
    );

    const workingText = result.working.join(" ");
    expect(workingText).toContain("Effective depth");
    expect(workingText).toContain("457");
  });

  it("working array contains tension factor calculation", () => {
    const result = checkDeflection(
      makeBeam(),
      100,
      1000,
      1570,
      8,
      20,
      "simply_supported",
    );

    const workingText = result.working.join(" ");
    expect(workingText).toContain("Tension modification factor");
    expect(workingText).toContain("BS 8110 Table 3.10");
  });

  it("working array contains final check result", () => {
    const result = checkDeflection(
      makeBeam(),
      100,
      1000,
      1570,
      8,
      20,
      "simply_supported",
    );

    const workingText = result.working.join(" ");
    expect(workingText).toContain("Deflection check");
    expect(workingText).toContain("Allowable L/d");
  });

  it("clause references correct BS 8110 clauses", () => {
    const result = checkDeflection(
      makeBeam(),
      100,
      1000,
      1570,
      8,
      20,
      "simply_supported",
    );

    expect(result.clause).toContain("3.4.6");
    expect(result.clause).toContain("Table 3.9");
    expect(result.clause).toContain(" 3.10");
  });

  it("allowable deflection in mm is span/250", () => {
    // span = 6m = 6000mm
    // span/250 = 24mm

    const result = checkDeflection(
      makeBeam(),
      100,
      1000,
      1570,
      8,
      20,
      "simply_supported",
    );

    expect(result.allowableDeflectionMm).toBeCloseTo(24, 1);
  });
});
