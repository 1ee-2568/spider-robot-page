"""Blender 5.3: blender -b --factory-startup --python tools/blender_assemble.py"""
import bpy, bmesh, math, struct, json
from pathlib import Path
from mathutils import Matrix, Vector

assets = Path(__file__).resolve().parents[1] / 'site/assets'
parts = assets / 'models/parts'
images = assets / 'img'
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
V = Vector
mm = .001

def material(name, rgb):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    color = [int(rgb[i:i+2], 16)/255 for i in (0,2,4)]
    linear = [v/12.92 if v < .04045 else ((v+.055)/1.055)**2.4 for v in color]+[1]
    shader = mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = linear
    shader.inputs['Roughness'].default_value = .55
    mat.diffuse_color = linear
    return mat

orange = material('PLA • orange','F07A1A')
green = material('Toe • green','2E9B4A')
blue = material('SG90','2A55C8')
ivory = material('Nylon','F8F1DE')
steel = material('Fasteners','484E58')
pcb = material('Controller','19465A')

def obj(name,data=None,parent=None,pos=(0,0,0)):
    o = bpy.data.objects.new(name,data)
    scene.collection.objects.link(o)
    o.parent = parent
    o.location = V(pos)*mm
    return o

def export(path):
    bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',export_yup=True,
        export_draco_mesh_compression_enable=False,export_texcoords=False,export_animations=False)
    with path.open('rb') as f:
        f.seek(12)
        length,kind = struct.unpack('<II',f.read(8))
        doc = json.loads(f.read(length))
    tris = sum(doc['accessors'][p['indices']]['count']//3 for n in doc['nodes']
               if 'mesh' in n for p in doc['meshes'][n['mesh']]['primitives'])
    print('OUTPUT',path.name,path.stat().st_size,tris,flush=True)
    assert tris <= 150000

def bounds(o):
    return [V(f(v.co[i] for v in o.data.vertices) for i in range(3)) for f in (min,max)]

source = {}
for key in ('body_d','body_u','coxa_l','coxa_r','femur_1','s_hold','tibia_l','tibia_r'):
    bpy.ops.wm.stl_import(filepath=str(parts/(key+'.stl')),forward_axis='Y',up_axis='Z')
    o = bpy.context.object
    o.name = key
    bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.0001)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.to_mesh(o.data)
    bm.free()
    mod = o.modifiers.new('Planar cleanup','DECIMATE')
    mod.decimate_type = 'DISSOLVE'
    mod.angle_limit = math.radians(.08)
    bpy.ops.object.modifier_apply(modifier=mod.name)
    o.data.materials.append(orange)
    if key.startswith('tibia'):
        o.data.materials.append(green)
        cut = bounds(o)[0].z+36
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bmesh.ops.bisect_plane(bm,geom=list(bm.verts)+list(bm.edges)+list(bm.faces),
            plane_co=(0,0,cut),plane_no=(0,0,1),dist=.00001)
        for face in bm.faces:
            face.material_index = int(face.calc_center_median().z < cut)
        bm.to_mesh(o.data)
        bm.free()
    source[key] = o.data.copy()
    lo,hi = bounds(o)
    o.data.transform(Matrix.Scale(mm,4) @ Matrix.Translation(-(lo+hi)/2))
    export(parts/(key+'.glb'))
    bpy.data.objects.remove(o,do_unlink=True)

# CAD axes in mm; bake the basis into the mesh so joints have unit scale.
def part(name,key,parent,origin,rows,offset=(0,0,0)):
    mesh = source[key].copy()
    basis = Matrix(rows)
    mesh.transform(Matrix.Scale(mm,4) @ basis.to_4x4() @ Matrix.Translation(-V(origin)))
    if basis.determinant()<0:
        mesh.flip_normals()
    mesh.update()
    return obj(name,mesh,parent,offset)

