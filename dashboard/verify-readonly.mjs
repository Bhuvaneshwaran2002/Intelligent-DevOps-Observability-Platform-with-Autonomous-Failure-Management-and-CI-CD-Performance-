import { chromium } from '@playwright/test'
const browser = await chromium.launch({headless:true})
try {
  const page = await browser.newPage({viewport:{width:1440,height:900}})
  const errors=[]
  const end = Number(process.env.VERIFY_END_MS)
  const sizes = {}
  page.on('response',async response=>{
    const url=new URL(response.url())
    if(url.pathname!=='/ops/explore')return
    const kind=url.searchParams.get('metric')
    if(!['logs','traces'].includes(kind))return
    try {
      const data=await response.json()
      sizes[kind]=kind==='logs'?data.reduce((sum,s)=>sum+s.values.length,0):Math.min(100,data.filter(t=>t.spans?.length).length)
    }catch{errors.push('invalid telemetry')}
  })
  page.on('pageerror', e=>errors.push(e.name))
  const origin='http://127.0.0.1:3000'
  await page.route('**/*', route=>{
    const request=route.request(), url=new URL(request.url())
    if(url.origin===origin && request.method()==='GET' && url.pathname==='/ops/explore' &&
       ['logs','traces'].includes(url.searchParams.get('metric')) && Number.isSafeInteger(end)){
      url.searchParams.set('startMs',String(end-180000))
      url.searchParams.set('endMs',String(end))
      return route.continue({url:url.href})
    }
    if(url.origin===origin && (request.method()==='GET' ||
       (request.method()==='POST' && url.pathname==='/users/login'))) return route.continue()
    errors.push('unexpected request')
    return route.abort()
  })
  await page.goto(origin)
  await page.getByLabel('Username').fill('admin')
  await page.getByLabel('Password').fill(process.env.ADMIN_PASSWORD)
  await page.getByRole('button',{name:'Sign in'}).click()
  await page.getByText('Auto · 20s').click()
  const links=page.locator('#sidebar a')
  if(await links.count()!==14) throw Error('view count')
  for(let i=0;i<14;i++){
    const link=links.nth(i)
    const name=await link.getAttribute('aria-label')
    await link.click()
    await page.getByRole('heading',{level:1,name,exact:true}).waitFor()
    await page.locator('article[aria-busy="false"]').waitFor()
    await page.getByText('Loading view…').waitFor({state:'hidden'})
    if(await page.getByRole('alert').count())errors.push('view alert')
    if(name==='Recovery' && await page.locator('button:enabled').filter({hasText:/^Approve$/}).count())errors.push('Approval enabled')
    if(name==='Log Explorer'){
      const rows=page.locator('article tbody tr')
      console.log('Filtered product logs',await rows.count())
      await page.getByLabel(/Hide probes/).uncheck()
      if(await rows.count()!==sizes.logs)errors.push('log count')
      console.log('All product logs',await rows.count())
    }
    if(name==='Distributed Tracing'){
      const traces=page.locator('article details.record')
      console.log('Filtered product traces',await traces.count())
      if(await traces.count()){
        await traces.first().locator('summary').click()
        console.log('Trace link',await traces.first().locator('a[href*="/trace/"]').count())
      }
      await page.getByLabel(/Include routine/).check()
      if(await traces.count()!==sizes.traces)errors.push('trace count')
      console.log('With routine traces',await traces.count())
    }
  }
  console.log('Views 14, errors',errors.length)
  if(errors.length)process.exitCode=1
} catch { console.log('Browser verification incomplete');process.exitCode=1 }
finally { await browser.close() }
