import { ESLint } from 'eslint';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
const baseline='hito-antes-autoregistro-membresias-20261204';
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
const tracked=git('diff',baseline,'--name-only').split(/\r?\n/);
const added=git('ls-files','--others','--exclude-standard').split(/\r?\n/);
const eslint=new ESLint();let beforeErrors=0,beforeWarnings=0,afterErrors=0,afterWarnings=0;
for(const file of [...new Set([...tracked,...added])].filter(f=>/\.tsx?$/.test(f))){
 const current=await eslint.lintText(readFileSync(file,'utf8'),{filePath:file});
 let source='';try{source=git('show',baseline+':'+file);}catch{}
 const before=source?await eslint.lintText(source,{filePath:file}):[];
 const sum=(results,key)=>results.reduce((n,r)=>n+r[key],0);
 beforeErrors+=sum(before,'errorCount');beforeWarnings+=sum(before,'warningCount');
 afterErrors+=sum(current,'errorCount');afterWarnings+=sum(current,'warningCount');
 if(sum(current,'errorCount')>sum(before,'errorCount')||sum(current,'warningCount')>sum(before,'warningCount')){
  console.error(file,JSON.stringify(current.flatMap(r=>r.messages)));process.exitCode=1;
 }
}
console.log(`ESLint en archivos intervenidos: antes ${beforeErrors} errores y ${beforeWarnings} advertencias; ahora ${afterErrors} errores y ${afterWarnings} advertencias.`);
