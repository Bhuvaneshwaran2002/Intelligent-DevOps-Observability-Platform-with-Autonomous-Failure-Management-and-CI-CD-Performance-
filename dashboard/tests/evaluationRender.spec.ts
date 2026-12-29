import {test,expect} from '@playwright/test'
import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {EvaluationPanel,ModelSignalSummary} from '../src/views'

const report={
  experiment_id:'http-1',service:'product-service',model_version:'2026-12-17T13:29:22.995734+00:00',
  model:{algorithm:'Isolation Forest',training_source:'measured-normal',training_samples:43,fitted_samples:34,calibration_samples:9},
  threshold:0.136303768735075,sample_count:17,counts:{tp:3,tn:11,fp:1,fn:2},
  metrics:{accuracy:14/17,precision:.75,recall:.6,f1:2/3,false_positive_rate:1/12,false_negative_rate:.4},
  dataset:{labelled_observation_windows:17,provenance:{source:'measured-artifact',episode:'http-1',episodes:1,potentially_overlapping_windows:true,baseline_observations:215,probe_requests:110,original_path:'docs/experiments/http-1',files:{'samples.csv':'fde859d5'}}},
  limitations:'Preliminary evidence from one experimental episode; observation windows may overlap.'
}

test('valid evaluation renders metrics, confusion matrix, provenance and export',()=>{
  const html=renderToStaticMarkup(React.createElement(EvaluationPanel,{evaluations:[{service:'product-service',status:'VALID',report}]}))
  expect(html).toContain('82.35%')
  expect(html).toContain('75.00%')
  expect(html).toContain('Confusion matrix')
  expect(html).toContain('labelled observation windows</small>17')
  expect(html).toContain('http-1')
  expect(html).toContain('Preliminary evidence from one experimental episode')
  expect(html).toContain('Export evaluation CSV')
})

test('missing and mismatched evaluation states explain why data is unavailable',()=>{
  const missing=renderToStaticMarkup(React.createElement(EvaluationPanel,{evaluations:[{service:'product-service',status:'MISSING'}]}))
  const mismatch=renderToStaticMarkup(React.createElement(EvaluationPanel,{evaluations:[{service:'product-service',status:'MISMATCHED_MODEL_VERSION'}]}))
  const invalid=renderToStaticMarkup(React.createElement(EvaluationPanel,{evaluations:[{service:'product-service',status:'INVALID'}]}))
  expect(missing).toContain('No evaluation has been published')
  expect(mismatch).toContain('different model version')
  expect(invalid).toContain('failed schema, provenance, or metric validation')
})

test('AI page language separates heuristic risk from trained anomaly scores',()=>{
  const html=renderToStaticMarkup(React.createElement(ModelSignalSummary,{models:[]}))
  expect(html).toContain('Isolation Forest anomaly scores')
  expect(html).toContain('heuristic-v1')
  expect(html).toContain('not a calibrated probability')
  expect(html).toContain('No trained Isolation Forest models')
})
