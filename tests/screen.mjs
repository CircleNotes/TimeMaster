import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
const b=await chromium.launch({channel:'chrome',headless:true})
try{
const page=await b.newPage()
page.on('pageerror',e=>console.error(e))
page.on('console',m=>console.log(m.text()))
await page.goto(pathToFileURL('dist/index.html').href)
await page.waitForSelector('main',{timeout:3500})
for(const [width,height,scheme] of [[1400,920,'light'],[1080,745,'dark'],[870,620,'light']]){
 await page.setViewportSize({width,height})
 await page.emulateMedia({colorScheme:scheme})
 await page.waitForTimeout(250)
 await page.screenshot({path:'dist/screen'+width+'.png'})
}
}finally{await b.close()}
