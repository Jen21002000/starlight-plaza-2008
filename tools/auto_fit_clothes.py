"""
Automated Headless Blender Garment Auto-Fitter for Starlight Plaza (and any Three.js character)

Fits ANY downloaded clothing file (.glb, .gltf, .fbx, .obj) — or an entire folder of clothes —
onto ANY character body (.fbx, .glb, .obj), pushes out clipping while keeping real folds/pleats,
automatically transfers bone weights from the body's skeleton, and exports clean game-ready .glb files.

Usage (single garment):
  blender --background --python tools/auto_fit_clothes.py -- ^
    --body "C:\\path\\to\\character_rigged.fbx" ^
    --garment "C:\\path\\to\\hoodie.glb" ^
    --region hoodie ^
    --out "public/clothes/hoodie.glb"

Usage (batch whole folder — auto-detects region from filename!):
  blender --background --python tools/auto_fit_clothes.py -- ^
    --body "C:\\path\\to\\character_rigged.fbx" ^
    --garments-dir "C:\\path\\to\\downloaded_clothes" ^
    --out-dir "public/clothes"

Optional flags:
  --region auto|top|bottom|dress|full|hoodie|shoes|bra|underwear  (default: auto)
  --offset 0.008        Clearance outside body surface in meters (default: 0.008 = 8mm)
  --wrap-mode OUTSIDE|OUTSIDE_SURFACE|ABOVE_SURFACE|NONE  (default: OUTSIDE)
                        OUTSIDE keeps real folds/pleats/hoods and ONLY pushes clipping out!
                        OUTSIDE_SURFACE snaps every vertex to surface + offset.
                        ABOVE_SURFACE hugs tightly along surface normals like leggings.
  --smooth-iters 2      Gentle post-shrinkwrap smoothing iterations (default: 2)
  --body-mesh "Name"    Explicit body mesh name if auto-detection picks the wrong sub-mesh
  --include-armature    Keep armature in exported .glb (default: True for rigged bodies)
"""

import argparse
import os
import sys
from pathlib import Path

try:
    import bpy
    from mathutils import Vector
except ImportError as exc:
    raise SystemExit(
        "This script must be run inside Blender:\n"
        "  blender --background --python tools/auto_fit_clothes.py -- --body ... --garment ... --out ..."
    ) from exc


# Normalized vertical height bands (fraction of body total height, 0.0 = feet, 1.0 = head top)
REGION_BANDS = {
    "shoes": (0.00, 0.13),
    "shorts": (0.34, 0.56),
    "skirt": (0.31, 0.57),
    "bottom": (0.06, 0.57),
    "underwear": (0.41, 0.55),
    "dress": (0.24, 0.79),
    "top": (0.55, 0.81),
    "hoodie": (0.50, 0.84),
    "bra": (0.63, 0.77),
    "full": (0.02, 0.90),
}

SUPPORTED_EXTS = {".glb", ".gltf", ".fbx", ".obj"}
SKIP_DIR_WORDS = ("bodyparts", "eyebrows", "eyelashes", "teeth", "tongue", "hair", "eyes")


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []

    p = argparse.ArgumentParser(description="Auto-fit 3D clothes to any character body in Blender.")
    p.add_argument("--body", required=True, help="Path to character body (.fbx, .glb, .gltf, .obj)")
    p.add_argument("--garment", help="Path to a single garment file")
    p.add_argument("--out", help="Output .glb path for single garment mode")
    p.add_argument("--garments-dir", help="Folder of garments to batch-fit")
    p.add_argument("--out-dir", help="Output folder for batch-fit .glb files")
    p.add_argument(
        "--region",
        default="auto",
        choices=["auto", *REGION_BANDS.keys()],
        help="Target body region for automatic alignment/scaling",
    )
    p.add_argument("--offset", type=float, default=0.015, help="Clearance offset in meters (default 0.015 = 15mm)")
    p.add_argument(
        "--wrap-mode",
        default="OUTSIDE_SURFACE",
        choices=["OUTSIDE", "OUTSIDE_SURFACE", "ABOVE_SURFACE", "NONE"],
        help="OUTSIDE_SURFACE hugs the body cleanly + offset; OUTSIDE keeps loose silhouettes.",
    )
    p.add_argument("--smooth-iters", type=int, default=4, help="Post-wrap smooth iterations (default 4)")
    p.add_argument("--body-mesh", default="", help="Optional explicit body mesh object name")
    p.add_argument("--no-armature-export", action="store_true", help="Export mesh only without armature")
    p.add_argument("--limit", type=int, default=0, help="Only fit the first N garments (0 = all)")
    p.add_argument("--filter", default="", help="Only fit garments whose path contains this text (case-insensitive)")
    return p.parse_args(argv)


