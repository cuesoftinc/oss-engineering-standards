// Holds the root README.md to the CueLABS README standard.
//
//   node scripts/check-readme.mjs [repository-root]
//
// Without an argument the root is the directory above this script, so the
// copy in a repository checks that repository. Dependency-free; exits 3 with
// one line per failure.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(
  process.argv[2] ?? fileURLToPath(new URL('../', import.meta.url)),
);
const failures = [];

// Level-2 headings, every one required, in this order.
const SECTIONS = [
  'Overview',
  'Architecture',
  'Repository structure',
  'Getting started',
  'Documentation',
  'Contributing',
  'Security',
  'License',
];
// Shared files a section links instead of repeating them.
const SECTION_LINKS = {
  Contributing: ['CONTRIBUTING.md', 'CODE_OF_CONDUCT.md'],
  Security: ['SECURITY.md'],
  License: ['LICENSE'],
};
const BANNED_HEADINGS =
  /^(status|roadmap|changelog|release notes|what'?s new|todo)$/i;
const SECRET_PATTERNS = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'private key'],
  [/\bgh[pousr]_[A-Za-z0-9]{20,}/, 'GitHub token'],
  [/\bgithub_pat_[A-Za-z0-9_]{20,}/, 'GitHub token'],
  [/\bAKIA[0-9A-Z]{16}\b/, 'AWS access key id'],
  [/\bAIza[0-9A-Za-z_-]{30,}/, 'Google API key'],
  [/\bxox[abprs]-[A-Za-z0-9-]{10,}/, 'Slack token'],
  [/\b(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9]{16,}/, 'payment provider key'],
  [
    /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/,
    'JSON web token',
  ],
  [/\bBearer\s+[A-Za-z0-9._~+/-]{20,}/, 'bearer token'],
  [
    /\b[a-z][a-z0-9+.-]*:\/\/[^\s/:@`]+:(?![$<{])[^\s/@`]+@/i,
    'credentials inside a URL',
  ],
];
const ASSIGNMENT =
  /\b[A-Z][A-Z0-9_]*(?:TOKEN|SECRET|KEY|PASSWORD|PASSPHRASE|CREDENTIALS?)\s*=\s*(?!['"]?(?:\$|<|\{|\.{3}|\*{3}|x{3}|$))['"]?[^\s'"`]{3,}/;
const PLACEHOLDER = /[<>*{}$]|\.\.\./;
const PLANNED = /\bplanned\b/i;
const SKIP_DIRS = new Set(['.git', 'node_modules', 'vendor', '.venv']);

function fail(line, message) {
  failures.push(
    line ? `README.md:${line}: ${message}` : `README.md: ${message}`,
  );
}

function read(name) {
  try {
    return readFileSync(join(root, name), 'utf8');
  } catch {
    return null;
  }
}

function isDirectory(path) {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function decode(value) {
  try {
    return decodeURI(value);
  } catch {
    return value;
  }
}

function agrees(claimed, pinned) {
  const a = claimed.split('.');
  const b = pinned.split('.');
  return a.length <= b.length && a.every((part, index) => part === b[index]);
}

function isLinkTo(target, file) {
  return new RegExp(`^(?:\\./)?${escapeRegExp(file)}(?:[#?].*)?$`).test(target);
}

// The root, each top-level directory and each directory below those: where a
// monorepo keeps its service manifests (web/.nvmrc, api/<service>/go.mod).
function manifestDirectories() {
  const found = [root];
  const children = (dir) => {
    try {
      return readdirSync(dir, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && !SKIP_DIRS.has(entry.name))
        .map((entry) => join(dir, entry.name));
    } catch {
      return [];
    }
  };
  for (const top of children(root)) {
    found.push(top);
    found.push(...children(top));
  }
  return found;
}

function loadMakefile() {
  const makefile = read('Makefile') ?? read('makefile') ?? read('GNUmakefile');
  if (makefile === null) return null;
  const names = new Set();
  const patterns = [];
  for (const line of makefile.split(/\r?\n/)) {
    const phony = /^\.PHONY\s*:(.*)$/.exec(line);
    const rule = /^([A-Za-z0-9_%$(][^:=#\t]*?)\s*:(?![=:])/.exec(line);
    const listed = phony
      ? phony[1].trim().split(/\s+/)
      : rule
        ? rule[1].trim().split(/\s+/)
        : [];
    for (const name of listed) {
      if (name === '' || name.includes('$') || name.startsWith('.')) continue;
      if (name.includes('%')) {
        const pattern = name.split('%').map(escapeRegExp).join('.+');
        patterns.push(new RegExp(`^${pattern}$`));
      } else {
        names.add(name);
      }
    }
  }
  return (name) =>
    names.has(name) || patterns.some((pattern) => pattern.test(name));
}

const source = read('README.md');
if (source === null) {
  console.error('README.md: missing');
  process.exit(3);
}

// Every line, marked with the fenced block it sits in (if any).
const entries = [];
let open = null;
let blocks = 0;
source.split(/\r?\n/).forEach((text, index) => {
  const fence = /^\s{0,3}(`{3,}|~{3,})\s*([^\s`]*)/.exec(text);
  const entry = { text, number: index + 1, block: open?.id ?? null };
  if (open) {
    entry.lang = open.lang;
    if (
      fence &&
      fence[1][0] === open.marker[0] &&
      fence[1].length >= open.marker.length
    ) {
      entry.edge = true;
      open = null;
    }
  } else if (fence) {
    blocks += 1;
    open = { marker: fence[1], lang: fence[2].toLowerCase(), id: blocks };
    Object.assign(entry, { block: open.id, lang: open.lang, edge: true });
  }
  entries.push(entry);
});
const prose = entries.filter((entry) => entry.block === null);

const headings = [];
for (const entry of prose) {
  const match = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(entry.text);
  if (match) {
    headings.push({
      level: match[1].length,
      title: match[2],
      number: entry.number,
    });
  }
}

function rangeOf(heading) {
  const next = headings.find(
    (h) => h.number > heading.number && h.level <= heading.level,
  );
  return { from: heading.number, to: next ? next.number : Infinity };
}
const within = (range) => (entry) =>
  entry.number > range.from && entry.number < range.to;

// Opening: the title, then a description before the first section.
const firstLine = entries.find((entry) => entry.text.trim() !== '');
if (!firstLine || firstLine.block !== null || !/^#\s+\S/.test(firstLine.text)) {
  fail(firstLine?.number, 'the file opens with the level-1 title');
} else {
  const firstSection = headings.find((h) => h.level === 2);
  const intro = prose.filter(
    (entry) =>
      entry.number > firstLine.number &&
      entry.number < (firstSection?.number ?? Infinity),
  );
  const described = intro.some(
    (entry) =>
      entry.text.trim() !== '' &&
      !/^\s*(?:#|\||!\[|\[!\[|<|-{3,}\s*$|\*{3,}\s*$)/.test(entry.text),
  );
  if (!described) {
    fail(
      firstLine.number,
      'the title is followed by a description of the project before the first section',
    );
  }
}
for (const heading of headings.filter((h) => h.level === 1).slice(1)) {
  fail(heading.number, 'only one level-1 heading: the title');
}

// Sections: the closed list, each once, in order.
const known = new Map();
let furthest = -1;
for (const heading of headings.filter((h) => h.level === 2)) {
  const rank = SECTIONS.indexOf(heading.title);
  if (rank === -1) {
    const near = SECTIONS.find(
      (name) => name.toLowerCase() === heading.title.toLowerCase(),
    );
    if (near) {
      fail(heading.number, `heading "${heading.title}" must read "${near}"`);
    } else if (!BANNED_HEADINGS.test(heading.title)) {
      fail(
        heading.number,
        `"${heading.title}" is not a README section: nest it as a level-3 heading under the nearest one, or move it to docs/`,
      );
    }
    continue;
  }
  if (known.has(heading.title)) {
    fail(heading.number, `duplicate section "${heading.title}"`);
    continue;
  }
  known.set(heading.title, heading);
  if (rank < furthest) {
    fail(
      heading.number,
      `"${heading.title}" is out of order; the order is ${SECTIONS.join(', ')}`,
    );
  }
  furthest = Math.max(furthest, rank);
}
for (const name of SECTIONS) {
  if (!known.has(name)) fail(null, `missing section "${name}"`);
}

for (const heading of headings) {
  if (heading.level >= 2 && BANNED_HEADINGS.test(heading.title)) {
    fail(
      heading.number,
      `"${heading.title}" does not belong in the README (history is CHANGELOG.md, plans live in docs/)`,
    );
  }
}
for (const entry of prose) {
  if (/^\s*[*_]*(?:status|roadmap)[*_]*\s*:/i.test(entry.text)) {
    fail(entry.number, 'status and roadmap are not README content');
  }
}

// Secrets and template leftovers, anywhere in the file.
for (const entry of entries) {
  if (/\{\{[^}]*\}\}/.test(entry.text)) {
    fail(entry.number, 'unfilled template placeholder');
  }
  for (const [pattern, label] of SECRET_PATTERNS) {
    if (pattern.test(entry.text)) {
      fail(
        entry.number,
        `${label}: a public README names variables only, never their values`,
      );
    }
  }
  if (ASSIGNMENT.test(entry.text)) {
    fail(
      entry.number,
      'a secret-named variable is given a value: name it and point at .env.example',
    );
  }
}

// Section contents.
const architecture = known.get('Architecture');
if (architecture) {
  const range = rangeOf(architecture);
  const diagram = entries
    .filter(within(range))
    .some(
      (entry) =>
        (entry.edge && entry.lang === 'mermaid') ||
        (entry.block === null && /!\[[^\]]*\]\(|<img\s/i.test(entry.text)),
    );
  if (!diagram) {
    fail(
      architecture.number,
      'Architecture holds a diagram: a mermaid block or an image',
    );
  }
}

const gettingStarted = known.get('Getting started');
if (gettingStarted) {
  const range = rangeOf(gettingStarted);
  const children = headings.filter((h) => h.level === 3 && within(range)(h));
  if (!children.some((h) => h.title === 'Prerequisites')) {
    fail(
      gettingStarted.number,
      'Getting started is missing "### Prerequisites"',
    );
  } else if (children[0].title !== 'Prerequisites') {
    fail(
      gettingStarted.number,
      '"### Prerequisites" comes first in Getting started',
    );
  }
  if (!entries.filter(within(range)).some((entry) => entry.edge)) {
    fail(
      gettingStarted.number,
      'Getting started shows the commands to run in a code block',
    );
  }
}

const linkTargets = [];
for (const entry of prose) {
  const text = entry.text.replace(/`[^`]*`/g, '');
  for (const match of text.matchAll(
    /!?\[[^\]]*\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g,
  )) {
    linkTargets.push({ number: entry.number, target: match[1] });
  }
  for (const match of text.matchAll(/\b(?:src|href)\s*=\s*"([^"]+)"/gi)) {
    linkTargets.push({ number: entry.number, target: match[1] });
  }
}
for (const { number, target } of linkTargets) {
  if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith('#')) continue;
  const path = decode(target.split(/[#?]/)[0]);
  if (path.startsWith('/')) {
    fail(number, `link ${target}: use a path relative to the repository root`);
  } else if (path !== '' && !existsSync(resolve(root, path))) {
    fail(number, `link ${target}: no such file`);
  }
}

const documentation = known.get('Documentation');
if (documentation) {
  const range = rangeOf(documentation);
  if (!linkTargets.some(({ number }) => within(range)({ number }))) {
    fail(documentation.number, 'Documentation links the documentation');
  }
}
for (const [section, files] of Object.entries(SECTION_LINKS)) {
  const heading = known.get(section);
  if (!heading) continue;
  const range = rangeOf(heading);
  for (const file of files) {
    const linked = linkTargets.some(
      ({ number, target }) =>
        within(range)({ number }) && isLinkTo(target, file),
    );
    if (existsSync(join(root, file)) && !linked) {
      fail(heading.number, `${section} must link ${file}`);
    }
  }
}

// Repository structure: every path it lists exists, unless marked planned.
const structure = known.get('Repository structure');
if (structure) {
  const range = rangeOf(structure);
  const listed = [];
  let stack = [];
  let currentBlock = null;
  for (const entry of entries.filter(within(range))) {
    if (entry.block !== null) {
      if (entry.edge) continue;
      if (entry.block !== currentBlock) {
        currentBlock = entry.block;
        stack = [];
      }
      // A tree line: indentation (or box-drawing guides), the path, a note.
      const line = entry.text.replace(/[│├└─┬┼]/g, ' ');
      const match = /^(\s*)(\S+)(.*)$/.exec(line);
      if (!match || match[2].startsWith('#')) continue;
      const indent = match[1].length;
      while (stack.length > 0 && stack.at(-1).indent >= indent) stack.pop();
      const path = (stack.at(-1)?.path ?? '') + match[2];
      if (match[2].endsWith('/')) stack.push({ indent, path });
      listed.push({ number: entry.number, path, note: match[3] });
    } else {
      const match = /^\|\s*\[?`([^`]+)`\]?(?:\([^)]*\))?\s*\|(.*)$/.exec(
        entry.text,
      );
      if (match) {
        listed.push({ number: entry.number, path: match[1], note: match[2] });
      }
    }
  }
  if (listed.length === 0) {
    fail(
      structure.number,
      'Repository structure lists paths: a code-block tree or a | `path/` | what it holds | table',
    );
  }
  for (const { number, path, note } of listed) {
    if (PLACEHOLDER.test(path) || PLANNED.test(note)) continue;
    if (!existsSync(join(root, path))) {
      fail(
        number,
        `Repository structure lists \`${path}\`, which does not exist (mark it planned if it is)`,
      );
    }
  }
}

// Paths in inline code under an existing top-level directory exist.
for (const entry of prose) {
  if (PLANNED.test(entry.text)) continue;
  for (const match of entry.text.matchAll(/`([^`\s]+)`/g)) {
    const path = match[1];
    if (
      !/^[A-Za-z0-9._-]+(?:\/[A-Za-z0-9._@-]+)+\/?$/.test(path) ||
      path.startsWith('.') ||
      !isDirectory(join(root, path.split('/')[0]))
    ) {
      continue;
    }
    if (!existsSync(join(root, path))) {
      fail(entry.number, `\`${path}\` does not exist`);
    }
  }
}

