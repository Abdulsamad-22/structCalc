"use client";

import { useBeamStore } from "@/src/store/beamStore";
import { useProjectStore } from "@/src/store/projectStore";

export default function Topbar() {
  const currentBeam = useBeamStore((s) => s.currentBeam);
  const runStatus = useBeamStore((s) => s.runStatus);
  const runDesign = useBeamStore((s) => s.runDesign);
  const runAnalysis = useBeamStore((s) => s.runAnalysis);
  const activeProject = useProjectStore((s) => s.getActiveProject());

  return (
    <header className="h-12 bg-white border-b border-gray-200 flex items-center px-4 gap-3">
      {/* Logo */}
      <div className="flex items-center gap-2 w-52 shrink-0">
        <div className="w-6 h-6 rounded-md bg-emerald-600 flex items-center justify-center">
          <svg viewBox="0 0 14 14" fill="none" className="w-3.5 h-3.5">
            <rect x="1" y="6" width="12" height="2.5" rx="1" fill="white" />
            <line
              x1="3"
              y1="2"
              x2="3"
              y2="6"
              stroke="white"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <line
              x1="11"
              y1="2"
              x2="11"
              y2="6"
              stroke="white"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <circle cx="3" cy="9.5" r="1.5" fill="white" />
            <circle cx="11" cy="9.5" r="1.5" fill="white" />
          </svg>
        </div>
        <div>
          <div className="text-sm font-medium leading-none">StructCalc</div>
          <div className="text-[10px] text-gray-400 leading-none mt-0.5">
            BS 8110
          </div>
        </div>
      </div>

      {/* Breadcrumb */}
      <div className="flex items-center gap-1.5 text-sm text-gray-500 flex-1 min-w-0">
        {activeProject && (
          <>
            <span className="truncate">{activeProject.name}</span>
            <span className="text-gray-300">›</span>
          </>
        )}
        <span className="text-gray-900 font-medium truncate">
          {currentBeam?.name ?? "No beam selected"}
        </span>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-2 shrink-0">
        <span className="text-[10px] font-medium px-2 py-1 rounded bg-emerald-50 text-emerald-700">
          BS 8110
        </span>

        <button
          onClick={runAnalysis}
          disabled={!currentBeam || runStatus === "running"}
          className="text-xs px-3 py-1.5 rounded-md border border-gray-200
                     text-gray-700 hover:bg-gray-50 disabled:opacity-40
                     disabled:cursor-not-allowed transition-colors"
        >
          Analyse
        </button>

        <button
          onClick={runDesign}
          disabled={!currentBeam || runStatus === "running"}
          className="text-xs px-3 py-1.5 rounded-md bg-emerald-600
                     text-white hover:bg-emerald-700 disabled:opacity-40
                     disabled:cursor-not-allowed transition-colors font-medium"
        >
          {runStatus === "running" ? "Running..." : "Run design"}
        </button>
      </div>
    </header>
  );
}