def infer_region_from_name(name: str) -> str:
    low = name.lower()
    if any(k in low for k in ("boot", "shoe", "sneaker", "heel", "loafer", "flat", "sandal")):
        return "shoes"
    if any(k in low for k in ("bra", "bralette", "bustier", "corset_top")):
        return "bra"
    if any(k in low for k in ("panty", "panties", "underwear", "brief", "thong", "boxer", "lingerie")):
        return "underwear"
    if any(k in low for k in ("dress", "gown", "sundress", "ballet_dress")):
        return "dress"
    if any(k in low for k in ("hoodie", "coat", "jacket", "trench", "parka", "cardigan", "blazer", "sweater")):
        return "hoodie"
    if any(k in low for k in ("skirt", "kilt")):
        return "skirt"
    if "shorts" in low or "_short" in low or "jeans_short" in low:
        return "shorts"
    if any(k in low for k in ("pant", "jean", "trouser", "cargo", "harem", "legging", "wool_pant")):
        return "bottom"
    if any(k in low for k in ("shirt", "tee", "tshirt", "blouse", "tank", "crop", "top", "camisole", "tunic")):
        return "top"
    if any(k in low for k in ("suit", "jumpsuit", "romper", "onesie", "outfit")):
        return "full"
    return "top"


def region_to_category(region: str) -> str:
    return {
        "shoes": "shoes",
        "shorts": "pants_skirts",
        "skirt": "pants_skirts",
        "bottom": "pants_skirts",
        "underwear": "underwear",
        "bra": "bras",
        "dress": "dresses",
        "hoodie": "hoodies_coats",
        "top": "shirts_blouses",
        "full": "dresses",
    }.get(region, "shirts_blouses")


def import_asset(filepath: str) -> list:
    ext = Path(filepath).suffix.lower()
    before = set(bpy.data.objects)
    if ext in {".glb", ".gltf"}:
        bpy.ops.import_scene.gltf(filepath=filepath)
    elif ext == ".fbx":
        bpy.ops.import_scene.fbx(filepath=filepath)
    elif ext == ".obj":
        # Blender 3.2+ / 4.x / 5.x native importer, with fallback for older builds
        if hasattr(bpy.ops.wm, "obj_import"):
            bpy.ops.wm.obj_import(filepath=filepath)
        else:
            bpy.ops.import_scene.obj(filepath=filepath)
    else:
        raise ValueError(f"Unsupported format: {ext} ({filepath})")
    return [obj for obj in bpy.data.objects if obj not in before]


def world_bbox(objs):
    mins = Vector((float("inf"), float("inf"), float("inf")))
    maxs = Vector((float("-inf"), float("-inf"), float("-inf")))
    depsgraph = bpy.context.evaluated_depsgraph_get()
    for obj in objs:
        if obj.type != "MESH":
            continue
        eval_obj = obj.evaluated_get(depsgraph)
        mesh = eval_obj.to_mesh()
        try:
            mw = eval_obj.matrix_world
            for v in mesh.vertices:
                wv = mw @ v.co
                mins.x = min(mins.x, wv.x)
                mins.y = min(mins.y, wv.y)
                mins.z = min(mins.z, wv.z)
                maxs.x = max(maxs.x, wv.x)
                maxs.y = max(maxs.y, wv.y)
                maxs.z = max(maxs.z, wv.z)
        finally:
            eval_obj.to_mesh_clear()
    return mins, maxs


def slice_bbox(mesh_obj, z_min: float, z_max: float):
    """Computes horizontal width (X) and depth (Y) of a body slice in Blender Z-up space."""
    depsgraph = bpy.context.evaluated_depsgraph_get()
    eval_obj = mesh_obj.evaluated_get(depsgraph)
    mesh = eval_obj.to_mesh()
    xs, ys = [], []
    try:
        mw = eval_obj.matrix_world
        for v in mesh.vertices:
            wv = mw @ v.co
            if z_min <= wv.z <= z_max:
                xs.append(wv.x)
                ys.append(wv.y)
    finally:
        eval_obj.to_mesh_clear()
    if len(xs) < 10:
        return None
    xs.sort()
    ys.sort()
    # Trim outer 12% on each side so hanging arms/wrists/hands don't inflate torso or hip width
    lo = int(len(xs) * 0.12)
    hi = max(lo + 1, int(len(xs) * 0.88) - 1)
    return (xs[lo], xs[hi], ys[lo], ys[hi])


def pick_body_mesh_and_armature(imported_objs, explicit_name: str):
    meshes = [o for o in imported_objs if o.type == "MESH"]
    armatures = [o for o in imported_objs if o.type == "ARMATURE"]
    if not meshes:
        raise RuntimeError("No mesh found in body file!")

    body_mesh = None
    if explicit_name:
        for m in meshes:
            if m.name == explicit_name:
                body_mesh = m
                break
        if body_mesh is None:
            raise RuntimeError(f"Body mesh '{explicit_name}' not found. Available: {[m.name for m in meshes]}")
    else:
        # Ignore eyes/lashes/teeth/hair/horns when choosing main body target
        skip_words = ("hair", "lash", "brow", "eye", "cornea", "teeth", "tooth", "tongue", "horn", "nail")
        candidates = [m for m in meshes if not any(w in m.name.lower() for w in skip_words)]
        pool = candidates if candidates else meshes
        body_mesh = max(pool, key=lambda m: len(m.data.vertices))

    arm = armatures[0] if armatures else None
    if arm is None:
        # Check if body_mesh has an Armature parent or modifier
        if body_mesh.parent and body_mesh.parent.type == "ARMATURE":
            arm = body_mesh.parent
        else:
            for mod in body_mesh.modifiers:
                if mod.type == "ARMATURE" and mod.object:
                    arm = mod.object
                    break
    return body_mesh, arm


