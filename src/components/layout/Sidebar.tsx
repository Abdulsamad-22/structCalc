"use client";

import { useBeamStore } from "@/src/store/beamStore";
import type { ActivePanel } from "@/src/store/beamStore";

interface NavItem {
  panel: ActivePanel;
  label: string;
  dot: string;
}

const navItems: NavItem[] = [
  { panel: "input", label: "Beam setup", dot: "bg-emerald-500" },
  { panel: "loads", label: "Loads", dot: "bg-blue-500" },
  { panel: "results", label: "Analysis", dot: "bg-amber-500" },
  { panel: "design", label: "Design", dot: "bg-violet-500" },
  { panel: "bbs", label: "BBS", dot: "bg-rose-500" },
];

export default function Sidebar() {
  const activePanel = useBeamStore((s) => s.activePanel);
  const setActivePanel = useBeamStore((s) => s.setActivePanel);
  const runStatus = useBeamStore((s) => s.runStatus);
  const designResult = useBeamStore((s) => s.designResult);

  return (
    <aside className="w-52 bg-gray-50 border-r border-gray-200 flex flex-col py-3">
      {/* Analysis section */}
      <div className="px-3 mb-1">
        <div
          className="text-[10px] font-medium text-gray-400 uppercase
                        tracking-wider px-2 py-1"
        >
          Design
        </div>
        {navItems.map((item) => (
          <button
            key={item.panel}
            onClick={() => setActivePanel(item.panel)}
            className={`w-full flex items-center gap-2.5 px-2 py-1.5 rounded-md
                        text-sm transition-colors text-left
                        ${
                          activePanel === item.panel
                            ? "bg-white border border-gray-200 text-gray-900 shadow-sm"
                            : "text-gray-500 hover:bg-white hover:text-gray-900"
                        }`}
          >
            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${item.dot}`} />
            {item.label}

            {/* Status indicator on design panel */}
            {item.panel === "design" && designResult && (
              <span
                className={`ml-auto text-[10px] font-medium px-1.5 py-0.5
                            rounded ${
                              designResult.status === "pass"
                                ? "bg-emerald-50 text-emerald-600"
                                : designResult.status === "warn"
                                  ? "bg-amber-50 text-amber-600"
                                  : "bg-red-50 text-red-600"
                            }`}
              >
                {designResult.status.toUpperCase()}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Divider */}
      <div className="border-t border-gray-200 mx-3 my-2" />

      {/* Run status */}
      {runStatus === "running" && (
        <div className="px-5 py-2">
          <div className="text-xs text-gray-500 flex items-center gap-2">
            <div
              className="w-3 h-3 rounded-full border-2 border-emerald-500
                            border-t-transparent animate-spin"
            />
            Calculating...
          </div>
        </div>
      )}

      {runStatus === "error" && (
        <div className="px-3">
          <div className="text-xs text-red-600 bg-red-50 rounded-md px-3 py-2">
            Calculation error — check inputs
          </div>
        </div>
      )}
    </aside>
  );
}
