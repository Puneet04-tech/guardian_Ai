export interface AnalysisResult {
  securityScore: number;
  threatLevel: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  vulnerabilities: Vulnerability[];
  dependencies: Dependency[];
  architecture: ArchitectureViolation[];
  cost: CostAnalysis;
  lineage: LineageData;
  devDNA: DevDNAData;
}

export interface Vulnerability {
  id: string;
  type: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  description: string;
  file: string;
  line: number;
  cwe: string;
  fix: string;
}

export interface Dependency {
  name: string;
  current: string;
  latest: string;
  license: string;
  vulnerabilities: number;
}

export interface ArchitectureViolation {
  type: string;
  file: string;
  description: string;
  severity: 'HIGH' | 'MEDIUM' | 'LOW';
}

export interface CostAnalysis {
  total: number;
  breakdown: { [key: string]: number };
  trend: 'increasing' | 'stable' | 'decreasing';
  savings: number;
}

export interface LineageData {
  nodes: LineageNode[];
  links: LineageLink[];
}

export interface LineageNode {
  id: string;
  name: string;
  type: string;
  size: number;
}

export interface LineageLink {
  source: string;
  target: string;
  type: string;
}

export interface DevDNAData {
  contributors: Contributor[];
  hotspots: Hotspot[];
  complexity: number;
  velocity: number;
}

export interface Contributor {
  name: string;
  commits: number;
  expertise: string[];
}

export interface Hotspot {
  file: string;
  changes: number;
  complexity: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: Date;
}
