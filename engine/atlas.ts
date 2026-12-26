/**
 * Codebase atlas: explains how a project fits together.
 *
 * Built on top of the code map (engine/codemap.ts) with plain rules, so it
 * works without a key:
 *   - architecture: files grouped in layers, layer links and upward imports
 *   - environment variables used in code, checked against .env.example
 *   - change impact: which files and routes depend on one file
 *   - reading tour: the order to read the files in
 *   - brief: a Markdown summary of the whole loaded set
 */

import {
  buildCodeMap,
  languageOf,
  type CodeMap,
  type SourceFile,
} from './codemap.ts';
import { countLabel } from '../lib/format.ts';

/* ------------------------------------------------------------------ layers */

export type LayerId = 'ui' | 'api' | 'domain' | 'data' | 'config' | 'test' | 'docs' | 'other';

export const LAYER_INFO: Record<LayerId, { label: string; short: string; hint: string }> = {
  ui: { label: 'Interface', short: 'UI', hint: 'screens, components and styles' },
  api: { label: 'API and routes', short: 'API', hint: 'request handlers and entry points' },
  domain: { label: 'Domain logic', short: 'Logic', hint: 'services, engines, helpers and shared code' },
  data: { label: 'Data', short: 'Data', hint: 'models, queries, schemas and storage' },
  config: { label: 'Config and build', short: 'Config', hint: 'manifests, build config, CI and env files' },
  test: { label: 'Tests', short: 'Test', hint: 'tests, fixtures and end-to-end scripts' },
  docs: { label: 'Docs', short: 'Docs', hint: 'readme, markdown and written guides' },
  other: { label: 'Other', short: 'Other', hint: 'files outside these groups' },
};

const CODE_LANGUAGES = new Set([
  'TypeScript', 'JavaScript', 'Python', 'Go', 'Java', 'Kotlin', 'Ruby', 'PHP', 'C#', 'C', 'C++', 'Rust',
  'Swift', 'Shell', 'SQL',
]);

const TEST_PARTS = new Set([
  '__tests__', 'test', 'tests', 'spec', 'specs', 'e2e', 'cypress', 'playwright', '__mocks__', 'fixtures', 'fixture',
]);

const API_PARTS = new Set([
  'api', 'route', 'routes', 'router', 'routers', 'controller', 'controllers', 'handler', 'handlers',
  'endpoint', 'endpoints', 'resolver', 'resolvers', 'graphql', 'middleware', 'middlewares', 'blueprints',
]);

const DATA_PARTS = new Set([
  'model', 'models', 'entity', 'entities', 'db', 'database', 'migration', 'migrations', 'repository',
  'repositories', 'repo', 'repos', 'schema', 'schemas', 'prisma', 'seed', 'seeds', 'store', 'stores',
  'storage', 'dao', 'queries', 'persistence',
]);

const UI_PARTS = new Set([
  'component', 'components', 'view', 'views', 'screen', 'screens', 'page', 'pages', 'ui', 'styles',
  'templates', 'layouts', 'widgets', 'public',
]);

const DOMAIN_PARTS = new Set([
  'service', 'services', 'lib', 'libs', 'util', 'utils', 'helper', 'helpers', 'engine', 'engines', 'core',
  'domain', 'modules', 'business', 'logic', 'hooks', 'context', 'providers', 'workers', 'jobs', 'actions',
]);

const CONFIG_BASES = new Set([
  '.env.example', '.env.sample', '.env.template', '.dockerignore', '.editorconfig', '.gitignore',
  '.npmrc', '.nvmrc', 'cargo.toml', 'composer.json', 'docker-compose.yml', 'docker-compose.yaml',
  'dockerfile', 'gemfile', 'go.mod', 'go.sum', 'justfile', 'makefile', 'package.json', 'pipfile',
  'pom.xml', 'procfile', 'pyproject.toml', 'requirements.txt', 'tsconfig.json', 'jsconfig.json',
]);

const CONFIG_EXT = new Set(['json', 'yml', 'yaml', 'toml', 'ini', 'env', 'tf', 'tfvars', 'properties', 'lock']);
const DOC_EXT = new Set(['md', 'mdx', 'txt', 'rst', 'adoc']);
const UI_EXT = new Set(['tsx', 'jsx', 'vue', 'svelte', 'css', 'scss', 'sass', 'less', 'html', 'htm']);

