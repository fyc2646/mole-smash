"""Body, hair, T-shirt, shorts, socks and shoes for every picture of the clip, in metres: x right, y towards the laptop, z up. dress.py <start> <end> <fps>"""
import numpy as np, scipy.sparse as sp, sys, json
a,b,fps=map(float,sys.argv[1:4]); d=np.load('raw.npz'); t,V,J,place,F,rose=[d[k] for k in ('t','V','J','place','F','rose')]; T=np.arange(a,b,1/fps)
fine=np.arange(t[0],t[-1],0.01); k=np.clip(np.searchsorted(t,fine,'right')-1,0,len(t)-2); g=(fine-t[k])/(t[k+1]-t[k]); L=np.zeros((len(fine),len(t))); L[np.arange(len(fine)),k]=1-g; L[np.arange(len(fine)),k+1]=g      # straight lines between readings, then smoothed
def at(X,s): w=np.exp(-0.5*((T[:,None]-fine[None])/s)**2); w=w/w.sum(1,keepdims=True)@L; return np.tensordot(w,X,(1,0))
turn=lambda X: np.stack([-X[...,0],-X[...,2],-X[...,1]],-1)      # camera axes -> room, facing the laptop
B,Q=turn(at(V,0.03)),turn(at(J,0.03)); x=-(at(place,0.05)[:,0]-np.median(place[:,0])); y=-0.6*(at(place,0.25)[:,2]-np.median(place[:,2])); lift=np.interp(T,rose[:,0],rose[:,1]); low=B[:,:,2].min(1)
off=np.stack([x,y,lift-low],-1)[:,None]; B,Q=B+off,Q+off; n=len(B[0])
r=np.argmin(abs(T-(a+0.0))); r=int(np.argmin(abs(Q[:,9:11,2].mean(1)-np.quantile(Q[:,9:11,2].mean(1),0.7)))); P,j=B[r],Q[r]; mid=lambda p,q:(p+q)/2; hip,neck=mid(j[9],j[10]),j[69]; top=neck+(P[P[:,2].argmax()]-neck)*0.95
def seg(p,q): u=np.clip(((P-p)@(q-p))/((q-p)@(q-p)),0,1.0); return u,np.linalg.norm(P-(p+u[:,None]*(q-p)),axis=1)
S={'torso':(hip-[0,0,0.05],neck,.15),'head':(neck+(top-neck)*0.35,top,.085),**{f'{k}{s}':v for s,(sh,el,wr,hi,kn,an,toe) in {'L':(5,7,62,9,11,13,15),'R':(6,8,41,10,12,14,18)}.items() for k,v in {'arm':(j[sh],j[el],.05),'fore':(j[el],j[wr],.038),'hand':(j[wr],j[wr]+(j[wr]-j[el])*0.6,.05),'thigh':(j[hi]-[0,0,0.04],j[kn],.082),'shin':(j[kn],j[an],.052),'foot':(j[an]-[0,0,0.03],j[toe]-[0,0,0.01],.045)}.items()}}
names=list(S); U,D=zip(*[seg(p,q) for p,q,_ in S.values()]); lab=np.argmin([d/w for d,(_,_,w) in zip(D,S.values())],0); U=np.array(U); is_=lambda k:np.isin(lab,[i for i,m in enumerate(names) if m.startswith(k)]); u=U[lab,np.arange(n)]
eye,ear=mid(j[1],j[2]),mid(j[3],j[4]); fwd=(P[:,1]-ear[1])
part={'shirt':((is_('torso')|is_('head'))&(P[:,2]>hip[2]-0.05)&(P[:,2]<neck[2]+0.045-0.45*(P[:,1]-neck[1])))|(is_('arm')&(u<0.66)),'shorts':(is_('torso')&(P[:,2]<hip[2]+0.10))|(is_('thigh')&(u<0.86)),'socks':is_('shin')&(u>0.74)|is_('foot'),'shoes':is_('foot')|(is_('shin')&(u>0.965)),
      'hair':is_('head')&((P[:,2]>eye[2]+0.045+0.02*0)|((fwd<0.012)&(P[:,2]>ear[2]-0.075)))}
opt={'shirt':(60,0.012),'shorts':(50,0.016),'socks':(3,0.003),'shoes':(9,0.013),'hair':(5,0.013)}; out={'T':T,'body':B.astype(np.float32),'bodyF':F}
rng=np.random.default_rng(4)
for k,m in part.items():
    f=F[m[F].all(1)]; ids,f2=np.unique(f,return_inverse=True); f2=f2.reshape(-1,3); N=len(ids); e=np.r_[f2[:,[0,1]],f2[:,[1,2]],f2[:,[2,0]]]; und,cnt=np.unique(np.sort(e,1),axis=0,return_counts=True); rim=und[cnt==1]
    A=sp.coo_matrix((np.ones(2*len(und)),(np.r_[und[:,0],und[:,1]],np.r_[und[:,1],und[:,0]])),(N,N)).tocsr(); A=sp.diags(1/np.maximum(1,A.sum(1).A1 if hasattr(A.sum(1),'A1') else np.asarray(A.sum(1)).ravel()))@A
    R=sp.coo_matrix((np.ones(2*len(rim)),(np.r_[rim[:,0],rim[:,1]],np.r_[rim[:,1],rim[:,0]])),(N,N)).tocsr(); deg=np.asarray(R.sum(1)).ravel(); edge=deg>0; R=sp.diags(1/np.maximum(1,deg))@R; steps,gap=opt[k]; drape={'shirt':14,'shorts':12}.get(k,0); h=P[ids,2]; loose=np.full(N,gap)
    if k=='shirt': loose+=0.026*np.clip((neck[2]-0.22-h)/0.35,0,1)*np.isin(lab[ids],[0])+0.012*np.clip((u[ids]-0.2)/0.45,0,1)*is_('arm')[ids]
    if k=='shorts': loose+=0.022*np.clip((u[ids]-0.2)/0.6,0,1)*is_('thigh')[ids]
    if k=='hair': c=P[ids]-top; loose+=0.012*np.clip((h-ear[2])/0.09,0,1)+0.0045*np.sin(P[ids,0]*95+3*np.sin(P[ids,1]*40))+0.003*np.sin(P[ids,1]*70+P[ids,0]*30)
    X=[]
    for q in B:
        p=q[ids].copy(); keep=p.copy()
        for i in range(steps): s=A@p; s[edge]=R[edge]@p; p=p+0.6*(s-p)
        fn=np.cross(p[f2[:,1]]-p[f2[:,0]],p[f2[:,2]]-p[f2[:,0]]); nn=np.zeros_like(p); [np.add.at(nn,f2[:,c],fn) for c in range(3)]; nn/=np.linalg.norm(nn,axis=1,keepdims=True)+1e-9
        push=np.maximum(0,((keep-p)*nn).sum(1))
        for i in range(drape): push=np.maximum(push,A@push)            # cloth spans hollows instead of following them
        for i in range(drape//2): push=A@push
        push=np.maximum(push,((keep-p)*nn).sum(1)-0.006); X.append(p+nn*(loose+push)[:,None])      # never inside the body
    out[k],out[k+'F']=np.array(X,np.float32),f2; print(k,N,'points')
np.savez('clip.npz',**out,joints=Q.astype(np.float32)); print(len(T),'pictures; sideways %.2f..%.2f m, highest jump %.2f m'%(x.min(),x.max(),lift.max()))
