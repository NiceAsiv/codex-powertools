import {parentPort} from 'node:worker_threads'
import {createBreakdown} from './context.mjs'
const read=createBreakdown()
parentPort.on('message',({key,file})=>{
  try {
    const value=read(file)
    if(value) {
      // Limit the result to group labels and counters. Never send messages or arguments.
      const categories=value.categories.map(({label,tokens,children})=>({label,tokens,children:
        children.slice(0,24).map(x=>({label:x.label.slice(0,90),tokens:x.tokens}))}))
      parentPort.postMessage({key,value:{total:value.total,categories}})
      return
    }
  } catch {}
  parentPort.postMessage({key,value:null})
})
