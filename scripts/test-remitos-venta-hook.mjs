// Datos ficticios, sin red: verifica normalización y una sola RPC al guardar.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { build } from 'esbuild';
const bundle=await build({entryPoints:['src/utils/remitosVenta.ts'],bundle:true,write:false,platform:'node',format:'esm'});
const {prepararVentaDesdeRemitos}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const id='10000000-0000-0000-0000-000000000001';
const datos={clientes:[{id:'client',nombre:'Cliente'}],remitos:[{id:'remito',cliente_id:'client',version:3,numero:1}],items:[{id,remito_id:'remito',concepto:'Pendiente',cantidad:2,precio_neto:0,iva:21,venta_id:null}]};
assert.equal(prepararVentaDesdeRemitos(datos,'tenant',id+':3').items[0].precio_neto,0);
assert.throws(()=>prepararVentaDesdeRemitos(datos,'tenant',id+':2'),/cambió/);
assert.throws(()=>prepararVentaDesdeRemitos({...datos,items:[{...datos.items[0],venta_id:'sale'}]},'tenant',id+':3'),/facturado/);
assert.throws(()=>prepararVentaDesdeRemitos(datos,'tenant',id+':3,'+id+':3'),/repetidos/);
assert.throws(()=>prepararVentaDesdeRemitos(datos,'tenant','invalido'),/válida/);
const compiled=ts.transpileModule(readFileSync('src/hooks/useVentas.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const calls=[],invalidations=[];
let response={data:{id:'sale',numero_comprobante:'0001-00000001'},error:null};
const rpc=async(name,args)=>{calls.push({name,args});return response;};
const deps={
  '@tanstack/react-query':{useQuery:()=>({data:[],isLoading:false}),useQueryClient:()=>({invalidateQueries:args=>invalidations.push(args)}),useMutation:config=>({mutateAsync:async args=>{try{const result=await config.mutationFn(args);config.onSuccess?.(result);return result;}catch(e){config.onError?.(e);throw e;}}})},
  '@/integrations/supabase/client':{supabase:{rpc,from:()=>{throw Error('No se permiten escrituras separadas');}}},
  '@/hooks/use-toast':{useToast:()=>({toast:()=>{}})},'@/hooks/useComercio':{useComercio:()=>({comercio:{id:'tenant'}})},
  '@/hooks/useAfipConfig':{useAfipConfig:()=>({data:{punto_venta:1}})},'@/hooks/useEmisoresFiscales':{rpcEmisorFiscal:rpc},'@/utils/legacyVisibility':{},
};
const exports={};vm.runInNewContext(compiled,{exports,require:name=>deps[name],console});
const hook=exports.useVentas();
const payload={venta:{cliente_id:'client',cliente_nombre:'Cliente',fecha_venta:'2026-12-02T12:00:00Z',tipo_comprobante:'factura_a'},items:[{descripcion_manual:'Pendiente',cantidad:2,precio_unitario:121,porcentaje_iva:21,remito_item_id:id}],pagos:[{tipo_pago:'contado',monto:242}],idempotencyKey:'intento',origenRemitos:[{id,version:3,posicion:0}]};
await hook.createVentaAsync(payload);
assert.equal(calls.length,1);assert.equal(calls[0].name,'registrar_venta_desde_remitos');
assert.equal(calls[0].args.p_origen[0].id,id);
assert.equal(calls[0].args.p_venta.p_items[0].afecta_stock,false);
assert.equal(calls[0].args.p_venta.p_items[0].remito_item_id,undefined);
assert.equal(calls[0].args.p_venta.p_pagos[0].tipo_pago,'contado');
assert.equal(calls[0].args.p_venta.p_idempotency_key,'intento');
assert.ok(invalidations.some(i=>i.queryKey[0]==='remitos-es'));
calls.length=0;
await hook.createVentaAsync({...payload,pagos:[{tipo_pago:'cta_cte',monto:242}]});
assert.equal(calls[0].args.p_venta.p_modalidad,'cta_cte');assert.equal(calls[0].args.p_venta.p_pagos.length,0);
calls.length=0;
await hook.createVentaAsync({...payload,mercadoPago:true,pagos:[{tipo_pago:'mercado_pago',monto:242}]});
assert.equal(calls.length,1);assert.equal(calls[0].name,'registrar_venta_desde_remitos');assert.equal(calls[0].args.p_venta.p_pagos[0].tipo_pago,'mercado_pago');
response={data:null,error:{message:'Could not find the function registrar_venta_desde_remitos',code:'PGRST202'}};
await assert.rejects(hook.createVentaAsync(payload),/Falta aplicar la migración/);
console.log('OK borrador de selección, versiones, duplicados, una RPC, procedencia, pagos, cuenta corriente, QR y falta de migración sin fallback inseguro.');
