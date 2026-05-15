export type DslNodeType = "Input" | "Conv2d" | "Relu" | "Pool" | "Output";

export type DslNode = {
  id: string;
  type: DslNodeType;
  params: Record<string, string | number | boolean>;
};

export type DslEdge = {
  id: string;
  source: string;
  target: string;
};

export type DslDocument = {
  version: 1;
  nodes: DslNode[];
  edges: DslEdge[];
};
