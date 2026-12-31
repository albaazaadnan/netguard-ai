// Numeric, single-output binary:logistic gbtree checkpoints only.
// Model and ordered inputs are supplied by the caller, never bundled here.
export function createBinaryPredictor(checkpoint, orderedNames) {
  const {gradient_booster: booster, objective, feature_names: names,
    learner_model_param: params} = checkpoint.learner
  if (objective.name !== 'binary:logistic' || booster.name !== 'gbtree' ||
      Number(params.num_target) !== 1 || Number(params.num_class) !== 0 ||
      names.length !== Number(params.num_feature) || names.length !== orderedNames.length ||
      names.some((name,i) => name !== orderedNames[i])) throw Error('Unsupported model or feature order')
  const base = Math.fround(Number(params.base_score.replace(/^\[|\]$/g,'')))
  if (!(base > 0 && base < 1)) throw Error('Invalid base probability')
  const bias = Math.fround(-Math.log(Math.fround(Math.fround(1/base)-1)))
  const trees = booster.model.trees.map(tree => {
    if (tree.split_type.some(Boolean)) throw Error('Categorical splits are unsupported')
    return {
      left: Int32Array.from(tree.left_children), right: Int32Array.from(tree.right_children),
      feature: Int32Array.from(tree.split_indices), value: Float32Array.from(tree.split_conditions)
    }
  })
  if (!trees.length || trees.length !== Number(booster.model.gbtree_model_param.num_trees))
    throw Error('Incomplete ensemble')
  return function predict(input) {
    if (!(input instanceof Float32Array) || input.length !== names.length || !input.every(Number.isFinite))
      throw Error('Expected one complete finite float32 flow')
    let margin = bias
    for (const {left,right,feature,value} of trees) {
      let node = 0
      while (left[node] !== -1)
        node = input[feature[node]] < value[node] ? left[node] : right[node]
      margin = Math.fround(margin + value[node])
    }
    const probability = Math.fround(1 / Math.fround(1 + Math.fround(Math.exp(-margin))))
    if (!Number.isFinite(probability)) throw Error('Invalid probability')
    return {probability, attack: probability > 0.5}
  }
}