def fittings(name,parent,pieces):
    # (material, centre, size, cylinder axis or None)
    bm = bmesh.new()
    mesh = bpy.data.meshes.new(name)
    for mat,center,size,axis in pieces:
        if mat.name not in mesh.materials:
            mesh.materials.append(mat)
        if axis:
            radius,depth = size
            rot = V((0,0,1)).rotation_difference(V(axis)).to_matrix().to_4x4()
            vs = bmesh.ops.create_cone(bm,cap_ends=True,segments=24,radius1=radius,
                radius2=radius,depth=depth,matrix=rot)['verts']
        else:
            vs = bmesh.ops.create_cube(bm,size=1,matrix=Matrix.Diagonal((*size,1)))['verts']
        for v in vs:
            v.co = (v.co+V(center))*mm
            for f in v.link_faces:
                f.material_index = mesh.materials.find(mat.name)
    bm.to_mesh(mesh)
    bm.free()
    return obj(name,mesh,parent)

Y,Z = (0,1,0),(0,0,1)
for key in ('body_d','body_u'):
    part(key,key,None,(56.5,127.93,78.5),((0,-1,0),(1,0,0),Z))
fittings('controller',None,[(pcb,(0,0,-8),(38,72,2),None),
    (steel,(0,0,-5),(12,23,4),None)]+
    [(steel,(x,y,-4),(3,6,6),None) for x in (-10,10) for y in range(-26,27,8)])

def side_servo(name,parent,x,t):
    return fittings(name,parent,[
        (blue,(x,-1.5*t,-5.5),(12.2,22.5,23),None),
        (blue,(x,4.6*t,-5.5),(12.2,2.2,32),None),
        (blue,(x,11*t,0),(5.9,3),Y),
        (ivory,(x,14*t,0),(4.4,3),Y),
        (ivory,(x,16.8*t,0),(2.8,4.5),Y),
        (steel,(x,19.15*t,0),(1.5,.65),Y)])

feet = []
for label,sx,sy in [('FL',1,-1),('FR',-1,-1),('RL',1,1),('RR',-1,1)]:
    t = sx*sy
    hand = 'l' if t==1 else 'r'
    base = 'leg_'+label
    root = obj(base,pos=(35.5*sx,35.5*sy,0))
    root.rotation_euler.z = 0 if sx==1 else math.pi
    fittings('servo_'+label+'_1',root,[
        (blue,(0,-5.5*t,-7.58),(12.2,23,22.5),None),
        (blue,(0,-5.5*t,-.12),(12.2,32,2.2),None),
        (blue,(0,0,5.1),(5.8,3),Z),(ivory,(0,0,7.4),(4.6,1.8),Z),
        (ivory,(0,0,10.3),(2.9,4),Z),(steel,(0,0,12.45),(1.5,.6),Z)])
    hip = obj(base+'_coxa',parent=root)
    hip.rotation_euler.z = t*math.radians(9)
    part(hip.name+'_mesh','coxa_'+hand,hip,(161.86,24.4 if t==1 else 95.2,19.63),
        ((0,-t,0),(t,0,0),Z))
    thigh = obj(base+'_femur',parent=hip,pos=(27.5,2.49*t,0))
    thigh.rotation_euler.y = math.radians(-32)
    part(thigh.name+'_mesh','femur_1',thigh,(205.59,178.01,19.63),
        ((0,1,0),(t,0,0),Z))
    shin = obj(base+'_tibia',parent=thigh,pos=(55,0,0))
    shin.rotation_euler.y = math.radians(37)
    if t==1:
        foot = part(shin.name+'_mesh','tibia_l',shin,(164.35,-58.03,19.62),
            ((0,-1,0),(1,0,0),Z))
    else:
        foot = part(shin.name+'_mesh','tibia_r',shin,(18.52,10,79.99),
            ((0,-1,0),(1,0,0),Z))
    feet.append((root,foot))
    for i,parent,x,direction in [(2,hip,27.5,-1),(3,shin,0,1)]:
        servo = side_servo(f'servo_{label}_{i}',parent,x,t)
        if i==2:
            servo.location.y = 2.49*t*mm
        part(f'hold_{label}_{i}','s_hold',servo,(164.35,177.63,19.62),
            ((0,direction,0),(t,0,0),Z),(x,0,0))
    horns = []
    for x,d in [(0,1),(55,-1)]:
        horns.extend([(ivory,(x+8*d,18.2*t,0),(15,1.25,3.6),None),
                      (ivory,(x,18.2*t,0),(3.45,1.25),Y)])
        horns.extend((steel,(x+j*d,18.85*t,0),(.43,.12),Y) for j in (5,8,11,14))
    fittings('horns_'+label,thigh,horns)

