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

# ---------- ушко: тонкая вогнутая «чашечка» с подвёрнутым краем ----------
def mesh_from(name,verts,faces,uvs=None):
    me=bpy.data.meshes.new(name);me.from_pydata([B(*v) for v in verts],[],faces);me.update()
    ob=bpy.data.objects.new(name,me);bpy.context.scene.collection.objects.link(ob)
    if uvs:
        uvl=me.uv_layers.new(name='UVMap')
        for poly in me.polygons:
            for li in poly.loop_indices: uvl.data[li].uv=uvs[me.loops[li].vertex_index]
    return ob
W,Hh=.26,.31;NR,NA=9,28;verts=[];uvs=[];faces=[]
for i in range(NR+1):
    r=i/NR
    for j in range(NA):
        a=j/NA*2*math.pi;X=math.cos(a)*r;Y=math.sin(a)*r
        # чашка: середина глубже, край чуть загнут вперёд, низ сужается к основанию
        z=-(1-r*r)*.035-X*X*.03+sm(.8,1,r)*.018
        y=Y*Hh/2+Hh/2; x=X*W/2*(1-.25*sm(0,-1,Y))
        x+=noise.noise(Vector((X*3,Y*3,1)))*.004
        verts.append((x,y,z));uvs.append((X*.5+.5,Y*.5+.5))
for i in range(NR):
    for j in range(NA):
        a=i*NA+j;b=i*NA+(j+1)%NA;c=(i+1)*NA+(j+1)%NA;d=(i+1)*NA+j
        faces.append((a,b,c,d) if i else (a,b,c,d))
ear=mesh_from('ear',verts,faces,uvs)
bpy.ops.object.select_all(action='DESELECT');ear.select_set(True);bpy.context.view_layer.objects.active=ear
m=ear.modifiers.new('so','SOLIDIFY');m.thickness=.007;m.offset=-1;m.use_rim=True;bpy.ops.object.modifier_apply(modifier='so')
m=ear.modifiers.new('ss','SUBSURF');m.levels=1;bpy.ops.object.modifier_apply(modifier='ss')
bpy.ops.object.shade_smooth()
INNER,OUTER,RIM=lin('ecd0cf'),lin('8f8c92'),lin('5c5a60')
def earCol(t,n):
    x,y,z=t
    Y=max(-1,min(1,(y-Hh/2)/(Hh/2)));X=x/(W/2*(1-.25*sm(0,-1,Y)));r=min(1,math.hypot(X,Y))
    z0=-(1-r*r)*.035-X*X*.03+sm(.8,1,r)*.018
    front=z>z0-.0035
    c=mix(INNER,lin('d9a9aa'),sm(.5,0,r)*.5) if front else OUTER
    return mix(c,RIM,sm(.86,1,r)*(.7 if front else .4))
paint(ear,earCol)
# ---------- хвост: пушистый, изогнутый, с прядками ----------
pts=[Vector(p) for p in [(0,.0,.02),(0,.07,-.08),(.02,.1,-.2),(.05,.08,-.32),(.07,.03,-.42)]]
def path(t):
    k=t*(len(pts)-1);i=min(int(k),len(pts)-2);f=k-i
    p0=pts[max(i-1,0)];p1=pts[i];p2=pts[i+1];p3=pts[min(i+2,len(pts)-1)]
    return .5*((2*p1)+(-p0+p2)*f+(2*p0-5*p1+4*p2-p3)*f*f+(-p0+3*p1-3*p2+p3)*f*f*f)
NL,NS=30,16;verts=[];faces=[]
for i in range(NL+1):
    t=i/NL;p=path(t);d=(path(min(1,t+.01))-path(max(0,t-.01))).normalized()
    u=d.cross(Vector((1,0,0))).normalized();v=d.cross(u).normalized()
    rad=.045+.06*sm(0,.45,t)-.02*sm(.85,1,t)
    rad*=math.sqrt(max(0,1-sm(.9,1.0,t)**2))+.001
    for j in range(NS):
        a=j/NS*2*math.pi
        tuft=1+.22*noise.noise(Vector((math.cos(a)*2.5,math.sin(a)*2.5,t*9)))+.08*math.sin(a*7+t*20)
        q=p+(u*math.cos(a)+v*math.sin(a))*rad*tuft
        verts.append((q.x,q.y,q.z))
for i in range(NL):
    for j in range(NS):
        faces.append((i*NS+j,i*NS+(j+1)%NS,(i+1)*NS+(j+1)%NS,(i+1)*NS+j))
