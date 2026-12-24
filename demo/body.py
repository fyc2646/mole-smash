import numpy as np, onnxruntime as ort, onnx, base64, json
B='../../body-tracker/models/mhr-body.onnx'; ort.set_default_logger_severity(3)
raw=np.fromfile('body.f32',np.uint8).reshape(-1,1020); t=raw[:,:8].copy().view(np.float64).ravel(); v=raw[:,8:].copy().view(np.float32); k=t>t[-1]-60; t,v=t[k],v[k]; pose,shape,place,sig=v[:,:204],v[:,204:249],v[:,249:252],v[:,252]
game=json.load(open('game.json')); t0=game['log'][0][0]/1000; rose=np.array(game['rose']); print('readings',len(t),'rate %.1f/s'%(1/np.median(np.diff(t))),'from',round(t[0]-t0,1),'to',round(t[-1]-t0,1))
ok=(t>t0-0.5); t,pose,shape,place=t[ok],pose[ok],shape[ok],place[ok]; sd=pose.std(0); print('parameters that never change:',int((sd<1e-6).sum()),'| steady (scales?):',[i for i in range(204) if 1e-6<sd[i]<0.004][:20]); print('place mean',place.mean(0).round(2),'sd',place.std(0).round(3))
s=ort.InferenceSession(B,providers=['CPUExecutionProvider']); sh=np.median(shape,0)[None]; pose[:,136:]=np.median(pose[:,136:],0) if False else pose[:,136:]
V=np.stack([s.run(['vertices'],{'mhr_params':p[None],'shape_params':sh})[0][0] for p in pose]); J=np.stack([s.run(['joints_3d'],{'mhr_params':p[None],'shape_params':sh})[0][0] for p in pose]); print('mesh',V.shape,'height of the figure %.2f m'%np.median(np.ptp(V[:,:,1],axis=1)))
m=onnx.load(B); F=np.frombuffer(base64.b64decode(next(p.value for p in m.metadata_props if p.key=='mesh_faces')),np.int32).reshape(-1,3)
np.savez('raw.npz',t=t-t0,V=V.astype(np.float32),J=J.astype(np.float32),place=place,F=F,rose=np.c_[rose[:,0]/1000-t0,rose[:,1]])
