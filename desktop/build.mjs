import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
import {Script} from 'node:vm'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const read=p=>fs.readFileSync(p,'utf8')
const fallback=JSON.parse(read('../package.json')).version
const tag=process.env.GITHUB_REF_TYPE==='tag'?process.env.GITHUB_REF_NAME:'v'+fallback
// The runner can receive arbitrary git refs. Never interpolate an unvalidated ref in source.
if(!tag||tag.length>90||!/^v(?:0|[1-9]\d{0,5})(?:\.(?:0|[1-9]\d{0,5})){2}(?:-[a-zA-Z0-9]+(?:[.-][a-zA-Z0-9]+)*)?$/.test(tag))
  throw Error('Expected a tag like v1.2.3 or v1.2.3-rc.1')
const version=tag.slice(1)
const stamp=file=>read(file).replaceAll('__PT_VERSION__',version)
const upstream=read('../widget.js')
const ring=upstream.slice(upstream.indexOf('function h(tag'),upstream.indexOf('function SpeedIcon'))
if(!ring.includes('function Ring'))throw Error('Expected the upstream context ring')
const icons=JSON.parse(read('assets/icons.json'))
const js=read('widget.js').replace('/*ICONS*/{}',()=>JSON.stringify(icons))
  .replace('/*ENGLISH*/{}',()=>JSON.stringify(JSON.parse(read('locales/en.json'))))
  .replace('/*STYLE*/""',()=>JSON.stringify(['ui.css','dashboard.css','integrity.css'].map(read).join('\n')))
  .replace('/*RING*/',()=>ring)
  .replace('/*SIDEBAR*/',()=>['options.js','startup.js','settings.js','updates.js','detection.js','pricing.js','dashboard.js','picker.js','sidebar.js','live-speed.js'].map(read).join('\n'))
  .replace('/*VERSION*/""',()=>JSON.stringify(version))
  .replace('/*RATES*/{}',()=>JSON.stringify(JSON.parse(read('assets/openai-prices.json'))))
  .replace('/*MOUNT*/',()=>read('mount.js'))
  .replace('/*ADAPTER*/',()=>stamp('adapter.js'))
new Script(js)
const en=JSON.parse(read('locales/en.json'))
for(const [,id] of js.matchAll(/\btx\('([^']+)'(?=[,)])/g)){
  if(!en[id])throw Error('Missing translation for '+id)
}
for(const name of ['dist','dist/backend','dist/licenses'])fs.mkdirSync(name,{recursive:true})
fs.writeFileSync('dist/renderer.js',js)
const fonts=Object.fromEntries(['inter','noto'].map(x=>[x,'data:font/woff2;base64,'+fs.readFileSync('assets/'+x+'.woff2').toString('base64')]))
fs.writeFileSync('dist/fonts.json',JSON.stringify(fonts))
const copy=(source,to)=>fs.copyFileSync(source,'dist/'+to)
for(const p of ['backend','licenses'])for(const f of fs.readdirSync(p))copy(p+'/'+f,p+'/'+f)
for(const name of ['tokenizer.mjs','context.mjs','dubias.mjs'])copy('../lib/'+name,'backend/'+name)
copy('../node_modules/lmfpd-sdk/index.js','backend/lmfpd.mjs')
copy('../node_modules/lmfpd-sdk/LICENSE','licenses/LICENSE-lmfpd')
copy('../lib/LICENSE-tokenizer','licenses/LICENSE-tokenizer')
copy('loader.mjs','main.mjs')
fs.writeFileSync('dist/runtime.mjs',stamp('native.mjs'))
copy('assets/tray.ico','tray.ico')
copy('activation.cs','activation.cs')
copy('supervisor.cs','supervisor.cs')
copy('assets/tray-inter.ttf','tray-inter.ttf')
for(const name of ['native-common.ps1','install.cmd','uninstall.cmd','LICENSE'])copy('../'+name,name)
for(const name of ['install.ps1','uninstall.ps1','start.ps1','tray-build.ps1']){
  fs.writeFileSync('dist/'+name,'\ufeff'+read(name).replace(/^\ufeff/,''))
}
const glyphs=Object.entries(JSON.parse(read('assets/tray-icons.json'))).map(([name,d])=>{
  if(!/^[a-z-]+$/.test(name)||!/^[a-z0-9., +\-]+$/i.test(d))throw Error('Invalid icon')
  return `{"${name}","${d}"}`
})
fs.writeFileSync('dist/tray.cs','\ufeff'+stamp('tray.cs')+'\n'+stamp('tray-menu.cs')+
  '\nstatic class TrayGlyphs { public static readonly System.Collections.Generic.Dictionary<string,string> Map = new System.Collections.Generic.Dictionary<string,string> {'+glyphs.join(',\n')+'}; }\n')
fs.writeFileSync('dist/README.md',read('README.md').replace(/· v[\w.-]+ · MIT/,'· '+tag+' · MIT'))
if(!js.includes(`version:'${version}',uiRevision:`)||!read('dist/runtime.mjs').includes(`.version==="${version}"`)||
  !read('dist/tray.cs').includes(`"v${version}"`))throw Error('Desktop version mismatch')
fs.writeFileSync('dist/package.json',JSON.stringify({name:'codex-powertools',version,variant:'desktop',hotUpdate:1,license:'MIT',type:'module'},null,2))
console.log('Built codex-powertools desktop '+version+' in desktop/dist')
