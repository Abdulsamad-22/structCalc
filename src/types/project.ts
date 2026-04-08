import type { BeamInput } from "./beam";

export interface Project {
  id: string;
  name: string;
  client?: string;
  engineer?: string;
  checkedBy?: string;
  jobNumber?: string;
  createdAt: number;
  updatedAt: number;
  code: "BS8110" | "EC2";
}

// Everything belonging to one project — used for save/load
export interface ProjectData {
  project: Project;
  beams: BeamInput[];
}
