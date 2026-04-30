"use client";

import { useBeamStore } from "@/src/store/beamStore";
import { useProjectStore } from "@/src/store/projectStore";
import BeamSetupForm from "../../../src/components/beam/BeamSetupForm";
import { useEffect } from "react";

export default function BeamPage() {
  const currentBeam = useBeamStore((s) => s.currentBeam);
  const newBeam = useBeamStore((s) => s.newBeam);
  const activePanel = useBeamStore((s) => s.activePanel);
  const activeProject = useProjectStore((s) => s.getActiveProject());
  const createProject = useProjectStore((s) => s.createProject);

  // On first load, create a default project and beam if none exists
  useEffect(() => {
    try {
      if (!currentBeam) {
        let projectId = activeProject?.id;
        if (!projectId) {
          const project = createProject("My First Project");
          projectId = project.id;
        }
        newBeam(projectId);
      }
    } catch (e) {
      console.error("Failed to initialise beam:", e);
    }
  }, [currentBeam]);

  if (!currentBeam) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-sm text-gray-400">Setting up...</div>
      </div>
    );
  }

  return (
    <div className="h-full overflow-auto">
      StructCalc
      {activePanel === "input" && <BeamSetupForm />}
      {activePanel === "loads" && (
        <div className="p-6 text-sm text-gray-400">
          Loads panel — coming soon
        </div>
      )}
      {activePanel === "results" && (
        <div className="p-6 text-sm text-gray-400">
          Results panel — coming soon
        </div>
      )}
      {activePanel === "design" && (
        <div className="p-6 text-sm text-gray-400">
          Design panel — coming soon
        </div>
      )}
      {activePanel === "bbs" && (
        <div className="p-6 text-sm text-gray-400">BBS panel — coming soon</div>
      )}
    </div>
  );
}
