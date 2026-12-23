// Falsification tests for check-readme.mjs: node --test scripts/check-readme.test.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const checker = fileURLToPath(new URL('./check-readme.mjs', import.meta.url));

const GOOD = [
  '# Fixture',
  '',
  'A one-sentence description of the fixture.',
  '',
  '## Overview',
  '',
  'What the product does, for whom. The tech stack names Go 1.26 and Node.js 24.',
  '',
  '## Architecture',
  '',
  '```mermaid',
  'flowchart LR',
  '  web --> api',
  '```',
  '',
  '### Tech stack',
  '',
  '| Layer | Technology |',
  '| --- | --- |',
  '| API | Go (`api/common`) |',
  '',
  '## Repository structure',
  '',
  '```',
  'api/',
  '  common/     Go service',
  '  ingest/     Planned gateway (planned)',
  'web/          Next.js app',
  'docs/         Documentation',
  '```',
  '',
  '## Getting started',
  '',
  '### Prerequisites',
  '',
  '- Docker and Docker Compose',
  '',
  '### Quick start',
  '',
  '```bash',
  'git clone https://example.test/org/fixture.git',
  'cd fixture && make up   # start the stack',
  'cd web && npm run dev',
  '```',
  '',
  '## Documentation',
  '',
  '- [Overview](docs/overview.md)',
  '',
  '## Contributing',
  '',
  'Read the [Contributing guide](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md).',
  '',
  '## Security',
  '',
  'Report vulnerabilities privately: see the [Security policy](SECURITY.md).',
  '',
  '## License',
  '',
  'See [LICENSE](LICENSE).',
  '',
].join('\n');

const FILES = {
  Makefile: '.PHONY: up down\nup:\n\ttrue\ndown:\n\ttrue\n',
  'CONTRIBUTING.md': '# Contributing\n',
  'CODE_OF_CONDUCT.md': '# Code of Conduct\n',
  'SECURITY.md': '# Security\n',
  LICENSE: 'MIT\n',
  'docs/overview.md': '# Overview\n',
  'api/common/go.mod': 'module x\n\ngo 1.26.0\n',
  'web/.nvmrc': '24\n',
  'web/package.json': JSON.stringify({ scripts: { dev: 'x', lint: 'x' } }),
};

const sandboxes = [];
after(() => {
  for (const sandbox of sandboxes.splice(0)) {
    rmSync(sandbox, { recursive: true, force: true });
  }
});

function sandboxWith(readme, extra = {}) {
  const sandbox = mkdtempSync(join(tmpdir(), 'cuelabs-readme-'));
  sandboxes.push(sandbox);
  for (const [path, content] of Object.entries({
    'README.md': readme,
    ...FILES,
    ...extra,
  })) {
    if (content === null) continue;
    mkdirSync(dirname(join(sandbox, path)), { recursive: true });
    writeFileSync(join(sandbox, path), content);
  }
  return sandbox;
}

function run(args) {
  try {
    const stdout = execFileSync(process.execPath, args, { stdio: 'pipe' });
    return { status: 0, stdout: stdout.toString(), stderr: '' };
  } catch (error) {
    return {
      status: error.status ?? 1,
      stdout: '',
      stderr: error.stderr?.toString() ?? '',
    };
  }
}

const check = (readme, extra) => run([checker, sandboxWith(readme, extra)]);

