import test from 'node:test'
import assert from 'node:assert/strict'
import {createBinaryPredictor} from '../src/inference/xgboost.mjs'

test('float32 split equality goes right and a probability of 0.5 stays benign',()=>{
  const model = {learner:{
    objective:{name:'binary:logistic'}, feature_names:['x'],
    learner_model_param:{num_target:1,num_class:0,num_feature:1,base_score:'[5E-1]'},
    gradient_booster:{name:'gbtree',model:{gbtree_model_param:{num_trees:1},trees:[{
      split_type:[0,0,0],left_children:[1,-1,-1],right_children:[2,-1,-1],
      split_indices:[0,0,0],split_conditions:[.1,1,0]
    }]}}
  }}
  assert.throws(()=>createBinaryPredictor(model,['wrong']))
  const predict=createBinaryPredictor(model,['x'])
  assert.deepEqual(predict(Float32Array.of(.1)),{probability:.5,attack:false})
  assert.equal(predict(Float32Array.of(.09)).attack,true)
  assert.throws(()=>predict(Float32Array.of(NaN)))
  assert.throws(()=>predict(new Float32Array()))
})
