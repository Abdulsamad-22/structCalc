// Zod schema for the complete BeamInput
// This is the top-level schema that validates everything
// before it reaches the calculation engine
//
// Cross-field validation happens here — things that require
// knowing both the span AND the load positions together

import z from "zod";
import { BeamSectionSchema, BeamMaterialsSchema } from "./section.schema";
import { LoadSchema, LoadsArraySchema } from "./loads.schema";

// SECTION 1 — SUPPORT SCHEMA

export const SupportTypeSchema = z.enum(["pin", "roller", "fixed"], {
  error: () => ({
    message: "Support type must be 'pin', 'roller' or 'fixed'",
  }),
});

export const SupportSchema = z.object({
  id: z.string().min(1, "Support ID cannot be empty"),
  position: z
    .number({
      error: "Support position must be a number",
    })
    .min(0, "Support position cannot be negative"),
  type: SupportTypeSchema,
});

export const SupportsArraySchema = z
  .array(SupportSchema)
  .min(2, "At least two supports are required")
  .max(2, "Only two supports are currently supported");
// Extended when continuous beam module is built

// SECTION 2 — BEAM INPUT SCHEMA

// Base object schema without refinements
const BeamInputBaseSchema = z.object({
  id: z.string().min(1, "Beam ID cannot be empty"),
  name: z
    .string()
    .min(1, "Beam name cannot be empty")
    .max(100, "Beam name is too long"),
  projectId: z.string().min(1, "Project ID cannot be empty"),
  span: z
    .number()
    .min(0.5, "Minimum span is 0.5m")
    .max(20, "Span above 20m — verify this is correct"),
  supports: SupportsArraySchema,
  loads: LoadsArraySchema,
  section: BeamSectionSchema,
  materials: BeamMaterialsSchema,
  code: z.enum(["BS8110", "EC2"], {
    error: () => ({ message: "Design code must be BS8110 or EC2" }),
  }),
});

// Draft schema — partial of base only, no cross-field checks needed
// because the user has not finished filling in all fields yet
export const BeamDraftSchema = BeamInputBaseSchema.partial();

// Full schema with cross-field refinements — used for final validation
export const BeamInputSchema = BeamInputBaseSchema.refine(
  (data) => data.supports.every((s) => s.position <= data.span),
  {
    message: "All supports must be within the beam span",
    path: ["supports"],
  },
)
  .refine(
    (data) => {
      const positions = data.supports.map((s) => s.position);
      return new Set(positions).size === positions.length;
    },
    {
      message: "Supports cannot share the same position",
      path: ["supports"],
    },
  )
  .refine(
    (data) =>
      data.loads.every((load) => {
        if (load.type === "point" || load.type === "moment") {
          return load.position >= 0 && load.position <= data.span;
        }
        return true;
      }),
    {
      message: "All load positions must be within the beam span",
      path: ["loads"],
    },
  )
  .refine(
    (data) =>
      data.loads.every((load) => {
        if (load.type === "udl" || load.type === "triangular") {
          return load.startPosition >= 0 && load.endPosition <= data.span;
        }
        return true;
      }),
    {
      message: "All distributed load positions must be within the beam span",
      path: ["loads"],
    },
  )
  .refine(
    (data) => {
      if (data.supports.length < 2) return true;
      // Guard — if fewer than 2 supports, skip this check
      // the SupportsArraySchema.min(2) already catches it
      const sorted = [...data.supports].sort((a, b) => a.position - b.position);
      const supportSpan = sorted[1].position - sorted[0].position;
      return supportSpan <= data.span;
    },
    {
      message: "Distance between supports cannot exceed beam span",
      path: ["span"],
    },
  )
  .refine((data) => data.section.cover < data.section.depth - 50, {
    message:
      "Cover is too large relative to beam depth — no room for reinforcement",
    path: ["section", "cover"],
  });

// ─────────────────────────────────────────────────────────────
// SECTION 4 — SAFE PARSE HELPER
// Returns either the validated data or a formatted error list
// This is what the UI calls — never parse() directly
// ─────────────────────────────────────────────────────────────

export interface ValidationError {
  field: string; // dot-path e.g. "section.width"
  message: string; // human readable e.g. "Minimum beam width is 150mm"
}

export function validateBeamInput(input: unknown):
  | {
      success: true;
      data: z.infer<typeof BeamInputSchema>;
    }
  | {
      success: false;
      errors: ValidationError[];
    } {
  const result = BeamInputSchema.safeParse(input);

  if (result.success) {
    return { success: true, data: result.data };
  }

  // Format Zod errors into a clean array the UI can display
  const errors: ValidationError[] = result.error.issues.map((err) => ({
    field: err.path.join("."),
    message: err.message,
  }));

  return { success: false, errors };
}

// SECTION 5 — INFERRED TYPES

export type BeamInputValidated = z.infer<typeof BeamInputSchema>;
export type BeamDraftValidated = z.infer<typeof BeamDraftSchema>;
