import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const module = { exports: {} };
const code = ts.transpileModule(readFileSync('src/utils/productoCostosFiltros.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
vm.runInNewContext(code, { module, exports: module.exports });
const { prepararFiltrosCostos } = module.exports;
const filtros = { rubro_id: 'rubro', subrubro_id: '', proveedor_id: '', marca_id: '', descripcion: 'Cable' };
for (const [codigo, prefijo, codigos] of [
  ['', '', ''], ['  ', '', ''], [' ABC ', 'ABC', ''], ['ABC-001', 'ABC-001', ''],
  ['ABC-001,ABC-002', '', 'ABC-001,ABC-002'], ['ABC-001; ABC-002\nABC-001', '', 'ABC-001,ABC-002'],
]) {
  const resultado = prepararFiltrosCostos({ ...filtros, codigo });
  assert.equal(resultado.prefijo, prefijo);
  assert.equal(resultado.codigos, codigos);
  assert.equal(resultado.rubro_id, 'rubro');
  assert.equal(resultado.descripcion, 'Cable');
  assert.equal('codigo' in resultado, false);
}
console.log('OK búsqueda única: vacío, prefijo, código completo, lista exacta, separadores y duplicados; conserva contrato RPC.');