/** Group one file into a layer from its path, extension and (optional) route use. */
export const layerOf = (name: string, hasRoutes = false): LayerId => {
  const lower = name.replace(/\\/g, '/').toLowerCase();
  const parts = lower.split('/').filter(Boolean);
  const base = parts[parts.length - 1] || lower;
  const ext = base.includes('.') ? base.slice(base.lastIndexOf('.') + 1) : '';
  const language = languageOf(name);

  if (
    parts.some((part) => TEST_PARTS.has(part)) ||
    /\.(test|spec)\.[a-z0-9]+$/i.test(base) ||
    /^test_.+\.[a-z0-9]+$/i.test(base) ||
    /_(test|spec)\.[a-z0-9]+$/i.test(base) ||
    /(tests?|spec)\.(java|kt|cs)$/i.test(base)
  ) {
    return 'test';
  }

  if (
    DOC_EXT.has(ext) ||
    parts.some((part) => part === 'docs' || part === 'documentation') ||
    /^(readme|changelog|license|contributing|authors|notice)(\.|$)/i.test(base)
  ) {
    return 'docs';
  }

  if (
    CONFIG_BASES.has(base) ||
    CONFIG_EXT.has(ext) ||
    parts.includes('.github') ||
    parts.some((part) => part === 'config' || part === 'configs') ||
    /^(vite|webpack|rollup|next|nuxt|astro|svelte|tailwind|postcss|babel|jest|vitest|eslint|playwright|cypress|karma|remix|electron)\.config\./i.test(base) ||
    /^(tsconfig|jsconfig)\..*\.json$/i.test(base) ||
    /^dockerfile/i.test(base) ||
    /^docker-compose/i.test(base) ||
    /^(constants?|settings?|env)\.[a-z0-9]+$/i.test(base)
  ) {
    return 'config';
  }

  if (
    hasRoutes ||
    parts.some((part) => API_PARTS.has(part)) ||
    /(^|\/)pages\/api\//i.test(lower) ||
    /(^|\/)app\/api\/.*route\.[a-z0-9]+$/i.test(lower) ||
    /(routes?|controllers?|handlers?|endpoints?|resolvers?|blueprints?)\.[a-z0-9]+$/i.test(base) ||
    ['urls.py', 'wsgi.py', 'asgi.py'].includes(base)
  ) {
    return 'api';
  }

  if (
    UI_EXT.has(ext) ||
    parts.some((part) => UI_PARTS.has(part)) ||
    /\.(component|page|screen|view|layout|widget)\.[a-z0-9]+$/i.test(base)
  ) {
    return 'ui';
  }

  if (
    parts.some((part) => DATA_PARTS.has(part)) ||
    /(model|entity|schema|migration|repository|store|dao|database|db)\.[a-z0-9]+$/i.test(base)
  ) {
    return 'data';
  }

  if (CODE_LANGUAGES.has(language) || parts.some((part) => DOMAIN_PARTS.has(part))) {
    return 'domain';
  }

  return 'other';
};

export interface LayerRow {
  id: LayerId;
  label: string;
  short: string;
  hint: string;
  files: number;
  lines: number;
  inbound: number;
  outbound: number;
}

export interface LayerLink {
  from: LayerId;
  to: LayerId;
  count: number;
  sample: { from: string; to: string }[];
}

export interface LayerViolation {
  from: LayerId;
  to: LayerId;
  reason: string;
  count: number;
  edges: { from: string; to: string }[];
}

export interface EnvVar {
  name: string;
  usages: number;
  files: string[];
  first: { file: string; line: number };
  secretLike: boolean;
  documented: boolean | null;
}

export interface EnvInventory {
  vars: EnvVar[];
  exampleFile: string | null;
  documentedCount: number;
  undocumentedCount: number;
}

export interface ArchitectureReport {
  layers: LayerRow[];
  links: LayerLink[];
  sameLayer: number;
  violations: LayerViolation[];
  env: EnvInventory;
}

const VIOLATION_RULES: { from: LayerId; to: LayerId; reason: string }[] = [
  { from: 'data', to: 'ui', reason: 'Data code imports screen code. Shared parts belong in the domain layer.' },
  { from: 'data', to: 'api', reason: 'Data code imports a request handler. Handlers should call the data layer, not the reverse.' },
  { from: 'domain', to: 'ui', reason: 'Logic imports screen code. Screens should call logic, not the reverse.' },
  { from: 'domain', to: 'api', reason: 'Logic imports a request handler. Handlers should call logic, not the reverse.' },
  { from: 'config', to: 'ui', reason: 'Config imports screen code.' },
  { from: 'config', to: 'api', reason: 'Config imports a request handler.' },
  { from: 'config', to: 'domain', reason: 'Config imports app logic.' },
  { from: 'config', to: 'data', reason: 'Config imports data access code.' },
];

/* ------------------------------------------------------ environment variables */

const CODE_ENV_LANGUAGES = new Set(['TypeScript', 'JavaScript', 'Python', 'Go', 'Java', 'Kotlin', 'Ruby', 'PHP', 'C#']);

