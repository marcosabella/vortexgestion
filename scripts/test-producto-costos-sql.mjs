// PostgreSQL temporal local. No conecta ni modifica Supabase.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
const root = realpathSync(os.tmpdir()), cluster = mkdtempSync(path.join(root, 'vortex-costos-sql-')), data = path.join(cluster, 'data');
const pgBin = process.env.PG_BIN || 'C:/Program Files/PostgreSQL/17/bin';
const listener = net.createServer();
await new Promise(resolve => listener.listen(0, '127.0.0.1', resolve));
const port = listener.address().port;
await new Promise(resolve => listener.close(resolve));
const command = (name, args, input) => {
  const result = spawnSync(path.join(pgBin, name + (process.platform === 'win32' ? '.exe' : '')), args, { input, encoding: 'utf8', windowsHide: true,
    env: { ...process.env, PGCLIENTENCODING: 'UTF8' }, stdio: name === 'pg_ctl' ? 'ignore' : 'pipe', timeout: 30000 });
  if (result.error) throw result.error;
  if (result.status !== 0) throw Error(result.stderr || result.stdout || name);
  return result.stdout;
};
const sql = input => command('psql', ['-X', '-qAt', '-h', '127.0.0.1', '-p', String(port), '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1'], input).trim();
const c = '10000000-0000-0000-0000-000000000001', other = '10000000-0000-0000-0000-000000000002';
const user = '20000000-0000-0000-0000-000000000001', p1 = '30000000-0000-0000-0000-000000000001', p2 = '30000000-0000-0000-0000-000000000002';
const actor = `SET app.actor='${user}'; SET ROLE authenticated;`;
const preview = (pct = 10, filters = {}, tenant = c) => `SELECT producto_costos_previsualizar('${tenant}','${JSON.stringify(filters)}',${pct});`;
const apply = (items, key, pct = 10) => `SELECT producto_costos_aplicar('${c}','40000000-0000-0000-0000-${String(key).padStart(12, '0')}',${pct},'{}','${JSON.stringify(items.map(p => ({ id: p.id, version: p.version })))}');`;
const fail = (query, reason) => {
  assert.throws(() => sql(query), e => e.message.includes(reason), reason);
};
let started = false;
try {
  command('initdb', ['-D', data, '-U', 'postgres', '-A', 'trust', '--encoding=UTF8', '--no-locale']);
  command('pg_ctl', ['-D', data, '-l', path.join(cluster, 'postgres.log'), '-o', `-h 127.0.0.1 -p ${port}`, '-w', 'start']); started = true;
  sql(`CREATE ROLE authenticated; CREATE ROLE anon; CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('app.actor',true),'')::uuid $$;
    CREATE TABLE comercio(id uuid PRIMARY KEY);
    CREATE TABLE comercio_usuario_accesos(comercio_id uuid,user_id uuid,nombre text);
    CREATE TABLE test_permissions(comercio_id uuid,user_id uuid,editar boolean);
    CREATE FUNCTION vortex_permiso(c uuid,m text,a text DEFAULT 'consultar') RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM test_permissions WHERE comercio_id=c AND user_id=auth.uid() AND (a='consultar' OR editar)) $$;
    CREATE FUNCTION vortex_recurso_api(r text,es_rpc boolean DEFAULT false) RETURNS text[] LANGUAGE plpgsql AS $$ BEGIN IF es_rpc THEN RETURN ARRAY['__denegado']; END IF; RETURN ARRAY['productos']; END $$;
    CREATE TABLE productos(id uuid PRIMARY KEY,comercio_id uuid NOT NULL,cod_producto text,descripcion text,rubro_id uuid,subrubro_id uuid,marca_id uuid,proveedor_id uuid,
      precio_costo numeric(12,2),porcentaje_iva numeric DEFAULT 21,porcentaje_utilidad numeric DEFAULT 30,porcentaje_descuento numeric DEFAULT 0,
      tipo_moneda text DEFAULT 'ARS',precio_venta numeric(12,2) GENERATED ALWAYS AS (precio_costo*(1+porcentaje_iva/100)*(1+porcentaje_utilidad/100)*(1-porcentaje_descuento/100)) STORED);
    INSERT INTO comercio VALUES('${c}'),('${other}'); INSERT INTO test_permissions VALUES('${c}','${user}',true);
    INSERT INTO productos(id,comercio_id,cod_producto,descripcion,precio_costo) VALUES('${p1}','${c}','ELE-1','Cable',1000),('${p2}','${c}','ELE-2','Enchufe',2000),('30000000-0000-0000-0000-000000000003','${other}','ELE-3','Otro comercio',500);
    GRANT USAGE ON SCHEMA public,auth TO authenticated,anon;`);
  sql(readFileSync('supabase/migrations/20261210120000_productos_costos_historial.sql', 'utf8'));
  assert.equal(sql(`SELECT vortex_recurso_api('producto_costos_aplicar',true);`), '{productos,editar}');
  const items = JSON.parse(sql(actor + preview()));
  assert.equal(items.length, 2);
  assert.equal(items[0].costo_nuevo, 1100); assert.equal(items[0].venta_nueva, 1730.3);
  assert.equal(JSON.parse(sql(actor + preview(10, { codigos: 'ELE-2, ELE-1' }))).length, 2);
  assert.equal(JSON.parse(sql(actor + preview(10, { prefijo: 'ELE-', descripcion: 'cable' }))).length, 1);
  fail(actor + preview(10, {}, other), 'No autorizado');
  fail(actor + preview(-100), 'Porcentaje inválido');
  fail('SET ROLE anon;' + preview(), 'permission denied');
  // Una fila cambió: ni siquiera la primera fila debe quedar actualizada.
  sql(`UPDATE productos SET precio_costo=2100 WHERE id='${p2}';`);
  fail(actor + apply(items, 1), 'Un producto cambió');
  assert.equal(sql(`SELECT precio_costo FROM productos WHERE id='${p1}';`), '1000.00');
  assert.equal(sql('SELECT count(*) FROM producto_costo_operaciones;'), '0');
  const fresh = JSON.parse(sql(actor + preview()));
  assert.equal(sql(actor + apply(fresh, 2)), '2');
  assert.equal(sql(actor + apply(fresh, 2)), '2');
  assert.equal(sql(`SELECT precio_costo FROM productos WHERE id='${p1}';`), '1100.00');
  assert.equal(sql("SELECT count(*) FROM producto_precio_historial WHERE origen='masiva';"), '2');
  const operations = JSON.parse(sql(actor + `SELECT producto_costos_operaciones('${c}');`));
  assert.equal(operations.total, 1); assert.equal(operations.items[0].cantidad, 2);
  const detail = JSON.parse(sql(actor + `SELECT producto_costos_operaciones('${c}','40000000-0000-0000-0000-000000000002');`));
  assert.equal(detail.total, 2); assert.equal(detail.items[0].codigo, 'ELE-1');
  fail(actor + `SELECT producto_costos_operaciones('${other}');`, 'No autorizado');
  assert.equal(sql(actor + 'SELECT count(*) FROM producto_precio_historial;'), '3');
  assert.equal(sql(`SET app.actor='20000000-0000-0000-0000-000000000099'; SET ROLE authenticated; SELECT count(*) FROM producto_precio_historial;`), '0');
  fail(actor + 'DELETE FROM producto_precio_historial;', 'permission denied');
  fail(actor + apply([fresh[0], fresh[0]], 3), 'Selección vacía, duplicada');
  const foreign = { id: '30000000-0000-0000-0000-000000000003', version: 'forzada' };
  fail(actor + apply([foreign], 5), 'Un producto cambió');
  const discount = JSON.parse(sql(actor + preview(-10)));
  assert.equal(sql(actor + apply(discount, 4, -10)), '2');
  assert.equal(sql(`SELECT precio_costo FROM productos WHERE id='${p1}';`), '990.00');
  sql(`UPDATE productos SET porcentaje_utilidad=40 WHERE id='${p1}';`);
  assert.equal(sql(`SELECT count(*) FROM producto_precio_historial WHERE producto_id='${p1}';`), '3');
  const history = JSON.parse(sql(actor + `SELECT producto_precios_historial('${c}','${p1}',1);`));
  assert.equal(history.total, 3); assert.equal(history.nombre, 'Cable');
  sql(`CREATE FUNCTION registrar_compra_test() RETURNS void LANGUAGE sql AS $$ UPDATE productos SET precio_costo=1200 WHERE id='${p1}'; $$; SELECT registrar_compra_test();`);
  assert.equal(sql("SELECT count(*) FROM producto_precio_historial WHERE origen='compra';"), '1');
  sql(`UPDATE test_permissions SET editar=false;`);
  fail(actor + preview(), 'No autorizado');
  fail(actor + apply(fresh, 2), 'No autorizado');
  assert.equal(JSON.parse(sql(actor + `SELECT producto_precios_historial('${c}','${p1}',1);`)).total, 4);
  console.log('OK costos SQL: aumentos, disminuciones, cálculo de venta, filtros, permisos, tenant, RLS, rollback, conflicto, duplicados, reintentos, auditoría individual/compra/masiva e historial.');
} finally {
  if (started) command('pg_ctl', ['-D', data, '-m', 'immediate', '-w', 'stop']);
  const resolved = realpathSync(cluster);
  if (!resolved.startsWith(root + path.sep) || !path.basename(resolved).startsWith('vortex-costos-sql-')) throw Error('Ruta temporal no segura');
  rmSync(resolved, { recursive: true, force: true });
}
