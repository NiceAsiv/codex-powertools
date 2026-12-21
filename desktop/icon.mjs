// Rebuild the notification area icon from the same local Phosphor SVG as the sidebar.
import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright-core'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const source=JSON.parse(fs.readFileSync('assets/icons.json','utf8'))['sliders-horizontal']
const chrome=await chromium.launch({channel:'chrome',headless:true,chromiumSandbox:true})
try{
  const page=await chrome.newPage({offline:true})
  const sizes=[16,20,24,32,48,64]
  const head=Buffer.alloc(6+16*sizes.length), frames=[]
  head.writeUInt16LE(1,2)
  head.writeUInt16LE(sizes.length,4)
  let offset=head.length
  for(const [i,size] of sizes.entries()){
    await page.setViewportSize({width:size,height:size})
    await page.setContent(`<style>body{margin:0;background:transparent}div{width:100%;border-radius:25%;background:#255e42;color:white}svg{display:block;width:100%;stroke:white;stroke-width:6}</style><div>${source}</div>`)
    const png=await page.screenshot({omitBackground:true})
    const p=i*16+6
    head[p]=head[p+1]=size
    head.writeUInt16LE(1,p+4);head.writeUInt16LE(32,p+6)
    head.writeUInt32LE(png.length,p+8);head.writeUInt32LE(offset,p+12)
    offset+=png.length;frames.push(png)
  }
  fs.writeFileSync('assets/tray.ico',Buffer.concat([head,...frames]))
}finally{await chrome.close()}
