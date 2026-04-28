// Zod schemas for beam section and material properties
//
// Ranges are based on practical limits in BS 8110 design:
// - Minimum widths from fire resistance and bar spacing requirements
// - Maximum dimensions from practical construction limits
// - fcu values from BS 8110 Table 5.1
// - fy values from BS 4449

import z from "zod";
import { STANDARD_FCU_VALUES } from "../../engine/constants/bs8110";

// SECTION 1 — BEAM SECTION SCHEMA
// BS 8110-1:1997 practical limits
export const BeamSectionSchema = z
  .object({
    width: z
      .number({
        error: "Beam width must be a number",
      })
      .min(150, "Minimum beam width is 150mm (BS 8110 practical limit)")
      .max(1000, "Beam width above 1000mm is unusual — check your input"),

    depth: z
      .number({
        error: "Beam depth must be a number",
      })
      .min(200, "Minimum beam depth is 200mm")
      .max(2000, "Beam depth above 2000mm is unusual — check your input"),

    cover: z
      .number({ error: "Cover must be a number" })
      .min(15, "Minimum cover is 15mm (BS 8110 Table 3.4)")
      .max(200, "Cover cannot exceed 200mm"),

    effectiveDepth: z.number().positive().optional(),
    // Optional — calculated by engine, not entered by user
  })
  .refine(
    // Cover must be less than 20% of depth — practical check
    // If cover is larger than this the section makes no sense
    (data) => data.cover < data.depth * 0.2,
    {
      message: "Cover cannot exceed 20% of beam depth",
      path: ["cover"],
    },
  )
  .refine(
    // Depth must be greater than width for a beam
    // (wide flat sections are slabs, not beams)
    (data) => data.depth >= data.width * 0.5,
    {
      message:
        "Beam depth should be at least half the width — check section dimensions",
      path: ["depth"],
    },
  );

// SECTION 2 — MATERIALS SCHEMA

export const BeamMaterialsSchema = z.object({
  fcu: z
    .number({
      error: "fcu must be a number",
    })
    .refine(
      // fcu must be one of the standard BS 8110 values
      // We check against the array from our constants
      (val) => (STANDARD_FCU_VALUES as readonly number[]).includes(val),
      {
        message: `fcu must be one of: ${STANDARD_FCU_VALUES.join(", ")} N/mm² (BS 8110 Table 5.1)`,
      },
    ),

  fy: z
    .number({
      error: "fy must be a number",
    })
    .refine(
      // Only two steel grades in BS 8110
      // 250 = mild steel (rare now), 460 = high yield (standard)
      (val) => val === 250 || val === 460,
      {
        message:
          "fy must be 250 N/mm² (mild steel) or 460 N/mm² (high yield) per BS 8110",
      },
    ),
});

// SECTION 3 — INFERRED TYPES

export type BeamSectionInput = z.infer<typeof BeamSectionSchema>;
export type BeamMaterialsInput = z.infer<typeof BeamMaterialsSchema>;
