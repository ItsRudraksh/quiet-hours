"""
Headless Blender 5.1.1 hero prop generator for QUIET HOURS.
Generates 4 crisp low-poly brutalist hero assets in tools/raw_assets/models/:
  - tape_deck.glb
  - relay_box.glb
  - dynamo_flashlight.glb
  - stalker_silhouette.glb

Usage:
  blender --background --python tools/blender/generate_hero_props.py
"""

import math
import os
import bpy
from mathutils import Vector

OUT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "raw_assets", "models"))
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_material(name, base_color, metallic=0.0, roughness=0.5, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
        bsdf.inputs["Metallic"].default_value = metallic
        bsdf.inputs["Roughness"].default_value = roughness
        if emission is not None and "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def add_box(name, size, location, mat, rotation=(0.0, 0.0, 0.0), bevel_width=0.004):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=location, rotation=rotation)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = (size[0], size[1], size[2])
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel_width > 0.0:
        bev = obj.modifiers.new(name="Bevel", type="BEVEL")
        bev.width = bevel_width
        bev.segments = 1
        bpy.ops.object.modifier_apply(modifier="Bevel")
    obj.data.materials.append(mat)
    return obj


def add_cylinder(name, radius, depth, vertices, location, mat, rotation=(0.0, 0.0, 0.0)):
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=vertices,
        radius=radius,
        depth=depth,
        location=location,
        rotation=rotation,
    )
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    return obj


def export_glb(filename):
    path = os.path.join(OUT_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=False,
        export_apply=True,
        export_materials="EXPORT",
        export_normals=True,
        export_texcoords=True,
    )
    print(f"[generate_hero_props] Exported {path}")


def build_tape_deck():
    clear_scene()
    chassis_mat = make_material("TapeChassis", (0.14, 0.15, 0.17), metallic=0.65, roughness=0.48)
    faceplate_mat = make_material("TapeFaceplate", (0.09, 0.10, 0.11), metallic=0.45, roughness=0.55)
    reel_mat = make_material("TapeReel", (0.48, 0.50, 0.54), metallic=0.82, roughness=0.34)
    tape_mat = make_material("MagneticTape", (0.04, 0.03, 0.03), metallic=0.05, roughness=0.72)
    accent_mat = make_material("TapeAmberLED", (1.0, 0.55, 0.12), metallic=0.0, roughness=0.25, emission=(1.0, 0.55, 0.12), emission_strength=1.5)
    button_mat = make_material("TapeButton", (0.28, 0.30, 0.33), metallic=0.35, roughness=0.45)

    # Main brutalist reel-to-reel housing (centered at origin, sitting on Y=0 in glTF)
    # Note: Blender Z-up exports to glTF Y-up automatically.
    add_box("Chassis", (0.44, 0.24, 0.14), (0.0, 0.0, 0.07), chassis_mat, bevel_width=0.005)
    add_box("Faceplate", (0.41, 0.21, 0.015), (0.0, 0.0, 0.145), faceplate_mat, bevel_width=0.002)

    # Left and right reel hubs + spools
    for side, x_off in (("Left", -0.105), ("Right", 0.105)):
        add_cylinder(f"Spool_{side}", 0.078, 0.016, 20, (x_off, 0.025, 0.16), tape_mat)
        add_cylinder(f"Flange_{side}", 0.085, 0.004, 20, (x_off, 0.025, 0.17), reel_mat)
        add_cylinder(f"Hub_{side}", 0.022, 0.024, 12, (x_off, 0.025, 0.172), reel_mat)

    # Tape head bridge & capstan rollers
    add_box("HeadBridge", (0.18, 0.042, 0.024), (0.0, -0.055, 0.16), faceplate_mat, bevel_width=0.002)
    add_cylinder("Roller_L", 0.012, 0.022, 12, (-0.075, -0.055, 0.165), reel_mat)
    add_cylinder("Roller_R", 0.012, 0.022, 12, (0.075, -0.055, 0.165), reel_mat)

    # Transport buttons along front edge
    for idx in range(5):
        bx = -0.14 + idx * 0.036
        add_box(f"TransportBtn_{idx}", (0.028, 0.022, 0.016), (bx, -0.095, 0.155), button_mat, bevel_width=0.0015)

    # VU Meter housing + amber indicator strip
    add_box("VUMeter", (0.11, 0.036, 0.018), (0.12, -0.092, 0.155), accent_mat, bevel_width=0.001)

    export_glb("tape_deck.glb")


