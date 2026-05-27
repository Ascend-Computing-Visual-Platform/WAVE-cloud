export type ModeTool = "move" | "pan" | "polygon";

export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface CompletedPolygon {
  id: string;
  points: Point[];
  labelName: string;
  labelColor: string;
}

export type ResizeHandle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";

export type ImageStatus = "idle" | "loading" | "loaded" | "error" | "timeout";

export const MIN_BBOX_SIZE = 8;
export const HANDLE_VISUAL = 7;
export const HANDLE_HIT = 12;
export const CLOSE_THRESHOLD = 12;
export const ZOOM_STEP = 1.25;
export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 10;

export const HANDLE_CURSORS: Record<ResizeHandle, string> = {
  nw: "nwse-resize",
  n: "ns-resize",
  ne: "nesw-resize",
  e: "ew-resize",
  se: "nwse-resize",
  s: "ns-resize",
  sw: "nesw-resize",
  w: "ew-resize",
};
