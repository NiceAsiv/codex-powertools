// This file and the release verifier belong to the installed launcher.
// Only the plugin runtime changes. The client's process and window stay alive.
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {launch} from './backend/updates.mjs'

const root=fileURLToPath(new URL('.',import.meta.url))
const managed=process.argv.includes('--managed')&&!process.argv.includes('--once')
await launch(root,managed,async (build,host)=>{
  const {runDesktop}=await import(pathToFileURL(path.join(build.dir,'runtime.mjs')))
  return runDesktop(host)
})
process.exit(process.exitCode||0)
