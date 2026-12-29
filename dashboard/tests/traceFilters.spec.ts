import {test,expect} from '@playwright/test'
import {filterTraces,isRoutineTrace} from '../src/traceFilters'

const routine={traceID:'routine',spans:[{operationName:'GET /actuator/health'},{operationName:'faults.refresh'}]}
const business={traceID:'business',spans:[{operationName:'POST /orders'},{operationName:'POST /payments'}]}
const mixed={traceID:'mixed',spans:[{operationName:'GET /actuator/prometheus'},{operationName:'GET /products/42'},{operationName:'faults.refresh'}]}

test('routine actuator, health, prometheus and faults.refresh traces are excluded by default',()=>{
  expect(isRoutineTrace(routine)).toBe(true)
  expect(isRoutineTrace({spans:[{operationName:'GET /health'},{operationName:'scrape prometheus'}]})).toBe(true)
  expect(filterTraces([routine],'',false).map(t=>t.traceID)).toEqual([])
})

test('routine traces are included when requested',()=>{
  expect(filterTraces([routine,business],'',true).map(t=>t.traceID)).toEqual(['routine','business'])
})

test('business traces and mixed traces with incidental routine spans are preserved',()=>{
  expect(isRoutineTrace(mixed)).toBe(false)
  expect(isRoutineTrace({spans:[{operationName:'POST /orders'},{operationName:'GET /actuator/health',references:[{refType:'CHILD_OF',spanID:'root'}]}]})).toBe(false)
  expect(isRoutineTrace({spans:[{operationName:'GET /actuator/health'},{operationName:'GET /products/42',references:[{refType:'CHILD_OF',spanID:'probe'}]}]})).toBe(true)
  expect(filterTraces([routine,business,mixed],'',false).map(t=>t.traceID)).toEqual(['business','mixed'])
})

test('search filtering happens before the result limit',()=>{
  const rows=[routine,...Array.from({length:120},(_,n)=>({traceID:`internal-${n}`,spans:[{operationName:'GET /health'}]})),business]
  expect(filterTraces(rows,'',false,1).map(t=>t.traceID)).toEqual(['business'])
  expect(filterTraces([business,mixed],'products',false,1).map(t=>t.traceID)).toEqual(['mixed'])
})