def _build_radial_envelope(pts, z_min: float, z_max: float, cx: float, cy: float, z_bins: int = 56, a_bins: int = 48):
    import math
    raw = [[0.0] * a_bins for _ in range(z_bins)]
    z_span = max(1e-4, z_max - z_min)
    for x, y, z in pts:
        if z < z_min or z > z_max:
            continue
        zb = min(z_bins - 1, max(0, int((z - z_min) / z_span * (z_bins - 1))))
        ang = math.atan2(y - cy, x - cx)
        ab = int(((ang + math.pi) / (2.0 * math.pi)) * a_bins) % a_bins
        r = math.hypot(x - cx, y - cy)
        if r > raw[zb][ab]:
            raw[zb][ab] = r

    # Fill missing angular gaps from nearest populated bins so zero holes exist
    filled = [row[:] for row in raw]
    for zb in range(z_bins):
        row = filled[zb]
        if max(row) <= 0.0:
            continue
        for ab in range(a_bins):
            if row[ab] > 0.0:
                continue
            l_val, r_val, l_d, r_d = 0.0, 0.0, 1, 1
            while l_d < a_bins:
                v = row[(ab - l_d) % a_bins]
                if v > 0.0:
                    l_val = v
                    break
                l_d += 1
            while r_d < a_bins:
                v = row[(ab + r_d) % a_bins]
                if v > 0.0:
                    r_val = v
                    break
                r_d += 1
            if l_val > 0.0 and r_val > 0.0:
                row[ab] = (l_val * r_d + r_val * l_d) / (l_d + r_d)
            else:
                row[ab] = max(l_val, r_val)

    # Fill empty Z slices from nearest populated slice
    for zb in range(z_bins):
        if max(filled[zb]) > 0.0:
            continue
        for d in range(1, z_bins):
            if zb - d >= 0 and max(filled[zb - d]) > 0.0:
                filled[zb] = filled[zb - d][:]
                break
            if zb + d < z_bins and max(filled[zb + d]) > 0.0:
                filled[zb] = filled[zb + d][:]
                break

    # Gentle 2-pass circular smooth that never pulls peaks below 96% (keeps breasts cleared!)
    env = [row[:] for row in filled]
    for _ in range(2):
        nxt = [row[:] for row in env]
        for zb in range(z_bins):
            z0 = max(0, zb - 1)
            z1 = min(z_bins - 1, zb + 1)
            for ab in range(a_bins):
                al = (ab - 1) % a_bins
                ar = (ab + 1) % a_bins
                avg = (
                    env[zb][ab] * 2.0
                    + env[zb][al]
                    + env[zb][ar]
                    + env[z0][ab]
                    + env[z1][ab]
                ) / 6.0
                nxt[zb][ab] = max(avg, raw[zb][ab] * 0.96)
        env = nxt
    return env, z_min, z_max, cx, cy


def _sample_radial_envelope(env_pack, x: float, y: float, z: float) -> float:
    import math
    env, z_min, z_max, cx, cy = env_pack
    z_bins = len(env)
    a_bins = len(env[0])
    z_span = max(1e-4, z_max - z_min)
    zf = max(0.0, min(z_bins - 1.0001, (z - z_min) / z_span * (z_bins - 1)))
    zb0 = int(zf)
    zb1 = min(z_bins - 1, zb0 + 1)
    zt = zf - zb0
    ang = math.atan2(y - cy, x - cx)
    af = (((ang + math.pi) / (2.0 * math.pi)) * a_bins) % a_bins
    ab0 = int(af) % a_bins
    ab1 = (ab0 + 1) % a_bins
    at = af - int(af)
    r00 = env[zb0][ab0]
    r01 = env[zb0][ab1]
    r10 = env[zb1][ab0]
    r11 = env[zb1][ab1]
    r0 = r00 * (1.0 - at) + r01 * at
    r1 = r10 * (1.0 - at) + r11 * at
    return r0 * (1.0 - zt) + r1 * zt


