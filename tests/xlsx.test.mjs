import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdtemp, readdir, unlink, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';

const requireFrontend=createRequire(resolve(import.meta.dirname,'../frontend/package.json'));
const {zipSync,strToU8}=requireFrontend('fflate');
const readXlsxFile=requireFrontend('read-excel-file/node');
const xml=s=>strToU8(s);

test('XLSX parser reads header and data from a minimal workbook',async()=>{
  const file=zipSync({
    '[Content_Types].xml':xml('<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'),
    '_rels/.rels':xml('<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
    'xl/workbook.xml':xml('<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>'),
    'xl/_rels/workbook.xml.rels':xml('<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'),
    'xl/worksheets/sheet1.xml':xml('<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>post_id</t></is></c><c r="B1" t="inlineStr"><is><t>title</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>POST_1</t></is></c><c r="B2" t="inlineStr"><is><t>测试作品</t></is></c></row></sheetData></worksheet>')
  });
  const rows=await readXlsxFile(Buffer.from(file));
  assert.deepEqual(rows[0].data,[['post_id','title'],['POST_1','测试作品']]);
});

test('V1 API accepts XLSX preview with row errors',async()=>{
  const file=zipSync({
    '[Content_Types].xml':xml('<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'),
    '_rels/.rels':xml('<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
    'xl/workbook.xml':xml('<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>'),
    'xl/_rels/workbook.xml.rels':xml('<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'),
    'xl/worksheets/sheet1.xml':xml('<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>post_id</t></is></c><c r="B1" t="inlineStr"><is><t>channel_id</t></is></c><c r="C1" t="inlineStr"><is><t>title</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>POST_XLSX</t></is></c><c r="B2" t="inlineStr"><is><t>GY_CHANNEL_007</t></is></c><c r="C2" t="inlineStr"><is><t>测试作品</t></is></c></row></sheetData></worksheet>')
  });
  const socket=createServer();await new Promise(r=>socket.listen(0,'127.0.0.1',r));const port=socket.address().port;await new Promise(r=>socket.close(r));
  const dir=await mkdtemp(resolve(tmpdir(),'qizhi-xlsx-test-'));
  const child=spawn(process.execPath,['server/llm.mjs'],{cwd:resolve(import.meta.dirname,'../frontend'),env:{...process.env,QIZHI_DB_DIR:dir,QIZHI_AUTH_DATA_DIR:dir,QIZHI_DEV_AUTH_BYPASS:'1',QIZHI_API_PORT:String(port)},stdio:'ignore'});
  try{
    let ready=false;for(let i=0;i<50;i++){try{ready=(await fetch(`http://127.0.0.1:${port}/api/llm/health`)).ok;if(ready)break;}catch{await new Promise(r=>setTimeout(r,50));}}
    assert.equal(ready,true);
    const response=await fetch(`http://127.0.0.1:${port}/api/v1/imports/preview`,{method:'POST',headers:{origin:'http://127.0.0.1:5173','content-type':'application/json'},body:JSON.stringify({kind:'posts',filename:'posts.xlsx',content_base64:Buffer.from(file).toString('base64')})});
    assert.equal(response.status,200);const result=await response.json();assert.equal(result.valid_count,1);assert.deepEqual(result.errors,[]);
  }finally{child.kill();await new Promise(r=>child.once('exit',r));for(const name of await readdir(dir))await unlink(resolve(dir,name)).catch(()=>{});await rmdir(dir).catch(()=>{});}
});
