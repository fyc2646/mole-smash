"""One-time setup: makes models/tracker.onnx from the downloaded network. It is a fifth smaller, but its results are exactly the same.
usage: python prepare.py

Tried and dropped: mhr-body.onnx computes 18,439 skin points although the 70 joints need only 468 of them. Without the rest it is 1.3 MB instead of
12.7 and takes 0.4 ms instead of 5, with identical results. But then macOS slows down between pictures, and one network run in ten takes 34 ms
instead of 24. Asking for steady speed (latencyCritical, a real-time thread, FastPrediction) did not help."""
import hashlib

import numpy as np
import onnx
from onnx import TensorProto, helper, numpy_helper

SIGMA = "/head/Mul_10_output_0"
m = onnx.load("models/instanthmr-medium-fit2.onnx")
g = m.graph

# InstantHMR computes how unsure it is about every keypoint but does not return it: expose that
assert any(SIGMA in n.output for n in g.node), "unexpected model version"
g.node.append(helper.make_node("Cast", [SIGMA], ["sigma_2d"], to=TensorProto.FLOAT, name="expose_sigma"))
g.output.append(helper.make_tensor_value_info("sigma_2d", TensorProto.FLOAT, [70, 2]))

# Weights that are half-precision numbers in double the space are stored as what they are; ONNX Runtime widens them again when it loads the file
for i in list(g.initializer):
    a = numpy_helper.to_array(i)
    if a.dtype == np.float32 and a.nbytes > 1000 and np.array_equal(a.astype(np.float16).astype(np.float32), a):
        g.node.insert(0, helper.make_node("Cast", [i.name + "_half"], [i.name], to=TensorProto.FLOAT, name=i.name + "_whole"))
        g.initializer.remove(i)
        g.initializer.append(numpy_helper.from_array(a.astype(np.float16), i.name + "_half"))

# Without a key of its own, the version macOS prepares for the Neural Engine is stored anew for every folder the file is opened from
m.metadata_props.add(key="COREML_CACHE_KEY", value=hashlib.sha256(m.SerializeToString()).hexdigest()[:16])
onnx.checker.check_model(m)
onnx.save(m, "models/tracker.onnx")
print(f"models/tracker.onnx: {m.ByteSize() / 1e6:.1f} MB")
