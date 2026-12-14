"""Export the checked JSON as millimetre coordination CAD and schedules.
Run after check-house-services and scan-house-services. See notes/services.md.
"""
import csv
import json
from functools import lru_cache
from math import cos, degrees, pi, sin
from pathlib import Path
import sys

ROOT = Path("tmp/services")


def data(key):
    return json.loads((ROOT / (key + ".json")).read_text())


def cad(point):
    x, y, z = point
    return tuple(round(a * 1000, 3) for a in (x, -z, y))


def outline(x, z, w, d, angle):
    for a, b in [(-1, -1), (1, -1), (1, 1), (-1, 1)]:
        yield (x + (a*w*cos(angle) + b*d*sin(angle))/2,
               z + (-a*w*sin(angle) + b*d*cos(angle))/2)


def step(out, net):
    import cadquery as cq
    V = cq.Vector
    model = cq.Assembly(name="Reitweg25")

    @lru_cache(None)
    def solid(key, axis, dims, turn, od):
        w, h, d = dims
        if key in ("Bend", "Cross bend"):
            r = 11 if key == "Cross bend" else 12.7
            a = V(0, 0, r) if key == "Cross bend" else V(0, r, 0)
            path = cq.Edge.makeThreePointArc(a, V(turn*r, 0, 0), a*-1)
            return annulus(path, od/2, od/2-.7)
        if axis:
            i = "XYZ".index(axis)
            n = V(*[int(j == i) for j in range(3)])
            r = (h if i == 0 else w)/2
            base = n * (-dims[i]/2)
            shell = cq.Solid.makeCylinder(r, dims[i], base, n)
            if key == "Hub":
                return shell
            wall = .7 if key in ("Tube", "Lead") else 2 if key == "Pan outlet" else 1
            return shell.cut(cq.Solid.makeCylinder(r-wall, dims[i], base, n))
        block = cq.Solid.makeBox(w, h, d, (-w/2, -h/2, -d/2))
        if key == "Rotor":
            return block.rotate((0, 0, 0), (0, 1, 0), -degrees(turn))
        return block

    def annulus(path, r, inner):
        def ring(radius):
            return cq.Wire.makeCircle(radius, path.startPoint(), path.tangentAt(0))
        return cq.Solid.sweep(ring(r), [ring(inner)], path, transitionMode="right")

    verified = set()
    count = 0
    for i, chase in enumerate(net["chases"]):
        sub = cq.Assembly(name=f'Chase-{chase["id"]}-{i}')
        x, y, z = cad([chase["x"], chase["y"], chase["z"]])
        w, d, h = [round(chase[k]*1000) for k in "wdh"]
        for n, side in enumerate((-1, 1)):
            for key, pos, size in [
                ("cheek", (x+side*(w-15)/2, y, z), (15, d, h)),
                ("cover", (x, y+side*(d-15)/2, z), (w-30, 15, h))
            ]:
                panel = cq.Solid.makeBox(*size, tuple(v-len_mm/2 for v, len_mm in zip(pos, size)))
                sub.add(panel, name=key+str(n), color=cq.Color(.74, .53, .32))
                count += 1
        model.add(sub)
    for u in net["units"]:
        parts = {}
        for b in u["bill"]:
            key = b["key"]
            shape = solid(key, b.get("axis"), tuple(b["size"]), b.get("turn", 0)*u["hand"], u["tubeOD"])
            if shape not in verified:
                assert shape.isValid()
                verified.add(shape)
            parts.setdefault((key, b["finish"]), []).append(shape.translate(V(*b["center"])))
            count += 1
        # Rotate a right handed Y-up subassembly into the DXF Z-up frame.
        origin = cad((u["x"], u["y"], u["z"]))
        loc = cq.Location(V(*origin), V(0, 0, 1), degrees(u["angle"])) * cq.Location(V(), V(1, 0, 0), 90)
        sub = cq.Assembly(name="FC-"+u["id"], loc=loc)
        for n, ((key, col), solids) in enumerate(parts.items()):
            rgb = [int(col[i:i+2], 16)/255 for i in (1, 3, 5)]
            obj = cq.Compound.makeCompound(solids)
            sub.add(obj, name=f"{key}-{n}", color=cq.Color(*rgb))
        model.add(sub)

    colors = {"S": (.02, .49, .70), "R": (.79, .33, .13), "D": (.56, .34, .68)}
    for p in net["pipes"]:
        path = cq.Wire.makePolygon([V(*cad(q)) for q in p["path"]])
        # Mitred envelope at changes of direction. No fabricated fittings implied.
        for insulation in [False, True]:
            radius = p["outside"]/2
            obj = annulus(path, radius+p["insulation"], radius) if insulation else annulus(path, radius, p["bore"]/2)
            if not obj.isValid():
                raise ValueError(p["id"])
            model.add(obj, name=p["id"]+("-wrap" if insulation else ""),
                      color=cq.Color(*colors[p["side"]], .24 if insulation else 1))
            count += 1
    file = out / "Coordination.step"
    model.export(str(file))
    print(file, count, "solids written", flush=True)
    # Check the exchange file independently of the pre-export OCC solids.
    with file.open("rb") as f:
        body = f.read()
    assert body.count(b"MANIFOLD_SOLID_BREP(") == count
    assert body.rstrip().endswith(b"END-ISO-10303-21;")
    assert all(("PRODUCT('FC-"+u["id"]+"'").encode() in body for u in net["units"])
    print(file, "assembly inventory passed", flush=True)


def put_csv(out, name, fields, rows):
    with (out / (name + ".csv")).open("w", newline="", encoding="utf-8-sig") as f:
        writer = csv.writer(f)
        writer.writerow(fields.split())
        for row in rows:
            writer.writerow(round(v, 4) if isinstance(v, float) else v for v in row)


