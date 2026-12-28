import {test,expect} from '@playwright/test'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {outcome} from '../src/outcome'
import {Logs,Traces} from '../src/telemetry'
import {EvaluationPanel} from '../src/views'

test('Loki accepts null JSON lines and ignores incomplete rows',()=>{
  const markup=renderToStaticMarkup(createElement(Logs,{
    streams:[null,{values:[null,['1000000','null']]}],service:'order-service',search:''
  }))
  expect(markup).toContain('1 matching lines')
  expect(markup).toContain('Raw event')
})

test('a Jaeger trace missing its process map still renders span duration',()=>{
  const markup=renderToStaticMarkup(createElement(Traces,{
    traces:[{traceID:'test',spans:[{operationName:'order',spanID:'a',startTime:1000,duration:2500}]}],search:''
  }))
  expect(markup).toContain('Unknown')
  expect(markup).toContain('2.50 ms')
})

test('API evaluations display their observation hash without claiming a measured episode',()=>{
  const hash='a'.repeat(64)
  const report={experiment_id:'api-test',metrics:{},counts:{},model:{},dataset:{provenance:{source:'api-labelled-observations',observations_sha256:hash}}}
  const markup=renderToStaticMarkup(createElement(EvaluationPanel,{evaluations:[{status:'VALID',report}]}))
  expect(markup).toContain(hash)
  expect(markup).not.toContain('one experimental episode')
})

test('resolution requires matching verification and action mode for attribution',()=>{
  const created='2026-12-17T13:00:00Z', recovered='2026-12-17T13:01:27.540Z'
  const row={created,recovered,incident:1,recovery_source:'PLATFORM_ROLLBACK'}
  const checks=[{incident:1,created:recovered,detail:{healthy:true,attributed:true,source:'PLATFORM_ROLLBACK'}}]
  const actions=(mode:string)=>[{incident:1,created,detail:{action:'ROLLBACK',mode}}]
  expect(outcome(row,checks).verified_autonomous_seconds).toBeNull()
  expect(outcome(row,checks,actions('MANUAL')).verified_autonomous_seconds).toBeNull()
  expect(outcome(row,checks,actions('MANUAL')).verified_manual_seconds).toBe(87.54)
  expect(outcome(row,checks,actions('AUTO')).verified_autonomous_seconds).toBe(87.54)
  expect(outcome({...row,recovery_source:'UNATTRIBUTED'},checks,actions('AUTO')).verified_autonomous_seconds).toBeNull()
})

test('structured events and complete business waterfalls retain correlation and failures',()=>{
  const line=JSON.stringify({message:'GET /products',trace_id:'abc',span_id:'child',correlation_id:'corr'})
  const html=renderToStaticMarkup(createElement(Logs,{streams:[{values:[['1000000',line]]}],service:'product-service',search:'corr'}))
  expect(html).toContain('1 matching lines')
  const spans=[{spanID:'root',operationName:'POST /orders',startTime:1000,duration:4000,processID:'a'},
    {spanID:'child',operationName:'GET /actuator/health',startTime:1100,duration:2000,processID:'b',
      references:[{refType:'CHILD_OF',spanID:'root'}],tags:[{key:'otel.status_code',value:'ERROR'}]}]
  const trace={traceID:'abc',spans,processes:{a:{serviceName:'api-gateway'},b:{serviceName:'order-service'}}}
  const view=renderToStaticMarkup(createElement(Traces,{traces:[trace],search:''}))
  for(const key of ['api-gateway','order-service','/trace/abc','Error','2.00 ms','GET /actuator/health'])expect(view).toContain(key)
})
