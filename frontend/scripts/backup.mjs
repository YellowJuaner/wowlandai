import { DatabaseSync, backup } from 'node:sqlite';
import { mkdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { homedir } from 'node:os';

const dir=process.env.QIZHI_DB_DIR||resolve(process.env.LOCALAPPDATA||homedir(),'Qizhi_AI_Operations');
const source=resolve(dir,'business-v1.sqlite');
if(!existsSync(source)) throw new Error('业务库不存在，尚无可备份数据');
const backupDir=resolve(dir,'backups');mkdirSync(backupDir,{recursive:true});
const target=resolve(backupDir,`business-v1-${new Date().toISOString().replace(/[:.]/g,'-')}.sqlite`);
const db=new DatabaseSync(source);
try {await backup(db,target);console.log(target);}finally{db.close();}
