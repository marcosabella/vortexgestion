// Regresión de apertura de la página, sin red ni cambios de datos.
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { build } from 'esbuild';

const mocks = {
  '@/hooks/useComercio': `export const useComercio=()=>({comercio:{id:'comercio-prueba'}});`,
  '@/hooks/useProductoCostos': `export const useProductoCostos=()=>({comercioId:'comercio-prueba',preview:{isPending:false},aplicar:{isPending:false}});`,
  '@/hooks/useFiltrosProductoCostos': `export const useFiltrosProductoCostos=()=>({data:{rubro_id:[],subrubro_id:[],marca_id:[],proveedor_id:[],moneda:[]},isFetching:false});`,
  '@/hooks/useUsuariosComercio': `export const useAccesoComercio=()=>({data:{admin:true,activo:true,configurado:true,permisos:{}}});`,
  '@/hooks/useRubros': `export const useRubros=()=>({rubros:[]});`,
  '@/hooks/useSubRubros': `export const useSubRubros=()=>({subrubros:[]});`,
  '@/hooks/useMarcas': `export const useMarcas=()=>({marcas:[]});`,
  '@/hooks/useProveedores': `export const useProveedores=()=>({data:undefined});`,
  '@/hooks/use-toast': `export const useToast=()=>({toast:()=>{throw Error('No deben dispararse operaciones al abrir');}});`,
};
const result = await build({
  stdin: { contents: `import {renderToString} from 'react-dom/server';import {StaticRouter} from 'react-router-dom/server';import ProductoCostos from './src/pages/ProductoCostos';export const render=()=>renderToString(<StaticRouter location="/productos/costos"><ProductoCostos/></StaticRouter>);`, resolveDir: process.cwd(), loader: 'tsx' },
  bundle: true, write: false, platform: 'node', format: 'cjs', packages: 'external', jsx: 'automatic',
  plugins: [{ name: 'fixtures-locales', setup(builder) {
    builder.onResolve({ filter: /^@\/hooks\// }, args => args.path in mocks ? { path: args.path, namespace: 'fixture' } : undefined);
    builder.onLoad({ filter: /.*/, namespace: 'fixture' }, args => ({ contents: mocks[args.path], loader: 'js' }));
  } }],
});
const require = createRequire(import.meta.url);
for (const crypto of [webcrypto, { getRandomValues: array => webcrypto.getRandomValues(array) }]) {
  const module = { exports: {} };
  vm.runInNewContext(result.outputFiles[0].text, { module, exports: module.exports, require, crypto, console, process, setTimeout, clearTimeout, TextEncoder, TextDecoder });
  const html = module.exports.render();
  assert.match(html, /Actualización masiva de costos/);
  assert.match(html, /Previsualizar/);
  assert.match(html, /Volver al listado/);
}
console.log('OK apertura de costos: render completo con crypto.randomUUID y con solo getRandomValues (HTTP/navegadores compatibles). Sin conexiones ni cambios de precios.');