def _apply_radial_fit(gm, body_mesh, region: str, offset: float, b_min_z: float, b_height: float, torso_cx: float, torso_cy: float, torso_w: float):
    import math
    depsgraph = bpy.context.evaluated_depsgraph_get()
    eval_obj = body_mesh.evaluated_get(depsgraph)
    mesh = eval_obj.to_mesh()
    torso_pts = []
    leg_l_pts = []
    leg_r_pts = []
    try:
        mw = eval_obj.matrix_world
        hair_cut_z = b_min_z + b_height * 0.805  # Ignore fused Tripo3D hair & head!
        crotch_z = b_min_z + b_height * 0.455
        half_core_x = max(0.18, torso_w * 0.62)
        for v in mesh.vertices:
            wv = mw @ v.co
            if wv.z > hair_cut_z or wv.z < b_min_z:
                continue
            # Ignore hanging arms/hands beside ribs & hips so torso/hip envelope stays clean!
            if b_min_z + b_height * 0.36 < wv.z < b_min_z + b_height * 0.72 and abs(wv.x - torso_cx) > half_core_x:
                continue
            torso_pts.append((wv.x, wv.y, wv.z))
            if wv.z < crotch_z:
                if wv.x < torso_cx:
                    leg_l_pts.append((wv.x, wv.y, wv.z))
                else:
                    leg_r_pts.append((wv.x, wv.y, wv.z))
    finally:
        eval_obj.to_mesh_clear()

    torso_env = _build_radial_envelope(torso_pts, b_min_z + b_height * 0.10, b_min_z + b_height * 0.805, torso_cx, torso_cy)
    split_legs = region in ("bottom", "shorts") and len(leg_l_pts) > 40 and len(leg_r_pts) > 40
    leg_l_env = leg_r_env = None
    if split_legs:
        lcx = sum(p[0] for p in leg_l_pts) / len(leg_l_pts)
        lcy = sum(p[1] for p in leg_l_pts) / len(leg_l_pts)
        rcx = sum(p[0] for p in leg_r_pts) / len(leg_r_pts)
        rcy = sum(p[1] for p in leg_r_pts) / len(leg_r_pts)
        leg_l_env = _build_radial_envelope(leg_l_pts, b_min_z, b_min_z + b_height * 0.46, lcx, lcy, z_bins=32, a_bins=32)
        leg_r_env = _build_radial_envelope(leg_r_pts, b_min_z, b_min_z + b_height * 0.46, rcx, rcy, z_bins=32, a_bins=32)

    inv_gm = gm.matrix_world.inverted()
    crotch_z = b_min_z + b_height * 0.455
    sleeve_x_thresh = max(0.20, torso_w * 0.66)
    max_slack = 0.055  # Gently tailor oversized floating fabric inward while keeping natural drape

    for v in gm.data.vertices:
        wv = gm.matrix_world @ v.co
        # Never alter Z — collars NEVER snap into hair, hems NEVER droop into leotards!
        if region in ("top", "hoodie") and wv.z > b_min_z + b_height * 0.60 and abs(wv.x - torso_cx) > sleeve_x_thresh:
            continue
        if split_legs and wv.z < crotch_z - 0.015:
            env = leg_l_env if wv.x < torso_cx else leg_r_env
            cx, cy = env[3], env[4]
        else:
            env = torso_env
            cx, cy = torso_cx, torso_cy

        dx = wv.x - cx
        dy = wv.y - cy
        r = math.hypot(dx, dy)
        if r < 1e-4:
            continue
        r_body = _sample_radial_envelope(env, wv.x, wv.y, wv.z)
        if r_body <= 0.005:
            continue
        r_min = r_body + offset
        if r < r_min:
            new_r = r_min
        elif r > r_body + max_slack:
            # Softly pull excessively wide boxy cloth closer to body without collapsing folds
            new_r = r_body + max_slack + (r - (r_body + max_slack)) * 0.30
        else:
            new_r = r
        s = new_r / r
        v.co = inv_gm @ Vector((cx + dx * s, cy + dy * s, wv.z))
    gm.data.update()


def select_only(objs, active=None):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    if active is not None:
        bpy.context.view_layer.objects.active = active
    elif objs:
        bpy.context.view_layer.objects.active = objs[0]


