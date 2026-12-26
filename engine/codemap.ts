/**
 * Code map: explains an unknown codebase without a model or a key.
 *
 * Input: the files already loaded in the workbench. Output: symbols, routes,
 * imports (hubs, cycles, isolated files), long or deeply nested functions,
 * TODOs and a repo-wide search. Everything is deterministic and runs in a
 * few milliseconds per file.
 */

export interface SourceFile {
  name: string;
  content: string;
}

export type SymbolKind = 'function' | 'component' | 'class' | 'method' | 'interface' | 'type' | 'variable';

export interface CodeSymbol {
  file: string;
  name: string;
  kind: SymbolKind;
  line: number;
  exported: boolean;
}

export interface RouteInfo {
  file: string;
  line: number;
  method: string;
  path: string;
}

export interface ImportEdge {
  from: string;
  to: string;
  specifier: string;
}

export interface Hotspot {
  file: string;
  name: string;
  line: number;
  length: number;
  nesting: number;
}

export interface TodoItem {
  file: string;
  line: number;
  tag: string;
  text: string;
}

export interface SearchHit {
  file: string;
  line: number;
  column: number;
  text: string;
}

export interface FileStats {
  name: string;
  language: string;
  lines: number;
  codeLines: number;
  bytes: number;
  symbols: number;
  imports: number;
  routes: number;
  todos: number;
}

export interface CodeMap {
  files: FileStats[];
  languages: { name: string; files: number; lines: number }[];
  symbols: CodeSymbol[];
  routes: RouteInfo[];
  edges: ImportEdge[];
  external: { name: string; count: number; files: number }[];
  hubs: { file: string; count: number }[];
  isolated: string[];
  cycles: string[][];
  hotspots: Hotspot[];
  todos: TodoItem[];
  totals: {
    files: number;
    lines: number;
    codeLines: number;
    symbols: number;
    functions: number;
    classes: number;
    components: number;
    routes: number;
    todos: number;
    edges: number;
  };
}

const EXT_LANGUAGE: Record<string, string> = {
  ts: 'TypeScript',
  tsx: 'TypeScript',
  js: 'JavaScript',
  jsx: 'JavaScript',
  mjs: 'JavaScript',
  cjs: 'JavaScript',
  py: 'Python',
  go: 'Go',
  java: 'Java',
  kt: 'Kotlin',
  rb: 'Ruby',
  php: 'PHP',
  cs: 'C#',
  c: 'C',
  h: 'C',
  cpp: 'C++',
  rs: 'Rust',
  swift: 'Swift',
  html: 'HTML',
  css: 'CSS',
  scss: 'CSS',
  json: 'JSON',
  yml: 'YAML',
  yaml: 'YAML',
  md: 'Markdown',
  sql: 'SQL',
  sh: 'Shell',
};

const extOf = (name: string) => {
  const base = name.split('/').pop() || name;
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(dot + 1).toLowerCase() : '';
};

export const languageOf = (name: string) => EXT_LANGUAGE[extOf(name)] || 'Other';

const isScript = (name: string) => ['TypeScript', 'JavaScript'].includes(languageOf(name));

const JS_KEYWORDS = new Set([
  'if',
  'for',
  'while',
  'switch',
  'catch',
  'function',
  'return',
  'else',
  'do',
  'try',
  'new',
  'typeof',
  'await',
  'yield',
  'constructor',
]);

const codeLinesOf = (lines: string[]) =>
  lines.filter((line) => {
    const t = line.trim();
    return t !== '' && !t.startsWith('//') && !t.startsWith('/*') && !t.startsWith('*') && !t.startsWith('#');
  }).length;

