"""Blender -b -P scene.py -- <out folder> <width> <samples> <frame list a:b:step>"""
import bpy, numpy as np, math, sys, json, glob, os
from mathutils import Vector, Euler
from bpy_extras.object_utils import world_to_camera_view
out,W,samples,rng=sys.argv[sys.argv.index('--')+1:]; W,samples=int(W),int(samples); d=np.load('clip.npz'); T=d['T']; t0=json.load(open('game.json'))['log'][0][0]; shots=np.array(sorted(int(os.path.basename(f)[:-4]) for f in glob.glob('f/*.jpg')))
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; lin=lambda h:[((c/255+0.055)/1.055)**2.4 if c>10 else c/255/12.92 for c in bytes.fromhex(h)]+[1]
def mat(name,col,rough=0.7,sheen=0,emit=0,spec=0.3,metal=0):
    m=bpy.data.materials.new(name); m.use_nodes=True; p=m.node_tree.nodes['Principled BSDF']; p.inputs['Base Color'].default_value=lin(col); p.inputs['Roughness'].default_value=rough; p.inputs['Sheen Weight'].default_value=sheen; p.inputs['Specular IOR Level'].default_value=spec; p.inputs['Metallic'].default_value=metal
    if emit: p.inputs['Emission Color'].default_value=lin(col); p.inputs['Emission Strength'].default_value=emit
    return m
def add(name,data,m,loc=(0,0,0),rot=(0,0,0)): o=bpy.data.objects.new(name,data); o.location=loc; o.rotation_euler=rot; sc.collection.objects.link(o); (data.materials.append(m) if m and not data.materials else None); return o
def box(name,size,loc,m,bevel=0.01,rot=(0,0,0),seg=3):
    x,y,z=[s/2 for s in size]; me=bpy.data.meshes.new(name); me.from_pydata([(a*x,b*y,c*z) for a in(-1,1) for b in(-1,1) for c in(-1,1)],[],[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)]); o=add(name,me,m,loc,rot)
    if bevel: b=o.modifiers.new('b','BEVEL'); b.width=bevel; b.segments=seg; me.shade_smooth(); o.modifiers.new('n','WEIGHTED_NORMAL')
    return o
def lathe(name,prof,loc,m,n=40):
    v=[(r*math.cos(a),r*math.sin(a),z) for r,z in prof for a in [2*math.pi*i/n for i in range(n)]]; f=[(k*n+i,k*n+(i+1)%n,(k+1)*n+(i+1)%n,(k+1)*n+i) for k in range(len(prof)-1) for i in range(n)]; me=bpy.data.meshes.new(name); me.from_pydata(v,[],f); me.shade_smooth(); return add(name,me,m,loc)