// Commands: make targets and package scripts the README names exist.
const isTarget = loadMakefile();
const scriptsCache = new Map();
function scriptsAt(dir) {
  if (!scriptsCache.has(dir)) {
    let scripts = null;
    try {
      scripts =
        JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).scripts ??
        {};
    } catch {
      scripts = null;
    }
    scriptsCache.set(dir, scripts);
  }
  return scriptsCache.get(dir);
}
function where(dir) {
  return relative(root, dir) || 'the repository root';
}

const snippets = [];
for (const entry of entries) {
  if (entry.block !== null) {
    if (!entry.edge && !['mermaid', 'text', 'txt'].includes(entry.lang)) {
      snippets.push({
        number: entry.number,
        text: entry.text.replace(/(?:^|\s)#.*$/, ''),
        block: entry.block,
      });
    }
  } else {
    for (const match of entry.text.matchAll(/`([^`]+)`/g)) {
      snippets.push({ number: entry.number, text: match[1], block: null });
    }
  }
}
let cwd = root;
let cwdBlock = null;
let cloned = null;
for (const { number, text, block } of snippets) {
  if (block === null || block !== cwdBlock) {
    cwd = root;
    cwdBlock = block;
    cloned = null;
  }
  for (const command of text.split(/&&|\|\||;|\|/)) {
    const words = command.trim().split(/\s+/);
    // `git clone <url> [dir]` then `cd <dir>` lands in this repository.
    if (words[0] === 'git' && words[1] === 'clone') {
      const operands = words.slice(2).filter((word) => !word.startsWith('-'));
      cloned =
        operands[1] ??
        operands[0]
          ?.replace(/\/+$/, '')
          .split(/[/:]/)
          .at(-1)
          .replace(/\.git$/, '');
      continue;
    }
    if (words[0] === 'cd' && words[1]) {
      const target = words[1];
      if (cloned && target.replace(/\/+$/, '') === cloned) {
        cwd = root;
        cloned = null;
      } else if (PLACEHOLDER.test(target) || /^[-~]/.test(target)) {
        cwd = null;
      } else if (!isDirectory(resolve(cwd ?? root, target))) {
        fail(number, `\`cd ${target}\`: no such directory`);
        cwd = null;
      } else {
        cwd = resolve(cwd ?? root, target);
      }
      continue;
    }
    const make = /^make\s+(?:-\S+\s+)*([A-Za-z0-9_.][^\s'"`]*)/.exec(
      command.trim(),
    );
    if (make && !PLACEHOLDER.test(make[1]) && !make[1].includes('=')) {
      if (!isTarget) {
        fail(number, `\`make ${make[1]}\`: there is no Makefile`);
      } else if (!isTarget(make[1])) {
        fail(number, `\`make ${make[1]}\`: the Makefile has no such target`);
      }
      continue;
    }
    const pkg =
      /^(npm|bun|pnpm|yarn)\s+((?:--prefix|-C|--cwd)\s+(\S+)\s+)?(?:run\s+([^\s'"`]+)|(test|start)\b)/.exec(
        command.trim(),
      );
    if (!pkg) continue;
    const name = pkg[4] ?? pkg[5];
    if (PLACEHOLDER.test(name) || name.startsWith('-')) continue;
    let dir = cwd;
    if (pkg[3]) {
      if (PLACEHOLDER.test(pkg[3])) continue;
      dir = resolve(cwd ?? root, pkg[3]);
    }
    if (dir === null) continue;
    const scripts = scriptsAt(dir);
    if (scripts === null) {
      if (dir !== root) {
        fail(
          number,
          `\`${command.trim()}\`: ${where(dir)} has no package.json`,
        );
      }
    } else if (!Object.hasOwn(scripts, name)) {
      fail(
        number,
        `\`${command.trim()}\`: ${where(dir)}/package.json has no "${name}" script`,
      );
    }
  }
}

// Runtime versions agree with the files that pin them.
// A version file pins its runtime; a Dockerfile's base image pins it too.
const pins = { Node: [], Go: [], Python: [] };
const pinFiles = { Node: new Set(), Go: new Set(), Python: new Set() };
function pin(runtime, value, file) {
  if (value && /^\d+(?:\.\d+)*$/.test(value)) {
    pins[runtime].push(value);
    pinFiles[runtime].add(file);
  }
}
function readAt(dir, file) {
  try {
    return readFileSync(join(dir, file), 'utf8');
  } catch {
    return null;
  }
}
const IMAGES = { node: 'Node', golang: 'Go', python: 'Python' };
for (const dir of manifestDirectories()) {
  for (const file of ['.nvmrc', '.node-version']) {
    pin('Node', readAt(dir, file)?.trim().replace(/^v/, ''), file);
  }
  pin(
    'Go',
    /^go\s+(\d+(?:\.\d+)*)/m.exec(readAt(dir, 'go.mod') ?? '')?.[1],
    'go.mod',
  );
  pin('Python', readAt(dir, '.python-version')?.trim(), '.python-version');
  let names = [];
  try {
    names = readdirSync(dir).filter((name) =>
      /^Dockerfile(?:\..+)?$/.test(name),
    );
  } catch {
    names = [];
  }
  for (const name of names) {
    for (const match of (readAt(dir, name) ?? '').matchAll(
      /^\s*FROM\s+(?:--\S+\s+)*(?:\S*\/)?(node|golang|python):v?(\d+(?:\.\d+)*)/gim,
    )) {
      pin(IMAGES[match[1].toLowerCase()], match[2], 'Dockerfile');
    }
  }
}
const CLAIMS = {
  Node: /\bNode(?:\.js)?\s+v?(\d+(?:\.\d+)*)/gi,
  Go: /\bGo\s+(1\.\d+(?:\.\d+)*)/g,
  Python: /\bPython\s+(3\.\d+(?:\.\d+)*)/g,
};
const PIN_FILES = Object.fromEntries(
  Object.entries(pinFiles).map(([runtime, files]) => [
    runtime,
    [...files].sort().join(' or '),
  ]),
);
for (const entry of prose) {
  const text = entry.text.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');
  for (const [runtime, pattern] of Object.entries(CLAIMS)) {
    if (pins[runtime].length === 0) continue;
    for (const match of text.matchAll(pattern)) {
      if (!pins[runtime].some((pin) => agrees(match[1], pin))) {
        fail(
          entry.number,
          `${runtime} ${match[1]} disagrees with ${PIN_FILES[runtime]} (${[...new Set(pins[runtime])].join(', ')})`,
        );
      }
    }
  }
}

if (failures.length > 0) {
  const list = failures.map((failure) => `- ${failure}`).join('\n');
  console.error(
    `README.md does not follow the CueLABS README standard:\n${list}`,
  );
  process.exit(3);
}
console.log('check-readme: README.md follows the standard.');
