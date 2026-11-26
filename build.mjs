#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SRC_DIR = path.join(__dirname, 'src');
const VENDOR_THREE = path.join(__dirname, 'vendor', 'three.min.js');
const OUTPUT_HTML = path.join(__dirname, 'torchlight-depths.html');

const ENTRY_REL = './main.js';

function normalizeRel(fromRel, spec) {
  if (!spec.startsWith('.')) return spec;
  const dir = path.posix.dirname(fromRel);
  let joined = path.posix.normalize(path.posix.join(dir, spec));
  if (!joined.startsWith('.')) joined = './' + joined;
  if (!joined.endsWith('.js')) joined += '.js';
  return joined;
}

function isThreeSpecifier(spec) {
  return spec === 'three' || spec.includes('three.min.js') || spec.includes('three.module');
}

function parseNamedBindings(listStr) {
  const cleaned = listStr
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');
  return cleaned
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((part) => {
      const m = part.match(/^([A-Za-z_$][\w$]*)\s+as\s+([A-Za-z_$][\w$]*)$/);
      return m ? { imported: m[1], local: m[2] } : { imported: part, local: part };
    });
}

function transformModule(code, relPath) {
  const deps = [];
  const postExports = [];
  let out = code;

  // 1. Handle re-exports: export * from './x.js'
  out = out.replace(
    /^\s*export\s+\*\s+from\s+['"]([^'"]+)['"]\s*;?/gm,
    (_, spec) => {
      if (isThreeSpecifier(spec)) return `Object.assign(__exports, globalThis.THREE);`;
      const norm = normalizeRel(relPath, spec);
      deps.push(norm);
      return `Object.assign(__exports, __require(${JSON.stringify(norm)}));`;
    }
  );

  // 2. Handle named re-exports: export { a, b as c } from './x.js'
  out = out.replace(
    /^\s*export\s*\{([^}]+)\}\s*from\s+['"]([^'"]+)['"]\s*;?/gm,
    (_, list, spec) => {
      const norm = isThreeSpecifier(spec) ? null : normalizeRel(relPath, spec);
      if (norm) deps.push(norm);
      const srcExpr = norm ? `__require(${JSON.stringify(norm)})` : `globalThis.THREE`;
      const bindings = parseNamedBindings(list);
      const lines = bindings.map(
        ({ imported, local }) => `__exports[${JSON.stringify(local)}] = (${srcExpr})[${JSON.stringify(imported)}];`
      );
      return lines.join(' ');
    }
  );

  // 3. Handle imports:
  //    import * as ns from '...'
  //    import def, { a, b as c } from '...'
  //    import def from '...'
  //    import { a, b as c } from '...'
  //    import '...'
  out = out.replace(
    /^\s*import\s+([\s\S]*?)\s+from\s+['"]([^'"]+)['"]\s*;?/gm,
    (_, clause, spec) => {
      const trimmed = clause.trim();
      const norm = isThreeSpecifier(spec) ? null : normalizeRel(relPath, spec);
      if (norm) deps.push(norm);
      const modExpr = norm ? `__require(${JSON.stringify(norm)})` : `globalThis.THREE`;

      // Namespace: * as THREE
      const nsMatch = trimmed.match(/^\*\s+as\s+([A-Za-z_$][\w$]*)$/);
      if (nsMatch) {
        return `const ${nsMatch[1]} = ${modExpr};`;
      }

      // Named only: { a, b as c }
      if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
        const bindings = parseNamedBindings(trimmed.slice(1, -1));
        const destruct = bindings
          .map(({ imported, local }) => (imported === local ? imported : `${imported}: ${local}`))
          .join(', ');
        return `const { ${destruct} } = ${modExpr};`;
      }

      // Default + named: def, { a, b }
      const defNamed = trimmed.match(/^([A-Za-z_$][\w$]*)\s*,\s*\{([\s\S]+)\}$/);
      if (defNamed) {
        const tmp = `__m_${Math.random().toString(36).slice(2, 8)}`;
        const bindings = parseNamedBindings(defNamed[2]);
        const destruct = bindings
          .map(({ imported, local }) => (imported === local ? imported : `${imported}: ${local}`))
          .join(', ');
        return `const ${tmp} = ${modExpr}; const ${defNamed[1]} = ('default' in ${tmp} ? ${tmp}.default : ${tmp}); const { ${destruct} } = ${tmp};`;
      }

      // Default + namespace: def, * as ns
      const defNs = trimmed.match(/^([A-Za-z_$][\w$]*)\s*,\s*\*\s+as\s+([A-Za-z_$][\w$]*)$/);
      if (defNs) {
        return `const ${defNs[2]} = ${modExpr}; const ${defNs[1]} = ('default' in ${defNs[2]} ? ${defNs[2]}.default : ${defNs[2]});`;
      }

      // Default only: def
      if (/^[A-Za-z_$][\w$]*$/.test(trimmed)) {
        const tmp = `__m_${Math.random().toString(36).slice(2, 8)}`;
        return `const ${tmp} = ${modExpr}; const ${trimmed} = ('default' in ${tmp} ? ${tmp}.default : ${tmp});`;
      }

      throw new Error(`Unsupported import syntax in ${relPath}: import ${trimmed} from '${spec}'`);
    }
  );

  // Side-effect import: import './foo.js'
  out = out.replace(/^\s*import\s+['"]([^'"]+)['"]\s*;?/gm, (_, spec) => {
    if (isThreeSpecifier(spec)) return '';
    const norm = normalizeRel(relPath, spec);
    deps.push(norm);
    return `__require(${JSON.stringify(norm)});`;
  });

  // 4. Handle export default
  out = out.replace(/^\s*export\s+default\s+(async\s+)?function\s+([A-Za-z_$][\w$]*)/gm, (_, asyncKw = '', name) => {
    postExports.push(`__exports.default = ${name};`);
    return `${asyncKw}function ${name}`;
  });
  out = out.replace(/^\s*export\s+default\s+class\s+([A-Za-z_$][\w$]*)/gm, (_, name) => {
    postExports.push(`__exports.default = ${name};`);
    return `class ${name}`;
  });
  out = out.replace(/^\s*export\s+default\s+/gm, '__exports.default = ');

  // 5. Handle export function / export async function / export class
  out = out.replace(/^\s*export\s+(async\s+)?function\s+([A-Za-z_$][\w$]*)/gm, (_, asyncKw = '', name) => {
    postExports.push(`__exports[${JSON.stringify(name)}] = ${name};`);
    return `${asyncKw}function ${name}`;
  });
  out = out.replace(/^\s*export\s+class\s+([A-Za-z_$][\w$]*)/gm, (_, name) => {
    postExports.push(`__exports[${JSON.stringify(name)}] = ${name};`);
    return `class ${name}`;
  });

  // 6. Handle export const/let/var (including object/array destructuring)
  out = out.replace(/^\s*export\s+(const|let|var)\s*\{([^}]+)\}/gm, (_, kw, list) => {
    const bindings = parseNamedBindings(list);
    for (const { local } of bindings) {
      postExports.push(`__exports[${JSON.stringify(local)}] = ${local};`);
    }
    return `${kw} {${list}}`;
  });
  out = out.replace(/^\s*export\s+(const|let|var)\s+([A-Za-z_$][\w$]*)/gm, (_, kw, name) => {
    postExports.push(`__exports[${JSON.stringify(name)}] = ${name};`);
    return `${kw} ${name}`;
  });

  // 7. Handle export { a, b as c }
  out = out.replace(/^\s*export\s*\{([^}]+)\}\s*;?/gm, (_, list) => {
    const bindings = parseNamedBindings(list);
    for (const { imported, local } of bindings) {
      postExports.push(`__exports[${JSON.stringify(local)}] = ${imported};`);
    }
    return '';
  });

  if (postExports.length > 0) {
    out += '\n' + postExports.join('\n') + '\n';
  }

  return { code: out, deps };
}

