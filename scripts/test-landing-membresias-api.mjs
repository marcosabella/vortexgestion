// Handler real de membresías con DB y Mercado Pago simulados. Sin red.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import vm from 'node:vm';
let handler,fixture;
const periodId='20000000-0000-0000-0000-000000000001',quoteId='30000000-0000-0000-0000-000000000001';
function reset() {
 fixture={enabled:true,user:{id:'usuario-real',email:'test@example.invalid',email_confirmed_at:'2026-12-04'},admin:false,signature:true,receiver:'ms_abella@hotmail.com',rpc:[],mp:[],writes:[],period:{id:periodId,comercio_id:'comercio-propio',periodo:'2026-12-01',desde:'2026-12-04',hasta:'2026-12-31',cotizado_el:'2026-12-04',importe:72258.06,mensual:80000,estado:'pendiente',payment_id:null,receptor_id:null},quote:{id:quoteId,comercio_id:'comercio-propio',periodo_id:periodId,periodo:'2026-12-01',desde:'2026-12-04',hasta:'2026-12-31',cotizado_el:'2026-12-04',importe:72258.06,receptor_id:'receptor'},remote:{id:123,external_reference:`vortex:landing:${quoteId}`,collector_id:'receptor',status:'approved',live_mode:true,transaction_amount:72258.06,currency_id:'ARS'}};
}
class Builder {
 constructor(table){this.table=table;this.filters={};this.method='select';}
 select(){return this;} eq(key,value){this.filters[key]=value;return this;} in(){return this;} order(){return this;}
 update(value){this.method='update';this.payload=value;return this;} upsert(value){this.method='upsert';this.payload=value;return this;}
 maybeSingle(){this.singleValue=true;return this;} single(){this.singleValue=true;return this;}
 then(resolve,reject){return Promise.resolve().then(()=>{
  if(this.method!=='select'){fixture.writes.push({table:this.table,payload:this.payload});return {data:null,error:null};}
  if(this.table==='app_admins')return {data:fixture.admin?{user_id:fixture.user.id}:null,error:null};
  if(this.table==='comercio_usuarios')return {data:this.filters.comercio_id==='comercio-propio'?{rol:'admin'}:null,error:null};
  if(this.table==='landing_periodos')return {data:this.filters.id===periodId&&(!this.filters.comercio_id||this.filters.comercio_id==='comercio-propio')?fixture.period:null,error:null};
  if(this.table==='landing_cotizaciones')return {data:this.singleValue?fixture.quote:[{id:quoteId}],error:null};
  throw Error('Tabla no simulada: '+this.table);
 }).then(resolve,reject);}
}
const db={from:table=>new Builder(table),rpc:async(name,args)=>{fixture.rpc.push({name,args});if(name==='landing_preparar_checkout')return {data:fixture.period,error:null};if(name==='landing_registrar')return {data:'comercio-creado',error:null};return {data:null,error:null};}};
const env=key=>({LANDING_REGISTRO_ENABLED:fixture.enabled?'true':'false',LANDING_RECEPTOR_COMERCIO_ID:'cuenta-plataforma',LANDING_APP_URL:'https://vortex.example',LANDING_PLANES_JSON:'[{"id":"gestion","nombre":"Gestión","mensual":80000,"modulos":[]}]',SUPABASE_URL:'https://backend.example',MP_CHECKOUT_WEBHOOK_SECRET:'secret'}[key]);
const shared={
 adminClient:()=>db,
 authenticatedUser:async req=>{if(req.headers.get('Authorization')!=='Bearer valido')throw Error('Sesión inválida');return fixture.user;},
 credential:async(_db,id)=>{assert.equal(id,'cuenta-plataforma');return {access_token:'token-servidor'};},
 json:(value,status=200)=>new Response(JSON.stringify(value),{status}),
 verifySignature:async()=>fixture.signature,
 mpFetch:async(url,token,init)=>{assert.equal(token,'token-servidor');fixture.mp.push({url,init});if(url==='/users/me')return {email:fixture.receiver,id:'receptor'};if(url.startsWith('/v1/payments/search'))return {results:[]};if(url.startsWith('/v1/payments/'))return fixture.remote;if(url==='/checkout/preferences')return {id:'preferencia',init_point:'https://www.mercadopago.com.ar/checkout/v1/redirect?pref_id=prueba'};throw Error(url);},
};
reset();
const code=ts.transpileModule(readFileSync('supabase/functions/landing-membresias/index.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const pagos={};
vm.runInNewContext(ts.transpileModule(readFileSync('supabase/functions/_shared/landing-pagos.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports:pagos,require:()=>shared,Deno:{env:{get:env}}});
vm.runInNewContext(code,{exports:{},require:name=>{if(name.includes('mercadopago-shared'))return shared;if(name.includes('landing-pagos'))return pagos;throw Error(name);},Deno:{env:{get:env},serve:fn=>handler=fn},Request,Response,URL,console:{error(){}},AbortSignal});
async function request(body,options={}){const response=await handler(new Request('https://backend.example/functions/v1/landing-membresias'+(options.webhook?'?webhook=1':''),{method:'POST',headers:{Authorization:'Bearer '+(options.token||'valido'),Origin:options.origin||'https://vortex.example','Content-Type':'application/json'},body:JSON.stringify(body)}));return {status:response.status,body:await response.json()};}
fixture.enabled=false;assert.equal((await request({action:'registrar'})).status,503);assert.equal(fixture.rpc.length,0);reset();
assert.equal((await request({action:'planes'},{token:'falso'})).status,400);assert.equal(fixture.mp.length,0);reset();
fixture.user.email_confirmed_at=null;assert.equal((await request({action:'registrar'})).status,403);assert.equal(fixture.rpc.length,0);reset();
assert.equal((await request({action:'registrar'},{origin:'https://otro.example'})).status,403);reset();
const alta=await request({action:'registrar',plan:'gestion',mensual:1,userId:'atacante',datos:{cuit:'30545766678'}});assert.equal(alta.status,200);assert.equal(fixture.rpc[0].args.p_user,'usuario-real');assert.equal(fixture.rpc[0].args.p_mensual,80000);assert.equal(fixture.rpc[0].args.p_modulos.funciones.facturacion_afip,false);reset();
assert.equal((await request({action:'admin_ajustar',comercioId:'comercio-propio'})).status,403);assert.equal(fixture.rpc.length,0);reset();
assert.equal((await request({action:'checkout',comercioId:'ajeno',periodoId:periodId})).status,400);assert.equal(fixture.mp.length,0);reset();
fixture.receiver='otra@cuenta.invalid';assert.equal((await request({action:'checkout',comercioId:'comercio-propio',periodoId:periodId})).status,400);assert.equal(fixture.mp.some(p=>p.url==='/checkout/preferences'),false);reset();
const checkout=await request({action:'checkout',comercioId:'comercio-propio',periodoId:periodId,importe:1,receptor:'atacante'});assert.equal(checkout.status,200,JSON.stringify(checkout));const preference=JSON.parse(fixture.mp.find(p=>p.url==='/checkout/preferences').init.body);assert.equal(preference.items[0].unit_price,72258.06);assert.equal(preference.external_reference,`vortex:landing:${quoteId}`);assert.equal(preference.payer.email,'test@example.invalid');reset();
fixture.signature=false;assert.equal((await request({data:{id:'123'}},{webhook:true})).status,401);assert.equal(fixture.mp.length,0);reset();
fixture.remote.collector_id='ajeno';assert.equal((await request({data:{id:'123'}},{webhook:true})).status,400);assert.equal(fixture.rpc.length,0);reset();
fixture.remote.live_mode=false;assert.equal((await request({data:{id:'123'}},{webhook:true})).status,400);assert.equal(fixture.rpc.length,0);reset();
assert.equal((await request({data:{id:'123'}},{webhook:true})).status,200);assert.equal(fixture.rpc[0].name,'landing_aplicar_pago');assert.equal(fixture.rpc[0].args.p_cotizacion,quoteId);assert.equal(fixture.rpc[0].args.p_receptor,'receptor');
console.log('OK API: bandera cerrada, sesión, correo, origen, precio/actor del servidor, permiso administrativo, tenant, cuenta receptora, términos del checkout, firma, receptor y modo real del pago. Transporte simulado, sin red.');
