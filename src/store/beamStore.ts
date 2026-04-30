// Manages:
//   - Current beam input (section, materials, loads, supports)
//   - Analysis results (reactions, SFD, BMD)
//   - Design results (reinforcement, checks)
//   - UI state (active panel, loading, errors)
//
// The store is the single source of truth for everything
// on the beam design page. Components never hold their own
// copies of beam data — they always read from here.

import type { BeamInput, BeamDesignResult, Load, Support } from "../types";
import {
  SFDResult,
  BMDResult,
  ReactionCalculation,
  DeflectionResult,
} from "../engine/beam";
import { persist } from "zustand/middleware";
import { create } from "zustand";

// SECTION 1 — UI STATE TYPES

// Which panel is currently visible on mobile
// On desktop all panels are visible simultaneously
export type ActivePanel =
  | "input" // section and materials form
  | "loads" // load input and beam canvas
  | "results" // SFD, BMD, reactions
  | "design" // reinforcement and code checks
  | "bbs"; // bar bending schedule

// Status of the analysis/design run
export type RunStatus =
  | "idle" // no results yet
  | "running" // calculation in progress
  | "complete" // results ready
  | "error"; // something went wrong

// SECTION 2 — STORE STATE SHAPE

interface BeamState {
  // Current beam input
  // The beam the engineer is currently working on
  currentBeam: BeamInput | null;

  // Analysis results
  // Populated after running analysis
  reactionResult: ReactionCalculation | null;
  sfdResult: SFDResult | null;
  bmdResult: BMDResult | null;
  deflectionResult: DeflectionResult | null;

  // Design result
  designResult: BeamDesignResult | null;

  // UI state
  activePanel: ActivePanel;
  runStatus: RunStatus;
  errorMessage: string | null;

  // Whether the design has unsaved changes
  isDirty: boolean;
}

// SECTION 3 — STORE ACTIONS

interface BeamActions {
  // Create a new blank beam
  newBeam: (projectId: string) => void;

  // Load an existing beam into the store
  loadBeam: (beam: BeamInput) => void;

  // Update section properties
  updateSection: (section: Partial<BeamInput["section"]>) => void;

  // Update material properties
  updateMaterials: (materials: Partial<BeamInput["materials"]>) => void;

  // Update span
  updateSpan: (span: number) => void;

  // Update beam name
  updateName: (name: string) => void;

  // Support management
  addSupport: (support: Support) => void;
  updateSupport: (id: string, updates: Partial<Support>) => void;
  removeSupport: (id: string) => void;

  // Load management

  addLoad: (load: Load) => void;
  updateLoad: (id: string, updates: Partial<Load>) => void;
  removeLoad: (id: string) => void;
  clearLoads: () => void;

  // Analysis and design

  // Run full analysis — reactions, SFD, BMD, deflection
  runAnalysis: () => Promise<void>;

  // Run full design — analysis + BS 8110 design
  runDesign: () => Promise<void>;

  // Clear all results
  clearResults: () => void;

  // UI state

  setActivePanel: (panel: ActivePanel) => void;
  setError: (message: string | null) => void;
  clearError: () => void;

  reset: () => void;
}

// SECTION 4 — DEFAULT BEAM
// Used when creating a new beam — sensible defaults
// that an engineer would typically start with

