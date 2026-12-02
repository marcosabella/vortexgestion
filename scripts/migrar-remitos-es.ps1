param([ValidateSet('Preflight','Aplicar','Verificar')][string]$Paso='Preflight',[switch]$NuevaVenta)
$ErrorActionPreference='Stop'
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class RemitosSupabaseCredential {
 [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)]
 public struct Credential {
  public UInt32 Flags; public UInt32 Type; public string TargetName; public string Comment;
  public System.Runtime.InteropServices.ComTypes.FILETIME LastWritten;
  public UInt32 CredentialBlobSize; public IntPtr CredentialBlob; public UInt32 Persist;
  public UInt32 AttributeCount; public IntPtr Attributes; public string TargetAlias; public string UserName;
 }
 [DllImport("advapi32.dll",CharSet=CharSet.Unicode,SetLastError=true)]
 public static extern bool CredRead(string target,UInt32 type,UInt32 flags,out IntPtr credential);
 [DllImport("advapi32.dll")] public static extern void CredFree(IntPtr credential);
 public static string Read(string target) {
  IntPtr ptr; if(!CredRead(target,1,0,out ptr))return null;
  try {
   var value=(Credential)Marshal.PtrToStructure(ptr,typeof(Credential));
   var bytes=new byte[value.CredentialBlobSize]; Marshal.Copy(value.CredentialBlob,bytes,0,bytes.Length);
   var utf8=System.Text.Encoding.UTF8.GetString(bytes).TrimEnd('\0');
   return utf8.StartsWith("sbp_")?utf8:System.Text.Encoding.Unicode.GetString(bytes).TrimEnd('\0');
  } finally {CredFree(ptr);}
 }
}
'@
$remitosToken=$env:SUPABASE_ACCESS_TOKEN
if(!$remitosToken){$remitosToken=[RemitosSupabaseCredential]::Read('Supabase CLI:supabase')}
if(!$remitosToken){$remitosToken=[RemitosSupabaseCredential]::Read('Supabase CLI:access-token')}
if(!$remitosToken){throw 'No se encontro credencial de Supabase CLI'}
$remitosProject=(Get-Content -LiteralPath 'supabase/.temp/project-ref' -Raw).Trim()
if($remitosProject -ne 'zhtqkygjvaaizbdwwsbi'){throw 'Proyecto inesperado'}
$remitosVersion=if($NuevaVenta){'20261203120000'}else{'20261202120000'}
$remitosNombre=if($NuevaVenta){'remitos_nueva_venta'}else{'remitos_es'}
$remitosFile=Join-Path (Get-Location) "supabase/migrations/${remitosVersion}_${remitosNombre}.sql"
$remitosHash=(Get-FileHash -LiteralPath $remitosFile -Algorithm SHA256).Hash
$remitosBackup=Join-Path (Get-Location) $(if($NuevaVenta){'private-backups/remitos-nueva-venta-preflight.json'}else{'private-backups/remitos-es-preflight.json'})
$remitosQuery=switch($Paso){
 'Preflight' {@'
SELECT jsonb_build_object(
 'migration',(SELECT name FROM supabase_migrations.schema_migrations WHERE version='20261202120000'),
 'objetos_existentes',(SELECT coalesce(jsonb_agg(relname),'[]') FROM pg_class JOIN pg_namespace n ON n.oid=relnamespace WHERE n.nspname='public' AND relname IN ('remitos_es','remitos_es_items','remitos_es_eventos','remitos_es_intentos')),
 'funciones',(SELECT jsonb_agg(jsonb_build_object('firma',p.oid::regprocedure::text,'hash',md5(prosrc),'definition',pg_get_functiondef(p.oid))) FROM pg_proc p WHERE p.oid IN ('public.vortex_catalogo_permisos()'::regprocedure,'public.vortex_modulo_habilitado(uuid,text)'::regprocedure,'public.vortex_recurso_api(text,boolean)'::regprocedure)),
 'dependencias',jsonb_build_object('ventas',to_regprocedure('public.registrar_venta_transaccional(uuid,public.tipo_comprobante,integer,uuid,text,text,text,jsonb,jsonb,uuid,timestamp with time zone,text,numeric,numeric,numeric,numeric)') IS NOT NULL,'emisores',to_regprocedure('public.registrar_venta_emisor_transaccional(uuid,public.tipo_comprobante,integer,uuid,text,text,text,jsonb,jsonb,uuid,uuid,timestamp with time zone,text,numeric,numeric,numeric,numeric,text)') IS NOT NULL,'permisos',to_regprocedure('public.vortex_permiso(uuid,text,text)') IS NOT NULL)
) AS estado;
'@}
 'Aplicar' {
  $remitosPre=Get-Content -LiteralPath $remitosBackup -Raw|ConvertFrom-Json
  if($remitosPre.project -ne $remitosProject -or $remitosPre.file_hash -ne $remitosHash){throw 'El proyecto o la migracion cambio desde el preflight'}
  if($remitosPre.estado.migration -or @($remitosPre.estado.objetos_existentes).Count -gt 0){throw 'La migracion u objetos ya existen; revisar antes de aplicar'}
  if(!$remitosPre.estado.dependencias.ventas -or !$remitosPre.estado.dependencias.emisores -or !$remitosPre.estado.dependencias.permisos){throw 'Faltan dependencias'}
  $remitosChecks=foreach($remitosFn in $remitosPre.estado.funciones){
   if($remitosFn.hash -notmatch '^[a-f0-9]{32}$'){throw 'Hash invalido'}
   $remitosSignature=$remitosFn.firma.Replace("'","''")
   "IF (SELECT md5(prosrc) FROM pg_proc WHERE oid='$remitosSignature'::regprocedure) IS DISTINCT FROM '$($remitosFn.hash)' THEN RAISE EXCEPTION 'Una funcion cambio desde el preflight'; END IF;"
  }
  if(@($remitosChecks).Count -ne 3){throw 'Se requieren las tres funciones revisadas'}
  $remitosMigration=[IO.File]::ReadAllText($remitosFile)
  $remitosInner=$remitosMigration -replace '(?m)^BEGIN;\s*$','' -replace '(?m)^COMMIT;\s*$',''
  $remitosStatement=$remitosMigration.Replace("'","''")
  $remitosGuard="DO `$guard`$ BEGIN IF EXISTS(SELECT 1 FROM supabase_migrations.schema_migrations WHERE version='$remitosVersion') THEN RAISE EXCEPTION 'Migracion ya aplicada'; END IF; $($remitosChecks -join ' ') END `$guard`$;"
  "BEGIN; SET LOCAL lock_timeout='5s'; SET LOCAL statement_timeout='45s'; $remitosGuard`n$remitosInner`nINSERT INTO supabase_migrations.schema_migrations(version,name,statements) VALUES('$remitosVersion','$remitosNombre',ARRAY['$remitosStatement']); NOTIFY pgrst,'reload schema'; COMMIT;"
 }
 'Verificar' {@'
SELECT jsonb_build_object(
 'migration',(SELECT jsonb_build_object('version',version,'name',name) FROM supabase_migrations.schema_migrations WHERE version='20261202120000'),
 'tablas',(SELECT jsonb_agg(jsonb_build_object('tabla',relname,'rls',relrowsecurity,'escritura_directa',has_table_privilege('authenticated',c.oid,'INSERT,UPDATE,DELETE'))) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND relname IN ('remitos_es','remitos_es_items','remitos_es_eventos','remitos_es_intentos')),
 'rpc',(SELECT jsonb_agg(jsonb_build_object('nombre',proname,'security_definer',prosecdef,'authenticated',has_function_privilege('authenticated',p.oid,'EXECUTE'),'anon',has_function_privilege('anon',p.oid,'EXECUTE'),'search_path',proconfig)) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND proname IN ('remitos_es_datos','remitos_es_operar')),
 'catalogo',public.vortex_catalogo_permisos()->'remitos',
 'recurso',public.vortex_recurso_api('remitos_es_operar',true),
 'apagado_por_defecto',NOT public.vortex_modulo_habilitado('00000000-0000-0000-0000-000000000000','remitos'),
 'remitos',(SELECT count(*) FROM public.remitos_es),
 'items',(SELECT count(*) FROM public.remitos_es_items),
 'triggers',(SELECT jsonb_agg(tgname) FROM pg_trigger WHERE NOT tgisinternal AND tgname IN ('remitos_relaciones','remitos_items_relaciones','remitos_proteger_venta','remitos_proteger_venta_items','remitos_proteger_debito'))
) AS estado;
'@}
}
if($NuevaVenta -and $Paso -eq 'Preflight'){
 $remitosQuery=$remitosQuery.Replace("version='20261202120000'","version='20261203120000'")
 $remitosQuery=$remitosQuery.Replace("SELECT coalesce(jsonb_agg(relname),'[]') FROM pg_class JOIN pg_namespace n ON n.oid=relnamespace WHERE n.nspname='public' AND relname IN ('remitos_es','remitos_es_items','remitos_es_eventos','remitos_es_intentos')","SELECT coalesce(jsonb_agg(proname),'[]') FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND proname='registrar_venta_desde_remitos'")
}
if($NuevaVenta -and $Paso -eq 'Verificar'){
 $remitosQuery=@'
SELECT jsonb_build_object(
 'migration',(SELECT jsonb_build_object('version',version,'name',name) FROM supabase_migrations.schema_migrations WHERE version='20261203120000'),
 'rpc',(SELECT jsonb_build_object('nombre',proname,'security_definer',prosecdef,'authenticated',has_function_privilege('authenticated',p.oid,'EXECUTE'),'anon',has_function_privilege('anon',p.oid,'EXECUTE'),'search_path',proconfig) FROM pg_proc p WHERE oid=to_regprocedure('public.registrar_venta_desde_remitos(uuid,jsonb,jsonb)')),
 'recurso',public.vortex_recurso_api('registrar_venta_desde_remitos',true)
) AS estado;
'@
}
$remitosBody=@{query=$remitosQuery}|ConvertTo-Json -Compress
$remitosResult=Invoke-RestMethod -Uri "https://api.supabase.com/v1/projects/$remitosProject/database/query" -Headers @{Authorization="Bearer $remitosToken"} -Method Post -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($remitosBody)) -TimeoutSec 60
if($Paso -eq 'Preflight'){
 $remitosEstado=@($remitosResult)[0].estado
 [IO.Directory]::CreateDirectory((Split-Path $remitosBackup))|Out-Null
 [IO.File]::WriteAllText($remitosBackup,(@{project=$remitosProject;file_hash=$remitosHash;estado=$remitosEstado;fecha=[DateTime]::UtcNow.ToString('o')}|ConvertTo-Json -Depth 20),[Text.UTF8Encoding]::new($false))
 foreach($remitosFn in $remitosEstado.funciones){$remitosFn.PSObject.Properties.Remove('definition')}
}
$remitosResult|ConvertTo-Json -Depth 16
