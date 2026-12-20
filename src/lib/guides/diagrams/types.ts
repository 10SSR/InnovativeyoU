export type SceneElement =
  | {
      kind: "rect";
      x: number;
      y: number;
      w: number;
      h: number;
      rx?: number;
      fill?: string;
      stroke?: string;
      strokeWidth?: number;
      dash?: number[];
      opacity?: number;
    }
  | {
      kind: "line";
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      stroke: string;
      strokeWidth?: number;
      dash?: number[];
      opacity?: number;
    }
  | {
      kind: "polyline";
      points: [number, number][];
      stroke: string;
      strokeWidth?: number;
      dash?: number[];
      opacity?: number;
    }
  | {
      kind: "circle";
      cx: number;
      cy: number;
      r: number;
      fill?: string;
      stroke?: string;
      strokeWidth?: number;
      opacity?: number;
    }
  | {
      kind: "text";
      x: number;
      y: number;
      text: string;
      size: number;
      color: string;
      weight?: "normal" | "bold";
      anchor?: "start" | "middle" | "end";
      opacity?: number;
    };

export interface DiagramScene {
  width: number;
  height: number;
  title: string;
  caption: string;
  diagramType: string;
  elements: SceneElement[];
  /** Metadata for testing & accessibility */
  meta: {
    activeWireCount: number;
    dimmedWireCount: number;
    unverifiedParts: string[];
  };
}