def build_relay_box():
    clear_scene()
    enclosure_mat = make_material("RelayEnclosure", (0.16, 0.19, 0.21), metallic=0.72, roughness=0.46)
    door_mat = make_material("RelayDoor", (0.12, 0.14, 0.16), metallic=0.68, roughness=0.52)
    conduit_mat = make_material("RelayConduit", (0.28, 0.29, 0.30), metallic=0.80, roughness=0.42)
    dial_mat = make_material("RelayDial", (0.06, 0.06, 0.07), metallic=0.25, roughness=0.60)
    hazard_mat = make_material("RelayHazard", (0.78, 0.52, 0.08), metallic=0.1, roughness=0.55)

    # Wall-mounted industrial acoustic relay box (back at Y=0, protrudes toward -Y in Blender -> +Z in glTF)
    add_box("Enclosure", (0.36, 0.16, 0.48), (0.0, 0.08, 0.0), enclosure_mat, bevel_width=0.006)
    add_box("FrontDoor", (0.32, 0.022, 0.44), (0.0, 0.165, 0.0), door_mat, bevel_width=0.003)

    # Top and bottom conduit pipes
    add_cylinder("ConduitTop", 0.022, 0.26, 12, (-0.09, 0.08, 0.35), conduit_mat)
    add_cylinder("ConduitBot", 0.022, 0.24, 12, (0.09, 0.08, -0.34), conduit_mat)

    # External parabolic gain dial & toggle switch
    add_cylinder("GainDial", 0.032, 0.025, 14, (-0.07, 0.185, -0.06), dial_mat, rotation=(math.pi / 2, 0.0, 0.0))
    add_box("HandleLatch", (0.028, 0.024, 0.09), (0.125, 0.182, 0.0), conduit_mat, bevel_width=0.002)
    add_box("HazardPlate", (0.18, 0.006, 0.045), (0.0, 0.178, 0.14), hazard_mat, bevel_width=0.001)

    export_glb("relay_box.glb")


def build_dynamo_flashlight():
    clear_scene()
    body_mat = make_material("FlashBody", (0.14, 0.16, 0.18), metallic=0.76, roughness=0.42)
    grip_mat = make_material("FlashGrip", (0.06, 0.06, 0.07), metallic=0.10, roughness=0.82)
    brass_mat = make_material("FlashBrass", (0.58, 0.44, 0.22), metallic=0.88, roughness=0.30)
    lens_mat = make_material("FlashLens", (0.85, 0.88, 0.90), metallic=0.05, roughness=0.12)

    # Aligned along -Y in Blender -> -Z in glTF (forward barrel)
    # Main barrel
    add_cylinder("Barrel", 0.028, 0.16, 16, (0.0, 0.0, 0.0), body_mat, rotation=(math.pi / 2, 0.0, 0.0))
    # Knurled rubber grip sleeve
    add_cylinder("GripSleeve", 0.0305, 0.085, 16, (0.0, 0.025, 0.0), grip_mat, rotation=(math.pi / 2, 0.0, 0.0))
    # Flared brass bezel head
    add_cylinder("HeadBezel", 0.038, 0.042, 16, (0.0, -0.095, 0.0), brass_mat, rotation=(math.pi / 2, 0.0, 0.0))
    # Lens disc
    add_cylinder("Lens", 0.033, 0.006, 16, (0.0, -0.115, 0.0), lens_mat, rotation=(math.pi / 2, 0.0, 0.0))
    # Dynamo squeeze/crank lever on side
    add_box("DynamoLever", (0.012, 0.075, 0.022), (0.034, 0.015, 0.0), brass_mat, rotation=(0.0, 0.0, -0.18), bevel_width=0.002)
    add_cylinder("TailCap", 0.027, 0.018, 16, (0.0, 0.086, 0.0), brass_mat, rotation=(math.pi / 2, 0.0, 0.0))

    export_glb("dynamo_flashlight.glb")


def join_meshes(name, objects, pivot=(0.0, 0.0, 0.0)):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    if len(objects) > 1:
        bpy.ops.object.join()
    joined = bpy.context.active_object
    joined.name = name
    bpy.context.scene.cursor.location = pivot
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR", center="MEDIAN")
    return joined