def schedules(out, net, survey):
    units = net["units"]
    put_csv(out, "Chases", "FC X_mm Y_mm center_Z_mm width_mm depth_mm height_mm",
            ([v["id"], *cad([v["x"], v["y"], v["z"]]), *[v[k]*1000 for k in "wdh"]] for v in net["chases"]))
    put_csv(out, "Terminals",
            "FC Room Floor X_mm Y_mm underside_mm angle_deg hand W_mm H_mm D_mm room_W coil_W trim_W min_off_C air_m3h night_m3h inlet_ms outlet_ms fans rows OD_mm circuits m_each coil_ms coil_Pa flow_Lh Kv_at_20kPa condensate_Lh SR_m D_m index_Pa location hold",
            ([u["id"], u["name"], u["floor"], *cad([u["x"], u["y"], u["z"]]), degrees(u["angle"]), u["hand"], u["width"]*1000, 690, 380, u["roomPeak"], u["coil"], u["reheat"], u["leaving"], u["air"], u["night"], u["inletSpeed"], u["outletSpeed"], u["fans"], 4, u["tubeOD"], u["circuits"], u["coilLength"], u["tubeVelocity"], u["coilLoss"], u["water"], u["water"]/1000/.2**.5, u["litres"], u["length"], u["drainLength"], u["head"], u["location"], u["check"]] for u in units))
    put_csv(out, "Sections", "id serving length_m OD_mm bore_mm wrap_mm flow_Lh velocity_ms gradient_Pam local_K total_Pa route",
            ([p["id"], " ".join(p["users"]), p["length"], p["outside"], p["bore"], p["insulation"], p["flow"],
              *([p[k] for k in ("velocity", "gradient", "fittings", "loss")] if p["side"] != "D" else [""]*4), p["note"]] for p in net["pipes"]))
    put_csv(out, "Coordinates", "id vertex X_mm Y_mm Z_mm",
            ([p["id"], j+1, *cad(q)] for p in net["pipes"] for j, q in enumerate(p["path"])))
    put_csv(out, "Crossings", "ref line X_mm Y_mm Z_mm insulated_OD_mm",
            ([f"P{i+1:03d}", p["id"], *cad(p["at"]), p["od"]*1000] for i, p in enumerate(survey["holes"])))
    put_csv(out, "Review", "line type item approx_item_X_mm approx_item_Y_mm approx_item_Z_mm",
            ([h["id"], h["kind"], h["item"], *cad(h["at"])] for h in survey["issues"]))
    put_csv(out, "Water-hourly",
            "hour total_Lh " + " ".join(u["id"] for u in units),
            ([i, sum(flow), *flow] for i, flow in enumerate(zip(*(u["hourly"] for u in units)))))
    put_csv(out, "Parts", "FC part local_X_mm up_mm front_mm W_mm H_mm D_mm stock_axis turn_parameter",
            ([u["id"], b["key"], *b["center"], *b["size"], b.get("axis", ""), b.get("turn", "")] for u in units for b in u["bill"]))


def dxf(out, net, survey, boxes):
    import ezdxf
    doc = ezdxf.new("R2010")
    doc.units = 4
    m = doc.modelspace()

    def layer(name, aci):
        if name not in doc.layers:
            doc.layers.add(name, color=aci)
        return {"layer": name}

    def polygon(points, height, attr):
        m.add_lwpolyline([(1000*x, -1000*z) for x, z in points], close=True,
                         dxfattribs={**attr, "elevation": height*1000})

    floors = {"ground": .16, "basement": -2.30, "upper": 3.10}
    for b in boxes:
        w, d = b["w"], b["d"]
        if not b["wall"] and (max(w, d) < .28 or b["h"] < .07):
            continue
        polygon(outline(b["x"], b["z"], w, d, b["angle"]), floors[b["level"]],
                layer("A-"+b["level"]+("-walls" if b["wall"] else "-context"), 8 if b["wall"] else 253))
    for u in net["units"]:
        x, _, z = u["center"]
        a = u["angle"]
        polygon(outline(x, z, u["width"], .38, a), u["y"], layer("M-"+u["floor"]+"-case", 94))
        polygon(outline(x+.565*sin(a), z+.565*cos(a), u["width"], .75, a), u["y"], layer("M-"+u["floor"]+"-access", 92))
        m.add_text("FC-"+u["id"], height=95, rotation=degrees(a), dxfattribs=layer("M-"+u["floor"]+"-tag", 94)).set_placement(cad((x, u["y"], z)))
    for p in net["pipes"]:
        m.add_polyline3d([cad(v) for v in p["path"]], dxfattribs=layer("M-"+p["id"], {"S": 150, "R": 30, "D": 200}[p["side"]]))
    for v in net["chases"]:
        polygon(outline(v["x"], v["z"], v["w"], v["d"], 0), v["y"]-v["h"]/2, layer("M-chases", 36))
    for h in survey["holes"]:
        m.add_circle(cad(h["at"]), h["od"]*500, dxfattribs=layer("M-crossings", 1))
    file = out / "Registration.dxf"
    doc.saveas(file)
    check = ezdxf.readfile(file)
    assert not check.audit().has_errors
    assert len(check.modelspace().query("POLYLINE")) == len(net["pipes"])
    print(file, "round trip passed", flush=True)


if __name__ == "__main__":
    for key in sys.argv[2:] or ["oak", "base", "glass", "expanded"]:
        dest = Path(sys.argv[1]) / key
        dest.mkdir(parents=True, exist_ok=True)
        network = data(key)
        scan = data(key+"-scan")
        schedules(dest, network, scan)
        dxf(dest, network, scan, data(key+"-building"))
        if key in ["oak", "base"]:
            step(dest, network)