def align_and_fit_garment(garment_objs, body_mesh, region: str, offset: float, wrap_mode: str, smooth_iters: int, arm):
    g_meshes = [o for o in garment_objs if o.type == "MESH"]
    if not g_meshes:
        raise RuntimeError("No mesh objects found in garment file!")

    # Remove any old armatures/empties imported with the garment so weights re-bind cleanly to body
    old_non_meshes = [o for o in garment_objs if o.type != "MESH"]
    for gm in g_meshes:
        if gm.parent:
            mw = gm.matrix_world.copy()
            gm.parent = None
            gm.matrix_world = mw
        for mod in list(gm.modifiers):
            if mod.type == "ARMATURE":
                gm.modifiers.remove(mod)
        gm.vertex_groups.clear()

    # Apply transforms so bounding boxes & modifiers operate cleanly in world meters
    select_only(g_meshes)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

    b_min, b_max = world_bbox([body_mesh])
    b_height = max(0.001, b_max.z - b_min.z)
    b_cx = (b_min.x + b_max.x) * 0.5
    b_cy = (b_min.y + b_max.y) * 0.5

    band_lo, band_hi = REGION_BANDS[region]
    t_z_min = b_min.z + b_height * band_lo
    t_z_max = b_min.z + b_height * band_hi
    t_h = max(0.01, t_z_max - t_z_min)

    # Measure torso/shoulder orientation so MakeHuman garments match 90°-rotated bodies (e.g. Tripo3D FBX)!
    torso_sb = slice_bbox(body_mesh, b_min.z + b_height * 0.54, b_min.z + b_height * 0.80)
    if torso_sb is not None:
        tb_w = max(0.02, torso_sb[1] - torso_sb[0])
        tb_d = max(0.02, torso_sb[3] - torso_sb[2])
    else:
        tb_w = max(0.02, b_max.x - b_min.x)
        tb_d = max(0.02, b_max.y - b_min.y)

    g_min, g_max = world_bbox(g_meshes)
    g_w = max(0.001, g_max.x - g_min.x)
    g_d = max(0.001, g_max.y - g_min.y)

    auto_rotated = False
    if (tb_d > tb_w * 1.12 and g_w > g_d * 1.12) or (tb_w > tb_d * 1.12 and g_d > g_w * 1.12):
        # Rotate garment +90° around world Z (Blender up axis) around its center so shoulders match shoulders
        import math
        from mathutils import Matrix
        g_cx0 = (g_min.x + g_max.x) * 0.5
        g_cy0 = (g_min.y + g_max.y) * 0.5
        g_cz0 = (g_min.z + g_max.z) * 0.5
        rot = Matrix.Rotation(math.pi * 0.5, 4, "Z")
        pivot = Vector((g_cx0, g_cy0, g_cz0))
        for gm in g_meshes:
            for v in gm.data.vertices:
                wv = gm.matrix_world @ v.co
                v.co = gm.matrix_world.inverted() @ (rot @ (wv - pivot) + pivot)
            gm.data.update()
        auto_rotated = True
        g_min, g_max = world_bbox(g_meshes)
        g_w = max(0.001, g_max.x - g_min.x)
        g_d = max(0.001, g_max.y - g_min.y)

    g_h = max(0.001, g_max.z - g_min.z)
    g_cx = (g_min.x + g_max.x) * 0.5
    g_cy = (g_min.y + g_max.y) * 0.5

    sb = slice_bbox(body_mesh, t_z_min, t_z_max)
    if sb is not None:
        bx0, bx1, by0, by1 = sb
        b_w = max(0.02, bx1 - bx0)
        b_d = max(0.02, by1 - by0)
        target_cx = (bx0 + bx1) * 0.5
        target_cy = (by0 + by1) * 0.5
    else:
        b_w = tb_w
        b_d = tb_d
        target_cx = b_cx
        target_cy = b_cy

    # Prevent hanging hands/wrists beside the hips from inflating pants, skirts, dresses, or underwear
    if region in ("underwear", "skirt", "shorts", "bottom", "dress"):
        max_core = b_height * 0.23
        if b_w >= b_d and b_w > max_core:
            b_w = max_core
        elif b_d > b_w and b_d > max_core:
            b_d = max_core

    # Match body core dimensions cleanly so OUTSIDE_SURFACE hugs chest/waist/hips without baggy slack
    sx = b_w / g_w
    sy = b_d / g_d
    sz = t_h / g_h

    if region == "shoes":
        uni = max(sx, sy, sz) * 0.94
        sx, sy, sz = uni, uni, uni
    elif wrap_mode == "OUTSIDE_SURFACE" or wrap_mode == "ABOVE_SURFACE":
        # Let X/Y track actual torso/hip proportions closely while preventing extreme vertical squash
        avg_xy = (sx + sy) * 0.5
        sz = max(avg_xy * 0.72, min(avg_xy * 1.35, sz))
    else:
        avg_xy = min(sx, sy) * 0.65 + max(sx, sy) * 0.35
        sx = max(avg_xy * 0.86, min(avg_xy * 1.16, sx))
        sy = max(avg_xy * 0.86, min(avg_xy * 1.16, sy))
        sz = max(avg_xy * 0.78, min(avg_xy * 1.28, sz))

    for gm in g_meshes:
        for v in gm.data.vertices:
            wv = gm.matrix_world @ v.co
            wx = (wv.x - g_cx) * sx + target_cx
            wy = (wv.y - g_cy) * sy + target_cy
            wz = (wv.z - g_min.z) * sz + t_z_min
            v.co = gm.matrix_world.inverted() @ Vector((wx, wy, wz))
        gm.data.update()

    # Non-destructive clipping push-out + clean 4-bone normalized weight transfer
    for gm in g_meshes:
        if wrap_mode == "RADIAL":
            _apply_radial_fit(
                gm,
                body_mesh=body_mesh,
                region=region,
                offset=offset,
                b_min_z=b_min.z,
                b_height=b_height,
                torso_cx=target_cx,
                torso_cy=target_cy,
                torso_w=tb_w,
            )
            if smooth_iters > 0:
                sm = gm.modifiers.new(name="AutoFit_Smooth", type="SMOOTH")
                sm.factor = 0.22
                sm.iterations = smooth_iters
                select_only([gm], active=gm)
                bpy.ops.object.modifier_apply(modifier=sm.name)
                # Final spike-free radial clearance clamp after smoothing
                _apply_radial_fit(
                    gm,
                    body_mesh=body_mesh,
                    region=region,
                    offset=offset,
                    b_min_z=b_min.z,
                    b_height=b_height,
                    torso_cx=target_cx,
                    torso_cy=target_cy,
                    torso_w=tb_w,
                )
        elif wrap_mode != "NONE":
            # Subdivide low-poly shirts (<1800 verts) so triangles curve smoothly over breasts instead of cutting through!
            if len(gm.data.vertices) < 1800:
                sub = gm.modifiers.new(name="AutoFit_Subsurf", type="SUBSURF")
                sub.levels = 1
                sub.render_levels = 1
                select_only([gm], active=gm)
                bpy.ops.object.modifier_apply(modifier=sub.name)

            sw = gm.modifiers.new(name="AutoFit_Shrinkwrap", type="SHRINKWRAP")
            sw.target = body_mesh
            sw.wrap_method = "NEAREST_SURFACEPOINT"
            sw.wrap_mode = wrap_mode
            sw.offset = offset
            select_only([gm], active=gm)
            bpy.ops.object.modifier_apply(modifier=sw.name)

            if smooth_iters > 0:
                sm = gm.modifiers.new(name="AutoFit_Smooth", type="SMOOTH")
                sm.factor = 0.35
                sm.iterations = smooth_iters
                select_only([gm], active=gm)
                bpy.ops.object.modifier_apply(modifier=sm.name)

            sw2 = gm.modifiers.new(name="AutoFit_AntiClip", type="SHRINKWRAP")
            sw2.target = body_mesh
            sw2.wrap_method = "NEAREST_SURFACEPOINT"
            sw2.wrap_mode = "OUTSIDE"
            sw2.offset = offset + 0.002
            select_only([gm], active=gm)
            bpy.ops.object.modifier_apply(modifier=sw2.name)

        try:
            select_only([gm], active=gm)
            bpy.ops.object.shade_smooth()
        except Exception:
            pass

        if arm is not None and len(body_mesh.vertex_groups) > 0:
            dt = gm.modifiers.new(name="AutoFit_WeightTransfer", type="DATA_TRANSFER")
            dt.object = body_mesh
            dt.use_vert_data = True
            dt.data_types_verts = {"VGROUP_WEIGHTS"}
            dt.vert_mapping = "POLYINTERP_NEAREST"
            dt.layers_vgroup_select_src = "ALL"
            dt.layers_vgroup_select_dst = "NAME"
            select_only([gm], active=gm)
            bpy.ops.object.datalayout_transfer(modifier=dt.name)
            bpy.ops.object.modifier_apply(modifier=dt.name)

            # glTF / Three.js only supports 4 bone weights per vertex summing to 1.0!
            try:
                select_only([gm], active=gm)
                bpy.ops.object.mode_set(mode="WEIGHT_PAINT")
                bpy.ops.object.vertex_group_limit_total(group_select_mode="ALL", limit=4)
                bpy.ops.object.vertex_group_normalize_all(group_select_mode="ALL", lock_active=False)
                bpy.ops.object.mode_set(mode="OBJECT")
            except Exception:
                try:
                    bpy.ops.object.mode_set(mode="OBJECT")
                except Exception:
                    pass

            # Parent to the shared Armature and bind live deformation modifier
            mw = gm.matrix_world.copy()
            gm.parent = arm
            gm.parent_type = "OBJECT"
            gm.matrix_world = mw
            arm_mod = gm.modifiers.new(name="Armature", type="ARMATURE")
            arm_mod.object = arm
            arm_mod.use_vertex_groups = True

    f_min, f_max = world_bbox(g_meshes)
    print(
        f"  [Fit] bodyTorso=({tb_w:.3f}x{tb_d:.3f}) rot90={auto_rotated} "
        f"scale=({sx:.2f},{sy:.2f},{sz:.2f}) "
        f"final=({f_max.x - f_min.x:.2f}x{f_max.y - f_min.y:.2f}x{f_max.z - f_min.z:.2f}m)"
    )

    # Delete leftover empty/old armature nodes from the garment import
    for obj in old_non_meshes:
        if obj.name in bpy.data.objects:
            bpy.data.objects.remove(obj, do_unlink=True)

    return g_meshes