def build_stalker_silhouette():
    clear_scene()
    coat_mat = make_material(
        "StalkerWetCoat",
        (0.032, 0.036, 0.044),
        metallic=0.06,
        roughness=0.84,
    )
    skin_mat = make_material(
        "StalkerMatteSkin",
        (0.025, 0.027, 0.033),
        metallic=0.04,
        roughness=0.92,
    )

    torso_parts = []

    # Gaunt elongated legs (total height ~1.98m; feet grounded at Z=0)
    # Left leg (slightly bent forward)
    torso_parts.append(add_cylinder("Leg_L_Lower", 0.046, 0.56, 8, (-0.11, 0.01, 0.28), coat_mat, rotation=(0.05, 0.0, 0.0)))
    torso_parts.append(add_cylinder("Leg_L_Upper", 0.056, 0.54, 8, (-0.11, -0.01, 0.78), coat_mat, rotation=(-0.04, 0.0, 0.0)))
    torso_parts.append(add_box("Foot_L", (0.09, 0.22, 0.06), (-0.11, -0.04, 0.03), coat_mat, bevel_width=0.004))

    # Right leg (dragging slightly behind)
    torso_parts.append(add_cylinder("Leg_R_Lower", 0.045, 0.56, 8, (0.11, 0.06, 0.28), coat_mat, rotation=(0.10, 0.0, 0.0)))
    torso_parts.append(add_cylinder("Leg_R_Upper", 0.055, 0.54, 8, (0.11, 0.01, 0.78), coat_mat, rotation=(-0.06, 0.0, 0.0)))
    torso_parts.append(add_box("Foot_R", (0.09, 0.22, 0.06), (0.11, 0.04, 0.03), coat_mat, bevel_width=0.004))

    # Pelvis & ragged coat hem
    torso_parts.append(add_box("Pelvis", (0.27, 0.17, 0.20), (0.0, 0.0, 1.06), coat_mat, bevel_width=0.008))
    torso_parts.append(add_cylinder("CoatSkirt", 0.19, 0.42, 10, (0.0, 0.02, 0.92), coat_mat, rotation=(0.04, 0.0, 0.0)))

    # Hunched narrow ribcage & asymmetric shoulders
    torso_parts.append(add_box("Ribcage", (0.31, 0.18, 0.54), (0.0, -0.03, 1.38), coat_mat, rotation=(0.14, 0.0, 0.0), bevel_width=0.012))
    torso_parts.append(add_box("Shoulders", (0.48, 0.19, 0.13), (0.0, -0.06, 1.61), coat_mat, rotation=(0.10, 0.0, -0.05), bevel_width=0.014))

    # Elongated hanging arms (right arm longer for uncanny silhouette)
    torso_parts.append(add_cylinder("Arm_L_Upper", 0.042, 0.46, 8, (-0.25, -0.05, 1.38), coat_mat, rotation=(0.08, 0.0, -0.05)))
    torso_parts.append(add_cylinder("Arm_L_Lower", 0.034, 0.46, 8, (-0.27, -0.09, 0.95), skin_mat, rotation=(0.12, 0.0, 0.02)))
    torso_parts.append(add_box("Hand_L", (0.045, 0.08, 0.14), (-0.27, -0.12, 0.67), skin_mat, bevel_width=0.004))

    torso_parts.append(add_cylinder("Arm_R_Upper", 0.042, 0.50, 8, (0.25, -0.04, 1.34), coat_mat, rotation=(0.06, 0.0, 0.04)))
    torso_parts.append(add_cylinder("Arm_R_Lower", 0.034, 0.52, 8, (0.27, -0.07, 0.87), skin_mat, rotation=(0.10, 0.0, -0.02)))
    torso_parts.append(add_box("Hand_R", (0.045, 0.08, 0.16), (0.27, -0.10, 0.56), skin_mat, bevel_width=0.004))

    join_meshes("StalkerTorso", torso_parts, pivot=(0.0, 0.0, 1.04))

    # Separate StalkerHead mesh with origin at base of neck for runtime head-tilt
    head_parts = []
    head_parts.append(add_cylinder("Neck", 0.048, 0.18, 8, (0.0, -0.07, 1.71), skin_mat, rotation=(0.18, 0.0, 0.0)))
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=0.115, location=(0.0, -0.10, 1.86))
    cranium = bpy.context.active_object
    cranium.name = "Cranium"
    cranium.scale = (0.86, 1.02, 1.24)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    cranium.data.materials.append(skin_mat)
    head_parts.append(cranium)

    # Subtle gaunt jaw / brow ridge (featureless, no eyes)
    head_parts.append(add_box("Jaw", (0.11, 0.12, 0.12), (0.0, -0.11, 1.78), skin_mat, rotation=(0.10, 0.0, 0.0), bevel_width=0.01))

    join_meshes("StalkerHead", head_parts, pivot=(0.0, -0.06, 1.65))

    # Log triangle count
    tri_count = 0
    for obj in bpy.context.scene.objects:
        if obj.type == "MESH":
            tri_count += sum(len(p.vertices) - 2 for p in obj.data.polygons)
    print(f"[generate_hero_props] stalker_silhouette triangles: {tri_count}")

    export_glb("stalker_silhouette.glb")


def main():
    build_tape_deck()
    build_relay_box()
    build_dynamo_flashlight()
    build_stalker_silhouette()


if __name__ == "__main__":
    main()
