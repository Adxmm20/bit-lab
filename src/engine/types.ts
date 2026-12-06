export type Bit = 0 | 1
export type GateKind = 'NOT' | 'AND' | 'OR' | 'XOR' | 'NAND' | 'NOR'
export type NodeId = string
export type Pin = { node: NodeId; pin: number }
export type Wire = { from: Pin; to: Pin } // from an output pin, to an input pin
export type CircuitNode =
  | { id: NodeId; kind: 'input'; label: string; x: number; y: number }
  | { id: NodeId; kind: 'output'; label: string; x: number; y: number }
  | { id: NodeId; kind: 'gate'; gate: GateKind; x: number; y: number }
  | { id: NodeId; kind: 'chip'; levelId: string; x: number; y: number }
export type Circuit = { nodes: CircuitNode[]; wires: Wire[] }
export type TruthRow = { in: Bit[]; out: Bit[] }
export type Spec = { inputs: string[]; outputs: string[]; rows: TruthRow[] }

/** A level id mapped to the verified reference circuit its chip nodes run. */
export type ChipMap = Record<string, Circuit>

/** Optional chip context threaded through validation and evaluation. */
export type ChipOptions = { chips?: ChipMap }