def _load_and_downscale_image(path: str, is_color: bool, max_size: int = 1024):
    img = bpy.data.images.load(path, check_existing=True)
    try:
        img.colorspace_settings.name = "sRGB" if is_color else "Non-Color"
    except Exception:
        pass
    w, h = img.size[0], img.size[1]
    if max(w, h) > max_size and w > 0 and h > 0:
        scale = max_size / float(max(w, h))
        img.scale(max(1, int(w * scale)), max(1, int(h * scale)))
        try:
            img.pack()
        except Exception:
            pass
    return img


def attach_sibling_textures(g_meshes, garment_path: str):
    """Auto-wires MakeHuman/loose sibling PNG/JPG maps (BaseColor, _NRM, _SPEC, _ROUGH) onto .obj meshes."""
    g_dir = Path(garment_path).parent
    candidates = [
        fp for fp in g_dir.iterdir()
        if fp.is_file() and fp.suffix.lower() in {".png", ".jpg", ".jpeg", ".webp"}
        and "thumb" not in fp.name.lower()
    ]
    if not candidates:
        return

    # Only override if mesh has no image textures already connected (e.g., plain MakeHuman .obj)
    needs_material = False
    for gm in g_meshes:
        if not gm.data.materials:
            needs_material = True
            break
        has_img = False
        for mat in gm.data.materials:
            if mat and mat.use_nodes and mat.node_tree:
                for node in mat.node_tree.nodes:
                    if node.type == "TEX_IMAGE" and node.image is not None:
                        has_img = True
                        break
        if not has_img:
            needs_material = True
            break
    if not needs_material:
        return

    base_map = None
    normal_map = None
    rough_map = None
    metal_map = None

    for fp in sorted(candidates):
        stem = fp.stem.lower()
        if any(k in stem for k in ("_nrm", "_normal", "_norm")):
            normal_map = fp
        elif any(k in stem for k in ("_rough", "_roughness")):
            rough_map = fp
        elif any(k in stem for k in ("_metal", "_metallic")):
            metal_map = fp
        elif any(k in stem for k in ("_spec", "_specular")):
            # Skip raw specular if a dedicated roughness map exists; otherwise treat softly via base material
            continue
        elif any(k in stem for k in ("_ao", "_disp", "_bump", "_mask", "_alpha")):
            continue
        elif base_map is None:
            base_map = fp

    if not any([base_map, normal_map, rough_map, metal_map]):
        return

    mat = bpy.data.materials.new(name=f"Mat_{Path(garment_path).stem}")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out_node = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out_node.inputs["Surface"])

    # Safe cloth default roughness so fabrics never look like shiny plastic
    if "Roughness" in bsdf.inputs:
        bsdf.inputs["Roughness"].default_value = 0.78

    if base_map is not None:
        tex_c = nt.nodes.new("ShaderNodeTexImage")
        tex_c.image = _load_and_downscale_image(str(base_map), is_color=True, max_size=1024)
        nt.links.new(tex_c.outputs["Color"], bsdf.inputs["Base Color"])
        # Wire transparency ONLY if the PNG actually contains cutout alpha pixels (lace/tulle/fishnet)
        if "Alpha" in bsdf.inputs and base_map.suffix.lower() == ".png":
            try:
                px = tex_c.image.pixels[:]
                total_px = len(px) // 4
                step = max(1, total_px // 512)
                transparent_hits = sum(1 for i in range(0, total_px, step) if px[i * 4 + 3] < 0.92)
                has_real_alpha = 0 < transparent_hits < max(1, (total_px // step))
                if has_real_alpha:
                    nt.links.new(tex_c.outputs["Alpha"], bsdf.inputs["Alpha"])
            except Exception:
                pass

    if normal_map is not None and "Normal" in bsdf.inputs:
        tex_n = nt.nodes.new("ShaderNodeTexImage")
        tex_n.image = _load_and_downscale_image(str(normal_map), is_color=False, max_size=1024)
        nrm_node = nt.nodes.new("ShaderNodeNormalMap")
        nt.links.new(tex_n.outputs["Color"], nrm_node.inputs["Color"])
        nt.links.new(nrm_node.outputs["Normal"], bsdf.inputs["Normal"])

    if rough_map is not None and "Roughness" in bsdf.inputs:
        tex_r = nt.nodes.new("ShaderNodeTexImage")
        tex_r.image = _load_and_downscale_image(str(rough_map), is_color=False, max_size=1024)
        nt.links.new(tex_r.outputs["Color"], bsdf.inputs["Roughness"])

    if metal_map is not None and "Metallic" in bsdf.inputs:
        tex_m = nt.nodes.new("ShaderNodeTexImage")
        tex_m.image = _load_and_downscale_image(str(metal_map), is_color=False, max_size=1024)
        nt.links.new(tex_m.outputs["Color"], bsdf.inputs["Metallic"])

    for gm in g_meshes:
        gm.data.materials.clear()
        gm.data.materials.append(mat)
    print(f"[AutoFit] Wired textures -> Base: {base_map.name if base_map else '-'} | Normal: {normal_map.name if normal_map else '-'}")


def export_glb(objs, out_path: str, arm=None, include_armature: bool = True):
    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    to_export = list(objs)
    if include_armature and arm is not None and arm not in to_export:
        to_export.append(arm)
    select_only(to_export, active=objs[0])
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_skins=bool(include_armature and arm is not None),
        export_animations=False,
        export_apply=False,
    )


def remove_objects(objs):
    for obj in objs:
        if obj.name in bpy.data.objects:
            bpy.data.objects.remove(obj, do_unlink=True)


def normalize_body_to_height(body_mesh, arm, target_height: float = 1.72):
    """Puts armature in REST pose and scales any body (e.g. 0.0096m Tripo+Mixamo FBX) to real meters (1.72m)."""
    if arm is not None:
        # Critical: fit & weight-transfer in REST/bind pose (NOT animated idle pose!) to prevent double-deformation!
        if arm.animation_data:
            arm.animation_data_clear()
        arm.data.pose_position = "REST"
        if arm.pose:
            for pb in arm.pose.bones:
                pb.location = (0.0, 0.0, 0.0)
                pb.rotation_quaternion = (1.0, 0.0, 0.0, 0.0)
                pb.rotation_euler = (0.0, 0.0, 0.0)
                pb.scale = (1.0, 1.0, 1.0)
        bpy.context.view_layer.update()

    b_min, b_max = world_bbox([body_mesh])
    raw_h = max(1e-6, b_max.z - b_min.z)
    scale_mult = target_height / raw_h

    if abs(scale_mult - 1.0) > 0.02:
        if arm is not None:
            arm.scale = (arm.scale.x * scale_mult, arm.scale.y * scale_mult, arm.scale.z * scale_mult)
            if body_mesh.parent != arm:
                body_mesh.scale = (
                    body_mesh.scale.x * scale_mult,
                    body_mesh.scale.y * scale_mult,
                    body_mesh.scale.z * scale_mult,
                )
        else:
            body_mesh.scale = (
                body_mesh.scale.x * scale_mult,
                body_mesh.scale.y * scale_mult,
                body_mesh.scale.z * scale_mult,
            )
        bpy.context.view_layer.update()

    # Ground feet at Z=0 and center X/Y at origin
    b_min2, b_max2 = world_bbox([body_mesh])
    dx = -0.5 * (b_min2.x + b_max2.x)
    dy = -0.5 * (b_min2.y + b_max2.y)
    dz = -b_min2.z
    mover = arm if arm is not None else body_mesh
    mover.location = (mover.location.x + dx, mover.location.y + dy, mover.location.z + dz)
    if arm is not None and body_mesh.parent != arm:
        body_mesh.location = (body_mesh.location.x + dx, body_mesh.location.y + dy, body_mesh.location.z + dz)
    bpy.context.view_layer.update()

    b_min3, b_max3 = world_bbox([body_mesh])
    print(
        f"[AutoFit] Normalized body: rawH={raw_h:.4f}m -> {b_max3.z - b_min3.z:.3f}m "
        f"(x{scale_mult:.2f}) | size=({b_max3.x - b_min3.x:.3f}x{b_max3.y - b_min3.y:.3f}x{b_max3.z - b_min3.z:.3f}m)"
    )


def main():
    import json

    args = parse_args()

    jobs = []
    if args.garment:
        if not args.out:
            raise SystemExit("ERROR: --out is required when using --garment.")
        jobs.append((args.garment, args.out, Path(args.garment).stem))
    elif args.garments_dir:
        if not args.out_dir:
            raise SystemExit("ERROR: --out-dir is required when using --garments-dir.")
        g_dir = Path(args.garments_dir)
        out_dir = Path(args.out_dir)
        used_stems = set()
        # Recursively find garments inside MakeHuman/MPFB2 pack subfolders while skipping bodyparts/hair/eyes!
        for fp in sorted(g_dir.rglob("*")):
            if not fp.is_file() or fp.suffix.lower() not in SUPPORTED_EXTS:
                continue
            rel_parts = [pt.lower() for pt in fp.relative_to(g_dir).parts]
            if any(any(sw in pt for sw in SKIP_DIR_WORDS) for pt in rel_parts[:-1]):
                print(f"[AutoFit] Skipping non-clothing folder: {fp.relative_to(g_dir)}")
                continue
            # Use item folder name (e.g. cortu_cargo_pants) when nested inside MakeHuman packs for clean unique names
            item_slug = fp.parent.name if fp.parent != g_dir and fp.parent.name.lower() != "clothes" else fp.stem
            base_slug = item_slug.lower().replace(" ", "_")
            slug = base_slug
            counter = 2
            while slug in used_stems:
                slug = f"{base_slug}_{counter}"
                counter += 1
            used_stems.add(slug)
            rel_hint = " ".join(rel_parts)
            jobs.append((str(fp), str(out_dir / f"{slug}.glb"), rel_hint))
    else:
        raise SystemExit("ERROR: Provide either --garment + --out OR --garments-dir + --out-dir.")

    if args.filter:
        flt = args.filter.lower()
        jobs = [j for j in jobs if flt in j[0].lower() or flt in j[2].lower()]
    if args.limit and args.limit > 0:
        jobs = jobs[: args.limit]

    if not jobs:
        raise SystemExit("ERROR: No supported garment files (.glb/.gltf/.fbx/.obj) found.")

    # Reset scene and load the target body ONCE
    bpy.ops.wm.read_factory_settings(use_empty=True)
    body_objs = import_asset(os.path.abspath(args.body))
    body_mesh, arm = pick_body_mesh_and_armature(body_objs, args.body_mesh)
    print(f"[AutoFit] Loaded body mesh: '{body_mesh.name}' | Armature: '{arm.name if arm else 'NONE (static)'}'")
    normalize_body_to_height(body_mesh, arm, target_height=1.72)

    manifest = []
    out_root = Path(args.out_dir) if args.out_dir else Path(args.out).parent

    for idx, (g_path, out_path, hint) in enumerate(jobs, start=1):
        region = infer_region_from_name(hint) if args.region == "auto" else args.region
        print(f"[AutoFit] ({idx}/{len(jobs)}) Fitting '{Path(g_path).name}' -> region='{region}' -> '{out_path}'")
        g_objs = import_asset(os.path.abspath(g_path))
        try:
            fitted = align_and_fit_garment(
                g_objs,
                body_mesh=body_mesh,
                region=region,
                offset=args.offset,
                wrap_mode=args.wrap_mode,
                smooth_iters=args.smooth_iters,
                arm=arm,
            )
            attach_sibling_textures(fitted, g_path)
            export_glb(fitted, os.path.abspath(out_path), arm=arm, include_armature=not args.no_armature_export)
            stem = Path(out_path).stem
            manifest.append({
                "id": stem,
                "label": stem.replace("_", " ").title(),
                "file": Path(out_path).name,
                "region": region,
                "category": region_to_category(region),
            })
            print(f"[AutoFit] Saved: {out_path}")
        except Exception as exc:
            print(f"[AutoFit] WARNING: Failed '{g_path}': {exc}")
        finally:
            to_remove = [o for o in g_objs if o.name in bpy.data.objects]
            remove_objects(to_remove)

    if manifest:
        manifest_path = out_root / "manifest.json"
        os.makedirs(out_root, exist_ok=True)
        with open(manifest_path, "w", encoding="utf-8") as mf:
            json.dump(manifest, mf, indent=2)
        print(f"[AutoFit] Wrote manifest with {len(manifest)} garments -> {manifest_path}")

    print(f"[AutoFit] Done! Exported {len(manifest)}/{len(jobs)} fitted .glb garment(s).")


if __name__ == "__main__":
    main()