function createDefaultBeam(projectId: string): BeamInput {
  return {
    id: crypto.randomUUID(),
    name: "New Beam",
    projectId,
    span: 6,
    supports: [
      { id: crypto.randomUUID(), position: 0, type: "pin" },
      { id: crypto.randomUUID(), position: 6, type: "roller" },
    ],
    loads: [],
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

// SECTION 5 — INITIAL STATE

const initialState: BeamState = {
  currentBeam: null,
  reactionResult: null,
  sfdResult: null,
  bmdResult: null,
  deflectionResult: null,
  designResult: null,
  activePanel: "input",
  runStatus: "idle",
  errorMessage: null,
  isDirty: false,
};

// SECTION 6 - STORE CREATION

export const useBeamStore = create<BeamState & BeamActions>()(
  persist(
    (set, get) => ({
      ...initialState,

      // Beam setup

      newBeam: (projectId) => {
        set({
          currentBeam: createDefaultBeam(projectId),
          reactionResult: null,
          sfdResult: null,
          bmdResult: null,
          deflectionResult: null,
          designResult: null,
          runStatus: "idle",
          errorMessage: null,
          isDirty: false,
        });
      },

      loadBeam: (beam) => {
        set({
          currentBeam: beam,
          reactionResult: null,
          sfdResult: null,
          bmdResult: null,
          deflectionResult: null,
          designResult: null,
          runStatus: "idle",
          errorMessage: null,
          isDirty: false,
        });
      },

      updateSection: (section) => {
        const current = get().currentBeam;
        if (!current) return;
        set({
          currentBeam: {
            ...current,
            section: { ...current.section, ...section },
          },
          isDirty: true,
          // Clear results when input changes
          reactionResult: null,
          sfdResult: null,
          bmdResult: null,
          deflectionResult: null,
          designResult: null,
          runStatus: "idle",
        });
      },

      updateMaterials: (materials) => {
        const current = get().currentBeam;
        if (!current) return;
        set({
          currentBeam: {
            ...current,
            materials: { ...current.materials, ...materials },
          },
          isDirty: true,
          reactionResult: null,
          sfdResult: null,
          bmdResult: null,
          deflectionResult: null,
          designResult: null,
          runStatus: "idle",
        });
      },

      updateSpan: (span) => {
        const current = get().currentBeam;
        if (!current) return;
        set({
          currentBeam: { ...current, span },
          isDirty: true,
          reactionResult: null,
          sfdResult: null,
          bmdResult: null,
          deflectionResult: null,
          designResult: null,
          runStatus: "idle",
        });
      },

      updateName: (name) => {
        const current = get().currentBeam;
        if (!current) return;
        set({
          currentBeam: { ...current, name },
          isDirty: true,
        });
      },

      // Support management

      addSupport: (support) => {
        const current = get().currentBeam;
        if (!current) return;
        set({
          currentBeam: {
            ...current,
            supports: [...current.supports, support],
          },
          isDirty: true,
          reactionResult: null,
          sfdResult: null,
          bmdResult: null,
          deflectionResult: null,
          designResult: null,
          runStatus: "idle",
        });
      },

      updateSupport: (id, updates) => {
        const current = get().currentBeam;
        if (!current) return;
        set({
          currentBeam: {
            ...current,
            supports: current.supports.map((s) =>
              s.id === id ? { ...s, ...updates } : s,
            ),
          },
          isDirty: true,
          reactionResult: null,
          sfdResult: null,
          bmdResult: null,
          deflectionResult: null,
          designResult: null,
          runStatus: "idle",
        });
      },

      removeSupport: (id) => {
        const current = get().currentBeam;
        if (!current) return;
        set({
          currentBeam: {
            ...current,
            supports: current.supports.filter((s) => s.id !== id),
          },
          isDirty: true,
          reactionResult: null,
          sfdResult: null,
          bmdResult: null,
          deflectionResult: null,
          designResult: null,
          runStatus: "idle",
        });
      },

      // Load management

      addLoad: (load) => {
        const current = get().currentBeam;
        if (!current) return;
        set({
          currentBeam: {
            ...current,
            loads: [...current.loads, load],
          },
          isDirty: true,
          reactionResult: null,
          sfdResult: null,
          bmdResult: null,
          deflectionResult: null,
          designResult: null,
          runStatus: "idle",
        });
      },

      updateLoad: (id, updates) => {
        const current = get().currentBeam;
        if (!current) return;
        set({
          currentBeam: {
            ...current,
            loads: current.loads.map((l) =>
              l.id === id ? ({ ...l, ...updates } as Load) : l,
            ),
          },
          isDirty: true,
          reactionResult: null,
          sfdResult: null,
          bmdResult: null,
          deflectionResult: null,
          designResult: null,
          runStatus: "idle",
        });
      },

      removeLoad: (id) => {
        const current = get().currentBeam;
        if (!current) return;
        set({
          currentBeam: {
            ...current,
            loads: current.loads.filter((l) => l.id !== id),
          },
          isDirty: true,
          reactionResult: null,
          sfdResult: null,
          bmdResult: null,
          deflectionResult: null,
          designResult: null,
          runStatus: "idle",
        });
      },

      clearLoads: () => {
        const current = get().currentBeam;
        if (!current) return;
        set({
          currentBeam: { ...current, loads: [] },
          isDirty: true,
          reactionResult: null,
          sfdResult: null,
          bmdResult: null,
          deflectionResult: null,
          designResult: null,
          runStatus: "idle",
        });
      },

      // Analysis

      runAnalysis: async () => {
        const current = get().currentBeam;
        if (!current) {
          set({ errorMessage: "No beam to analyse" });
          return;
        }

        set({ runStatus: "running", errorMessage: null });

        try {
          // Dynamic imports keep the engine out of the initial bundle
          // The engine is only loaded when the engineer hits Run
          const { calculateReactions } =
            await import("../engine/beam/reactions");
          const { buildSFD } = await import("../engine/beam/shear");
          const { buildBMD } = await import("../engine/beam/moment");
          const { checkDeflection, calculateEffectiveDepth } =
            await import("../engine/beam/deflection");

          // Run the analysis chain
          const reactionResult = calculateReactions(current);
          const sfdResult = buildSFD(current, reactionResult.results);
          const bmdResult = buildBMD(
            current,
            reactionResult.results,
            sfdResult.zeroCrossings,
          );

          // Deflection check needs steel areas — use estimates
          // until full design is run
          const d = calculateEffectiveDepth(
            current.section.depth,
            current.section.cover,
            8,
            20,
          );

          // Rough As estimate for deflection check
          // = M / (0.87 × fy × 0.9d)
          const momentNmm = bmdResult.maxSaggingMoment * 1e6;
          const asEstimate = Math.max(
            momentNmm / (0.87 * current.materials.fy * 0.9 * d),
            current.section.width * current.section.depth * 0.0013,
          );

          const deflectionResult = checkDeflection(
            current,
            bmdResult.maxSaggingMoment,
            asEstimate,
            asEstimate * 1.1, // assume 10% more provided than required
            8,
            20,
            "simply_supported",
          );

          set({
            reactionResult,
            sfdResult,
            bmdResult,
            deflectionResult,
            runStatus: "complete",
            isDirty: false,
          });
        } catch (error) {
          set({
            runStatus: "error",
            errorMessage:
              error instanceof Error
                ? error.message
                : "An unexpected error occurred",
          });
        }
      },

      runDesign: async () => {
        const current = get().currentBeam;
        if (!current) {
          set({ errorMessage: "No beam to design" });
          return;
        }

        set({ runStatus: "running", errorMessage: null });

        try {
          const { calculateReactions } =
            await import("../engine/beam/reactions");
          const { buildSFD } = await import("../engine/beam/shear");
          const { buildBMD } = await import("../engine/beam/moment");
          const { designBeam } = await import("../engine/beam/design");

          // Run full analysis chain
          const reactionResult = calculateReactions(current);
          const sfdResult = buildSFD(current, reactionResult.results);
          const bmdResult = buildBMD(
            current,
            reactionResult.results,
            sfdResult.zeroCrossings,
          );

          // Run BS 8110 design
          const designResult = designBeam(
            current,
            reactionResult.results,
            sfdResult,
            bmdResult,
          );

          set({
            reactionResult,
            sfdResult,
            bmdResult,
            designResult,
            runStatus: "complete",
            activePanel: "design",
            isDirty: false,
          });
        } catch (error) {
          set({
            runStatus: "error",
            errorMessage:
              error instanceof Error
                ? error.message
                : "An unexpected error occurred",
          });
        }
      },

      clearResults: () => {
        set({
          reactionResult: null,
          sfdResult: null,
          bmdResult: null,
          deflectionResult: null,
          designResult: null,
          runStatus: "idle",
          errorMessage: null,
        });
      },

      // UI state

      setActivePanel: (panel) => set({ activePanel: panel }),

      setError: (message) => set({ errorMessage: message }),

      clearError: () => set({ errorMessage: null }),

      // Reset

      reset: () => set(initialState),
    }),
    {
      name: "structcalc-beam",
      // Only persist the beam input — not results
      // Results are recalculated on demand
      // This keeps storage small and results always fresh
      partialize: (state) => ({
        currentBeam: state.currentBeam,
        activePanel: state.activePanel,
      }),
    },
  ),
);
