// Form for beam section, materials, span and support configuration
// Writes directly to Zustand store on every change
// Validates with Zod via React Hook Form

"use client";

import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useBeamStore } from "@/src/store/beamStore";
import z from "zod";
import { STANDARD_FCU_VALUES } from "@/src/engine/constants";

// ─────────────────────────────────────────────────────────────
// FORM SCHEMA
// Flat schema for the form — simpler than the full BeamInput
// We only validate what the user can type here
// ─────────────────────────────────────────────────────────────

const BeamSetupSchema = z.object({
  name: z.string().min(1, "Name is required"),

  span: z
    .number({ error: "Span must be a number" })
    .min(0.5, "Minimum span is 0.5m")
    .max(20, "Maximum span is 20m"),

  width: z
    .number({ error: "Width must be a number" })
    .min(150, "Minimum width is 150mm")
    .max(1000, "Maximum width is 1000mm"),

  depth: z
    .number({ error: "Depth must be a number" })
    .min(200, "Minimum depth is 200mm")
    .max(2000, "Maximum depth is 2000mm"),

  cover: z
    .number({ error: "Cover must be a number" })
    .min(15, "Minimum cover is 15mm")
    .max(75, "Maximum cover is 75mm"),

  fcu: z.number({ error: "fcu must be a number" }),

  fy: z.union([z.literal(250), z.literal(460)], {
    error: "fy must be 250 or 460 N/mm²",
  }),

  supportAType: z.enum(["pin", "roller", "fixed"]),
  supportAPosition: z.number().min(0),
  supportBType: z.enum(["pin", "roller", "fixed"]),
  supportBPosition: z.number().min(0),
});

type BeamSetupFormValues = z.infer<typeof BeamSetupSchema>;

// ─────────────────────────────────────────────────────────────
// SUB COMPONENTS
// ─────────────────────────────────────────────────────────────

// Reusable form field wrapper
function Field({
  label,
  unit,
  error,
  children,
  hint,
}: {
  label: string;
  unit?: string;
  error?: string;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between">
        <label className="text-xs font-medium text-gray-600">{label}</label>
        {unit && (
          <span className="text-[10px] text-gray-400 font-mono">{unit}</span>
        )}
      </div>
      {children}
      {hint && !error && <p className="text-[10px] text-gray-400">{hint}</p>}
      {error && <p className="text-[10px] text-red-500">{error}</p>}
    </div>
  );
}

