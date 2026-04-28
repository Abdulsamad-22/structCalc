// src/lib/validation/validation.test.ts
//
// Tests for all Zod validation schemas
// We test three things for each schema:
//   1. Valid input passes without errors
//   2. Invalid input returns the correct error message
//   3. Edge cases and cross-field rules work correctly

import { describe, it, expect } from "vitest";
import {
  validateBeamInput,
  PointLoadSchema,
  UDLSchema,
  TriangularLoadSchema,
  MomentLoadSchema,
  BeamSectionSchema,
  BeamMaterialsSchema,
  BeamInputSchema,
} from "./index";

// ─────────────────────────────────────────────────────────────
// HELPER — builds a valid beam input
// Every test starts from this and overrides what it needs
// ─────────────────────────────────────────────────────────────

function validBeam() {
  return {
    id: "B1",
    name: "Test Beam",
    projectId: "P1",
    span: 6,
    supports: [
      { id: "A", position: 0, type: "pin" },
      { id: "B", position: 6, type: "roller" },
    ],
    loads: [
      {
        id: "P1",
        type: "point",
        position: 3,
        magnitude: 40,
        direction: "down",
        loadCase: "imposed",
      },
    ],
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
  };
}

// ─────────────────────────────────────────────────────────────
// TEST GROUP 1 — Point load schema
// ─────────────────────────────────────────────────────────────

