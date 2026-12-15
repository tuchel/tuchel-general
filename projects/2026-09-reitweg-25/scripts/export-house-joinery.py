"""Export a fitted cooling study from check-house-joinery.mjs. Dimensions in mm."""
import argparse
import csv
import json
from functools import lru_cache
from math import degrees
from pathlib import Path

import cadquery as cq

ROOT = Path("tmp/services")
V = cq.Vector
AXES = (V(1, 0, 0), V(0, 1, 0), V(0, 0, 1))


def cad(p):
    x, y, z = p
    return V(x*1000, -z*1000, y*1000)


@lru_cache(None)
def solid(kind, dims, rotation):
    x, y, z = dims
    if kind == "bend":
        r = y/2
        arc = cq.Edge.makeThreePointArc(V(r, 0, 0), V(0, r, 0), V(-r, 0, 0))
        section = cq.Wire.makeCircle(x/2, arc.startPoint(), arc.tangentAt(0))
        shape = cq.Solid.sweep(section, [], arc)
    elif kind == "wheel":
        shape = cq.Solid.makeTorus(x/2, y/2)
    elif kind == "tube":
        length = max(dims)
        shape = cq.Solid.makeCylinder(min(dims)/2, length, V(0, -length/2, 0), AXES[1])
    else:
        shape = cq.Solid.makeBox(x, y, z, V(-x/2, -y/2, -z/2))
    # Three Euler XYZ on column vectors, with the rightmost rotation first.
    for axis, angle in reversed(list(zip(AXES, rotation))):
        if angle:
            shape = shape.rotate(V(), axis, degrees(angle))
    assert shape.isValid() and shape.Volume() > 0
    return shape


def assembly(a, machine):
    site = a["machine"] if machine else a
    loc = (cq.Location(cad(site["front"]), AXES[2], degrees(site["angle"])) *
           cq.Location(V(), AXES[0], 90))
    group = cq.Assembly(name=a["id"] + ("-equipment" if machine else "-face"), loc=loc)
    parts = {}
    for item in a["parts"]:
        if item["machine"] != machine or item["key"] == "Recess shade":
            continue
        shape = solid(item["shape"], tuple(item["size"]), tuple(item["rotation"]))
        part = shape.translate(V(*item["center"]))
        parts.setdefault((item["key"], item["paint"]), []).append(part)
    for i, ((key, col), solids) in enumerate(parts.items()):
        color = cq.Color(*(int(col[n:n+2], 16)/255 for n in (1, 3, 5)))
        group.add(cq.Compound.makeCompound(solids), name=f"{key}-{i}", color=color)
    return group


def export(option):
    rooms = json.loads((ROOT / f"{option}-fitted.json").read_text())
    directory = ROOT / f"{option}-joinery"
    directory.mkdir(exist_ok=True)
    with (directory / "schedule.csv").open("w", encoding="utf-8-sig", newline="") as file:
        sheet = csv.writer(file)
        sheet.writerow(["Zone", "Location", "Face W H D (mm)", "Equipment W H D (mm)",
                        "Sections", "Fans", "Local air m3/h", "Total unit air m3/h",
                        "Water L/h", "Required coil W", "Tube OD mm", "Insulation mm",
                        "Discharge m/s", "Intake m/s", "Review"])
        for a in rooms:
            tube = a.get("tube", {})
            sheet.writerow([a["name"], a["location"], a["dims"], a["machine"]["size"] if a["bays"] else "",
                            a["bays"], a["fans"], round(a["localAir"]), round(a["air"]) if a["bays"] else "",
                            round(a["water"]), round(a["coil"]), tube.get("outside"), tube.get("insulation"),
                            round(a["speed"], 2), round(a["inlet"], 2), a["check"]])
    with (directory / "routes.csv").open("w", encoding="utf-8-sig", newline="") as file:
        sheet = csv.writer(file)
        sheet.writerow(["Zone", "Line", "Section mm", "Point", "X east mm", "Y north mm", "Z up mm"])
        for a in rooms:
            for line in a["lines"]:
                size = [round(x*1000) for x in line["flat"]] if "flat" in line else round(line["radius"]*2000)
                for index, point in enumerate(line["path"]):
                    sheet.writerow([a["name"], line["kind"], size, index, *[round(x, 2) for x in cad(point).toTuple()]])
    for a in rooms:
        model = cq.Assembly(name=a["id"])
        model.add(assembly(a, False))
        if a["bays"]:
            model.add(assembly(a, True))
        model.export(str(directory / (a["id"] + ".step")))
        print(a["id"], len(a["parts"]), flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("layout", choices=("base", "glass", "oak", "expanded"))
    export(parser.parse_args().layout)