// Reusable text input
function Input({
  type = "number",
  error,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { error?: boolean }) {
  return (
    <input
      type={type}
      {...props}
      className={`w-full h-8 px-2.5 text-sm rounded-md border transition-colors
                  focus:outline-none focus:ring-1
                  ${
                    error
                      ? "border-red-300 focus:ring-red-400 bg-red-50"
                      : "border-gray-200 focus:ring-emerald-400 bg-white"
                  }`}
    />
  );
}

// Section card wrapper
function Card({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
      <h3
        className="text-xs font-semibold text-gray-500 uppercase
                     tracking-wider mb-3"
      >
        {title}
      </h3>
      {children}
    </div>
  );
}

// Support type selector
function SupportTypeSelect({
  value,
  onChange,
}: {
  value: "pin" | "roller" | "fixed";
  onChange: (value: "pin" | "roller" | "fixed") => void;
}) {
  const options: { value: "pin" | "roller" | "fixed"; label: string }[] = [
    { value: "pin", label: "Pin" },
    { value: "roller", label: "Roller" },
    { value: "fixed", label: "Fixed" },
  ];

  return (
    <div className="flex gap-1.5">
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          onClick={() => onChange(opt.value)}
          className={`flex-1 h-8 text-xs rounded-md border transition-colors
                      ${
                        value === opt.value
                          ? "bg-emerald-600 text-white border-emerald-600 font-medium"
                          : "bg-white text-gray-600 border-gray-200 hover:border-gray-300"
                      }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// MAIN COMPONENT
// ─────────────────────────────────────────────────────────────

export default function BeamSetupForm() {
  const currentBeam = useBeamStore((s) => s.currentBeam);
  const updateName = useBeamStore((s) => s.updateName);
  const updateSpan = useBeamStore((s) => s.updateSpan);
  const updateSection = useBeamStore((s) => s.updateSection);
  const updateMaterials = useBeamStore((s) => s.updateMaterials);
  const updateSupport = useBeamStore((s) => s.updateSupport);
  const runStatus = useBeamStore((s) => s.runStatus);

  // Sort supports left to right so A is always left, B is always right
  const sortedSupports = currentBeam
    ? [...currentBeam.supports].sort((a, b) => a.position - b.position)
    : [];
  const supportA = sortedSupports[0];
  const supportB = sortedSupports[1];

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<BeamSetupFormValues>({
    resolver: zodResolver(BeamSetupSchema),
    defaultValues: {
      name: currentBeam?.name ?? "New Beam",
      span: currentBeam?.span ?? 6,
      width: currentBeam?.section.width ?? 300,
      depth: currentBeam?.section.depth ?? 500,
      cover: currentBeam?.section.cover ?? 25,
      fcu: currentBeam?.materials.fcu ?? 30,
      fy: (currentBeam?.materials.fy ?? 460) as 460 | 250,
      supportAType: (supportA?.type ?? "pin") as "pin" | "roller" | "fixed",
      supportAPosition: supportA?.position ?? 0,
      supportBType: (supportB?.type ?? "roller") as "pin" | "roller" | "fixed",
      supportBPosition: supportB?.position ?? 6,
    },
  });

  // Watch all fields so we can sync to store on change
  const watchedValues = watch();

  // Sync form changes to store
  // Each field update is debounced by React's batching
  useEffect(() => {
    if (!currentBeam) return;
    updateName(watchedValues.name);
  }, [watchedValues.name]);

  useEffect(() => {
    if (!currentBeam || !watchedValues.span) return;
    updateSpan(watchedValues.span);
  }, [watchedValues.span]);

  useEffect(() => {
    if (!currentBeam) return;
    updateSection({
      width: watchedValues.width,
      depth: watchedValues.depth,
      cover: watchedValues.cover,
    });
  }, [watchedValues.width, watchedValues.depth, watchedValues.cover]);

  useEffect(() => {
    if (!currentBeam) return;
    updateMaterials({
      fcu: watchedValues.fcu,
      fy: watchedValues.fy,
    });
  }, [watchedValues.fcu, watchedValues.fy]);

  useEffect(() => {
    if (!supportA) return;
    updateSupport(supportA.id, {
      position: watchedValues.supportAPosition,
      type: watchedValues.supportAType,
    });
  }, [watchedValues.supportAPosition, watchedValues.supportAType]);

  useEffect(() => {
    if (!supportB) return;
    updateSupport(supportB.id, {
      position: watchedValues.supportBPosition,
      type: watchedValues.supportBType,
    });
  }, [watchedValues.supportBPosition, watchedValues.supportBType]);

  if (!currentBeam) return null;

  return (
    <div className="max-w-lg mx-auto p-4 md:p-6 space-y-4">
      {/* Header */}
      <div>
        <h1 className="text-base font-semibold text-gray-900">Beam setup</h1>
        <p className="text-xs text-gray-400 mt-0.5">
          BS 8110-1:1997 · Simply supported
        </p>
      </div>

      {/* Beam name */}
      <Card title="Identification">
        <Field label="Beam reference" error={errors.name?.message}>
          <Input
            type="text"
            error={!!errors.name}
            {...register("name")}
            placeholder="e.g. Beam B3"
          />
        </Field>
      </Card>

      {/* Geometry */}
      <Card title="Geometry">
        <div className="space-y-3">
          <Field
            label="Span"
            unit="m"
            error={errors.span?.message}
            hint="Centre to centre of supports"
          >
            <Input
              error={!!errors.span}
              step="0.1"
              {...register("span", { valueAsNumber: true })}
            />
          </Field>
        </div>
      </Card>

      {/* Section */}
      <Card title="Section">
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Width (b)" unit="mm" error={errors.width?.message}>
              <Input
                error={!!errors.width}
                step="25"
                {...register("width", { valueAsNumber: true })}
              />
            </Field>
            <Field
              label="Overall depth (h)"
              unit="mm"
              error={errors.depth?.message}
            >
              <Input
                error={!!errors.depth}
                step="25"
                {...register("depth", { valueAsNumber: true })}
              />
            </Field>
          </div>

          <Field
            label="Nominal cover"
            unit="mm"
            error={errors.cover?.message}
            hint="BS 8110 Table 3.4 — min 25mm for mild exposure"
          >
            <Input
              error={!!errors.cover}
              step="5"
              {...register("cover", { valueAsNumber: true })}
            />
          </Field>

          {/* Visual section preview */}
          <div className="mt-2 flex justify-center">
            <SectionPreview
              width={watchedValues.width}
              depth={watchedValues.depth}
              cover={watchedValues.cover}
            />
          </div>
        </div>
      </Card>

      {/* Materials */}
      <Card title="Materials">
        <div className="space-y-3">
          {/* fcu selector */}
          <Field
            label="Characteristic cube strength (fcu)"
            unit="N/mm²"
            error={errors.fcu?.message}
          >
            <div className="grid grid-cols-4 gap-1.5">
              {(STANDARD_FCU_VALUES as readonly number[]).map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() =>
                    setValue("fcu", val as typeof watchedValues.fcu)
                  }
                  className={`h-8 text-xs rounded-md border transition-colors
                              ${
                                watchedValues.fcu === val
                                  ? "bg-emerald-600 text-white border-emerald-600 font-medium"
                                  : "bg-white text-gray-600 border-gray-200 hover:border-gray-300"
                              }`}
                >
                  {val}
                </button>
              ))}
            </div>
          </Field>

          {/* fy selector */}
          <Field
            label="Steel yield strength (fy)"
            unit="N/mm²"
            error={errors.fy?.message}
          >
            <div className="grid grid-cols-2 gap-1.5">
              {[460, 250].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setValue("fy", val as 460 | 250)}
                  className={`h-8 text-xs rounded-md border transition-colors
                              ${
                                watchedValues.fy === val
                                  ? "bg-emerald-600 text-white border-emerald-600 font-medium"
                                  : "bg-white text-gray-600 border-gray-200 hover:border-gray-300"
                              }`}
                >
                  {val === 460 ? "T460 — High yield" : "R250 — Mild steel"}
                </button>
              ))}
            </div>
          </Field>
        </div>
      </Card>

      {/* Supports */}
      <Card title="Supports">
        <div className="space-y-4">
          {/* Support A */}
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span
                className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700
                               text-[10px] font-bold flex items-center justify-center"
              >
                A
              </span>
              <span className="text-xs font-medium text-gray-600">
                Support A — Left
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Type">
                <SupportTypeSelect
                  value={watchedValues.supportAType}
                  onChange={(val) => setValue("supportAType", val)}
                />
              </Field>
              <Field
                label="Position"
                unit="m"
                error={errors.supportAPosition?.message}
              >
                <Input
                  error={!!errors.supportAPosition}
                  step="0.1"
                  {...register("supportAPosition", { valueAsNumber: true })}
                />
              </Field>
            </div>
          </div>

          {/* Divider */}
          <div className="border-t border-gray-100" />

          {/* Support B */}
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span
                className="w-5 h-5 rounded-full bg-blue-100 text-blue-700
                               text-[10px] font-bold flex items-center justify-center"
              >
                B
              </span>
              <span className="text-xs font-medium text-gray-600">
                Support B — Right
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Type">
                <SupportTypeSelect
                  value={watchedValues.supportBType}
                  onChange={(val) => setValue("supportBType", val)}
                />
              </Field>
              <Field
                label="Position"
                unit="m"
                error={errors.supportBPosition?.message}
              >
                <Input
                  error={!!errors.supportBPosition}
                  step="0.1"
                  {...register("supportBPosition", { valueAsNumber: true })}
                />
              </Field>
            </div>
          </div>
        </div>
      </Card>

      {/* Summary strip */}
      <div
        className="bg-white border border-gray-200 rounded-lg p-3
                      flex items-center gap-4 text-xs text-gray-500"
      >
        <div>
          <span className="text-gray-400">Section</span>{" "}
          <span className="font-medium text-gray-700">
            {watchedValues.width}×{watchedValues.depth}
          </span>
        </div>
        <div className="text-gray-200">|</div>
        <div>
          <span className="text-gray-400">Span</span>{" "}
          <span className="font-medium text-gray-700">
            {watchedValues.span}m
          </span>
        </div>
        <div className="text-gray-200">|</div>
        <div>
          <span className="text-gray-400">fcu</span>{" "}
          <span className="font-medium text-gray-700">
            {watchedValues.fcu} N/mm²
          </span>
        </div>
        <div className="text-gray-200">|</div>
        <div>
          <span className="text-gray-400">d</span>{" "}
          <span className="font-medium text-gray-700">
            {watchedValues.depth - watchedValues.cover - 8 - 10}mm
          </span>
        </div>
      </div>

      {/* Status message */}
      {runStatus === "error" && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-3">
          <p className="text-xs text-red-600">
            Calculation error — check your inputs above
          </p>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// SECTION PREVIEW SVG
// Shows a visual cross-section of the beam as the user types
// Dimensions update in real time
// ─────────────────────────────────────────────────────────────

function SectionPreview({
  width,
  depth,
  cover,
}: {
  width: number;
  depth: number;
  cover: number;
}) {
  // Scale to fit in 160×120 viewbox
  const maxW = 140;
  const maxH = 100;
  const scale = Math.min(maxW / width, maxH / depth);
  const w = width * scale;
  const h = depth * scale;
  const c = cover * scale;
  const cx = (160 - w) / 2;
  const cy = (120 - h) / 2;

  // Effective depth line position
  const dLine = cy + c + 8 * scale + 10 * scale; // cover + link + half bar

  return (
    <svg
      viewBox="0 0 160 120"
      className="w-40 h-30"
      style={{ height: "7.5rem" }}
    >
      {/* Section outline */}
      <rect
        x={cx}
        y={cy}
        width={w}
        height={h}
        fill="#f9fafb"
        stroke="#d1d5db"
        strokeWidth="1"
        rx="1"
      />

      {/* Cover zone — top */}
      <rect x={cx} y={cy} width={w} height={c} fill="#fef9c3" opacity="0.6" />

      {/* Cover zone — sides */}
      <rect x={cx} y={cy} width={c} height={h} fill="#fef9c3" opacity="0.4" />
      <rect
        x={cx + w - c}
        y={cy}
        width={c}
        height={h}
        fill="#fef9c3"
        opacity="0.4"
      />

      {/* Cover zone — bottom */}
      <rect
        x={cx}
        y={cy + h - c}
        width={w}
        height={c}
        fill="#fef9c3"
        opacity="0.6"
      />

      {/* Tension bars — bottom */}
      {[0.25, 0.5, 0.75].map((pos, i) => (
        <circle
          key={i}
          cx={cx + w * pos}
          cy={cy + h - c - 8 * scale}
          r={Math.max(3, 10 * scale)}
          fill="#1d4ed8"
          opacity="0.8"
        />
      ))}

      {/* Effective depth line */}
      <line
        x1={cx - 8}
        y1={dLine}
        x2={cx + w + 8}
        y2={dLine}
        stroke="#10b981"
        strokeWidth="0.75"
        strokeDasharray="3 2"
      />
      <text
        x={cx + w + 10}
        y={dLine + 3}
        fontSize="7"
        fill="#10b981"
        fontFamily="monospace"
      >
        d
      </text>

      {/* Dimension labels */}
      {/* Width */}
      <line
        x1={cx}
        y1={cy + h + 10}
        x2={cx + w}
        y2={cy + h + 10}
        stroke="#9ca3af"
        strokeWidth="0.5"
      />
      <text
        x={cx + w / 2}
        y={cy + h + 18}
        textAnchor="middle"
        fontSize="7"
        fill="#6b7280"
        fontFamily="monospace"
      >
        {width}
      </text>

      {/* Depth */}
      <line
        x1={cx - 10}
        y1={cy}
        x2={cx - 10}
        y2={cy + h}
        stroke="#9ca3af"
        strokeWidth="0.5"
      />
      <text
        x={cx - 14}
        y={cy + h / 2 + 3}
        textAnchor="middle"
        fontSize="7"
        fill="#6b7280"
        fontFamily="monospace"
        transform={`rotate(-90, ${cx - 14}, ${cy + h / 2 + 3})`}
      >
        {depth}
      </text>
    </svg>
  );
}