const ENV_PATTERNS: RegExp[] = [
  /process\.env\.([A-Za-z_][A-Za-z0-9_]*)/g,
  /process\.env\[\s*['"`]([A-Za-z_][A-Za-z0-9_]*)['"`]\s*\]/g,
  /import\.meta\.env\.([A-Za-z_][A-Za-z0-9_]*)/g,
  /os\.environ(?:\.get)?\s*[\[(]\s*['"]([A-Za-z_][A-Za-z0-9_]*)['"]/g,
  /os\.getenv\(\s*['"]([A-Za-z_][A-Za-z0-9_]*)['"]/g,
  /os\.Getenv\(\s*"([A-Za-z_][A-Za-z0-9_]*)"/g,
  /System\.getenv\(\s*"([A-Za-z_][A-Za-z0-9_]*)"/g,
  /\bENV\[\s*['"]([A-Za-z_][A-Za-z0-9_]*)['"]\s*\]/g,
  /(?<!\.)\bgetenv\(\s*['"]([A-Za-z_][A-Za-z0-9_]*)['"]/g,
];

const ENV_BUILTINS = new Set(['MODE', 'DEV', 'PROD', 'SSR', 'BASE_URL']);
const SECRET_LIKE = /SECRET|TOKEN|PASSWORD|PASSWD|PASSPHRASE|PRIVATE|CREDENTIAL|API_?KEY|ACCESS_?KEY|AUTH|DSN|DATABASE_URL|CONNECTION_STRING|SIGNING|WEBHOOK/i;

const isEnvExample = (name: string) => /(^|\/)\.env\.(example|sample|template|dist)$/i.test(name.replace(/\\/g, '/'));

const exampleEnvNames = (files: SourceFile[]): { file: string | null; names: Set<string> } => {
  const example = files.find((file) => /(^|\/)\.env\.example$/i.test(file.name)) ||
    files.find((file) => isEnvExample(file.name));
  if (!example) return { file: null, names: new Set() };
  const names = new Set<string>();
  example.content.split(/\r?\n/).forEach((line) => {
    const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/);
    if (m) names.add(m[1]);
  });
  return { file: example.name, names };
};

export const envInventory = (files: SourceFile[]): EnvInventory => {
  const { file: exampleFile, names: documentedNames } = exampleEnvNames(files);
  const vars = new Map<string, EnvVar>();

  for (const file of files) {
    if (isEnvExample(file.name)) continue;
    if (!CODE_ENV_LANGUAGES.has(languageOf(file.name))) continue;

    file.content.split(/\r?\n/).forEach((text, index) => {
      for (const pattern of ENV_PATTERNS) {
        pattern.lastIndex = 0;
        let m: RegExpExecArray | null;
        while ((m = pattern.exec(text))) {
          const name = m[1];
          if (!name || ENV_BUILTINS.has(name)) continue;
          const entry = vars.get(name) || {
            name,
            usages: 0,
            files: [],
            first: { file: file.name, line: index + 1 },
            secretLike: SECRET_LIKE.test(name),
            documented: exampleFile ? documentedNames.has(name) : null,
          };
          entry.usages += 1;
          if (!entry.files.includes(file.name)) entry.files.push(file.name);
          vars.set(name, entry);
        }
      }
    });
  }

  const list = [...vars.values()].sort((a, b) => {
    const undoc = Number(a.documented === false) - Number(b.documented === false);
    if (undoc !== 0) return -undoc;
    const secret = Number(b.secretLike) - Number(a.secretLike);
    if (secret !== 0) return secret;
    return a.name.localeCompare(b.name);
  });

  return {
    vars: list,
    exampleFile,
    documentedCount: list.filter((v) => v.documented === true).length,
    undocumentedCount: list.filter((v) => v.documented === false).length,
  };
};

/* --------------------------------------------------------------- architecture */

export const analyzeArchitecture = (files: SourceFile[], map: CodeMap = buildCodeMap(files)): ArchitectureReport => {
  const routesInFile = new Set(map.routes.map((route) => route.file));
  const layerOfFile = new Map<string, LayerId>();
  const linesOfFile = new Map<string, number>();

  for (const file of files) {
    layerOfFile.set(file.name, layerOf(file.name, routesInFile.has(file.name)));
    linesOfFile.set(file.name, file.content.split(/\r?\n/).length);
  }

  const rows = new Map<LayerId, LayerRow>();
  for (const [id, info] of Object.entries(LAYER_INFO) as [LayerId, typeof LAYER_INFO[LayerId]][]) {
    rows.set(id, { id, ...info, files: 0, lines: 0, inbound: 0, outbound: 0 });
  }

  for (const file of files) {
    const layer = layerOfFile.get(file.name) || 'other';
    const row = rows.get(layer)!;
    row.files += 1;
    row.lines += linesOfFile.get(file.name) || 0;
  }

  const linkMap = new Map<string, LayerLink>();
  const violationMap = new Map<string, LayerViolation>();
  let sameLayer = 0;

  for (const edge of map.edges) {
    const from = layerOfFile.get(edge.from);
    const to = layerOfFile.get(edge.to);
    if (!from || !to) continue;

    const outRow = rows.get(from);
    const inRow = rows.get(to);
    if (outRow) outRow.outbound += 1;
    if (inRow) inRow.inbound += 1;

    if (from === to) {
      sameLayer += 1;
      continue;
    }

    const key = `${from}->${to}`;
    const link = linkMap.get(key) || { from, to, count: 0, sample: [] };
    link.count += 1;
    if (link.sample.length < 3) link.sample.push({ from: edge.from, to: edge.to });
    linkMap.set(key, link);

    const rule = VIOLATION_RULES.find((item) => item.from === from && item.to === to);
    if (rule) {
      const group = violationMap.get(key) || { from, to, reason: rule.reason, count: 0, edges: [] };
      group.count += 1;
      if (group.edges.length < 6) group.edges.push({ from: edge.from, to: edge.to });
      violationMap.set(key, group);
    }
  }

  return {
    layers: [...rows.values()].filter((row) => row.files > 0),
    links: [...linkMap.values()].sort((a, b) => b.count - a.count || a.from.localeCompare(b.from)),
    sameLayer,
    violations: [...violationMap.values()].sort((a, b) => b.count - a.count),
    env: envInventory(files),
  };
};

/* --------------------------------------------------------------- change impact */

export interface ImpactDependent {
  file: string;
  depth: number;
  layer: LayerId;
}

export interface ImpactReport {
  file: string;
  layer: LayerId;
  direct: string[];
  dependents: ImpactDependent[];
  imports: string[];
  routes: { file: string; line: number; method: string; path: string }[];
  tests: string[];
  risk: 'low' | 'medium' | 'high';
  riskScore: number;
  summary: string;
}

/** Files, routes and tests that a change in one file can touch. */
export const changeImpact = (
  files: SourceFile[],
  fileName: string,
  map: CodeMap = buildCodeMap(files)
): ImpactReport | null => {
  const target = files.find((file) => file.name === fileName);
  if (!target) return null;

  const routesInFile = new Set(map.routes.map((route) => route.file));
  const layerCache = new Map<string, LayerId>();
  const layerFor = (name: string) => {
    if (!layerCache.has(name)) layerCache.set(name, layerOf(name, routesInFile.has(name)));
    return layerCache.get(name)!;
  };

  const reverse = new Map<string, string[]>();
  const forward = new Map<string, string[]>();
  for (const edge of map.edges) {
    const incoming = reverse.get(edge.to) || [];
    incoming.push(edge.from);
    reverse.set(edge.to, incoming);
    const outgoing = forward.get(edge.from) || [];
    outgoing.push(edge.to);
    forward.set(edge.from, outgoing);
  }

  const depth = new Map<string, number>();
  const queue: string[] = [fileName];
  depth.set(fileName, 0);
  while (queue.length > 0) {
    const current = queue.shift()!;
    const currentDepth = depth.get(current)!;
    for (const dependent of reverse.get(current) || []) {
      if (depth.has(dependent)) continue;
      depth.set(dependent, currentDepth + 1);
      queue.push(dependent);
    }
  }
  depth.delete(fileName);

  const dependents: ImpactDependent[] = [...depth.entries()]
    .map(([file, level]) => ({ file, depth: level, layer: layerFor(file) }))
    .sort((a, b) => a.depth - b.depth || a.file.localeCompare(b.file));

  const direct = dependents.filter((item) => item.depth === 1).map((item) => item.file);
  const affected = new Set([fileName, ...depth.keys()]);
  const routes = map.routes
    .filter((route) => affected.has(route.file))
    .map((route) => ({ file: route.file, line: route.line, method: route.method, path: route.path }));
  const tests = dependents.filter((item) => item.layer === 'test').map((item) => item.file);
  const imports = [...new Set(forward.get(fileName) || [])].sort();
  const layer = layerFor(fileName);

  const riskScore = Math.min(
    100,
    direct.length * 8 +
      Math.max(0, dependents.length - direct.length) * 3 +
      routes.length * 6 +
      (layer === 'domain' || layer === 'api' ? 10 : 0)
  );
  const risk: ImpactReport['risk'] = riskScore >= 55 ? 'high' : riskScore >= 25 ? 'medium' : 'low';

  const summary =
    dependents.length === 0
      ? `No loaded file imports ${fileName}. A change stays in this file unless other code reaches it by a dynamic path.`
      : `A change in ${fileName} can reach ${countLabel(dependents.length, 'loaded file')}, ${countLabel(routes.length, 'route')} and ${countLabel(tests.length, 'test file')}. Read the direct importers first.`;

  return {
    file: fileName,
    layer,
    direct,
    dependents,
    imports,
    routes,
    tests,
    risk,
    riskScore,
    summary,
  };
};

/* --------------------------------------------------------------------- tour */

export interface TourStep {
  index: number;
  title: string;
  why: string;
  file: string;
  line: number;
  tag: string;
  meta: string;
}

const MANIFESTS = [
  'package.json', 'pyproject.toml', 'requirements.txt', 'go.mod', 'cargo.toml', 'pom.xml', 'build.gradle',
  'gemfile', 'composer.json', 'dockerfile', 'docker-compose.yml', 'docker-compose.yaml', 'makefile',
];

const ENTRY_BASE = /^(index|main|app|server|cli|manage|program|bootstrap|entry|agent|worker)\.(ts|tsx|js|jsx|mjs|cjs|py|go|java|rb|php|cs|kt)$/i;

/** A guided reading order from the loaded files. */
export const buildTour = (files: SourceFile[], map: CodeMap = buildCodeMap(files)): TourStep[] => {
  if (files.length === 0) return [];

  const routesInFile = new Set(map.routes.map((route) => route.file));
  const layerOfName = (name: string) => layerOf(name, routesInFile.has(name));
  const used = new Set<string>();
  const steps: TourStep[] = [];

  const push = (step: Omit<TourStep, 'index'>, allowUsed = false) => {
    if (!step.file || (!allowUsed && used.has(step.file))) return;
    if (!files.some((file) => file.name === step.file)) return;
    used.add(step.file);
    steps.push({ ...step, index: steps.length + 1 });
  };

  const lineCount = new Map(files.map((file) => [file.name, file.content.split(/\r?\n/).length]));

  // 1. Manifest: tells the stack and the scripts.
  const manifest = files.find((file) => MANIFESTS.includes((file.name.split('/').pop() || '').toLowerCase())) ||
    files.find((file) => layerOfName(file.name) === 'config' && /\.(json|toml|ya?ml)$/i.test(file.name));
  if (manifest) {
    push({
      title: `Read ${manifest.name.split('/').pop()}`,
      why: 'Dependencies, scripts and tool names show what kind of project this is and how it starts.',
      file: manifest.name,
      line: 1,
      tag: 'start',
      meta: 'manifest',
    });
  }

  // 2. Entry points: route files, then entry names, then import roots.
  const incoming = new Map<string, number>();
  const outgoing = new Map<string, number>();
  for (const edge of map.edges) {
    incoming.set(edge.to, (incoming.get(edge.to) || 0) + 1);
    outgoing.set(edge.from, (outgoing.get(edge.from) || 0) + 1);
  }

  const entries = files
    .map((file) => {
      const base = file.name.split('/').pop() || file.name;
      const routes = map.routes.filter((route) => route.file === file.name).length;
      const entryName = ENTRY_BASE.test(base) ? 1 : 0;
      const root = (incoming.get(file.name) || 0) === 0 && (outgoing.get(file.name) || 0) > 0 ? 1 : 0;
      return { file, routes, score: routes * 3 + entryName * 2 + root };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || (lineCount.get(b.file.name) || 0) - (lineCount.get(a.file.name) || 0));

  entries.slice(0, 2).forEach((entry) => {
    const routes = entry.routes;
    push({
      title: routes > 0 ? `Start at ${entry.file.name.split('/').pop()}` : `Enter through ${entry.file.name.split('/').pop()}`,
      why:
        routes > 0
          ? 'This file receives requests or starts the program. Follow its imports to see what it calls.'
          : 'This file is a starting point: no loaded file imports it, and it imports the files below.',
      file: entry.file.name,
      line: 1,
      tag: 'entry',
      meta: routes > 0 ? countLabel(routes, 'route') : countLabel(outgoing.get(entry.file.name) || 0, 'import'),
    });
  });

  // 3. Request handlers: the public surface.
  const topRouteFile = [...routesInFile]
    .map((name) => ({ name, count: map.routes.filter((route) => route.file === name).length }))
    .sort((a, b) => b.count - a.count)[0];
  if (topRouteFile) {
    const route = map.routes.find((item) => item.file === topRouteFile.name);
    if (route) {
      push({
        title: 'Trace the request handlers',
        why: 'Routes show the public surface: each path, its method and the code that runs for a request.',
        file: topRouteFile.name,
        line: route.line,
        tag: 'routes',
        meta: `${countLabel(map.routes.length, 'route')} loaded`,
      });
    }
  }

  // 4. Core modules: the most imported files.
  map.hubs.slice(0, 3).forEach((hub) => {
    const exported = map.symbols.filter((symbol) => symbol.file === hub.file && symbol.exported).slice(0, 2);
    push({
      title: `Core module: ${hub.file.split('/').pop()}`,
      why: `Imported by ${countLabel(hub.count, 'loaded file')}, so most of the app depends on it.`,
      file: hub.file,
      line: 1,
      tag: 'core',
      meta: exported.length > 0 ? exported.map((symbol) => symbol.name).join(', ') : `${lineCount.get(hub.file) || 0} lines`,
    });
  });

  // 5. Follow one import from an earlier step, so the call path stays connected.
  const anchor = steps.find((step) => step.tag === 'entry') || steps.find((step) => step.tag === 'core');
  if (anchor) {
    const next = map.edges.find((edge) => edge.from === anchor.file && !used.has(edge.to));
    if (next) {
      push({
        title: `Follow into ${next.to.split('/').pop()}`,
        why: `The file in step ${anchor.index} imports this one directly. Read it next to keep the call path in view.`,
        file: next.to,
        line: 1,
        tag: 'follow',
        meta: 'imported by the previous step',
      });
    }
  }

  // 6. Hardest function: where a change needs the most care.
  const hotspot = map.hotspots.find((spot) => !used.has(spot.file));
  if (hotspot) {
    push({
      title: `Read ${hotspot.name} with care`,
      why: `It runs ${hotspot.length} lines at nesting depth ${hotspot.nesting}, so it is harder to change safely than most code here.`,
      file: hotspot.file,
      line: hotspot.line,
      tag: 'hard part',
      meta: `${hotspot.length} lines · depth ${hotspot.nesting}`,
    });
  }

  // 7. Tests: the behavior the team already checks.
  const testFile = files
    .filter((file) => layerOfName(file.name) === 'test' && !used.has(file.name))
    .sort((a, b) => (lineCount.get(b.name) || 0) - (lineCount.get(a.name) || 0))[0];
  if (testFile) {
    push({
      title: 'Check the tests',
      why: 'Tests show the expected behavior and the cases the team already worried about.',
      file: testFile.name,
      line: 1,
      tag: 'test',
      meta: 'expected behavior',
    });
  }

  // 8. Docs.
  const docFile = files.find(
    (file) => layerOfName(file.name) === 'docs' && !used.has(file.name) && /^(readme|docs?|guide)/i.test(file.name.split('/').pop() || file.name)
  ) || files.find((file) => layerOfName(file.name) === 'docs' && !used.has(file.name));
  if (docFile) {
    push({
      title: 'Skim the docs',
      why: 'Written notes often cover setup steps and design choices that are not visible in code.',
      file: docFile.name,
      line: 1,
      tag: 'docs',
      meta: 'written notes',
    });
  }

  // 9. Open markers.
  const todo = map.todos[0];
  if (todo) {
    push(
      {
        title: 'See what is still open',
        why: 'TODO and FIXME markers show known gaps and unfinished work.',
        file: todo.file,
        line: todo.line,
        tag: 'todo',
        meta: countLabel(map.todos.length, 'marker'),
      },
      true
    );
  }

  // Fallback for a single file or unusual set.
  if (steps.length === 0) {
    const largest = [...files].sort((a, b) => (lineCount.get(b.name) || 0) - (lineCount.get(a.name) || 0))[0];
    push({
      title: `Start with ${largest.name.split('/').pop()}`,
      why: 'It has the most lines in the loaded set.',
      file: largest.name,
      line: 1,
      tag: 'start',
      meta: `${lineCount.get(largest.name) || 0} lines`,
    });
  }

  return steps.slice(0, 10);
};

/* ------------------------------------------------------------------- stack */

const FRAMEWORKS: Record<string, string> = {
  react: 'React',
  'react-dom': 'React',
  next: 'Next.js',
  vue: 'Vue',
  svelte: 'Svelte',
  '@angular/core': 'Angular',
  express: 'Express',
  fastify: 'Fastify',
  koa: 'Koa',
  '@nestjs/core': 'NestJS',
  hono: 'Hono',
  django: 'Django',
  flask: 'Flask',
  fastapi: 'FastAPI',
  tornado: 'Tornado',
  starlette: 'Starlette',
  'spring-boot': 'Spring Boot',
  gin: 'Gin',
  echo: 'Echo',
  fiber: 'Fiber',
  rails: 'Rails',
  laravel: 'Laravel',
  'react-native': 'React Native',
  electron: 'Electron',
  vite: 'Vite',
  tailwindcss: 'Tailwind CSS',
  prisma: 'Prisma',
  '@prisma/client': 'Prisma',
  mongoose: 'Mongoose',
  sequelize: 'Sequelize',
  typeorm: 'TypeORM',
  'framer-motion': 'Framer Motion',
  recharts: 'Recharts',
  d3: 'D3',
  redux: 'Redux',
  '@reduxjs/toolkit': 'Redux Toolkit',
  zustand: 'Zustand',
  graphql: 'GraphQL',
  axios: 'Axios',
  'socket.io': 'Socket.IO',
};

const TEST_TOOLS: Record<string, string> = {
  jest: 'Jest',
  vitest: 'Vitest',
  mocha: 'Mocha',
  '@playwright/test': 'Playwright',
  playwright: 'Playwright',
  cypress: 'Cypress',
  pytest: 'pytest',
  ava: 'AVA',
  jasmine: 'Jasmine',
};

export interface StackInfo {
  languages: { name: string; files: number; lines: number }[];
  frameworks: string[];
  testTools: string[];
  testFiles: number;
}

const detectStack = (files: SourceFile[], map: CodeMap): StackInfo => {
  const packages = new Set<string>();
  const addPackage = (specifier: string) => {
    if (!specifier || specifier.startsWith('.') || specifier.startsWith('/') || specifier.startsWith('node:')) return;
    if (specifier.startsWith('@')) {
      const parts = specifier.split('/');
      if (parts.length >= 2) packages.add(parts.slice(0, 2).join('/'));
      return;
    }
    packages.add(specifier.split('/')[0]);
  };

  let spring = false;
  let laravel = false;
  let rails = false;

  for (const file of files) {
    const language = languageOf(file.name);
    if (!['TypeScript', 'JavaScript', 'Python', 'Go', 'Java', 'Kotlin', 'Ruby', 'PHP', 'C#'].includes(language)) continue;
    let m: RegExpExecArray | null;
    const importRe = /(?:from\s+|require\(\s*|import\s+)['"]([^'"]+)['"]/g;
    while ((m = importRe.exec(file.content))) addPackage(m[1]);
    if (language === 'Python') {
      const pyRe = /^\s*(?:from|import)\s+([A-Za-z_][\w.]*)/gm;
      while ((m = pyRe.exec(file.content))) addPackage(m[1].split('.')[0]);
    }
    if (/org\.springframework/.test(file.content)) spring = true;
    if (/Illuminate\\/.test(file.content)) laravel = true;
    if (/Rails\.application|ActiveRecord::/.test(file.content)) rails = true;
  }

  const frameworks = new Set<string>();
  const testTools = new Set<string>();
  for (const name of packages) {
    if (FRAMEWORKS[name]) frameworks.add(FRAMEWORKS[name]);
    if (TEST_TOOLS[name]) testTools.add(TEST_TOOLS[name]);
  }
  if (spring) frameworks.add('Spring');
  if (laravel) frameworks.add('Laravel');
  if (rails) frameworks.add('Rails');

  const testFiles = files.filter((file) => layerOf(file.name) === 'test').length;

  return {
    languages: map.languages.map((row) => ({ name: row.name, files: row.files, lines: row.lines })),
    frameworks: [...frameworks].sort(),
    testTools: [...testTools].sort(),
    testFiles,
  };
};

/* ------------------------------------------------------------------- brief */

const record = (value: number) => value.toLocaleString('en-US');

/** Markdown summary of the loaded files. No model call, same input gives same text. */
export const buildBrief = (files: SourceFile[], map: CodeMap = buildCodeMap(files)): string => {
  const architecture = analyzeArchitecture(files, map);
  const tour = buildTour(files, map);
  const stack = detectStack(files, map);
  const out: string[] = [];

  out.push('# Codebase brief', '');
  out.push(
    `Local map of ${countLabel(map.totals.files, 'loaded file')}: ${record(map.totals.lines)} lines, ${record(map.totals.codeLines)} code lines. Built without a model call.`,
    ''
  );

  out.push('## Stack', '');
  if (stack.languages.length > 0) {
    out.push(
      `- **Languages:** ${stack.languages
        .slice(0, 8)
        .map((row) => `${row.name} (${countLabel(row.files, 'file')}, ${record(row.lines)} lines)`)
        .join('; ')}`
    );
  }
  out.push(
    `- **Frameworks and libraries:** ${stack.frameworks.length > 0 ? stack.frameworks.join(', ') : 'none detected in the loaded files'}`
  );
  if (stack.testTools.length > 0) out.push(`- **Test tools:** ${stack.testTools.join(', ')}`);
  if (stack.testFiles > 0) out.push(`- **Loaded test files:** ${record(stack.testFiles)}`);
  out.push('');

  out.push('## Layers', '');
  if (architecture.layers.length === 0) {
    out.push('No file loaded.');
  } else {
    out.push('| Layer | Files | Lines | Imports out | Imported by |', '| --- | ---: | ---: | ---: | ---: |');
    architecture.layers.forEach((row) => {
      out.push(`| ${row.label} | ${record(row.files)} | ${record(row.lines)} | ${record(row.outbound)} | ${record(row.inbound)} |`);
    });
  }
  out.push('');

  out.push('## How the layers link', '');
  if (architecture.links.length === 0) {
    out.push('No import link connects two loaded files.');
  } else {
    architecture.links.slice(0, 16).forEach((link) => {
      out.push(
        `- ${LAYER_INFO[link.from].label} → ${LAYER_INFO[link.to].label}: ${countLabel(link.count, 'import link')}`
      );
    });
    out.push('', `Same-layer links: ${record(architecture.sameLayer)}.`);
  }
  out.push('');

  out.push('## Layer warnings', '');
  if (architecture.violations.length === 0) {
    out.push(
      files.length < 2
        ? 'Load more files to check layer direction.'
        : 'No upward dependency found between the loaded files.'
    );
  } else {
    architecture.violations.forEach((group) => {
      out.push(
        `- **${LAYER_INFO[group.from].label} → ${LAYER_INFO[group.to].label}** (${countLabel(group.count, 'link')}): ${group.reason}`
      );
      group.edges.slice(0, 4).forEach((edge) => out.push(`  - \`${edge.from}\` → \`${edge.to}\``));
    });
  }
  out.push('');

  out.push(`## Routes (${record(map.routes.length)})`, '');
  if (map.routes.length === 0) {
    out.push('No HTTP route found in the loaded files.');
  } else {
    map.routes.slice(0, 40).forEach((route) => {
      out.push(`- \`${route.method} ${route.path}\` — ${route.file}:${route.line}`);
    });
    if (map.routes.length > 40) out.push(`- ... and ${countLabel(map.routes.length - 40, 'more route')}.`);
  }
  out.push('');

  out.push('## Reading order', '');
  if (tour.length === 0) {
    out.push('No file loaded.');
  } else {
    tour.forEach((step) => {
      out.push(`${step.index}. **${step.title}** — \`${step.file}:${step.line}\` (${step.tag})`);
      out.push(`   ${step.why}`);
    });
  }
  out.push('');

  out.push('## Core modules', '');
  if (map.hubs.length === 0) {
    out.push('No loaded file is imported by another loaded file.');
  } else {
    map.hubs.slice(0, 10).forEach((hub) => {
      const symbols = map.symbols.filter((symbol) => symbol.file === hub.file && symbol.exported).slice(0, 4);
      out.push(
        `- \`${hub.file}\` — imported by ${countLabel(hub.count, 'loaded file')}${
          symbols.length > 0 ? `; exports: ${symbols.map((symbol) => symbol.name).join(', ')}` : ''
        }`
      );
    });
  }
  out.push('');

  out.push('## Largest files', '');
  if (map.files.length === 0) {
    out.push('No file loaded.');
  } else {
    map.files.slice(0, 8).forEach((file) => {
      out.push(`- \`${file.name}\` — ${record(file.lines)} lines, ${countLabel(file.symbols, 'symbol')}, ${file.language}`);
    });
  }
  out.push('');

  out.push('## Hardest functions', '');
  if (map.hotspots.length === 0) {
    out.push('No function is longer than 20 lines or nested deeper than 4 levels.');
  } else {
    map.hotspots.slice(0, 6).forEach((spot) => {
      out.push(`- \`${spot.name}\` — \`${spot.file}:${spot.line}\` · ${spot.length} lines · depth ${spot.nesting}`);
    });
  }
  out.push('');

  out.push('## Open markers', '');
  if (map.todos.length === 0) {
    out.push('No TODO, FIXME, HACK or XXX marker.');
  } else {
    map.todos.slice(0, 12).forEach((todo) => {
      out.push(`- \`${todo.file}:${todo.line}\` — ${todo.tag}${todo.text ? `: ${todo.text}` : ''}`);
    });
    if (map.todos.length > 12) out.push(`- ... and ${countLabel(map.todos.length - 12, 'more marker')}.`);
  }
  out.push('');

  out.push('## Environment variables', '');
  if (architecture.env.vars.length === 0) {
    out.push('No environment variable read found in the loaded files.');
  } else {
    out.push(
      architecture.env.exampleFile
        ? `Checked against ${architecture.env.exampleFile}: ${record(architecture.env.documentedCount)} listed, ${record(architecture.env.undocumentedCount)} not listed.`
        : 'No .env.example is loaded, so documentation status is unchecked.',
      ''
    );
    architecture.env.vars.slice(0, 60).forEach((entry) => {
      const notes = [
        `${countLabel(entry.usages, 'use')} in ${countLabel(entry.files.length, 'file')}`,
        entry.secretLike ? 'secret-like' : '',
        entry.documented === true ? 'listed in the env example' : entry.documented === false ? 'not listed in the env example' : '',
      ].filter(Boolean);
      out.push(`- \`${entry.name}\` — ${notes.join(' · ')}`);
    });
    if (architecture.env.vars.length > 60) {
      out.push(`- ... and ${countLabel(architecture.env.vars.length - 60, 'more variable')}.`);
    }
  }
  out.push('');

  return `${out.join('\n')}`;
};
