"""Stores a network's weights as half-precision numbers. ONNX Runtime widens them again when it loads the file, so it is half the download at the same speed. usage: shrink.py <in> <out>"""
import sys
import numpy as np
import onnx
from onnx import TensorProto, helper, numpy_helper

m = onnx.load(sys.argv[1])
g = m.graph
for i in list(g.initializer):
    a = numpy_helper.to_array(i)
    if a.dtype == np.float32 and a.nbytes > 1000:
        assert np.abs(a).max() < 65000
        g.node.insert(0, helper.make_node("Cast", [i.name + "_half"], [i.name], to=TensorProto.FLOAT, name=i.name + "_whole"))
        g.initializer.remove(i)
        g.initializer.append(numpy_helper.from_array(a.astype(np.float16), i.name + "_half"))
onnx.checker.check_model(m)
onnx.save(m, sys.argv[2])
