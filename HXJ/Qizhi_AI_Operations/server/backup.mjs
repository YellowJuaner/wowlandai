import { openStore } from './store.mjs';
import { resolve } from 'node:path';
const target=process.argv[2];
if(!target)throw new Error('Usage: node backup.mjs <private-backup-path>');
const store=openStore(process.env.QIZHI_DB);
try{await store.backup(resolve(target));console.log('Backup completed. Keep it outside public Git.');}finally{store.close();}