def floor(foot):
    return min((foot.matrix_world @ v.co).z for v in foot.data.vertices)

bpy.context.view_layer.update()
lift = -min(floor(f) for _,f in feet)
for o in scene.objects:
    if not o.parent:
        o.location.z += lift
bpy.context.view_layer.update()
for root,f in feet:
    # Blend sub-mm differences out along the green toes only.
    error = floor(f)
    for v in f.data.vertices:
        v.co.z -= error*max(0,-v.co.z-.044)/.036/math.cos(math.radians(5))
    print('contact mm',root.name,floor(f)/mm)
    assert abs(floor(f)) < .0003
export(assets/'models/robot.glb')

# Transparent Cycles studio. Use actual vertex projections for camera framing.
scene.render.engine = 'CYCLES'
scene.cycles.samples = 8
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 3
scene.render.resolution_x,scene.render.resolution_y = 1600,1000
scene.render.resolution_percentage = 100
scene.render.film_transparent = True
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.world = bpy.data.worlds.new('Studio')
scene.world.color = (.48,.48,.48)
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
points = [o.matrix_world @ v.co for o in scene.objects if o.type=='MESH' for v in o.data.vertices]
cam = obj('Camera',bpy.data.cameras.new('Ortho'))
scene.camera = cam
cam.data.type = 'ORTHO'
cam.data.clip_start = .01
for idx,(pos,energy,size) in enumerate([((-.24,-.26,.4),4,.24),((.3,-.16,.18),1.4,.26),((.05,.26,.3),4,.22)]):
    light = obj('Studio'+str(idx),bpy.data.lights.new('Softbox','AREA'))
    light.location = pos
    light.data.energy,light.data.size = energy,size
    light.rotation_euler = (V((0,0,.05))-light.location).to_track_quat('-Z','Y').to_euler()

def view(direction,fill):
    q = V(direction).to_track_quat('Z','Y')
    pts = [q.inverted() @ p for p in points]
    lo,hi = [V(fn(p[i] for p in pts) for i in range(3)) for fn in (min,max)]
    cam.rotation_euler = q.to_euler()
    cam.location = q @ ((lo+hi)/2+V((0,0,1)))
    cam.data.ortho_scale = max((hi.x-lo.x)/fill,(hi.y-lo.y)*1.6/.9)
    return hi.z-lo.z

def render(name):
    scene.render.filepath = str(images/(name+'.png'))
    bpy.ops.render.render(write_still=True)

view((.68,-1,.63),.91)
render('robot_iso')
span = view((0,-1,0),.85)
gray = material('Clay','B8B8B8')
scene.view_layers[0].material_override = gray
render('robot_front_mask')
tree = gray.node_tree
depth = tree.nodes.new('ShaderNodeCameraData')
mapping = tree.nodes.new('ShaderNodeMapRange')
# The rear legs are occluded head-on; spread the visible half over the range.
for i,val in enumerate((1-span/2,1+span*.07,.96,.012),1):
    mapping.inputs[i].default_value = val
emit = tree.nodes.new('ShaderNodeEmission')
tree.links.new(depth.outputs['View Z Depth'],mapping.inputs[0])
tree.links.new(mapping.outputs[0],emit.inputs[0])
tree.links.new(emit.outputs[0],tree.nodes.get('Material Output').inputs[0])
scene.view_settings.look = 'None'
scene.view_settings.view_transform = 'Raw'
scene.cycles.use_denoising = False
scene.cycles.samples = 4
render('robot_front_depth')
