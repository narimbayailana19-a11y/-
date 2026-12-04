import bpy, bmesh, math, sys
from mathutils import Vector, noise
OUT=sys.argv[-1]
bpy.ops.wm.read_factory_settings(use_empty=True)
def B(x,y,z): return Vector((x,-z,y))   # three.js (y-up, +z вперёд) -> Blender (z-up)
def meta(name, elems, res=.012, thr=.6):
    mb=bpy.data.metaballs.new(name); mb.resolution=res; mb.render_resolution=res; mb.threshold=thr
    ob=bpy.data.objects.new(name,mb); bpy.context.scene.collection.objects.link(ob)
    for (c,rad,sz,stiff) in elems:
        e=mb.elements.new(); e.type='ELLIPSOID'; e.co=B(*c); e.radius=1; k=1.74*rad; e.size_x,e.size_y,e.size_z=sz[0]*k,sz[2]*k,sz[1]*k; e.stiffness=2
    bpy.context.view_layer.objects.active=ob; ob.select_set(True)
    bpy.ops.object.convert(target='MESH'); me=bpy.context.object; me.name=name
    return me
def finish(ob, decim):
    bpy.ops.object.select_all(action='DESELECT');ob.select_set(True);bpy.context.view_layer.objects.active=ob
    m=ob.modifiers.new('rm','REMESH');m.mode='VOXEL';m.voxel_size=.01;bpy.ops.object.modifier_apply(modifier='rm')
    m=ob.modifiers.new('sm','SMOOTH');m.factor=.8;m.iterations=6;bpy.ops.object.modifier_apply(modifier='sm')
    m=ob.modifiers.new('dc','DECIMATE');m.ratio=decim;bpy.ops.object.modifier_apply(modifier='dc')
    bpy.ops.object.shade_smooth()
    bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.uv.smart_project(angle_limit=1.2,island_margin=.02);bpy.ops.object.mode_set(mode='OBJECT')
def paint(ob, fn):
    me=ob.data; ca=me.color_attributes.new('Col','FLOAT_COLOR','POINT'); me.color_attributes.active_color=ca
    for v in me.vertices:
        p=v.co; t=(p.x,p.z,-p.y); n=(v.normal.x,v.normal.z,-v.normal.y)
        ca.data[v.index].color=(*fn(t,n),1)
def sm(a,b,v):
    t=max(0,min(1,(v-a)/(b-a)));return t*t*(3-2*t)
def mix(c1,c2,k): return tuple(a+(b-a)*k for a,b in zip(c1,c2))
def lin(h): return tuple(((int(h[i:i+2],16)/255))**2.2 for i in (0,2,4))
DARK,MID,LIGHT,WHITE=lin('737780'),lin('a8acb3'),lin('c6c9ce'),lin('efeeeb')
def marble(t,k=7):
    # тёмные «мраморные» пятна и поперечные полосы, как на фото
    q=Vector(t)*k; n=noise.noise(q)+.5*noise.noise(q*2.1)
    band=math.sin(t[2]*26+noise.noise(q*.7)*3)*.5+.5
    return sm(.15,.55,n)*.55+sm(.6,.95,band)*sm(.1,.5,noise.noise(q*.5+Vector((5,0,0))))*.35
# ---------- туловище: «буханочка» + шея + бёдра ----------
body=meta('body',[
 ((0,.25,-.04),.27,(1,.8,1.3),2),
 ((0,.33,.15),.19,(1,.9,1),2),
 ((.19,.14,-.16),.12,(.8,.9,1.2),2),((-.19,.14,-.16),.12,(.8,.9,1.2),2),
 ((0,.15,.2),.14,(1,.75,.9),2),
])
finish(body,.11)
def bodyCol(t,n):
    x,y,z=t;nx,ny,nz=n
    c=mix(MID,DARK,sm(.25,.9,ny)*.5); c=mix(c,LIGHT,sm(-.1,-.7,ny)*.6)
    c=mix(c,DARK,marble(t)*sm(-.3,.4,ny))
    c=mix(c,WHITE,sm(.4,.85,nz)*sm(.3,.12,y)*.95)          # белая грудка
    return c
paint(body,bodyCol)
# ---------- голова (отдельно, чтобы поворачивалась) ----------
HC=(0,.39,.27)
head=meta('head',[
 ((0,0,0),.215,(1.04,.95,1),2),
 ((0,-.04,.09),.14,(1,.85,1),2),
 ((.04,-.05,.16),.05,(1,.85,.9),2),((-.04,-.05,.16),.05,(1,.85,.9),2),
 ((0,-.1,.1),.08,(1,.6,.9),2),
])
finish(head,.14)
def headCol(t,n):
    x,y,z=t;nx,ny,nz=n
    c=mix(MID,DARK,sm(.35,.9,ny)*.45); c=mix(c,LIGHT,sm(.5,.95,nz)*.6+sm(-.3,-.8,ny)*.5)
    c=mix(c,DARK,marble((x,y+.4,z+.3),9)*sm(.2,.7,ny)*.6)
    c=mix(c,DARK,math.exp(-((abs(x)-.075)**2)/.0004)*sm(.08,.16,z)*sm(.0,-.06,y)*.7)  # тёмные полоски к подушечкам усов
    c=mix(c,WHITE,sm(-.06,-.13,y)*sm(.05,.16,z)*.9)       # белый подбородок
    c=mix(c,LIGHT,math.exp(-((abs(x)-.13)**2+(y-.03)**2+(z-.12)**2)/.004)*.8)  # светлые щёчки у глаз
    return c
paint(head,headCol)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=OUT,export_format='GLB',use_selection=True,export_apply=True,export_vertex_color='ACTIVE',export_normals=True,export_texcoords=True,export_materials='NONE',export_yup=True)
for o in (body,head): print(o.name,len(o.data.vertices),len(o.data.polygons),[round(v,3) for v in o.dimensions])