# materials
wall,trim,wood,dark=mat('wall','d9e3dc',0.95),mat('trim','f6f3ec',0.6),mat('wood','b48c66',0.5),mat('dark','3a3f4a',0.5)
floor=mat('floor','c79a6b',0.45); nt=floor.node_tree; p=nt.nodes['Principled BSDF']; tc=nt.nodes.new('ShaderNodeTexCoord'); mp=nt.nodes.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value[2]=math.pi/2; br=nt.nodes.new('ShaderNodeTexBrick'); br.inputs['Scale'].default_value=1; br.inputs['Brick Width'].default_value=1.5; br.inputs['Row Height'].default_value=0.15; br.inputs['Mortar Size'].default_value=0.0025; br.inputs['Color1'].default_value=lin('c4a07a'); br.inputs['Color2'].default_value=lin('b58f69'); br.inputs['Mortar'].default_value=lin('7d5a3a'); nt.links.new(tc.outputs['Object'],mp.inputs[0]); nt.links.new(mp.outputs[0],br.inputs[0]); nt.links.new(br.outputs[0],p.inputs['Base Color'])
# room: the player faces +y
WY=2.35; box('floor',(9,9,0.1),(0,-1,-0.05),floor,0); box('wall',(9,0.1,3.2),(0,WY+0.05,1.6),wall,0); box('left',(0.1,9,3.2),(-2.75,-1,1.6),mat('wall2','cfdcd4',0.95),0); box('skirt',(9,0.02,0.12),(0,WY-0.01,0.06),trim,0.005); box('skirt2',(0.02,9,0.12),(-2.69,-1,0.06),trim,0.005)
rug=lathe('rug',[(0,0.012),(1.12,0.012),(1.15,0.006),(1.15,0)],(0,-0.05,0),mat('rug','e9dcc6',1,0.5),80); lathe('ring',[(0.86,0.0135),(0.95,0.0135)],(0,-0.05,0),mat('ring','cf7f62',1,0.5),80)
# console table, laptop
TY,TZ=1.95,0.80; box('top',(1.7,0.42,0.04),(0.1,TY,TZ-0.02),wood,0.008); [box('leg',(0.045,0.045,TZ-0.04),(0.1+sx*0.79,TY+sy*0.16,(TZ-0.04)/2),wood,0.006) for sx in(-1,1) for sy in(-1,1)]; box('shelf',(1.6,0.34,0.025),(0.1,TY,0.24),wood,0.006)
alu=mat('alu','c3c7cc',0.35,metal=0.8); LX,LY=0.08,TY-0.04; S=1.12; w,h=0.355*S,0.226*S; box('base',(w,0.245*S,0.014),(LX,LY,TZ+0.007),alu,0.005); box('keys',(w*0.86,0.1*S,0.001),(LX,LY+0.035,TZ+0.0145),mat('keys','24262b',0.6),0)
tilt=-math.radians(14); hinge=Vector((LX,LY+0.12*S,TZ+0.012)); R=Euler((tilt,0,0)).to_matrix(); at=lambda x,y,z:hinge+R@Vector((x,y,z)); box('lid',(w,0.007,h+0.02),at(0,0.004,h/2+0.01),alu,0.004,(tilt,0,0)); box('bezel',(w-0.006,0.001,h+0.012),at(0,-0.0002,h/2+0.01),mat('bezel','101114',0.4),0,(tilt,0,0))
sm=bpy.data.materials.new('screen'); sm.use_nodes=True; n=sm.node_tree; n.nodes.clear(); im=n.nodes.new('ShaderNodeTexImage'); em=n.nodes.new('ShaderNodeEmission'); em.inputs[1].default_value=1.05; o_=n.nodes.new('ShaderNodeOutputMaterial'); n.links.new(im.outputs[0],em.inputs[0]); n.links.new(em.outputs[0],o_.inputs[0])
sw,sh=(w-0.014)/2,(w-0.014)*0.625/2; zc=h/2+0.011; corners=[at(x*sw,-0.0016,zc+z*sh) for x,z in((-1,-1),(1,-1),(1,1),(-1,1))]; me=bpy.data.meshes.new('screen'); me.from_pydata(corners,[],[(0,1,2,3)]); uv=me.uv_layers.new(); [setattr(uv.data[i],'uv',q) for i,q in enumerate(((0,0),(1,0),(1,1),(0,1)))]; add('screen',me,sm)
# things in the room
def plant(x,y,z,s,seed):
    r=np.random.default_rng(seed); lathe('pot',[(0,0),(0.085*s,0),(0.11*s,0.17*s),(0.1*s,0.17*s),(0.095*s,0.15*s),(0,0.15*s)],(x,y,z),mat('pot','cf9579' if s>1.5 else 'f1ece2',0.8)); g=[mat('leaf%d'%i,c,0.55) for i,c in enumerate(('4f8a5b','5f9c68','3f7650'))]
    for i in range(int(16+s*5)):
        a=i*2.4+r.normal(0,.2); L=s*r.uniform(.3,.52); up=r.uniform(.45,1.25); pts=[]; q=Vector((0,0,0.15*s)); N=9; f=[]; ww=s*0.05
        for k in range(N): u=k/(N-1); e=up-1.5*u*u; dr=Vector((math.cos(a)*math.cos(e),math.sin(a)*math.cos(e),math.sin(e))); q=q+dr*L/N; sd=Vector((-math.sin(a),math.cos(a),0))*ww*math.sin(math.pi*min(1,0.06+u**0.8*0.94)); pts+=[q-sd+Vector((0,0,.012*s*math.sin(math.pi*u))),q.copy(),q+sd+Vector((0,0,.012*s*math.sin(math.pi*u)))]; f+=[(3*k-3,3*k-2,3*k+1,3*k),(3*k-2,3*k-1,3*k+2,3*k+1)] if k else []
        me=bpy.data.meshes.new('leaf'); me.from_pydata([tuple(c) for c in pts],[],f); me.shade_smooth(); add('leaf',me,g[i%3],(x,y,z))
