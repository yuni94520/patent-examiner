#!/usr/bin/env node
// 函式庫清單工具。需要 acorn：npm i --no-save acorn acorn-walk
//   node tools/libs.js check    檢查 lib/manifest.js 與檔案是否一致（上線前必跑）
//   node tools/libs.js update   重算雜湊、提供與需要的函式。檔案有改而版本號沒改時會拒絕。
// 更新一個函式庫：改檔案 → 在 lib/manifest.js 調高該庫的 ver → 執行 update → 執行 check。
'use strict';
const fs=require('fs'),path=require('path'),crypto=require('crypto'),acorn=require('acorn'),walk=require('acorn-walk');
const ROOT=path.join(__dirname,'..'),MF=path.join(ROOT,'lib/manifest.js'),cmd=process.argv[2]||'check';
const read=f=>fs.readFileSync(path.join(ROOT,f)),sha=f=>crypto.createHash('sha256').update(read(f)).digest('hex').slice(0,16);
const src=fs.readFileSync(MF,'utf8'),A='/*LIBS*/',B='/*END*/',i=src.indexOf(A),j=src.indexOf(B);
const libs=JSON.parse(src.slice(i+A.length,j)),errs=[];
// 各庫最外層宣告的函式與變數
const info=libs.map(l=>{
  const fns=new Set(),vars=new Set(),uses=new Set();
  if(l.global)for(const f of l.files.filter(f=>f.endsWith('.js'))){
    const ast=acorn.parse(read(f).toString(),{ecmaVersion:'latest'});
    for(const n of ast.body){if(n.type==='FunctionDeclaration')fns.add(n.id.name);else if(n.type==='VariableDeclaration')n.declarations.forEach(d=>vars.add(d.id.name));}
    walk.ancestor(ast,{Identifier(n){uses.add(n.name);}});
  }
  return {fns,vars,uses};
});
const owner=new Map();
info.forEach((x,k)=>[...x.fns,...x.vars].forEach(n=>{if(owner.has(n))errs.push(`${n} 同時出現在 ${libs[owner.get(n)].name} 與 ${libs[k].name}`);owner.set(n,k);}));
const next=libs.map((l,k)=>{
  const hash=Object.fromEntries(l.files.map(f=>[f,sha(f)])),o={name:l.name,title:l.title,ver:l.ver,files:l.files};
  if(l.lazy)o.lazy=true;
  if(l.global){
    o.global=true;o.provides=[...info[k].fns].sort();
    const needs={};for(const n of [...info[k].uses].sort()){const w=owner.get(n);if(w!==undefined&&w!==k)(needs[libs[w].name]??=[]).push(n);}
    o.needs=needs;
  }
  o.hash=hash;
  o.released=l.released&&l.released.ver===l.ver?l.released:{ver:l.ver,hash:Object.values(hash).join('.')};
  if(o.released.hash!==Object.values(hash).join('.'))errs.push(`${l.name} 的檔案有改，但版本號還是 ${l.ver}`);
  return o;
});
const html=read('index.html').toString(),tags=[...html.matchAll(/<script src="([^"]+)"/g)].map(m=>m[1]),want=libs.filter(l=>!l.lazy).flatMap(l=>l.files.filter(f=>f.endsWith('.js')&&!f.endsWith('-worker.js')&&!l.shell)); // 背景程式由 lexicon 庫啟動，不在 index.html
for(const f of want)if(!tags.includes(f))errs.push('index.html 沒有載入 '+f);
for(const f of tags)if(f!=='lib/manifest.js'&&!want.includes(f))errs.push('清單沒有登記 '+f);
const text='[\n'+next.map(l=>JSON.stringify(l)).join(',\n')+'\n]',cur=src.slice(i+A.length,j);
if(errs.length){console.error(errs.map(e=>'✗ '+e).join('\n'));process.exit(1);}
if(cmd==='update'){fs.writeFileSync(MF,src.slice(0,i+A.length)+text+src.slice(j));console.log('已更新 lib/manifest.js');}
else if(cur!==text){console.error('✗ 清單與檔案不一致，請執行 node tools/libs.js update');process.exit(1);}
else console.log(`✓ ${libs.length} 個函式庫與清單一致`);
