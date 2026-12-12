// Token launch radar entrypoint, written for Node 22 with no dependencies.
//
// Input is the sealed DefiLlama snapshot. The model in lib/model.ts turns it
// into a ranked board of pre-token protocols, and this file writes every
// artefact the grader expects into the output directory: board.json for the
// gate, data.js for the static dashboard, copies of dashboard/ and
// screenshots/, and finally dossier.json for the judge.
//
// Local run:
//   mkdir -p out
//   MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json

import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));

// Caps mirrored from the gate so the dossier we write matches the rebuild.
const DOSSIER_TEXT_LIMIT = 65_536;
const SCREENSHOT_LIMITS = { max: 4, max_bytes: 524_288 };
const SAFE_IMAGE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

// Read a --flag value in either "--flag value" or "--flag=value" form.
function flagValue(flag: string, fallback: string): string {
  const argv = process.argv;
  const spaced = argv.indexOf(`--${flag}`);
  if (spaced !== -1 && spaced + 1 < argv.length) {
    return argv[spaced + 1]!;
  }
  const joined = argv.find((item) => item.startsWith(`--${flag}=`));
  if (joined !== undefined) {
    return joined.slice(flag.length + 3);
  }
  return fallback;
}

function fail(message: string, code: number): never {
  process.stderr.write(`token radar: ${message}\n`);
  process.exit(code);
}

const inputPath = flagValue('input', '/input');
const snapshotPath = inputPath.endsWith('.json')
  ? inputPath
  : join(inputPath, 'snapshot.json');
if (!existsSync(snapshotPath)) {
  fail(
    `no snapshot at ${snapshotPath}: pass --input <snapshot.json|directory> or mount the sealed /input`,
    2,
  );
}
const outputDir = flagValue('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const snapshot = parseSnapshot(readFileSync(snapshotPath, 'utf8'));
const { board, radar } = buildRadar(snapshot);
const problem = boardIssue(board, snapshot);
if (problem !== null) {
  fail(`the model wrote a board the gate refuses: ${problem}`, 1);
}

mkdirSync(outputDir, { recursive: true });
writeFileSync(join(outputDir, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
writeFileSync(join(outputDir, 'data.js'), dataScript(radar));

// Copy regular, non-hidden files from one folder to another; return names.
function copyFolder(source: string, target: string): string[] {
  if (!existsSync(source)) {
    return [];
  }
  mkdirSync(target, { recursive: true });
  const names: string[] = [];
  for (const name of readdirSync(source)) {
    if (name.startsWith('.')) {
      continue;
    }
    const full = join(source, name);
    if (!statSync(full).isFile()) {
      continue;
    }
    copyFileSync(full, join(target, name));
    names.push(name);
  }
  return names;
}

copyFolder(join(repoRoot, 'dashboard'), join(outputDir, 'dashboard'));
const screenshots = copyFolder(
  join(repoRoot, 'screenshots'),
  join(outputDir, 'screenshots'),
);
if (screenshots.length < 3) {
  fail(
    `screenshots/ holds ${screenshots.length} image${screenshots.length === 1 ? '' : 's'}: hand in 3, the board, a detail view and a filtered view`,
    1,
  );
}
for (const name of screenshots) {
  if (!SAFE_IMAGE_NAME.test(name)) {
    fail(
      `screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters`,
      1,
    );
  }
}

// Dossier last, because the scorer rebuilds and byte-compares it.
const dossier = buildDossier(outputDir, {
  text_max_bytes: DOSSIER_TEXT_LIMIT,
  screenshots: SCREENSHOT_LIMITS,
  dashboard: { max_files: 400, max_bytes: 4_194_304 },
});
writeFileSync(join(outputDir, 'dossier.json'), dossier);

const summaryLines = [
  `token radar: ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} on the watchlist, ${board.length} rows scored (${radar.early_size} early, ${radar.live_size} live set aside)`,
  `token radar: wrote ${join(outputDir, 'board.json')}, ${join(outputDir, 'data.js')}, ${join(outputDir, 'dashboard')} (3 files), ${join(outputDir, 'screenshots')} (${screenshots.length} images) and ${join(outputDir, 'dossier.json')}`,
];
process.stdout.write(`${summaryLines.join('\n')}\n`);