const CASES = [
  [
    'a missing section',
    GOOD.replace('## Security', '## Reporting'),
    'missing section "Security"',
  ],
  [
    'a heading outside the list',
    `${GOOD}\n## Extras\n`,
    'is not a README section',
  ],
  [
    'a heading in the wrong case',
    GOOD.replace('## Getting started', '## Getting Started'),
    'must read "Getting started"',
  ],
  [
    'sections out of order',
    GOOD.replace('## Overview', '## @@')
      .replace('## Architecture', '## Overview')
      .replace('## @@', '## Architecture'),
    'is out of order',
  ],
  [
    'a duplicate section',
    `${GOOD}\n## License\n\nSee [LICENSE](LICENSE).\n`,
    'duplicate section "License"',
  ],
  [
    'a Roadmap section',
    GOOD.replace('## Overview', '## Roadmap\n\nLater.\n\n## Overview'),
    '"Roadmap" does not belong',
  ],
  [
    'a Changelog subsection',
    `${GOOD}\n### Changelog\n`,
    '"Changelog" does not belong',
  ],
  ['a status line', `${GOOD}\n**Status:** alpha.\n`, 'status and roadmap'],
  [
    'a file that does not open with the title',
    `Intro.\n\n${GOOD}`,
    'opens with the level-1 title',
  ],
  [
    'a title with no description',
    GOOD.replace('A one-sentence description of the fixture.\n', ''),
    'followed by a description',
  ],
  ['a second title', `${GOOD}\n# Another\n`, 'only one level-1 heading'],
  [
    'an architecture with no diagram',
    GOOD.replace('```mermaid\nflowchart LR\n  web --> api\n```', 'Words only.'),
    'Architecture holds a diagram',
  ],
  [
    'Getting started without Prerequisites',
    GOOD.replace('### Prerequisites', '### Requirements'),
    'missing "### Prerequisites"',
  ],
  [
    'Prerequisites not first',
    GOOD.replace('### Prerequisites', '### Intro\n\n### Prerequisites'),
    'comes first',
  ],
  [
    'Getting started with no commands',
    GOOD.replace(/```bash[\s\S]*?```\n/, 'Run it.\n'),
    'shows the commands to run in a code block',
  ],
  [
    'a tree path that does not exist',
    GOOD.replace('  common/     Go service', '  billing/    Go service'),
    'lists `api/billing/`, which does not exist',
  ],
  [
    'a table path that does not exist',
    GOOD.replace(
      /```\napi\/[\s\S]*?```\n/,
      '| Path | Holds |\n| --- | --- |\n| [`lib/`](lib/) | Library |\n',
    ),
    'lists `lib/`, which does not exist',
  ],
  [
    'a structure with no paths',
    GOOD.replace(/```\napi\/[\s\S]*?```\n/, 'Folders, roughly.\n'),
    'Repository structure lists paths',
  ],
  [
    'an inline path that does not exist',
    GOOD.replace('(`api/common`)', '(`api/billing`)'),
    '`api/billing` does not exist',
  ],
  [
    'a broken relative link',
    `${GOOD}\nSee [it](docs/nope.md).\n`,
    'no such file',
  ],
  [
    'an absolute repository link',
    `${GOOD}\nSee [it](/docs/overview.md).\n`,
    'relative to the repository root',
  ],
  [
    'a broken image',
    `${GOOD}\n<img src="docs/logo.png">\n`,
    'link docs/logo.png: no such file',
  ],
  [
    'Documentation with no link',
    GOOD.replace('- [Overview](docs/overview.md)', 'See docs.'),
    'Documentation links the documentation',
  ],
  [
    'an unlinked CONTRIBUTING.md',
    GOOD.replace('[Contributing guide](CONTRIBUTING.md)', 'Contributing guide'),
    'Contributing must link CONTRIBUTING.md',
  ],
  [
    'an unlinked CODE_OF_CONDUCT.md',
    GOOD.replace('[Code of Conduct](CODE_OF_CONDUCT.md)', 'Code of Conduct'),
    'Contributing must link CODE_OF_CONDUCT.md',
  ],
  [
    'an unlinked SECURITY.md',
    GOOD.replace('[Security policy](SECURITY.md)', 'Security policy'),
    'Security must link SECURITY.md',
  ],
  [
    'an unlinked LICENSE',
    GOOD.replace('[LICENSE](LICENSE)', 'LICENSE'),
    'License must link LICENSE',
  ],
  [
    'a make target the Makefile lacks',
    GOOD.replace('make up', 'make start'),
    'the Makefile has no such target',
  ],
  [
    'a package script the manifest lacks',
    GOOD.replace('npm run dev', 'npm run serve'),
    'web/package.json has no "serve" script',
  ],
  [
    'a cd into a missing directory',
    GOOD.replace('cd web', 'cd client'),
    '`cd client`: no such directory',
  ],
  [
    'a Go version that disagrees',
    GOOD.replace('Go 1.26', 'Go 1.24'),
    'Go 1.24 disagrees with go.mod',
  ],
  [
    'a Node version that disagrees',
    GOOD.replace('Node.js 24', 'Node.js 22'),
    'Node 22 disagrees with .nvmrc',
  ],
  [
    'a GitHub token',
    `${GOOD}\n${['GITHUB_TOKEN', ['ghp', 'a'.repeat(36)].join('_')].join('=')}\n`,
    'GitHub token',
  ],
  [
    'a secret given a value',
    `${GOOD}\n${['JWT_SECRET', 'dev-only'].join('=')}\n`,
    'secret-named variable is given a value',
  ],
  [
    'credentials inside a URL',
    `${GOOD}\nSee ${['https://user', 'pass@example.test/x'].join(':')}\n`,
    'credentials inside a URL',
  ],
  [
    'an unfilled placeholder',
    `${GOOD}\n{{product}}\n`,
    'unfilled template placeholder',
  ],
];

describe('check-readme', () => {
  it('passes a README that follows the standard', () => {
    const result = check(GOOD);
    assert.equal(result.stderr, '');
    assert.equal(result.status, 0);
  });

  it('checks the repository above the script when given no argument', () => {
    const sandbox = sandboxWith(GOOD);
    mkdirSync(join(sandbox, 'scripts'));
    cpSync(checker, join(sandbox, 'scripts', 'check-readme.mjs'));
    assert.equal(run([join(sandbox, 'scripts', 'check-readme.mjs')]).status, 0);
  });

  it('fails when README.md is missing', () => {
    const result = run([checker, sandboxWith(GOOD, { 'README.md': null })]);
    assert.equal(result.status, 3);
    assert.match(result.stderr, /README\.md: missing/);
  });

  for (const [name, readme, message] of CASES) {
    it(`fails on ${name}`, () => {
      assert.notEqual(readme, GOOD);
      const result = check(readme);
      assert.equal(result.status, 3, result.stdout);
      assert.ok(result.stderr.includes(message), result.stderr);
    });
  }

  it('reads runtime pins from Dockerfile base images', () => {
    const readme = GOOD.replace('Node.js 24.', 'Node.js 24 and Python 3.12.');
    const dockerfile = 'FROM mirror.example/library/python:3.13-slim AS base\n';
    const result = check(readme, { 'api/common/Dockerfile': dockerfile });
    assert.ok(
      result.stderr.includes('Python 3.12 disagrees with Dockerfile'),
      result.stderr,
    );
    const agreed = check(readme, {
      'api/common/Dockerfile': dockerfile.replace('3.13', '3.12'),
    });
    assert.equal(agreed.status, 0, agreed.stderr);
  });

  it('accepts a table structure, a tagline and paths marked planned', () => {
    const readme = GOOD.replace(
      '# Fixture\n\n',
      '# Fixture\n\n> **A tagline.**\n\n',
    ).replace(
      /```\napi\/[\s\S]*?```\n/,
      '| Path | Holds |\n| --- | --- |\n| [`web/`](web/) | App |\n| `engine/` | Runtime (planned) |\n',
    );
    const result = check(readme);
    assert.equal(result.stderr, '');
    assert.equal(result.status, 0);
  });
});
