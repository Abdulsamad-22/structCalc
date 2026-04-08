export type CheckStatus = "pass" | "warn" | "fail" | "unchecked";

// A single code check — every check the engine runs produces one of these
export interface CodeCheck {
  status: CheckStatus;
  utilisation: number; // ratio — 0.85 means 85% of limit used
  // > 1.0 means the check has failed
  computed: number; // the value the engine calculated
  limit: number; // the limit from BS 8110
  unit: string; // "kN·m", "kN", "mm", "mm²" etc
  message: string; // human readable result e.g. "M = 156.9 kN·m < Mu = 201.3 kN·m"
  clause: string; // BS 8110 clause reference e.g. "BS 8110-1:1997 Cl. 3.4.4.4"
}

// A single point on the beam for diagram plotting
export interface DiagramPoint {
  x: number; // position along beam in metres
  shear: number;
  moment: number;
  deflection: number;
}

// Reaction at each support
export interface ReactionResult {
  supportId: string;
  position: number;
  vertical: number;
  horizontal: number;
  moment: number;
}

// Reinforcement design
export interface ReinforcementResult {
  // Bottom steel (tension for sagging beam)
  asRequired: number;
  asProvided: number;
  barsBottom: string;

  // Top steel (compression / hogging)
  asTopRequired: number;
  asTopProvided: number;
  barsTop: string;

  // Shear links / stellrope
  linksRequired: number;
  linksProvided: string; // e.g. "Y8@175"

  // Checks
  minSteel: boolean; // As > As,min per BS 8110 Table 3.25
  maxSteel: boolean;
}

// The full result of running a beam design
export interface BeamDesignResult {
  beamId: string;
  timestamp: number;
  status: CheckStatus;

  reactions: ReactionResult[];
  diagram: DiagramPoint[];

  // Key values pulled out for the results panel
  maxSaggingMoment: number;
  maxHoggingMoment: number; // kN·m — for continuous beams later
  maxShear: number;
  maxDeflection: number;

  reinforcement: ReinforcementResult;

  // Every individual code check
  checks: {
    bendingCapacity: CodeCheck;
    shearCapacity: CodeCheck;
    deflection: CodeCheck;
    cracking: CodeCheck;
    minReinforcement: CodeCheck;
    maxReinforcement: CodeCheck;
    neutralAxis: CodeCheck; // x/d ≤ 0.5 per BS 8110 Cl. 3.4.4.4
  };
}
