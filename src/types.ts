export interface AnalysisResult {
  securityScore: number;
  threatLevel: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  vulnerabilities: Vulnerability[];
  dependencies: Dependency[];
  architecture: ArchitectureViolation[];
  cost: CostAnalysis;
  lineage: LineageData;
  devDNA: DevDNAData;
  // Additional properties for compatibility
  repoName?: string;
  healthScore?: number;
  bugs?: BugAlert[];
  costs?: CostItem[];
  secrets?: any[];
  securityPosture?: any;
  pentestFindings?: any[];
  summary?: string;
  decisions?: Decision[];
  lineageNodes?: LineageNode[];
  lineageLinks?: LineageLink[];
  architectureViolations?: any[];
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
  name?: string;
  type?: string;
  size?: number;
  group?: number;
  label?: string;
}

export interface LineageLink {
  source?: string;
  target?: string;
  type?: string;
  value?: number;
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

export interface BugAlert {
  id: string;
  type: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  description: string;
  file: string;
  line: number;
  fix: string;
  message?: string;
}

export interface CostItem {
  name: string;
  current: number;
  optimized: number;
  savings?: number;
}

export interface Decision {
  id: string;
  label: string;
  title?: string;
  date?: string;
  type?: string;
  author?: string;
  description?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: Date;
}

export enum EngineType {
  DASHBOARD = 'Dashboard',
  THREATHUNTER = 'ThreatHunter',
  SECUREVAULT = 'SecureVault',
  PENTEST = 'PenTest',
  DEVDNA = 'DevDNA',
  BUGPREDICTOR = 'BugPredictor',
  ARCHGUARD = 'ArchGuard',
  CLOUDCOST = 'CloudCost',
  DATALINEAGE = 'DataLineage',
  ROCKETCHAT = 'RocketChat'
}
