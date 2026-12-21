// For test-windows.ps1 only. Only the isolated Electron instance launched by that test.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
const root=path.resolve(process.argv[2])
if(path.dirname(root)!==path.resolve(os.tmpdir()) || !/^codex-powertools-test-[a-f0-9]{32}$/.test(path.basename(root)))throw Error('Invalid test directory')
const [p,endpoint]=fs.readFileSync(path.join(root,'profile','web','Codex','DevToolsActivePort'),'utf8').split(/\r?\n/)
if(p!==process.argv[3] || !/^\d{1,5}$/.test(p)||!/^\/devtools\/browser\/[a-z0-9-]+$/i.test(endpoint))throw Error('Unexpected test instance')
const s=new WebSocket('ws://127.0.0.1:'+p+endpoint)
const timeout=setTimeout(()=>s.close(),3000)
s.onopen=()=>s.send(JSON.stringify({id:1,method:'Browser.close'}))
s.onclose=()=>clearTimeout(timeout)