end=path(1);verts.append((end.x,end.y,end.z));ci=len(verts)-1
for j in range(NS):faces.append((NL*NS+j,NL*NS+(j+1)%NS,ci))
verts.append((0,0,.02));c0=len(verts)-1
for j in range(NS):faces.append(((j+1)%NS,j,c0))
tail=mesh_from('tail',verts,faces)
bpy.ops.object.select_all(action='DESELECT');tail.select_set(True);bpy.context.view_layer.objects.active=tail
m=tail.modifiers.new('ss','SUBSURF');m.levels=1;bpy.ops.object.modifier_apply(modifier='ss')
bpy.ops.object.shade_smooth()
bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.normals_make_consistent(inside=False);bpy.ops.uv.smart_project(angle_limit=1.2,island_margin=.02);bpy.ops.object.mode_set(mode='OBJECT')
def tailCol(t,n):
    x,y,z=t;nx,ny,nz=n
    c=mix(MID,DARK,sm(-.2,.8,ny)*.7)
    c=mix(c,DARK,sm(-.25,-.42,z)*.5)
    return mix(c,DARK,marble(t,12)*.5)
paint(tail,tailCol)
# ---------- лапки, ступни, носик ----------
def small(name,elems,res,neg=()):
    ob=meta(name,elems,res=res)
    return ob
def meta2(name,elems,negs,res):
    mb=bpy.data.metaballs.new(name); mb.resolution=res; mb.render_resolution=res; mb.threshold=.6
    ob=bpy.data.objects.new(name,mb); bpy.context.scene.collection.objects.link(ob)
    for (c,rad,sz) in elems+negs:
        e=mb.elements.new(); e.type='ELLIPSOID'; e.co=B(*c); e.radius=1; k=1.74*rad; e.size_x,e.size_y,e.size_z=sz[0]*k,sz[2]*k,sz[1]*k; e.stiffness=2
        if (c,rad,sz) in negs: e.use_negative=True
    bpy.ops.object.select_all(action='DESELECT');bpy.context.view_layer.objects.active=ob; ob.select_set(True)
    bpy.ops.object.convert(target='MESH'); me=bpy.context.object; me.name=name
    m=me.modifiers.new('sm','SMOOTH');m.factor=.6;m.iterations=3;bpy.ops.object.modifier_apply(modifier='sm')
    m=me.modifiers.new('dc','DECIMATE');m.ratio=.5;bpy.ops.object.modifier_apply(modifier='dc')
    bpy.ops.object.shade_smooth()
    return me
CREAM,PINK,PADS=lin('f1eeea'),lin('e8c4c4'),lin('d49ea3')
# передняя лапка: ладошка + 4 пальчика с подушечками
hel=[((0,0,0),.034,(1,.72,1.1))]
for f in range(4):
    fx=(f-1.5)*.0165; hel+= [((fx,-.008,.03),.012,(1,.85,1.3)),((fx*1.08,-.012,.043),.0095,(1,.8,1))]
hel+=[((0,.004,-.03),.026,(1,.8,1))]   # запястье
hand=meta2('hand',hel,[],.0035)
def handCol(t,n):
    x,y,z=t;nx,ny,nz=n
    c=mix(CREAM,PINK,sm(.3,.9,-ny)*sm(.0,.03,z)*.8)
    return mix(c,lin('d8d4cf'),sm(.0,.5,ny)*.2)
paint(hand,handCol)
# задняя ступня: длинная, с тремя пальцами
fel=[((0,0,0),.045,(1,.62,1.7)),((0,.012,-.05),.04,(1,.8,1))]
for f in range(3):
    fel.append((((f-1)*.022,-.006,.07),.016,(1,.7,1.25)))
foot=meta2('foot',fel,[],.004)
def footCol(t,n):
    x,y,z=t;nx,ny,nz=n
    return mix(CREAM,PADS,sm(.4,.95,-ny)*.7)
paint(foot,footCol)
# носик: мягкий треугольник с ноздрями
nel=[((0,0,0),.019,(1.3,.85,.8)),((0,.006,-.006),.017,(1.4,.8,.8))]
nng=[((s*.011,-.004,.016),.0065,(1,.8,1)) for s in (-1,1)]
nose=meta2('nose',nel,nng,.0018)
def noseCol(t,n):
    x,y,z=t;nx,ny,nz=n
    c=mix(lin('c8949c'),lin('a9707c'),sm(.2,-.6,ny)*.6)
    return mix(c,lin('6e3a46'),sm(.004,.012,z)*sm(.0,-.007,y)*sm(.004,.01,abs(x))*.8)
paint(nose,noseCol)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=OUT,export_format='GLB',use_selection=True,export_apply=True,export_vertex_color='ACTIVE',export_normals=True,export_texcoords=True,export_materials='NONE',export_yup=True)
for o in (body,head,ear,tail,hand,foot,nose): print(o.name,len(o.data.vertices),len(o.data.polygons),[round(v,3) for v in o.dimensions])
