// SALTWORK — hand-in program (Node 22, standard library only).
//
// It copies this repository's game/ and screenshots/ beside this file into
// the output directory (MAKEFUN_OUTPUT_DIR, default /output) and writes
// dossier.json there with the vendored make.fun library's dossier builder.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The run is deterministic: the same inputs always produce the same bytes.
// It never writes into the repository, never touches the network, and never
// changes the output directory itself — only the files it creates inside it.

import { chmodSync, cpSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps for this competition.
const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function fail(message: string): never {
  console.error(`main.ts: ${message}`);
  process.exit(1);
}

// Copy one tree of plain files. Every copied file is left at mode 0644 so a
// run under a strict umask still hands in readable, identical outputs.
// Symlinks are refused: game/ holds plain files only.
function copyTree(src: string, dest: string): void {
  if (!existsSync(src)) fail(`${src} is missing`);
  mkdirSync(dest, { recursive: true });
  cpSync(src, dest, { recursive: true, dereference: false });
  const stack: string[] = [dest];
  while (stack.length > 0) {
    const dir = stack.pop()!;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isSymbolicLink()) fail(`${path} is a symbolic link (plain files only)`);
      if (entry.isDirectory()) stack.push(path);
      else if (entry.isFile()) chmodSync(path, 0o644);
    }
  }
}

// Count the plain files under a tree, refusing anything that is not a file
// or a directory (a symlink or special file fails the hand-in).
function countPlainFiles(root: string): number {
  let count = 0;
  const stack: string[] = [root];
  while (stack.length > 0) {
    const dir = stack.pop()!;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isSymbolicLink() || (!entry.isDirectory() && !entry.isFile())) {
        fail(`${path} is not a plain file or directory`);
      }
      if (entry.isDirectory()) stack.push(path);
      else count++;
    }
  }
  return count;
}

// Verification pass over the copied output, before the dossier builder runs:
// the entry must already satisfy the caps the scorer enforces, so a failure
// here names the file and the cap instead of surfacing as a dossier refusal.
function verifyOutput(out: string): void {
  const problems: string[] = [];
  const indexPath = join(out, 'game', 'index.html');
  if (!existsSync(indexPath)) problems.push('game/index.html is missing');
  else if (statSync(indexPath).size > 1048576) problems.push(`game/index.html is over 1 MiB`);
  const gameFiles = countPlainFiles(join(out, 'game'));
  if (gameFiles > CAPS.game_max_files) problems.push(`game/ holds ${gameFiles} files (max ${CAPS.game_max_files})`);
  const shotsDir = join(out, 'screenshots');
  const shots = readdirSync(shotsDir).filter((name) => !name.startsWith('.')).sort();
  if (shots.length < 3 || shots.length > 4) problems.push(`screenshots/ holds ${shots.length} images (need 3 or 4)`);
  for (const name of shots) {
    const path = join(shotsDir, name);
    const bytes = statSync(path).size;
    if (bytes > 262144) problems.push(`screenshots/${name} is ${bytes} bytes (max 262144)`);
    const head = readFileSync(path).subarray(0, 3);
    const isPng = head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e;
    const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    if (!isPng && !isJpeg) problems.push(`screenshots/${name} is neither a PNG nor a JPEG`);
  }
  if (problems.length > 0) {
    console.error(`main.ts: output fails verification (${problems.length}):`);
    for (const p of problems) console.error(`  ${p}`);
    process.exit(1);
  }
}

function main(): void {
  mkdirSync(outDir, { recursive: true });
  copyTree(join(repoRoot, 'game'), join(outDir, 'game'));
  copyTree(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'));
  verifyOutput(outDir);

  let dossier: Uint8Array;
  try {
    dossier = buildDossier(outDir, CAPS);
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(`main.ts: no dossier.json written: buildDossier refuses this entry: ${err.message}`);
      process.exit(1);
    }
    throw err;
  }
  writeFileSync(join(outDir, 'dossier.json'), dossier, { mode: 0o644 });
  // writeFileSync's mode is masked by the umask; set the hand-in mode plainly.
  chmodSync(join(outDir, 'dossier.json'), 0o644);
  console.log(`main.ts: wrote ${join(outDir, 'dossier.json')} (${dossier.length} bytes)`);
}

main();
