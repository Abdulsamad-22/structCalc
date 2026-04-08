import { Load } from "./loads";

export type SupportType = "pin" | "roller" | "fixed";

export interface Support {
  id: string;
  position: number;
  type: SupportType;
}

export interface BeamSection {
  width: number;
  depth: number;
  cover: number;
  effectiveDepth?: number;
}

export interface BeamMaterials {
  fcu: number;
  fy: number;
}

export interface BeamInput {
  id: string;
  name: string;
  projectId: string;
  span: number;
  supports: Support[];
  loads: Load[];
  section: BeamSection;
  materials: BeamMaterials;
  code: "BS8110" | "EC2";
}

export type BeamDraft = Partial<BeamInput> & {
  id: string;
  span: number;
  supports: Support[];
  loads: Load[];
};