describe("PointLoadSchema", () => {
  it("valid point load passes", () => {
    const result = PointLoadSchema.safeParse({
      id: "P1",
      type: "point",
      position: 3,
      magnitude: 40,
      direction: "down",
      loadCase: "imposed",
    });
    expect(result.success).toBe(true);
  });

  it("negative magnitude fails", () => {
    const result = PointLoadSchema.safeParse({
      id: "P1",
      type: "point",
      position: 3,
      magnitude: -10,
      direction: "down",
      loadCase: "imposed",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toContain("greater than zero");
    }
  });

  it("zero magnitude fails", () => {
    const result = PointLoadSchema.safeParse({
      id: "P1",
      type: "point",
      position: 3,
      magnitude: 0,
      direction: "down",
      loadCase: "imposed",
    });
    expect(result.success).toBe(false);
  });

  it("negative position fails", () => {
    const result = PointLoadSchema.safeParse({
      id: "P1",
      type: "point",
      position: -1,
      magnitude: 40,
      direction: "down",
      loadCase: "imposed",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toContain("negative");
    }
  });

  it("invalid direction fails", () => {
    const result = PointLoadSchema.safeParse({
      id: "P1",
      type: "point",
      position: 3,
      magnitude: 40,
      direction: "sideways",
      loadCase: "imposed",
    });
    expect(result.success).toBe(false);
  });

  it("invalid loadCase fails", () => {
    const result = PointLoadSchema.safeParse({
      id: "P1",
      type: "point",
      position: 3,
      magnitude: 40,
      direction: "down",
      loadCase: "unknown",
    });
    expect(result.success).toBe(false);
  });

  it("optional label is accepted", () => {
    const result = PointLoadSchema.safeParse({
      id: "P1",
      type: "point",
      position: 3,
      magnitude: 40,
      direction: "down",
      loadCase: "dead",
      label: "Column load G1",
    });
    expect(result.success).toBe(true);
  });

  it("missing label is accepted", () => {
    const result = PointLoadSchema.safeParse({
      id: "P1",
      type: "point",
      position: 3,
      magnitude: 40,
      direction: "down",
      loadCase: "dead",
    });
    expect(result.success).toBe(true);
  });

  it("position at zero is valid — load at left end", () => {
    const result = PointLoadSchema.safeParse({
      id: "P1",
      type: "point",
      position: 0,
      magnitude: 40,
      direction: "down",
      loadCase: "factored",
    });
    expect(result.success).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────
// TEST GROUP 2 — UDL schema
// ─────────────────────────────────────────────────────────────

describe("UDLSchema", () => {
  it("valid full span UDL passes", () => {
    const result = UDLSchema.safeParse({
      id: "W1",
      type: "udl",
      startPosition: 0,
      endPosition: 6,
      magnitude: 12,
      direction: "down",
      loadCase: "dead",
    });
    expect(result.success).toBe(true);
  });

  it("end position less than start position fails", () => {
    const result = UDLSchema.safeParse({
      id: "W1",
      type: "udl",
      startPosition: 4,
      endPosition: 2,
      magnitude: 12,
      direction: "down",
      loadCase: "dead",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toContain("greater than start");
    }
  });

  it("end position equal to start position fails", () => {
    const result = UDLSchema.safeParse({
      id: "W1",
      type: "udl",
      startPosition: 3,
      endPosition: 3,
      magnitude: 12,
      direction: "down",
      loadCase: "dead",
    });
    expect(result.success).toBe(false);
  });

  it("UDL length less than 0.1m fails", () => {
    const result = UDLSchema.safeParse({
      id: "W1",
      type: "udl",
      startPosition: 3,
      endPosition: 3.05,
      magnitude: 12,
      direction: "down",
      loadCase: "dead",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toContain("0.1m");
    }
  });

  it("zero magnitude fails", () => {
    const result = UDLSchema.safeParse({
      id: "W1",
      type: "udl",
      startPosition: 0,
      endPosition: 6,
      magnitude: 0,
      direction: "down",
      loadCase: "dead",
    });
    expect(result.success).toBe(false);
  });

  it("partial UDL within span passes", () => {
    const result = UDLSchema.safeParse({
      id: "W1",
      type: "udl",
      startPosition: 1,
      endPosition: 4,
      magnitude: 10,
      direction: "down",
      loadCase: "imposed",
    });
    expect(result.success).toBe(true);
  });

  it("upward UDL passes", () => {
    const result = UDLSchema.safeParse({
      id: "W1",
      type: "udl",
      startPosition: 0,
      endPosition: 6,
      magnitude: 5,
      direction: "up",
      loadCase: "dead",
    });
    expect(result.success).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────
// TEST GROUP 3 — Triangular load schema
// ─────────────────────────────────────────────────────────────

describe("TriangularLoadSchema", () => {
  it("valid triangular load passes", () => {
    const result = TriangularLoadSchema.safeParse({
      id: "T1",
      type: "triangular",
      startPosition: 0,
      endPosition: 6,
      startMagnitude: 0,
      endMagnitude: 20,
      direction: "down",
      loadCase: "dead",
    });
    expect(result.success).toBe(true);
  });

  it("trapezoidal load passes", () => {
    const result = TriangularLoadSchema.safeParse({
      id: "T1",
      type: "triangular",
      startPosition: 0,
      endPosition: 6,
      startMagnitude: 10,
      endMagnitude: 20,
      direction: "down",
      loadCase: "dead",
    });
    expect(result.success).toBe(true);
  });

  it("both magnitudes zero fails", () => {
    const result = TriangularLoadSchema.safeParse({
      id: "T1",
      type: "triangular",
      startPosition: 0,
      endPosition: 6,
      startMagnitude: 0,
      endMagnitude: 0,
      direction: "down",
      loadCase: "dead",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toContain("non-zero");
    }
  });

  it("end before start fails", () => {
    const result = TriangularLoadSchema.safeParse({
      id: "T1",
      type: "triangular",
      startPosition: 5,
      endPosition: 2,
      startMagnitude: 0,
      endMagnitude: 20,
      direction: "down",
      loadCase: "dead",
    });
    expect(result.success).toBe(false);
  });

  it("negative magnitude fails", () => {
    const result = TriangularLoadSchema.safeParse({
      id: "T1",
      type: "triangular",
      startPosition: 0,
      endPosition: 6,
      startMagnitude: -5,
      endMagnitude: 20,
      direction: "down",
      loadCase: "dead",
    });
    expect(result.success).toBe(false);
  });
});

// ─────────────────────────────────────────────────────────────
// TEST GROUP 4 — Moment load schema
// ─────────────────────────────────────────────────────────────

describe("MomentLoadSchema", () => {
  it("valid clockwise moment passes", () => {
    const result = MomentLoadSchema.safeParse({
      id: "M1",
      type: "moment",
      position: 3,
      magnitude: 50,
      direction: "clockwise",
      loadCase: "factored",
    });
    expect(result.success).toBe(true);
  });

  it("valid anticlockwise moment passes", () => {
    const result = MomentLoadSchema.safeParse({
      id: "M1",
      type: "moment",
      position: 3,
      magnitude: 50,
      direction: "anticlockwise",
      loadCase: "factored",
    });
    expect(result.success).toBe(true);
  });

  it("invalid direction fails", () => {
    const result = MomentLoadSchema.safeParse({
      id: "M1",
      type: "moment",
      position: 3,
      magnitude: 50,
      direction: "up",
      loadCase: "factored",
    });
    expect(result.success).toBe(false);
  });

  it("zero magnitude fails", () => {
    const result = MomentLoadSchema.safeParse({
      id: "M1",
      type: "moment",
      position: 3,
      magnitude: 0,
      direction: "clockwise",
      loadCase: "factored",
    });
    expect(result.success).toBe(false);
  });
});

// ─────────────────────────────────────────────────────────────
// TEST GROUP 5 — Section schema
// ─────────────────────────────────────────────────────────────

describe("BeamSectionSchema", () => {
  it("valid standard section passes", () => {
    const result = BeamSectionSchema.safeParse({
      width: 300,
      depth: 500,
      cover: 25,
    });
    expect(result.success).toBe(true);
  });

  it("width below 150mm fails", () => {
    const result = BeamSectionSchema.safeParse({
      width: 100,
      depth: 500,
      cover: 25,
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toContain("150mm");
    }
  });

  it("cover exceeding 20% of depth fails", () => {
    const result = BeamSectionSchema.safeParse({
      width: 300,
      depth: 500,
      cover: 110, // 110 > 500 * 0.2 = 100
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toContain("20%");
    }
  });

  it("cover below 15mm fails", () => {
    const result = BeamSectionSchema.safeParse({
      width: 300,
      depth: 500,
      cover: 10,
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toContain("15mm");
    }
  });

  it("depth less than half of width fails", () => {
    // width=600, depth=250 — depth(250) > min(200) but < 0.5×width(300)
    const result = BeamSectionSchema.safeParse({
      width: 600,
      depth: 250,
      cover: 25,
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toContain("half");
    }
  });
});

// ─────────────────────────────────────────────────────────────
// TEST GROUP 6 — Materials schema
// ─────────────────────────────────────────────────────────────

describe("BeamMaterialsSchema", () => {
  it("fcu=30, fy=460 passes", () => {
    const result = BeamMaterialsSchema.safeParse({ fcu: 30, fy: 460 });
    expect(result.success).toBe(true);
  });

  it("fcu=25, fy=250 passes", () => {
    const result = BeamMaterialsSchema.safeParse({ fcu: 25, fy: 250 });
    expect(result.success).toBe(true);
  });

  it("non-standard fcu fails", () => {
    const result = BeamMaterialsSchema.safeParse({ fcu: 28, fy: 460 });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toContain("fcu must be one of");
    }
  });

  it("invalid fy fails", () => {
    const result = BeamMaterialsSchema.safeParse({ fcu: 30, fy: 500 });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toContain("250");
    }
  });

  it("all standard fcu values pass", () => {
    const standardValues = [20, 25, 30, 35, 40, 45, 50];
    for (const fcu of standardValues) {
      const result = BeamMaterialsSchema.safeParse({ fcu, fy: 460 });
      expect(result.success).toBe(true);
    }
  });
});

// ─────────────────────────────────────────────────────────────
// TEST GROUP 7 — Full beam input validation
// ─────────────────────────────────────────────────────────────

describe("validateBeamInput", () => {
  it("valid beam passes", () => {
    const result = validateBeamInput(validBeam());
    expect(result.success).toBe(true);
  });

  it("span below 0.5m fails", () => {
    const result = validateBeamInput({ ...validBeam(), span: 0.3 });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.errors[0].message).toContain("0.5m");
    }
  });

  it("support outside span fails", () => {
    const result = validateBeamInput({
      ...validBeam(),
      span: 6,
      supports: [
        { id: "A", position: 0, type: "pin" },
        { id: "B", position: 8, type: "roller" }, // outside 6m span
      ],
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.errors[0].message).toContain("within the beam span");
    }
  });

  it("duplicate support positions fail", () => {
    const result = validateBeamInput({
      ...validBeam(),
      supports: [
        { id: "A", position: 0, type: "pin" },
        { id: "B", position: 0, type: "roller" }, // same position
      ],
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.errors[0].message).toContain("same position");
    }
  });

  it("load outside span fails", () => {
    const result = validateBeamInput({
      ...validBeam(),
      loads: [
        {
          id: "P1",
          type: "point",
          position: 8, // outside 6m span
          magnitude: 40,
          direction: "down",
          loadCase: "imposed",
        },
      ],
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.errors[0].message).toContain("within the beam span");
    }
  });

  it("UDL outside span fails", () => {
    const result = validateBeamInput({
      ...validBeam(),
      loads: [
        {
          id: "W1",
          type: "udl",
          startPosition: 0,
          endPosition: 8, // outside 6m span
          magnitude: 12,
          direction: "down",
          loadCase: "dead",
        },
      ],
    });
    expect(result.success).toBe(false);
  });

  it("returns formatted error list on failure", () => {
    const result = validateBeamInput({
      ...validBeam(),
      span: -1,
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(Array.isArray(result.errors)).toBe(true);
      expect(result.errors[0]).toHaveProperty("field");
      expect(result.errors[0]).toHaveProperty("message");
    }
  });

  it("cover too large relative to depth fails", () => {
    const result = validateBeamInput({
      ...validBeam(),
      section: { width: 300, depth: 300, cover: 110 },
    });
    expect(result.success).toBe(false);
  });

  it("empty beam name fails", () => {
    const result = validateBeamInput({
      ...validBeam(),
      name: "",
    });
    expect(result.success).toBe(false);
  });

  it("missing loads fails", () => {
    const result = validateBeamInput({
      ...validBeam(),
      loads: [],
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.errors[0].message).toContain("At least one load");
    }
  });

  it("only one support fails", () => {
    const result = validateBeamInput({
      ...validBeam(),
      supports: [{ id: "A", position: 0, type: "pin" }],
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.errors[0].message).toContain("two supports");
    }
  });
});
