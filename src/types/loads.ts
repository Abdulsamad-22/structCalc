export type LoadType =
  | "point"
  | "udl"
  | "partial_udl"
  | "triangular"
  | "moment";

export type LoadDirection = "down" | "up";

export interface PointLoad {
  id: string;
  position: number;
  magnitude: number;
  direction: LoadDirection;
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
  label?: string;
}

export interface MomentLoad {
  id: string;
  type: "moment";
  position: number;
  magnitude: number;
  direction: "clockwise" | "anticlockwise";
  label?: string;
}

export type Load = PointLoad | UDL | TriangularLoad | MomentLoad;
