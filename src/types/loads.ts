export type LoadType =
  | "point"
  | "udl"
  | "partial_udl"
  | "triangular"
  | "moment";

export type LoadCase = "dead" | "imposed" | "wind" | "factored";
// "factored" means the user has already applied their own factors
// "dead" | "imposed" | "wind" means we apply BS 8110 factors

export type LoadDirection = "down" | "up";

export interface PointLoad {
  id: string;
  position: number;
  magnitude: number;
  direction: LoadDirection;
  loadCase: LoadCase;
  type: "point";
  label?: "string";
}

export interface UDL {
  id: string;
  magnitude: number;
  type: "udl";
  startPosition: number;
  endPosition: number;
  direction: LoadDirection;
  loadCase: LoadCase;
  label?: string;
}

export interface TriangularLoad {
  id: string;
  type: "triangular";
  startPosition: number;
  endPosition: number;
  startMagnitude: number;
  endMagnitude: number;
  direction: LoadDirection;
  loadCase: LoadCase;
  label?: string;
}

export interface MomentLoad {
  id: string;
  type: "moment";
  position: number;
  magnitude: number;
  direction: "clockwise" | "anticlockwise";
  loadCase: LoadCase;
  label?: string;
}

export type Load = PointLoad | UDL | TriangularLoad | MomentLoad;
