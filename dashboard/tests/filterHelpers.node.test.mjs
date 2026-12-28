import test from 'node:test'
import assert from 'node:assert/strict'
import {filterTraces,isRoutineTrace} from '../src/traceFilters.ts'
import {filterLogEntries} from '../src/logFilters.ts'

const routine={traceID:'routine',spans:[{operationName:'GET /actuator/health'},{operationName:'faults.refresh'}]}
const business={traceID:'business',spans:[{operationName:'POST /orders'},{operationName:'POST /payments'}]}
const mixed={traceID:'mixed',spans:[{operationName:'GET /actuator/prometheus'},{operationName:'GET /products/42'},{operationName:'faults.refresh'}]}

test('routine traces are excluded by default and included on request',()=>{
  assert.equal(isRoutineTrace(routine),true)
  assert.deepEqual(filterTraces([routine,business],'',false).map(t=>t.traceID),['business'])
  assert.deepEqual(filterTraces([routine,business],'',true).map(t=>t.traceID),['routine','business'])
})

test('genuine business traces survive incidental routine spans',()=>{
  assert.equal(isRoutineTrace(mixed),false)
  const businessRootWithInternalSpan={spans:[{operationName:'POST /orders'},{operationName:'GET /actuator/health',references:[{refType:'CHILD_OF',spanID:'root'}]}]}
  const probeRootWithDownstreamSpan={spans:[{operationName:'GET /actuator/health'},{operationName:'GET /products/42',references:[{refType:'CHILD_OF',spanID:'probe'}]}]}
  assert.equal(isRoutineTrace(businessRootWithInternalSpan),false)
  assert.equal(isRoutineTrace(probeRootWithDownstreamSpan),true)
  assert.deepEqual(filterTraces([routine,business,mixed],'',false).map(t=>t.traceID),['business','mixed'])
})

test('search and routine filters run before trace result limit',()=>{
  const rows=[routine,...Array.from({length:120},(_,n)=>({traceID:`probe-${n}`,spans:[{operationName:'GET /health'}]})),business,mixed]
  assert.deepEqual(filterTraces(rows,'',false,1).map(t=>t.traceID),['business'])
  assert.deepEqual(filterTraces(rows,'products',false,1).map(t=>t.traceID),['mixed'])
})

test('routine log hiding retains application warnings and errors',()=>{
  const logs=[
    {level:'INFO',message:'GET /actuator/health'},
    {level:'ERROR',message:'request failed at /actuator/health',correlation:'c1'},
    {level:'WARN',message:'faults.refresh retry'},
    {level:'INFO',message:'created order 42',trace:'t1'},
  ]
  assert.deepEqual(filterLogEntries(logs,'All',true,'').map(r=>r.level),['ERROR','WARN','INFO'])
  assert.equal(filterLogEntries(logs,'ERROR',true,'c1').length,1)
  assert.deepEqual(filterLogEntries(logs,'INFO',false,'t1').map(r=>r.message),['created order 42'])
})
