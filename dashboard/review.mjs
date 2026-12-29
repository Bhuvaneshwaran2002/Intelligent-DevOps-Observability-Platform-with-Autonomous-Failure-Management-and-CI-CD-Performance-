import {preview} from 'vite'
import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
const server=await preview({configFile:false,preview:{host:'127.0.0.1',port:4184,strictPort:true,proxy:{'/users':'http://127.0.0.1:8080','/ops':'http://127.0.0.1:8081'}}})
let browser
try {
 browser=await chromium.launch(process.env.LAB_BROWSER?{channel:process.env.LAB_BROWSER}:{})
 const page=await browser.newPage({viewport:{width:1440,height:960}})
 page.on('pageerror',e=>console.log('browser error',e.name,e.message.slice(0,140)))
 page.setDefaultTimeout(12000)
 await page.goto('http://127.0.0.1:4184')
 await page.getByLabel('Username').fill('admin')
 await page.getByLabel('Password').fill(process.env.ADMIN_PASSWORD)
 await page.getByRole('button',{name:'Sign in'}).click()
 await page.getByRole('heading',{name:'Overview',exact:true}).waitFor()
 await page.getByText('Auto · 20s').click()
 await mkdir('../docs/screenshots',{recursive:true})
 for(const name of ['Service Health','Infrastructure','Metrics Explorer','Log Explorer','Distributed Tracing','AI Predictions','Incidents','Root Cause Analysis','Recovery','CI/CD Analytics','Failure Simulation','Reports','Settings','Overview']){
  const loaded=page.waitForResponse(r=>r.url().endsWith('/ops/overview'))
  await page.getByRole('link',{name,exact:true}).click()
  await loaded
  await page.locator('.animate-spin').waitFor({state:'hidden'})
  const alert=await page.getByRole('alert').count()
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1)
  console.log(name,alert?'HTTP error':'loaded',overflow?'overflow':'fits')
  if(alert||overflow)process.exitCode=1
  if(name==='Infrastructure'&&await page.getByText(/The running backend returned HTTP 500/).count())console.log('Legacy backend HTTP 500 fallback rendered')
  if(name==='Settings') {
   for(const service of ['payment-service','order-service','product-service']){
    await page.getByLabel('Service',{exact:true}).selectOption(service)
    await page.getByText('Saved policy',{exact:false}).filter({hasText:service}).waitFor()
    if(await page.locator('input[name=enable]').isChecked())throw Error('Unexpected policy state')
   }
  }
  if(name==='Reports'){
   const download=page.waitForEvent('download')
   await page.getByText('CSV ↓').first().click()
   console.log('CSV',(await download).suggestedFilename())
   const pdf=await page.pdf({landscape:true,path:'../docs/experiments/http-1/dashboard.pdf'})
   console.log('PDF bytes',pdf.length)
  }
  if(name==='Settings')console.log('Action',await page.locator('select[name=action]').inputValue())
  if(['Overview','Service Health','Reports','Root Cause Analysis','Infrastructure'].includes(name)){
   await page.screenshot({path:'../docs/screenshots/'+name.replaceAll(' ','-')+'.png'})
  }
 }
 await page.setViewportSize({width:390,height:844})
 await page.locator('.compact').waitFor()
 for(const name of ['Metrics Explorer','Incidents','Service Health','Overview']){
  const loaded=page.waitForResponse(r=>r.url().endsWith('/ops/overview'))
  await page.getByRole('link',{name,exact:true}).click()
  await loaded
  await page.locator('.animate-spin').waitFor({state:'hidden'})
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1)
  console.log('Mobile',name,overflow?'overflow':'fits')
  if(overflow)process.exitCode=1
 }
 await page.screenshot({path:'../docs/screenshots/Mobile.png'})
 await page.reload()
 console.log('Mobile sign-in overflow',await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1))
} catch(e){console.error(e.name,String(e.message).split('\n')[0].replaceAll(process.env.ADMIN_PASSWORD,'[redacted]'));process.exitCode=1}
finally{await browser?.close();server.httpServer.closeAllConnections();await new Promise(resolve=>server.httpServer.close(resolve))}
