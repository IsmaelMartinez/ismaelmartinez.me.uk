/** What the title waits for: the rules and the words, and nothing that draws a circuit. */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const HERE = resolve('src/games/grandprix');

/** Every file, and every package, that comes with this one by what it imports for more than its types, as the compiler leaves it. */
function comes(from: string, met = new Set<string>()): Set<string> {
  if (met.has(from)) return met;
  met.add(from);
  const plain = ts.transpileModule(readFileSync(from, 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ESNext, verbatimModuleSyntax: true, removeComments: true } }).outputText;
  for (const q of ts.createSourceFile(from, plain, ts.ScriptTarget.ESNext).statements) {
    if (!(ts.isImportDeclaration(q) || ts.isExportDeclaration(q)) || !q.moduleSpecifier) continue;
    // Names that were all types leave an empty pair of brackets behind.
    const names = ts.isImportDeclaration(q) ? q.importClause?.namedBindings : q.exportClause;
    if (names && (ts.isNamedImports(names) || ts.isNamedExports(names)) && !names.elements.length && !(ts.isImportDeclaration(q) && q.importClause?.name)) continue;
    const path = (q.moduleSpecifier as ts.StringLiteral).text;
    const to = resolve(dirname(from), path.replace(/\.ts$/, '')) + '.ts';
    if (!path.startsWith('.')) met.add(path);
    else if (existsSync(to)) comes(to, met);
  }
  return met;
}

describe('Super Paddock: what the title waits for', () => {
  it('is not three.js nor anything that draws, which come after it', () => {
    const all = [...comes(`${HERE}/game.ts`)].map(f => f.replace(`${HERE}/`, ''));
    expect(all.filter(f => /^three\b|^gl\/(stage|assets|picture|camera|world)\.ts$/.test(f))).toEqual([]);
    expect(all).toContain('race.ts');
    expect(all).toContain('views.ts');
    expect([...comes(`${HERE}/gl/picture.ts`)]).toContain('three');
  });
});
