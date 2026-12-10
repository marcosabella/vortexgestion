// Contrato de consultas Supabase real con transporte simulado; no usa red.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { createClient } from '@supabase/supabase-js';
const requests = [];
const client = createClient('https://costos.example.test', 'clave-de-prueba', { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: async input => {
  const url = new URL(String(input)); requests.push(url);
  const table = url.pathname.split('/').at(-1);
  const rows = table === 'productos'
    ? (url.searchParams.get('tipo_moneda') === 'eq.ARS' ? [{ id: 'producto' }] : [])
    : [{ id: table + '-asociado', nombre: 'Nombre', ...(table === 'proveedores' ? { razon_social: 'Proveedor con productos' } : {}), productos: [{ id: 'producto' }] }];
  return new Response(JSON.stringify(rows), { status: 200, headers: { 'Content-Type': 'application/json', 'Content-Range': `0-${Math.max(0, rows.length - 1)}/${rows.length}` } });
} } });
function load(file, imports) {
  const module = { exports: {} };
  const code = ts.transpileModule(readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(code, { module, exports: module.exports, require: name => {
    if (!(name in imports)) throw Error('Import no simulado: ' + name);
    return imports[name];
  } });
  return module.exports;
}
const pagination = load('src/utils/fetchMasterRecords.ts', {});
const { useFiltrosProductoCostos } = load('src/hooks/useFiltrosProductoCostos.ts', {
  '@tanstack/react-query': { useQuery: options => options },
  '@/integrations/supabase/client': { supabase: client },
  '@/hooks/useComercio': { useComercio: () => ({ comercio: { id: 'comercio-A' } }) },
  '@/utils/fetchMasterRecords': pagination,
});
const filters = { rubro_id: 'rubro', subrubro_id: '', marca_id: '', proveedor_id: 'proveedor', moneda: '', descripcion: '', prefijo: '', codigos: '' };
const options = await useFiltrosProductoCostos(filters).queryFn();
assert.equal(requests.length, 4);
for (const url of requests) {
  assert.equal(url.searchParams.get('comercio_id'), 'eq.comercio-A');
  if (url.pathname.endsWith('/productos')) {
    assert.equal(url.searchParams.get('limit'), '1');
    assert.equal(url.searchParams.get('rubro_id'), 'eq.rubro');
    assert.equal(url.searchParams.get('proveedor_id'), 'eq.proveedor');
  } else {
    assert.match(url.searchParams.get('select'), /productos!inner\(id\)/);
    assert.equal(url.searchParams.get('productos.comercio_id'), 'eq.comercio-A');
    assert.equal(url.searchParams.get('productos.limit'), '1');
    assert.equal(url.searchParams.get('productos.proveedor_id'), url.pathname.endsWith('/proveedores') ? null : 'eq.proveedor');
    assert.equal(url.searchParams.get('productos.rubro_id'), url.pathname.endsWith('/rubros') ? null : 'eq.rubro');
  }
}
assert.equal(options.proveedor_id[0].nombre, 'Proveedor con productos');
assert.equal('moneda' in options, false);

assert.ok(!options.proveedor_id.some(p => p.id === 'proveedor-sin-productos'));
console.log('OK filtros: inner join de productos, tenant en maestros y asociaciones, filtros combinados sin limitar el propio selector, sin filtro de moneda y consulta acotada. Transporte simulado, sin red.');
