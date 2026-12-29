import {test,expect} from '@playwright/test'
import {filterLogEntries} from '../src/logFilters'

const rows=[
  {service:'order-service',level:'INFO',message:'GET /actuator/health',trace:'probe-1'},
  {service:'order-service',level:'ERROR',message:'failed request on /actuator/health',correlation:'corr-2'},
  {service:'order-service',level:'WARN',message:'faults.refresh retry limit'},
  {service:'order-service',level:'INFO',message:'created order 42',trace:'business-3'},
]

test('hiding routine logs keeps genuine errors and warnings',()=>{
  expect(filterLogEntries(rows,'All',true,'').map(r=>r.level)).toEqual(['ERROR','WARN','INFO'])
})

test('severity and search filters apply to structured fields',()=>{
  expect(filterLogEntries(rows,'ERROR',true,'corr-2')).toHaveLength(1)
  expect(filterLogEntries(rows,'INFO',false,'business-3').map(r=>r.message)).toEqual(['created order 42'])
})