plant(-2.1,1.75,0,2.3,3); plant(0.74,TY+0.03,TZ,0.75,5)
for i,(c,wd,th) in enumerate((('cf7f62',.24,.032),('f0c06a',.22,.026),('4d7c8a',.2,.03))): box('book',(wd,0.16,th),(-0.52,TY+0.01,TZ+sum((.032,.026,.03)[:i])+th/2),mat('b%d'%i,c,0.8),0.003,(0,0,0.08*i-0.05))
for x,c in((-0.38,'c9b18f'),(0.45,'c9b18f')): box('basket',(0.44,0.28,0.24),(x,TY,0.375),mat('basket',c,0.95),0.03)
for x,z,ww,hh,c1,c2 in((-1.28,1.72,.5,.66,'f3d9b8','cf7f62'),(-0.66,1.86,.4,.4,'dfe9ea','4d7c8a')): box('frame',(ww,0.025,hh),(x,WY-0.012,z),trim,0.006); box('art',(ww-.08,0.004,hh-.08),(x,WY-0.027,z),mat('art',c1,0.9),0); lathe('disc',[(0,0),(min(ww,hh)*.24,0)],(x+.02,WY-0.031,z+.02),mat('disc',c2,0.9)).rotation_euler=(math.pi/2,0,0)
sofa,cush=mat('sofa','6f8f97',0.95,0.4),mat('cush','e8b56a',0.95,0.4); sx,sy=-2.15,-0.6; box('seat',(0.9,1.9,0.22),(sx,sy,0.31),sofa,0.07,seg=5); box('back',(0.24,1.9,0.55),(sx-.36,sy,0.6),sofa,0.09,seg=5); [box('arm',(0.9,0.22,0.36),(sx,sy+s*0.93,0.45),sofa,0.08,seg=5) for s in(-1,1)]; [box('pad',(0.66,0.8,0.15),(sx+.1,sy+s*0.41,0.46),sofa,0.06,seg=5) for s in(-1,1)]; box('cushion',(0.14,0.42,0.42),(sx-.12,sy+.55,0.7),cush,0.065,(0.1,-0.25,0.1),5)
# the player
who={}; look={'body':('c99a80',0.55),'hair':('33231c',0.75),'shirt':('d4786a',0.9),'shorts':('3d4a63',0.9),'socks':('f4f2ec',0.95),'shoes':('f2f2f0',0.5)}
for k,(c,r) in look.items():
    me=bpy.data.meshes.new(k); me.from_pydata(d[k][0].tolist(),[],d[k+'F'].tolist()); me.shade_smooth(); m=mat('p_'+k,c,r,0.25 if k in('shirt','shorts','socks') else 0); m.use_backface_culling=False; who[k]=(me,d[k]); ob=add(k,me,m)
    if k=='body': m.node_tree.nodes['Principled BSDF'].inputs['Subsurface Weight'].default_value=0.12; m.node_tree.nodes['Principled BSDF'].inputs['Subsurface Radius'].default_value=(0.02,0.008,0.005)
    if k in('shirt','shorts','hair'): s=ob.modifiers.new('s','SOLIDIFY'); s.thickness=0.004; s.offset=-1
    if k!='body': s=ob.modifiers.new('ss','SUBSURF'); s.levels=s.render_levels=1
# light: a big soft window on the right behind the camera, a warm fill
def area(loc,to,size,e,c): l=bpy.data.lights.new('a','AREA'); l.shape='RECTANGLE'; l.size,l.size_y=size; l.energy=e; l.color=c; o=add('a',l,None,loc); o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
area((3.4,-1.6,2.5),(0,0.6,0.8),(1.3,1.3),235,(1,.92,.80)); area((-1.5,-3.6,2.6),(0,0.5,1),(2.5,2),34,(.86,.92,1)); area((0,0.6,3.1),(0,0.8,0),(3,3),22,(1,.95,.88)); wo=bpy.data.worlds.new('w'); wo.use_nodes=True; wo.node_tree.nodes['Background'].inputs[0].default_value=lin('dfe6ee'); wo.node_tree.nodes['Background'].inputs[1].default_value=0.30; sc.world=wo
cam=bpy.data.cameras.new('c'); cam.lens=float(os.environ.get('LENS',31)); co=add('c',cam,None,eval(os.environ.get('CAM','(1.85,-2.75,1.12)'))); co.rotation_euler=(Vector(eval(os.environ.get('AT','(0.80,0.6,1.10)')))-co.location).to_track_quat('-Z','Y').to_euler(); sc.camera=co
r=sc.render; r.engine='BLENDER_EEVEE'; sc.eevee.taa_render_samples=samples; sc.eevee.use_raytracing=os.environ.get('RT','1')=='1'; r.resolution_x,r.resolution_y=W,W*5//8; r.image_settings.file_format='PNG'; sc.view_settings.view_transform='AgX'; sc.view_settings.look='AgX - Medium High Contrast'; sc.view_settings.exposure=float(os.environ.get('EXP',0.35))
bpy.context.view_layer.update(); json.dump([[(q:=world_to_camera_view(sc,co,c)).x,1-q.y] for c in corners],open('corners.json','w')); os.makedirs(out,exist_ok=True); a,b,s=map(int,rng.split(':'))
if a==0 or 'PROBE' in os.environ:
    M=np.array(cam_m:=(lambda P:[world_to_camera_view(sc,co,Vector(p)) for p in P])(np.concatenate([d['body'][:,::60].reshape(-1,3)]))); up=1-M[:,1]<0.5; print('player spans x %.3f..%.3f (above the middle: ..%.3f), y %.3f..%.3f'%(M[:,0].min(),M[:,0].max(),M[up,0].max(),(1-M[:,1]).min(),(1-M[:,1]).max()))
for i in range(a,min(b,len(T)),s):
    for me,X in who.values(): me.vertices.foreach_set('co',X[i].ravel()); me.update()
    if im.image: old=im.image; im.image=None; bpy.data.images.remove(old)
    im.image=bpy.data.images.load(os.path.abspath('f/%d.jpg'%shots[np.argmin(abs(shots-t0-T[i]*1000))])); r.filepath=os.path.abspath(f'{out}/{i:04d}.png'); bpy.ops.render.render(write_still=True)