/** Symbols in one file, with line numbers. */
export const outlineSymbols = (file: SourceFile): CodeSymbol[] => {
  const { name, content } = file;
  const lines = content.split(/\r?\n/);
  const language = languageOf(name);
  const out: CodeSymbol[] = [];

  if (isScript(name)) {
    const fnKind = (fnName: string, index: number): SymbolKind => {
      const upper = /^[A-Z]/.test(fnName);
      if (!upper) return 'function';
      const tsx = extOf(name) === 'tsx' || extOf(name) === 'jsx';
      return tsx || /<[A-Za-z]/.test(lines.slice(index, index + 80).join('\n')) ? 'component' : 'function';
    };

    lines.forEach((text, index) => {
      const line = index + 1;
      const exported = /^\s*export\b/.test(text);
      let m: RegExpMatchArray | null;

      if ((m = text.match(/^\s*export\s+default\s+(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/))) {
        out.push({ file: name, name: m[1], kind: fnKind(m[1], index), line, exported: true });
      } else if ((m = text.match(/^\s*(?:export\s+)?(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/))) {
        out.push({ file: name, name: m[1], kind: fnKind(m[1], index), line, exported });
      } else if ((m = text.match(/^\s*(?:export\s+)?(?:default\s+)?(?:abstract\s+)?class\s+([A-Za-z_$][\w$]*)/))) {
        out.push({ file: name, name: m[1], kind: 'class', line, exported });
      } else if ((m = text.match(/^\s*(?:export\s+)?(?:declare\s+)?(?:interface|enum)\s+([A-Za-z_$][\w$]*)/))) {
        out.push({ file: name, name: m[1], kind: 'interface', line, exported });
      } else if ((m = text.match(/^\s*(?:export\s+)?type\s+([A-Za-z_$][\w$]*)\s*(?:<[^>]*>)?\s*=/))) {
        out.push({ file: name, name: m[1], kind: 'type', line, exported });
      } else if ((m = text.match(/^(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::[^=]+)?=\s*(?:async\s+)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*(?::[^=]+)?=>/))) {
        out.push({ file: name, name: m[1], kind: fnKind(m[1], index), line, exported });
      } else if ((m = text.match(/^\s{2,}(?:public\s+|private\s+|protected\s+|static\s+|async\s+|override\s+)*([A-Za-z_$][\w$]*)\s*(?:<[^>]*>)?\s*\([^)]*\)\s*(?::\s*[^{]+)?\{\s*$/))) {
        if (!JS_KEYWORDS.has(m[1])) out.push({ file: name, name: m[1], kind: 'method', line, exported: false });
      } else if ((m = text.match(/^(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::[^=]+)?=/))) {
        // Only top-level bindings: local variables inside functions add noise.
        if (!/=\s*require\(/.test(text)) {
          out.push({ file: name, name: m[1], kind: 'variable', line, exported });
        }
      }
    });
    return out;
  }

  if (language === 'Python') {
    lines.forEach((text, index) => {
      const line = index + 1;
      let m: RegExpMatchArray | null;
      if ((m = text.match(/^\s*class\s+([A-Za-z_]\w*)/))) {
        out.push({ file: name, name: m[1], kind: 'class', line, exported: false });
      } else if ((m = text.match(/^(\s*)(?:async\s+)?def\s+([A-Za-z_]\w*)/))) {
        out.push({ file: name, name: m[2], kind: m[1].length > 0 ? 'method' : 'function', line, exported: !m[2].startsWith('_') });
      }
    });
    return out;
  }

  if (language === 'Go') {
    lines.forEach((text, index) => {
      const m = text.match(/^func\s+(?:\([^)]*\)\s*)?([A-Za-z_]\w*)\s*\(/);
      if (m) out.push({ file: name, name: m[1], kind: text.startsWith('func (') ? 'method' : 'function', line: index + 1, exported: /^[A-Z]/.test(m[1]) });
    });
    return out;
  }

  if (language === 'Java' || language === 'C#' || language === 'Kotlin') {
    lines.forEach((text, index) => {
      let m: RegExpMatchArray | null;
      if ((m = text.match(/^\s*(?:public\s+|private\s+|protected\s+)?(?:abstract\s+)?(?:final\s+)?class\s+([A-Za-z_]\w*)/))) {
        out.push({ file: name, name: m[1], kind: 'class', line: index + 1, exported: true });
      } else if ((m = text.match(/^\s*(?:public|private|protected|internal)\s+(?:static\s+)?(?:final\s+)?[\w<>[\],\s]+\s+([A-Za-z_]\w*)\s*\([^;]*\)\s*(?:throws [\w, ]+)?\{/))) {
        if (!JS_KEYWORDS.has(m[1])) out.push({ file: name, name: m[1], kind: 'method', line: index + 1, exported: /public/.test(text) });
      } else if ((m = text.match(/^\s*fun\s+([A-Za-z_]\w*)\s*\(/))) {
        out.push({ file: name, name: m[1], kind: 'function', line: index + 1, exported: /^\s*(?:public\s+|override\s+)?fun/.test(text) });
      }
    });
    return out;
  }

  if (language === 'PHP' || language === 'Ruby') {
    lines.forEach((text, index) => {
      const m = text.match(language === 'PHP' ? /^\s*(?:public\s+|private\s+|protected\s+|static\s+)*function\s+([A-Za-z_]\w*)/ : /^\s*def\s+([A-Za-z_]\w*[?!]?)/);
      if (m) out.push({ file: name, name: m[1], kind: text.match(/^\s+/)?.[0].length && text.match(/^\s+/)?.[0].length! > 1 ? 'method' : 'function', line: index + 1, exported: true });
    });
  }

  return out;
};

/** HTTP routes found in source text and in framework file paths. */
export const findRoutes = (files: SourceFile[]): RouteInfo[] => {
  const out: RouteInfo[] = [];

  for (const file of files) {
    const lines = file.content.split(/\r?\n/);
    const language = languageOf(file.name);

    lines.forEach((text, index) => {
      const line = index + 1;
      let m: RegExpMatchArray | null;

      if (isScript(file.name)) {
        if ((m = text.match(/\b[A-Za-z_$][\w$]*\.(get|post|put|patch|delete|options|head|all)\(\s*['"`](\/[^'"`]*)['"`]/i))) {
          out.push({ file: file.name, line, method: m[1].toUpperCase(), path: m[2] });
        } else if ((m = text.match(/@(Get|Post|Put|Patch|Delete|Options|Head)\(\s*(?:['"]([^'"]*)['"])?/))) {
          out.push({ file: file.name, line, method: m[1].toUpperCase(), path: m[2] || '/' });
        } else if ((m = text.match(/@(?:Controller|RequestMapping)\(\s*['"]([^'"]+)['"]/))) {
          out.push({ file: file.name, line, method: 'PREFIX', path: m[1] });
        }
      }

      if (language === 'Python' && (m = text.match(/@\w+(?:\.\w+)*\.(get|post|put|patch|delete|route)\(\s*['"]([^'"]+)['"]/i))) {
        out.push({ file: file.name, line, method: m[1].toUpperCase() === 'ROUTE' ? 'ANY' : m[1].toUpperCase(), path: m[2] });
      }

      if (language === 'Go') {
        if ((m = text.match(/\.(?:HandleFunc|Handle)\(\s*"([^"]+)"/))) out.push({ file: file.name, line, method: 'ANY', path: m[1] });
        else if ((m = text.match(/\.(GET|POST|PUT|PATCH|DELETE)\(\s*"([^"]+)"/))) out.push({ file: file.name, line, method: m[1], path: m[2] });
      }

      if (language === 'PHP' && (m = text.match(/Route::(get|post|put|patch|delete|any)\(\s*['"]([^'"]+)['"]/i))) {
        out.push({ file: file.name, line, method: m[1].toUpperCase(), path: m[2] });
      }
    });

    // Next.js style routes come from the file path, not from the text.
    const pathRoute = file.name.match(/(?:^|\/)(?:src\/)?pages\/(api\/.*)\.(?:ts|tsx|js|jsx)$/);
    if (pathRoute) {
      out.push({ file: file.name, line: 1, method: 'ANY', path: `/${pathRoute[1].replace(/\/index$/, '')}` });
    }
    const appRoute = file.name.match(/(?:^|\/)(?:src\/)?app\/(api\/.*)\/route\.(?:ts|tsx|js|jsx)$/);
    if (appRoute) {
      const methods = outlineSymbols(file).filter((s) => ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD'].includes(s.name));
      if (methods.length === 0) out.push({ file: file.name, line: 1, method: 'ANY', path: `/${appRoute[1]}` });
      methods.forEach((s) => out.push({ file: file.name, line: s.line, method: s.name, path: `/${appRoute[1]}` }));
    }
  }

  return out;
};

const NODE_BUILTINS = new Set([
  'assert', 'buffer', 'child_process', 'crypto', 'events', 'fs', 'http', 'https', 'net', 'os', 'path',
  'process', 'querystring', 'stream', 'timers', 'tls', 'tty', 'url', 'util', 'vm', 'zlib', 'worker_threads',
]);

const normalizePath = (value: string) => {
  const parts: string[] = [];
  for (const part of value.replace(/\\/g, '/').split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') parts.pop();
    else parts.push(part);
  }
  return parts.join('/');
};

const stripExtension = (value: string) =>
  value.replace(/\.(d\.ts|tsx|ts|jsx|js|mjs|cjs|py|go|rb|php|java|cs)$/, '');

interface RawImport {
  line: number;
  specifier: string;
  python?: string[];
}

const importsOf = (file: SourceFile): RawImport[] => {
  const out: RawImport[] = [];
  const lines = file.content.split(/\r?\n/);
  const language = languageOf(file.name);

  if (isScript(file.name)) {
    lines.forEach((text, index) => {
      const line = index + 1;
      let m: RegExpMatchArray | null;
      if ((m = text.match(/\bfrom\s+['"]([^'"]+)['"]/))) out.push({ line, specifier: m[1] });
      else if ((m = text.match(/\brequire\(\s*['"]([^'"]+)['"]\s*\)/))) out.push({ line, specifier: m[1] });
      else if ((m = text.match(/^\s*import\s+['"]([^'"]+)['"]/))) out.push({ line, specifier: m[1] });
      else if ((m = text.match(/^\s*(?:import|export)\s+[^'"]*\bfrom\s*$/))) {
        // Multi-line import: the specifier sits on a later line.
        const next = lines[index + 1]?.match(/^\s*['"]([^'"]+)['"]/);
        if (next) out.push({ line: line + 1, specifier: next[1] });
      } else if ((m = text.match(/^\s*(?:export|import)\s+\*\s+from\s+['"]([^'"]+)['"]/))) out.push({ line, specifier: m[1] });
    });
    return out;
  }

  if (language === 'Python') {
    lines.forEach((text, index) => {
      let m: RegExpMatchArray | null;
      if ((m = text.match(/^\s*from\s+(\.*)([\w.]*)\s+import\s+(.+)/))) {
        out.push({ line: index + 1, specifier: `${m[1]}${m[2]}`, python: m[3].split(',').map((n) => n.trim().split(/\s+as\s+/)[0]) });
      } else if ((m = text.match(/^\s*import\s+([\w.]+)(?:\s+as\s+\w+)?/))) {
        out.push({ line: index + 1, specifier: m[1] });
      }
    });
    return out;
  }

  if (language === 'Go') {
    const block = file.content.match(/import\s*\(([\s\S]*?)\)/);
    if (block) {
      block[1].split(/\r?\n/).forEach((row) => {
        const m = row.match(/["`]([^"`]+)["`]/);
        if (m) out.push({ line: 1, specifier: m[1] });
      });
    }
    lines.forEach((text, index) => {
      const m = text.match(/^\s*import\s+(?:\w+\s+)?"([^"]+)"/);
      if (m) out.push({ line: index + 1, specifier: m[1] });
    });
    return out;
  }

  if (language === 'Ruby') {
    lines.forEach((text, index) => {
      const m = text.match(/^\s*require(?:_relative)?\s+['"]([^'"]+)['"]/);
      if (m) out.push({ line: index + 1, specifier: m[1] });
    });
  }

  return out;
};

/** Resolve an import specifier to a file in the loaded set, or null. */
export const resolveImport = (
  fromFile: string,
  specifier: string,
  known: Map<string, string>
): string | null => {
  const dir = fromFile.includes('/') ? fromFile.slice(0, fromFile.lastIndexOf('/')) : '';
  const ext = extOf(fromFile);

  if (specifier.startsWith('.')) {
    // Python relative import: leading dots count directory levels.
    if (['py'].includes(ext) && specifier.startsWith('.') && !specifier.startsWith('./')) {
      const dots = specifier.match(/^\.+/)?.[0].length || 1;
      const rest = specifier.slice(dots).replace(/\./g, '/');
      const base = normalizePath([dir, ...Array(dots - 1).fill('..'), rest].filter(Boolean).join('/'));
      return lookup(base, ext, known);
    }
    return lookup(normalizePath(`${dir}/${specifier.replace(/\.[^./]+$/, '')}`), ext, known);
  }

  if (ext === 'py') {
    return lookup(specifier.replace(/\./g, '/'), ext, known) || lookup(specifier.replace(/\./g, '/'), ext, known, true);
  }
  return lookup(specifier, ext, known, true);
};

const lookup = (base: string, ext: string, known: Map<string, string>, exact = false): string | null => {
  if (known.has(base) && exact) return known.get(base)!;
  const suffixes = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs'];
  if (ext === 'py') suffixes.unshift('.py');
  if (ext === 'go') suffixes.unshift('.go');
  for (const suffix of suffixes) {
    if (known.has(base + suffix)) return known.get(base + suffix)!;
    if (known.has(`${base}/index${suffix}`)) return known.get(`${base}/index${suffix}`)!;
  }
  if (known.has(base)) return known.get(base)!;
  return null;
};

const externalName = (specifier: string, fromFile: string) => {
  const ext = extOf(fromFile);
  if (ext === 'py') return specifier.split('.')[0];
  if (specifier.startsWith('@')) return specifier.split('/').slice(0, 2).join('/');
  return specifier.split('/')[0];
};

/** Internal edges, external packages, hubs, isolated files and import cycles. */
export const importGraph = (files: SourceFile[]) => {
  const known = new Map<string, string>();
  for (const file of files) {
    known.set(normalizePath(file.name), file.name);
    known.set(stripExtension(normalizePath(file.name)), file.name);
  }

  const edges: ImportEdge[] = [];
  const external = new Map<string, { count: number; files: Set<string> }>();
  const seenEdge = new Set<string>();

  for (const file of files) {
    for (const raw of importsOf(file)) {
      const target = resolveImport(file.name, raw.specifier, known);
      if (target) {
        if (target === file.name) continue;
        const key = `${file.name}->${target}`;
        if (!seenEdge.has(key)) {
          seenEdge.add(key);
          edges.push({ from: file.name, to: target, specifier: raw.specifier });
        }
        continue;
      }
      if (raw.specifier.startsWith('.') || raw.specifier.startsWith('/')) continue;
      const ext = extOf(file.name);
      const name = externalName(raw.specifier, file.name);
      if (isScript(file.name) && (name.startsWith('node:') || NODE_BUILTINS.has(name))) continue;
      if (ext === 'go' && !raw.specifier.includes('.')) continue;
      if (ext === 'py' && raw.python) {
        // `from pkg import a, b` where a is a local module: try each name.
        for (const item of raw.python) {
          const direct = lookup(`${raw.specifier.replace(/\./g, '/')}/${item}`, 'py', known);
          if (direct) {
            const key = `${file.name}->${direct}`;
            if (!seenEdge.has(key)) {
              seenEdge.add(key);
              edges.push({ from: file.name, to: direct, specifier: raw.specifier });
            }
          }
        }
      }
      const entry = external.get(name) || { count: 0, files: new Set<string>() };
      entry.count += 1;
      entry.files.add(file.name);
      external.set(name, entry);
    }
  }

  const incoming = new Map<string, number>();
  const outgoing = new Map<string, number>();
  for (const edge of edges) {
    incoming.set(edge.to, (incoming.get(edge.to) || 0) + 1);
    outgoing.set(edge.from, (outgoing.get(edge.from) || 0) + 1);
  }

  const hubs = files
    .map((file) => ({ file: file.name, count: incoming.get(file.name) || 0 }))
    .filter((row) => row.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, 12);

  const entryLike = /(^|\/)(index|main|server|app|cli|manage)\.\w+$|(^|\/)(pages|app)\/api\//;
  const isolated = files
    .map((file) => file.name)
    .filter((name) => !incoming.get(name) && !outgoing.get(name) && !entryLike.test(name));

  const adjacency = new Map<string, string[]>();
  for (const edge of edges) {
    const list = adjacency.get(edge.from) || [];
    list.push(edge.to);
    adjacency.set(edge.from, list);
  }

  const color = new Map<string, number>();
  const stack: string[] = [];
  const cycles: string[][] = [];
  const seenCycle = new Set<string>();

  const visit = (node: string) => {
    if (cycles.length >= 12) return;
    color.set(node, 1);
    stack.push(node);
    for (const next of adjacency.get(node) || []) {
      const state = color.get(next) || 0;
      if (state === 0) visit(next);
      else if (state === 1) {
        const cycle = stack.slice(stack.indexOf(next));
        const key = [...cycle].sort().join('|');
        if (!seenCycle.has(key)) {
          seenCycle.add(key);
          cycles.push([...cycle, next]);
        }
      }
      if (cycles.length >= 12) break;
    }
    stack.pop();
    color.set(node, 2);
  };

  for (const file of files) {
    if ((color.get(file.name) || 0) === 0) visit(file.name);
  }

  return {
    edges,
    external: [...external.entries()]
      .map(([name, value]) => ({ name, count: value.count, files: value.files.size }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
      .slice(0, 12),
    hubs,
    isolated,
    cycles,
  };
};

/** Long or deeply nested functions: the places that are hard to change. */
export const hotspots = (files: SourceFile[]): Hotspot[] => {
  const out: Hotspot[] = [];

  for (const file of files) {
    const lines = file.content.split(/\r?\n/);
    const symbols = outlineSymbols(file).filter((s) => ['function', 'component', 'method'].includes(s.kind));
    const language = languageOf(file.name);

    for (const symbol of symbols) {
      const start = symbol.line - 1;
      if (start < 0 || start >= lines.length) continue;

      let length = 0;
      let nesting = 0;

      if (language === 'Python') {
        const indent = (lines[start].match(/^\s*/) || [''])[0].length;
        let minIndent = Infinity;
        for (let i = start + 1; i < lines.length && i < start + 600; i += 1) {
          const text = lines[i];
          if (text.trim() === '') continue;
          const current = (text.match(/^\s*/) || [''])[0].length;
          if (current <= indent) break;
          minIndent = Math.min(minIndent, current);
          length = i - start + 1;
          nesting = Math.max(nesting, Math.floor((current - indent) / 4) - 1);
        }
      } else {
        let depth = 0;
        let opened = false;
        for (let i = start; i < lines.length && i < start + 600; i += 1) {
          const text = lines[i].replace(/\/\/.*$/, '').replace(/'[^']*'|"[^"]*"|`[^`]*`/g, '');
          for (const ch of text) {
            if (ch === '{') {
              depth += 1;
              opened = true;
            } else if (ch === '}') {
              depth -= 1;
            }
            if (opened) nesting = Math.max(nesting, depth);
          }
          length = i - start + 1;
          if (opened && depth <= 0) break;
        }
      }

      if (length >= 20 || nesting >= 4) {
        out.push({ file: file.name, name: symbol.name, line: symbol.line, length, nesting: Math.max(0, nesting - 1) });
      }
    }
  }

  return out.sort((a, b) => b.nesting * 8 + b.length - (a.nesting * 8 + a.length)).slice(0, 20);
};

export const findTodos = (files: SourceFile[]): TodoItem[] => {
  const out: TodoItem[] = [];
  for (const file of files) {
    file.content.split(/\r?\n/).forEach((text, index) => {
      const m = text.match(/\b(TODO|FIXME|HACK|XXX|BUG)\b[:\s-]*(.*)/i);
      if (m) out.push({ file: file.name, line: index + 1, tag: m[1].toUpperCase(), text: m[2].trim().slice(0, 140) });
    });
  }
  return out;
};

/** Repo-wide text or regex search. Bad regex returns an error instead of throwing. */
export const searchCode = (
  files: SourceFile[],
  query: string,
  useRegex = false
): { hits: SearchHit[]; truncated: boolean; error?: string } => {
  const trimmed = query.trim();
  if (!trimmed) return { hits: [], truncated: false };

  let pattern: RegExp;
  try {
    pattern = new RegExp(useRegex ? trimmed : trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), useRegex ? 'i' : 'gi');
  } catch (err: any) {
    return { hits: [], truncated: false, error: `Invalid regular expression: ${err?.message || err}` };
  }

  const hits: SearchHit[] = [];
  let truncated = false;
  const LIMIT = 300;

  for (const file of files) {
    let fileHits = 0;
    const lines = file.content.split(/\r?\n/);
    for (let i = 0; i < lines.length; i += 1) {
      pattern.lastIndex = 0;
      const m = pattern.exec(lines[i]);
      if (!m) continue;
      if (hits.length >= LIMIT || fileHits >= 40) {
        truncated = true;
        break;
      }
      hits.push({
        file: file.name,
        line: i + 1,
        column: m.index + 1,
        text: lines[i].trim().slice(0, 170),
      });
      fileHits += 1;
    }
    if (hits.length >= LIMIT) break;
  }

  return { hits, truncated };
};

export const buildCodeMap = (files: SourceFile[]): CodeMap => {
  const symbols: CodeSymbol[] = [];
  const stats: FileStats[] = [];
  const languageRows = new Map<string, { files: number; lines: number }>();
  let totalLines = 0;
  let totalCode = 0;

  for (const file of files) {
    const lines = file.content.split(/\r?\n/);
    const fileSymbols = outlineSymbols(file);
    const routes = findRoutes([file]);
    const todos = findTodos([file]).length;
    const language = languageOf(file.name);
    symbols.push(...fileSymbols);

    const row = languageRows.get(language) || { files: 0, lines: 0 };
    row.files += 1;
    row.lines += lines.length;
    languageRows.set(language, row);

    const codeLines = codeLinesOf(lines);
    totalLines += lines.length;
    totalCode += codeLines;

    stats.push({
      name: file.name,
      language,
      lines: lines.length,
      codeLines,
      bytes: file.content.length,
      symbols: fileSymbols.length,
      imports: importsOf(file).length,
      routes: routes.length,
      todos,
    });
  }

  const graph = importGraph(files);
  const routes = findRoutes(files);
  const todoList = findTodos(files);

  const count = (predicate: (s: CodeSymbol) => boolean) => symbols.filter(predicate).length;

  return {
    files: stats.sort((a, b) => b.lines - a.lines),
    languages: [...languageRows.entries()]
      .map(([name, value]) => ({ name, ...value }))
      .sort((a, b) => b.lines - a.lines),
    symbols,
    routes,
    edges: graph.edges,
    external: graph.external,
    hubs: graph.hubs,
    isolated: graph.isolated,
    cycles: graph.cycles,
    hotspots: hotspots(files),
    todos: todoList,
    totals: {
      files: files.length,
      lines: totalLines,
      codeLines: totalCode,
      symbols: symbols.length,
      functions: count((s) => s.kind === 'function'),
      classes: count((s) => s.kind === 'class'),
      components: count((s) => s.kind === 'component'),
      routes: routes.length,
      todos: todoList.length,
      edges: graph.edges.length,
    },
  };
};
