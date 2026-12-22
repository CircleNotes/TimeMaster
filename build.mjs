import { build } from "esbuild"
import { mkdir, readFile, writeFile } from "node:fs/promises"

const {outputFiles} = await build({
  entryPoints:["src/main.tsx"],bundle:true,write:false,outdir:"dist",
  minify:true,legalComments:"none",target:["safari16.4","chrome111"],loader:{'.png':'dataurl'},
  define:{"process.env.NODE_ENV":'"production"'}
})
const js = outputFiles.find(x=>x.path.endsWith('.js')).text.replaceAll('</script','<\\/script')
const css = outputFiles.find(x=>x.path.endsWith('.css')).text
await mkdir("dist",{recursive:true})
const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'">
<title>时间管理大师</title><style>${css}</style></head><body><div id="root"></div><script>${js}</script></body></html>`
await writeFile("dist/index.html",html)
const licenses = await Promise.all(["react","react-dom","scheduler","lucide-react"].map(async name=>name+"\n"+await readFile("node_modules/"+name+"/LICENSE","utf8")))
await writeFile("dist/Licenses.txt", licenses.join("\n\n"))
