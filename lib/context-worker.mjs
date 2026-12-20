import {parentPort} from 'node:worker_threads'
import {createBreakdown} from './context.mjs'
const analyze=createBreakdown()
parentPort.on('message',({file,key})=>{
 try{parentPort.postMessage({file,key,detail:analyze(file)})}
 catch{parentPort.postMessage({file,key})}
})