function collectModules(entryRel) {
  const visited = new Map();
  const order = [];

  function visit(rel) {
    if (visited.has(rel)) return;
    const absPath = path.join(SRC_DIR, rel);
    if (!fs.existsSync(absPath)) {
      throw new Error(`Missing source module: ${absPath} (referenced as ${rel})`);
    }
    const raw = fs.readFileSync(absPath, 'utf8');
    const transformed = transformModule(raw, rel);
    visited.set(rel, transformed);
    for (const dep of transformed.deps) {
      visit(dep);
    }
    order.push(rel);
  }

  visit(entryRel);
  return { visited, order };
}

function escapeInlineScript(js) {
  return js.replace(/<\/script/gi, '<\\/script');
}

function build() {
  if (!fs.existsSync(VENDOR_THREE)) {
    throw new Error(`Missing vendored Three.js at ${VENDOR_THREE}`);
  }

  const threeSource = fs.readFileSync(VENDOR_THREE, 'utf8');
  const { visited, order } = collectModules(ENTRY_REL);

  const moduleEntries = order.map((rel) => {
    const { code } = visited.get(rel);
    return `${JSON.stringify(rel)}: function(__require, __exports) {\n${code}\n}`;
  });

  const appBundle = `(() => {
  'use strict';
  const __modules = {
${moduleEntries.join(',\n')}
  };
  const __cache = Object.create(null);
  function __require(id) {
    if (__cache[id]) return __cache[id];
    const fn = __modules[id];
    if (!fn) throw new Error('Torchlight bundler: unknown module ' + id);
    const exports = {};
    __cache[id] = exports;
    fn(__require, exports);
    return exports;
  }
  __require(${JSON.stringify(ENTRY_REL)});
})();`;

  // Verify bundled JS parses cleanly before writing HTML
  new vm.Script(appBundle, { filename: 'torchlight-depths.bundle.js' });

  const faviconSvg = encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">` +
      `<rect width="16" height="16" fill="#0a0e16"/>` +
      `<rect x="7" y="9" width="2" height="6" fill="#7c5332"/>` +
      `<rect x="6" y="8" width="4" height="2" fill="#4f5c73"/>` +
      `<rect x="6" y="4" width="4" height="4" fill="#ff8c2a"/>` +
      `<rect x="7" y="2" width="2" height="5" fill="#ffd26a"/>` +
      `<rect x="7" y="5" width="2" height="2" fill="#fff5cc"/>` +
    `</svg>`
  );

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>TORCHLIGHT DEPTHS</title>
  <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,${faviconSvg}" />
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      overflow: hidden;
      background: #0a0e16;
      touch-action: none;
    }
    #app {
      position: fixed;
      inset: 0;
      width: 100%;
      height: 100%;
      overflow: hidden;
      background: #0a0e16;
    }
    canvas {
      display: block;
      width: 100%;
      height: 100%;
      image-rendering: pixelated;
    }
  </style>
</head>
<body>
  <div id="app"></div>
  <script>${escapeInlineScript(threeSource)}</script>
  <script>${escapeInlineScript(appBundle)}</script>
</body>
</html>
`;

  fs.writeFileSync(OUTPUT_HTML, html, 'utf8');
  const kb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
  console.log(`Built ${OUTPUT_HTML} (${kb} KiB) from ${order.length} modules: ${order.join(', ')}`);
}

build();
