// Cobertura de rutas y presentación inicial de la ayuda. No conecta a servicios.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';
import { build } from 'esbuild';

const bundle = await build({
  stdin: { contents: `export {getModuleHelp,moduleHelpRoutes} from './src/config/moduleHelp';
    export {transporteSecciones} from './src/config/transporteNavigation';
    export {restauranteSecciones} from './src/config/restauranteNavigation';
    export {distribucionSecciones} from './src/config/distribucionNavigation';
    export {apicolaGruposDisponibles} from './src/config/apicolaNavigation';
    export {utilidadesSecciones} from './src/config/utilidadesNavigation';`, resolveDir: process.cwd(), loader: 'ts' },
  bundle: true, write: false, platform: 'node', format: 'esm',
});
const { getModuleHelp, moduleHelpRoutes, transporteSecciones, restauranteSecciones, distribucionSecciones, apicolaGruposDisponibles, utilidadesSecciones } = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const prefixes = new Set();
for (const { prefixes: paths, help } of moduleHelpRoutes) {
  assert.ok(paths.length, `Faltan rutas en ${help.title}`);
  for (const path of paths) {
    assert.ok(path.startsWith('/'), path);
    assert.ok(!prefixes.has(path), `Guía duplicada: ${path}`);
    prefixes.add(path);
  }
  for (const name of ['title', 'summary', 'purpose']) assert.ok(help[name]?.trim(), `${help.title}: falta ${name}`);
  for (const name of ['features', 'steps', 'tips']) {
    assert.ok(help[name]?.length && help[name].every(s => typeof s === 'string' && s.trim()), `${help.title}: ${name} vacío`);
    assert.equal(new Set(help[name]).size, help[name].length, `${help.title}: ${name} duplicado`);
  }
  assert.doesNotMatch(JSON.stringify(help), /primera etapa|se incorporar[aá]n? (?:más adelante|en etapas posteriores)/i, `Texto de etapa superada: ${help.title}`);
}

const app = ts.createSourceFile('App.tsx', readFileSync('src/App.tsx', 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const authenticated = app.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'AuthenticatedLayout');
assert.ok(authenticated, 'No se encontró el diseño autenticado para revisar sus rutas');
const screens = new Set();
function visitRoutes(node) {
  if (ts.isJsxAttribute(node) && node.name.getText(app) === 'path' && node.initializer && ts.isStringLiteral(node.initializer)) {
    const path = node.initializer.text;
    if (path.startsWith('/') && path !== '/') screens.add(path.replace(/\/:\w+/g, '/registro-prueba').replace(/\/\*$/, ''));
  }
  ts.forEachChild(node, visitRoutes);
}
visitRoutes(authenticated);
const sidebar = ts.createSourceFile('AppSidebar.tsx', readFileSync('src/components/AppSidebar.tsx', 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
function visitMenu(node) {
  if (ts.isPropertyAssignment(node) && node.name.getText(sidebar) === 'url' && ts.isStringLiteral(node.initializer)) screens.add(node.initializer.text);
  ts.forEachChild(node, visitMenu);
}
visitMenu(sidebar);
for (const [root, items] of [['transporte', transporteSecciones], ['restaurante', restauranteSecciones], ['utilidades', utilidadesSecciones]]) {
  for (const item of items) screens.add(`/${root}/${item.vista}`);
}
for (const item of distribucionSecciones) screens.add(item.url);
for (const group of apicolaGruposDisponibles) for (const item of group.opciones) screens.add(item.url);
for (const path of screens) assert.notEqual(getModuleHelp(path).title, 'Ayuda del sistema', `Pantalla sin ayuda de módulo: ${path}`);

const expected = [
  ['/productos/costos', 'Actualización de costos'],
  ['/productos/costos/historial', 'Historial de actualizaciones de costos'],
  ['/productos/costos/historial/registro', 'Historial de actualizaciones de costos'],
  ['/productos/articulo/historial', 'Historial de precios del producto'],
  ['/campo/establecimientos/campo/lotes', 'Lotes de Campo'],
  ['/campo/ordenes/orden/partes/parte', 'Partes de trabajo de Campo'],
  ['/compras/cuenta-corriente/proveedor', 'Cuenta corriente de proveedores'],
  ['/admin/comercios/comercio/parametrizacion', 'Parametrización del comercio'],
];
for (const [path, title] of expected) {
  assert.equal(getModuleHelp(path).title, title, path);
  assert.equal(getModuleHelp(`${path}/?desde=menu#ayuda`).title, title, path);
}
assert.equal(getModuleHelp('/productos-inexistentes').title, 'Ayuda del sistema', 'No confundir nombres parciales de rutas');
const costs = getModuleHelp('/productos/costos');
assert.match(JSON.stringify(costs), /10\.000/);
assert.match(JSON.stringify(costs), /Limpiar filtros/);
assert.match(JSON.stringify(costs), /modal/);
assert.doesNotMatch(JSON.stringify(costs.features), /filtro de moneda|prefijo de código y códigos exactos/i);
assert.doesNotMatch(JSON.stringify(getModuleHelp('/campo/operadores')), /Invitá al operador|invitar por email/i);

// Render real de Accordion con Sheet abierto mediante un contenedor simulado.
const rendered = await build({
  stdin: { contents: `import {renderToString} from 'react-dom/server';import {StaticRouter} from 'react-router-dom/server';import {ModuleHelp} from './src/components/ModuleHelp';export const render=()=>renderToString(<StaticRouter location="/productos/costos"><ModuleHelp/></StaticRouter>);`, resolveDir: process.cwd(), loader: 'tsx' },
  bundle: true, write: false, platform: 'node', format: 'cjs', packages: 'external', jsx: 'automatic',
  plugins: [{ name: 'abrir-ayuda-sin-navegador', setup(builder) {
    builder.onResolve({ filter: /^@\/components\/ui\/(sheet|scroll-area)$/ }, args => ({ path: args.path, namespace: 'fixture' }));
    builder.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({ resolveDir: process.cwd(), loader: 'tsx', contents: `const Box=({children})=><div>{children}</div>;export const Sheet=Box,SheetContent=Box,SheetHeader=Box,SheetTitle=Box,SheetDescription=Box,SheetTrigger=Box,ScrollArea=Box;` }));
  } }],
});
const module = { exports: {} };
vm.runInNewContext(rendered.outputFiles[0].text, { module, exports: module.exports, require: createRequire(import.meta.url), console, process, setTimeout, clearTimeout, TextEncoder, TextDecoder });
const html = module.exports.render();
assert.equal((html.match(/aria-expanded="false"/g) || []).length, 3, 'Las tres secciones deben iniciar contraídas');
assert.doesNotMatch(html, /aria-expanded="true"/);
for (const title of ['Funciones principales', 'Cómo utilizarlo', 'Recomendaciones']) assert.ok(html.includes(title), title);
console.log(`OK ayuda: ${screens.size} rutas/pantallas cubiertas, ${prefixes.size} alcances sin duplicados, guías completas, detalles dinámicos y tres secciones inicialmente contraídas. Sin red ni operaciones comerciales.`);
