"""Dense inference graphs and reference arithmetic for the three neural detectors."""
import sys
import numpy as np
from prepare import OUT

sys.path.insert(0,str(OUT/'deps'))
from onnx import helper as h, TensorProto, numpy_helper, checker
import onnxruntime as ort


def export(name,net,scaler=None):
    nodes, params = [],[]
    src = 'input'
    if name=='gan':
        # The discriminator shares XGBoost's raw features. Keep both float32
        # operations separate, as in the fitted, unclipped MinMaxScaler.
        params.extend([numpy_helper.from_array(scaler.scale_,'scale'),
                       numpy_helper.from_array(scaler.min_,'offset'),
                       numpy_helper.from_array(np.array([1],dtype='f'),'one')])
        nodes.extend([h.make_node('Mul',['input','scale'],['scaled']),
                      h.make_node('Add',['scaled','offset'],['normalized'])])
        src = 'normalized'
    for i,(w,b,activate) in enumerate(net):
        dst = 'linear'+str(i)
        params.extend([numpy_helper.from_array(w,dst+'W'),numpy_helper.from_array(b,dst+'B')])
        nodes.append(h.make_node('Gemm',[src,dst+'W',dst+'B'],[dst],transB=1))
        src = dst
        if activate:
            src = dst+'A'
            nodes.append(h.make_node('Relu',[dst],[src]))
    if name=='mlp':
        nodes.append(h.make_node('Sigmoid',[src],['score']))
    elif name=='gan':
        nodes.extend([h.make_node('Sigmoid',[src],['real']),
                      h.make_node('Sub',['one','real'],['score'])])
    else:
        nodes.extend([h.make_node('Sub',[src,'input'],['diff']),
                      h.make_node('Mul',['diff','diff'],['square']),
                      h.make_node('ReduceMean',['square'],['score'],axes=[1],keepdims=1)])
    graph = h.make_graph(nodes,name,
        [h.make_tensor_value_info('input',TensorProto.FLOAT,[None,net[0][0].shape[1]])],
        [h.make_tensor_value_info('score',TensorProto.FLOAT,[None,1])],params)
    model = h.make_model(graph,opset_imports=[h.make_opsetid('',17)],ir_version=9)
    checker.check_model(model)
    (OUT/(name+'.onnx')).write_bytes(model.SerializeToString())
    options = ort.SessionOptions()
    options.intra_op_num_threads = 2
    return ort.InferenceSession(model.SerializeToString(),options,providers=['CPUExecutionProvider'])


def forward(net,x,name):
    out = x
    for weight,bias,active in net:
        out = out @ weight.T + bias
        if active:
            np.maximum(out,0,out=out)
    if name in ('mlp','gan'):
        probability = (1/(1+np.exp(-np.clip(out,-88,88)))).ravel()
        return 1-probability if name=='gan' else probability
    return np.mean(np.square(x-out),axis=1)
