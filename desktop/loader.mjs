// This file and the release verifier belong to the installed launcher.
// Only the plugin runtime changes. The client's process and window stay alive.
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {launch} from './backend/updates.mjs'
import {validBrowserPath} from './backend/targets.mjs'

const root=fileURLToPath(new URL('.',import.meta.url))
const managed=process.argv.includes('--managed')&&!process.argv.includes('--once')
const browserPath=process.env.PT_BROWSER_PATH
delete process.env.PT_BROWSER_PATH
if(!validBrowserPath(browserPath))throw Error('A verified Codex launcher is required')
const lifetime=new AbortController()
if(managed&&process.argv.includes('--tray')){
  // The parent owns the write end. EOF also covers unexpected tray exits.
  const stop=()=>lifetime.abort()
  process.stdin.once('end',stop)
  process.stdin.once('error',stop)
  process.stdin.resume()
}
await launch(root,managed,async (build,host)=>{
  if(lifetime.signal.aborted)return
  const {runDesktop}=await import(pathToFileURL(path.join(build.dir,'runtime.mjs')))
  return runDesktop(host,browserPath,lifetime.signal)
})
process.exit(process.exitCode||0)
