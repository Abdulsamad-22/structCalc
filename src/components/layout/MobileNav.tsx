"use client";

import { useBeamStore } from "@/src/store/beamStore";
import type { ActivePanel } from "@/src/store/beamStore";

interface MobileNavItem {
  panel: ActivePanel;
  label: string;
  icon: string;
}

const items: MobileNavItem[] = [
  { panel: "input", label: "Setup", icon: "⊟" },
  { panel: "loads", label: "Loads", icon: "↓" },
  { panel: "results", label: "Analysis", icon: "∿" },
  { panel: "design", label: "Design", icon: "✓" },
  { panel: "bbs", label: "BBS", icon: "≡" },
];

export default function MobileNav() {
  const activePanel = useBeamStore((s) => s.activePanel);
  const setActivePanel = useBeamStore((s) => s.setActivePanel);

  return (
    <nav
      className="h-14 bg-white border-t border-gray-200 grid grid-cols-5
                    safe-area-inset-bottom"
    >
      {items.map((item) => (
        <button
          key={item.panel}
          onClick={() => setActivePanel(item.panel)}
          className={`flex flex-col items-center justify-center gap-0.5
                      transition-colors
                      ${
                        activePanel === item.panel
                          ? "text-emerald-600"
                          : "text-gray-400"
                      }`}
        >
          <span className="text-base leading-none">{item.icon}</span>
          <span className="text-[10px] leading-none">{item.label}</span>
        </button>
      ))}
    </nav>
  );
}
