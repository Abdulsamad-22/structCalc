import z from "zod";

// SECTION 1 — SHARED ENUMS

export const LoadDirectionSchema = z.enum(["down", "up"], {
  error: () => ({ message: "Load direction be 'down' or 'up'" }),
});

export const LoadCaseSchema = z.enum(["dead", "imposed", "wind", "factored"], {
  error: () => ({
    message: "Load case must be 'dead', 'imposed', 'wind' or 'factored'",
  }),
});

// SECTION 2 — POINT LOAD SCHEMA

export const PointLoadSchema = z.object({
  id: z.string().min(1, "Load ID cannot be empty"),

  type: z.literal("point"),

  position: z
    .number({
      error: "Position must be a number",
    })
    .min(0, "Position cannot be negative"),
  // Upper bound (≤ span) checked at beam level — we don't know
  // the span here, only the load schema

  magnitude: z
    .number({
      error: "Magnitude must be a number",
    })
    .positive("Load magnitude must be greater than zero"),

  direction: LoadDirectionSchema,

  loadCase: LoadCaseSchema,

  label: z.string().optional(),
});

// SECTION 3 — UDL SCHEMA

export const UDLSchema = z
  .object({
    id: z.string().min(1, "Load ID cannot be empty"),

    type: z.literal("udl"),

    startPosition: z
      .number({
        error: "Start position must be a number",
      })
      .min(0, "Start position cannot be negative"),

    endPosition: z
      .number({
        error: "End position must be a number",
      })
      .min(0, "End position cannot be negative"),

    magnitude: z
      .number({
        error: "Magnitude must be a number",
      })
      .positive("UDL magnitude must be greater than zero"),

    direction: LoadDirectionSchema,

    loadCase: LoadCaseSchema,

    label: z.string().optional(),
  })
  .refine(
    // End position must be greater than start position
    // This catches reversed UDL inputs before the engine sees them
    (data) => data.endPosition > data.startPosition,
    {
      message: "UDL end position must be greater than start position",
      path: ["endPosition"],
    },
  )
  .refine(
    // Minimum UDL length — 0.1m practical minimum
    // Prevents degenerate UDLs that are effectively point loads
    (data) => data.endPosition - data.startPosition >= 0.1,
    {
      message: "UDL length must be at least 0.1m",
      path: ["endPosition"],
    },
  );

// SECTION 4 — TRIANGULAR LOAD SCHEMA

export const TriangularLoadSchema = z
  .object({
    id: z.string().min(1, "Load ID cannot be empty"),

    type: z.literal("triangular"),

    startPosition: z
      .number({
        error: "Start position must be a number",
      })
      .min(0, "Start position cannot be negative"),

    endPosition: z
      .number({
        error: "End position must be a number",
      })
      .min(0, "End position cannot be negative"),

    startMagnitude: z
      .number({
        error: "Start magnitude must be a number",
      })
      .min(0, "Start magnitude cannot be negative"),
    // Zero is allowed — pure triangular load starts at zero

    endMagnitude: z
      .number({
        error: "End magnitude must be a number",
      })
      .min(0, "End magnitude cannot be negative"),

    direction: LoadDirectionSchema,

    loadCase: LoadCaseSchema,

    label: z.string().optional(),
  })
  .refine((data) => data.endPosition > data.startPosition, {
    message: "End position must be greater than start position",
    path: ["endPosition"],
  })
  .refine(
    // At least one end must have non-zero magnitude
    // A triangular load with both ends at zero is not a load
    (data) => data.startMagnitude > 0 || data.endMagnitude > 0,
    {
      message:
        "At least one end of a triangular load must have non-zero magnitude",
      path: ["startMagnitude"],
    },
  );

// SECTION 5 — MOMENT LOAD SCHEMA

export const MomentLoadSchema = z.object({
  id: z.string().min(1, "Load ID cannot be empty"),

  type: z.literal("moment"),

  position: z
    .number({
      error: "Position must be a number",
    })
    .min(0, "Position cannot be negative"),

  magnitude: z
    .number({
      error: "Magnitude must be a number",
    })
    .positive("Moment magnitude must be greater than zero"),

  direction: z.enum(["clockwise", "anticlockwise"], {
    error: () => ({
      message: "Direction must be 'clockwise' or 'anticlockwise'",
    }),
  }),

  loadCase: LoadCaseSchema,

  label: z.string().optional(),
});

// SECTION 6 — UNION SCHEMA
// Validates any load type — Zod uses the "type" discriminator
// to know which schema to apply

export const LoadSchema = z.discriminatedUnion("type", [
  PointLoadSchema,
  UDLSchema,
  TriangularLoadSchema,
  MomentLoadSchema,
]);

// Array of loads — used in beam schema
export const LoadsArraySchema = z
  .array(LoadSchema)
  .min(1, "At least one load is required");

// SECTION 7 — INFERRED TYPES
// These match src/types/loads.ts exactly
// We use these in the UI layer — the engine uses the raw types

export type PointLoadInput = z.infer<typeof PointLoadSchema>;
export type UDLInput = z.infer<typeof UDLSchema>;
export type TriangularLoadInput = z.infer<typeof TriangularLoadSchema>;
export type MomentLoadInput = z.infer<typeof MomentLoadSchema>;
export type LoadInput = z.infer<typeof LoadSchema>;
