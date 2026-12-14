"""A3 coordinated service plans and room sheets from the checked model."""
from importlib import import_module
from math import sin, cos, degrees
from pathlib import Path
import sys

from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import A3, landscape
from reportlab.lib.utils import simpleSplit
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen.canvas import Canvas

io = import_module("export-house-services")
for name, path in [("R", "open-sans/OpenSans-Regular"), ("B", "open-sans/OpenSans-Semibold"),
                   ("T", "liberation/LiberationSerif-Regular")]:
    pdfmetrics.registerFont(TTFont(name, "/usr/share/fonts/truetype/"+path+".ttf"))

W, H = landscape(A3)
ink, teal, grey, light, white = "#173731", "#176E62", "#53706C", "#E4ECE7", "#FFFFFF"
paper, wood, line = "#FCFAF5", "#BD8552", "#CED8D4"
colors = {"S": "#006B9C", "R": "#C95526", "D": "#8849A0"}
rust = colors["R"]
mm = 72 / 25.4


def text(x, y, s, size=11, face="R", color=ink, align=0):
    c.setFillColor(HexColor(color))
    c.setFont(face, size)
    [c.drawString, c.drawCentredString, c.drawRightString][align](x, y, str(s))


def para(x, y, width, s, size=11, color=grey):
    for row in simpleSplit(s, "R", size, width):
        text(x, y, row, size, "R", color)
        y -= size * 1.44
    return y


def box(x, y, w, h, fill):
    c.setFillColor(HexColor(fill))
    c.rect(x, y, w, h, stroke=0, fill=1)


def chain(points, col=line, weight=.6, fill=None):
    c.setStrokeColor(HexColor(col))
    c.setLineWidth(weight)
    path = c.beginPath()
    path.moveTo(*points[0])
    for point in points[1:]:
        path.lineTo(*point)
    if fill:
        path.close()
        c.setFillColor(HexColor(fill))
    c.drawPath(path, stroke=1, fill=bool(fill))


def dot(x, y, r, col, edge=None):
    c.setFillColor(HexColor(col))
    if edge:
        c.setStrokeColor(HexColor(edge))
        c.setLineWidth(.65)
    c.circle(x, y, r, stroke=bool(edge), fill=1)


def start(number, title, tag, subtitle):
    box(0, 0, W, H, paper)
    text(35, 798, "REITWEG 25     /     BUILDING SERVICES      •      "+variant.upper(), 11, "B", teal)
    text(W-35, 798, tag.upper(), 11, "B", teal, 2)
    text(34, 750, title, 36, "T")
    text(36, 725, subtitle, 12, "R", grey)
    chain([(35, 711), (W-35, 711)])
    chain([(35, 44), (W-35, 44)])
    text(35, 24, "P01     /     DESIGN STUDY     •     Model coordinates only. Verify against a measured survey before detailing. No drilling or procurement release.", 10, "B", grey)
    text(W-35, 24, "A3    /    "+number, 12, "B", ink, 2)
    c.bookmarkPage(number)
    c.addOutlineEntry(number+"   "+title, number)


def label(x, y, s, col=teal):
    text(x, y, s.upper(), 10.5, "B", col)


def legend(x, y):
    for i, k in enumerate(["Supply", "Return", "Drain", "Access"]):
        xx = x+i*94
        chain([(xx, y+3), (xx+16, y+3)], colors.get(k[0], teal), 2)
        text(xx+22, y, k, 10, "B", grey)


def plan(bounds, centre, scale, level, unit=None):
    x, y, w, h = bounds
    cx, cz = centre
    s = 1000 * mm / scale

    def xy(X, Z):
        return x+w/2+(X-cx)*s, y+h/2-(Z-cz)*s

    def inside(X, Z, pad=0):
        a, b = xy(X, Z)
        return x-pad <= a < x+w+pad and y-pad <= b < y+h+pad

    def rect(X, Z, width, depth, angle, col, background, weight=.45):
        chain([xy(a, b) for a, b in io.outline(X, Z, width, depth, angle)], col, weight, background)

    box(x, y, w, h, white)
    c.saveState()
    path = c.beginPath()
    path.rect(x, y, w, h)
    c.clipPath(path, stroke=0)
    if level == "upper":
        # The upper plan is a cutaway. Give the roof extents as orientation.
        c.setDash([3, 3])
        for X, Z, width, depth, rotation in geometry:
            pts = [xy(a, b) for a, b in io.outline(X, Z, width, depth, rotation)]
            chain(pts+[pts[0]], "#96AAA1", .75)
        c.setDash([])
    for o in sorted(building, key=lambda b: (b["wall"], -b["w"]*b["d"])):
        if level and o["level"] != level:
            continue
        if not inside(o["x"], o["z"], s*max(o["w"], o["d"])):
            continue
        if o["wall"]:
            col, bg = "#546862", "#8DA099"
        elif (max(o["w"], o["d"]) < (.23 if unit else .50) and o["h"] < 1.5) or o["h"] < .06 or (o["h"] < .25 and min(o["w"], o["d"]) > 2):
            continue
        else:
            col, bg = "#CDD2C8", "#F5F4EE"
        rect(o["x"], o["z"], o["w"], o["d"], o["angle"], col, bg)
    for u in units:
        if level and u["floor"] != level:
            continue
        a = u["angle"]
        X, _, Z = u["center"]
        if not inside(X, Z, 1.6*s):
            continue
        rect(X+.565*sin(a), Z+.565*cos(a), u["width"], .75, a, teal, "#E2F2EB")
        rect(X, Z, u["width"], .38, a, ink, "#B98D61" if u == unit else "#639889", .9)
    for chase in net["chases"]:
        if level == ("upper" if chase["y"] > 3 else "ground"):
            rect(chase["x"], chase["z"], chase["w"], chase["d"], 0, rust, "#F6C487", .8)
    for p in net["pipes"]:
        if unit and unit["id"] not in p["users"]:
            continue
        side = p["side"]
        pts = [xy(v[0], v[2]) for v in p["path"]]
        col = colors[side]
        if not unit and level == "upper" and not any(v[1] >= 3 for v in p["path"]):
            continue
        if side == "S":
            c.setDash([])
        elif side == "R":
            # Common water axes are drawn at two elevations.
            c.setDash([4, 4])
        else:
            c.setDash([1.7, 1.4])
        chain(pts, col, 1.6 if unit else 1.15)
        c.setDash([])
        if unit and p["id"].split("-", 1)[1] == unit["id"]:
            pt = pts[0] if side == "D" else pts[-1]
            dot(*pt, max(1.7, (p["outside"]+2*p["insulation"])*mm/(2*scale)), col)
    for item in scan["holes"]:
        if unit and item["id"].split("-", 1)[1] == unit["id"]:
            X, _, Z = item["at"]
            dot(*xy(X, Z), item["od"]*s/2+2, paper, rust)
            dot(*xy(X, Z), item["od"]*s/2, colors[item["id"][0]])
    if level == "ground" and not unit:
        for id_, v in enumerate(["dining", "entry"]):
            u = next(u for u in units if u["id"] == v)
            a, b = xy(u["x"], u["z"])
            dx, dy = (-46, -20) if id_ == 0 else (-15, 32)
            chain([(a, b), (a+dx, b+dy)], rust, 1)
            dot(a+dx, b+dy, 9, rust)
            text(a+dx, b+dy-3, "A" if id_ == 0 else "B", 10, "B", white, 1)
    for i, u in enumerate(units):
        X, _, Z = u["center"]
        if level and u["floor"] != level or unit and unit != u:
            continue
        tx, ty = xy(X, Z)
        d = 23 if unit else 12
        ex, ey = tx+d*sin(u["angle"]), ty-d*cos(u["angle"])
        chain([(tx, ty), (ex, ey)], ink)
        dot(ex, ey, 11 if unit else 8.3, ink)
        text(ex, ey-3, f"{i+1:02d}", 9 if unit else 8, "B", white, 1)
    c.restoreState()
    # Print calibration bar on every plan.
    length = 1 if unit else 5
    box(x+9, y+8, length*s+38, 21, white)
    chain([(x+16, y+16), (x+16+length*s, y+16)], ink, 1.6)
    for i in (0, length):
        chain([(x+16+i*s, y+14), (x+16+i*s, y+20)], ink, 1)
    text(x+20+length*s, y+13, f"{length} m", 9, "B")
    text(x+w-10, y+14, f"PLAN   1 : {scale}   /   +Y UP", 9, "B", grey, 2)


def head(x, y, pairs):
    for dx, value in pairs:
        text(x+dx, y, value, 9.4, "B", grey)


def index():
    start("M00", "Cooling inside the joinery", "01    /    Design decision",
          "Ground-source reference    •    70°F overnight and 75°F by day    •    Full air duty during radiant lockout    •    Closed glazing with shading")
    plan((35, 67, 608, 620), (-10, 2.8), 175, "ground")
    x = 670
    label(x, 672, "Distribution over the ground plan")
    legend(x, 646)
    a = net["peakFlow"]
    for j, (desc, value) in enumerate([
        ("Net room peak", f'{net["roomPeak"]/1000:.1f} kW'), ("Gross coil peak", f'{a*.005815:.1f} kW'),
        ("Peak water", f'{a/1000:.2f} m³/h'), ("Index pressure", f'{net["head"]/1000:.1f} kPa')]):
        X, Y = x+243*(j%2), 563-79*(j//2)
        box(X, Y, 234, 70, light)
        text(X+13, Y+47, desc, 11, "B", grey)
        text(X+12, Y+13, value, 26, "T")
    lengths = [sum(p["length"] for p in net["pipes"] if p["side"] == side) for side in "SRD"]
    crit = next(u["name"] for u in units if u["id"] == net["critical"])
    y = 452
    for title, body in [
        ("01    /    Confirm the route first",
         f'{len(units)} proposed cabinets. Water runs total {sum(lengths[:2]):.1f} m plus {lengths[2]:.1f} m of drainage. The guest wing needs a 53.6 m one-way connection, including the buried diversion. Trace services and trial-pit the foundation crossings.'),
        ("02    /    Protect the structure and finishes",
         f'{len(scan["holes"])} pipe crossings require review. These are individual axes, not core locations. Alter the dining bench (A) and two entry storage assemblies (B). Check wall heating, timber, fire separation and the guest stair before opening finishes.'),
        ("03    /    Test one bedroom before repetition",
         "Build and measure the west bedroom section first. Confirm air throw, pressure, moisture removal, access and 25 dB(A) at the pillow. Prove waste levels, especially in the cellar. The acoustic and wet-coil duties are open."),
        ("04    /    Size the plant at the interfaces",
         f'{crit} sets the circuit pressure screen, excluding plant and final fittings. Reprice the custom work. Retain the boiler decision until measured winter duty, domestic hot water and emitter temperatures are available.')]:
        label(x, y, title)
        y = para(x, y-20, 475, body, 11.3)-22
    c.showPage()


def table():
    start("M01", "Terminal register", "02    /    Room schedule",
          "All dimensions in mm. Water at 6 / 11°C. Air and water entries are individual maxima. The simultaneous house peak is lower than their sum.")
    columns = [0, 36, 207, 294, 382, 455, 522, 608, 700, 770, 850, 934, 1014]
    names = ["No.", "Zone", "Storey", "W × H × D", "Room W", "Coil W", "Air m³/h", "Night m³/h", "Water L/h", "S + R m", "Drain m", "kPa", "Circuits"]
    head(44, 677, zip(columns, names))
    for i, u in enumerate(units):
        y = 647-24*i
        if not i%2:
            box(35, y-7, W-70, 24, light)
        fields = [f"{i+1:02d}", u["name"], u["floor"].title(), f'{round(u["width"]*1000)}×690×380',
                  *[round(u[k]) for k in ["roomPeak", "coil", "air", "night", "water"]],
                  f'{u["length"]:.1f}', f'{u["drainLength"]:.1f}', f'{u["head"]/1000:.1f}', f'{u["circuits"]} × Ø{u["tubeOD"]}']
        for j, (x, s) in enumerate(zip(columns, fields)):
            text(x+44, y, s, 10.4, "B" if j <= 1 else "R")
    para(38, 103, W-85, "Pressure includes supply, return, trial coil and 20 kPa for valve authority. The flow through each shared section is the peak simultaneous hourly sum. Allow separately for heat exchanger, strainers, balancing, actual fitting losses and equipment selections. See the individual schedules for branch diameters, insulation and interface coordinates.")
    c.showPage()


def elevations(u):
    width = round(u["width"]*1000)
    # Two aligned elevations. Orient as seen standing in the room.
    scale = 20 if width > 1620 else 12.5 if width > 1290 else 10
    k = mm/scale
    left = -170 if u["hand"] > 0 else 170-width
    X = 853-width*k/2
    for y, face in [(463, True), (225, False)]:
        title = "Room side" if face else "Inside   /   grille and filter removed"
        label(570, y+200, title)
        text(W-35, y+200, f"1 : {scale}", 10, "B", teal, 2)
        y += (194-690*k)/2
        box(X, y, width*k, 690*k, "#332F27" if face else white)
        for b in u["bill"]:
            key = b["key"]
            if key.startswith("Oak") != face or key == "Filter":
                continue
            x0, y0, z0 = b["center"]
            w, h, d = b["size"]
            x, yy = X+(x0-left)*k, y+y0*k
            if key in ["Cross bend", "Bend"]:
                horizontal = key == "Cross bend"
                r = 11 if horizontal else 12.7
                chain([(x+u["hand"]*b["turn"]*r*k*sin(j*.15708), yy+(0 if horizontal else r*k*cos(j*.15708))) for j in range(21)], b["finish"], k*w)
            elif key != "Rotor":
                box(x-w*k/2, yy-h*k/2, w*k, h*k, b["finish"])
        if face:
            for a in (X, X+width*k):
                chain([(a, y-16), (a, y-4)], ink)
            chain([(X, y-10), (X+width*k, y-10)], ink)
            box(832, y-18, 42, 14, paper)
            text(853, y-14, width, 10, "B", ink, 1)
            chain([(X-6, y), (X-6, y+690*k)], ink)
            text(X-12, y+345*k-4, "690", 10, "B", ink, 2)
            text(X+width*k+10, y+345*k-4, "D 380", 10, "B", ink)
    return scale


def room(i, u):
    num = f"{i+1:02d}"
    tag = u["id"]
    pipes = [p for p in net["pipes"] if tag in p["users"]]
    water = next(p for p in pipes if p["id"] == "S-"+tag)
    start("T"+num, u["name"], "FC-"+tag+"     /     "+u["floor"]+"     /     "+num,
          u["location"]+"     •     "+str(round(u["width"]*1000))+" × 690 × 380 mm     •     "+str(round(u["air"]))+" m³/h     •     "+str(round(u["water"]))+" L/h")
    label(35, 677, "Position & connected route")
    legend(168, 654)
    x, y, z = u["center"]
    plan((35, 293, 495, 344), (x+.82*sin(u["angle"]), z+.82*cos(u["angle"])), 50, u["floor"], u)
    coords = io.cad((u["x"], u["y"], u["z"]))
    label(35, 267, "Valve bay datum    /    mm")
    text(35, 246, f"X  {coords[0]:,.0f}     Y  {coords[1]:,.0f}     Z  {coords[2]:,.0f}     •     {degrees(u['angle']):.1f}°     •     {'Right' if u['hand']==1 else 'Left'} air section", 12, "B")
    text(35, 226, "Front zone 750 mm clear. Orange rings mark candidate penetrations.", 10.3, "R", grey)
    elevations(u)
    chain([(35, 204), (W-35, 204)])
    blocks = [
        ("Coil & air path", f'{u["roomPeak"]:.0f} W net room load. Allow {u["coil"]:.0f} W gross, {u["reheat"]:.0f} W peak trim. Select {u["fans"]} fan bays, each {u["air"]/u["fans"]:.0f} m³/h at 120 Pa trial pressure. Supply {u["outletSpeed"]:.2f} m/s, return {u["inletSpeed"]:.2f} m/s. Prove {u["leaving"]:.1f}°C minimum off-coil air and sound at {u["night"]:.0f} m³/h overnight.'),
        ("Water & drainage", f'{u["circuits"]} × {u["coilLength"]:.1f} m of Ø{u["tubeOD"]} coil tube. Branch Ø{water["outside"]} + {water["insulation"]} mm insulation. Supply and return total {u["length"]:.1f} m. Allow {u["head"]/1000:.1f} kPa including {u["coilLoss"]/1000:.1f} kPa coil. Ø32 drain to collector or waste, {u["drainLength"]:.1f} m total. Peak condensate {u["litres"]:.2f} L/h.'),
        ("Hold for survey", u["check"]+" "+("The coil approach is under 2 K. Confirm a separate drying strategy or change the water and air selection." if u["leaving"] < 8 else "Confirm the wall build-up, power, controls, fixings and a trapped waste connection. Manufacturer selection outstanding."))]
    for j, (title, body) in enumerate(blocks):
        x = 35+j*380
        label(x, 179, title, rust if j == 2 else teal)
        para(x, 155, 345, body, 11)
    c.showPage()


def risers():
    start("M03", "Enclosures & ceiling offsets", "04    /    Builders’ work",
          "Upper cutaway with dashed roof edges. Orange outlines mark enclosures at this level. All enclosures are 260 mm deep with 15 mm removable faces.")
    plan((35, 78, 582, 610), (-10, 2.8), 175, "upper")
    label(644, 678, "Vertical enclosures    /    CAD mm")
    cols = [0, 120, 188, 254, 322, 379, 440]
    head(644, 650, zip(cols, ["Station", "X", "Y", "Bottom", "Top", "Width", "Height"]))
    for i, v in enumerate(net["chases"]):
        y = 625-20*i
        if not i%2:
            box(636, y-6, 515, 20, light)
        values = [v["id"], v["x"], -v["z"], v["y"]-v["h"]/2, v["y"]+v["h"]/2, v["w"], v["h"]]
        for j, a in enumerate(values):
            text(644+cols[j], y, a if j == 0 else round(a*1000), 10, "B" if j == 0 else "R")
    label(644, 268, "Confirm enclosure ends and access", rust)
    y = para(644, 247, 500, "Turn above the ground floor at the east bedroom, gallery, south bath and guest bedroom. Allow a local removable soffit down to about +2.38 m. In the garage, check tracks, vehicle clearance and fire stopping. Confirm an access route for valves and cleanouts.")
    y = para(644, y-12, 500, "At the breakfast area, align the new oak enclosure with the inner post using a return panel. Keep the original timber intact. Carry the west bedroom drop at the kitchen cabinet end. Check the guest shower against both the inclined ceiling and basin before detailing.")
    para(644, y-12, 500, "Do not assume the residual clearance in the shared bathroom or guest shower can absorb installation tolerances. Measure the rooms and mock up the withdrawal path.")
    c.showPage()


def basement():
    start("M04", "Routes below the living floors", "05    /    Plant interfaces",
          "The plan shows the full network projected over the basement. Read the CSV coordinates for levels, vertical offsets and the guest ceiling distribution.")
    plan((35, 67, 608, 620), (-10, 2.8), 175, "basement")
    legend(666, 672)
    label(666, 626, "Main basement    /    spine section")
    s = 1000*mm/8
    def ordinate(v):
        return 590+v*s
    box(664, 590, 469, 14, "#8A9D93")
    for xx, tube, height, diameter, title in [(722, "S", -.098, 92, "S   −98"), (722, "R", -.224, 92, "R   −224"), (722-.205*s, "D", -.49, 58, "D   −490"), (722+.205*s, "D", -.49, 58, "D   −490")]:
        y = ordinate(height)
        dot(xx+65, y, s*diameter/2000, light, colors[tube])
        dot(xx+65, y, s*(diameter/2-(9 if tube=="D" else 25))/1000, colors[tube])
        if xx >= 722:
            chain([(xx+65+s*diameter/2000, y), (950, y)], colors[tube])
            text(965, y-4, title+" mm", 11, "B", colors[tube])
    text(667, 387, "1 : 8     /     Z levels at the low end of the collectors", 10, "B", grey)
    label(666, 348, "Headroom is a design constraint", rust)
    y = para(666, 325, 482, "At −490 mm, a wrapped Ø40 collector leaves about 1.78 m to the assumed −2.30 m floor, before hangers. The final connection drops lower. Keep these runs over storage and outside circulation. Where this is impossible, relocate the waste points or provide monitored lifts. Hold this route until surveyed.")
    label(666, y-23, "Separate the plant and buried scope")
    y = para(666, y-45, 482, "Supply and return stop at the proposed indoor unions. Prove the north exit, guest foundation entry and the route beneath the link. The drawn copper and insulation axes define service space. Specify a watertight buried carrier, protective casing and a movement detail with the supplier.")
    para(666, y-12, 482, "The gravity collectors end at candidate air gaps. Confirm a trapped waste point below each end, insulation continuity and maintenance access. Do not connect a pan directly to a soil stack.")
    c.showPage()


def routes():
    for page, first in enumerate(range(0, len(net["pipes"]), 29)):
        start(f"R{page+1:02d}", "Line schedule", "DISTRIBUTION    /    "+str(page+1),
              "S supply  •  R return  •  D drain     /     Outside diameter, bore and radial wrap in mm. Run in m. Route coordinates and downstream rooms in the CSV set.")
        columns = [0, 160, 240, 325, 408, 491, 572, 648, 718, 784, 862]
        head(46, 682, zip(columns, ["Section", "OD / ID", "Wrap", "Run", "L/h", "m/s", "Pa/m", "K", "Pa", "Zones", "From / to"]))
        for i, p in enumerate(net["pipes"][first:first+29]):
            y = 657-i*20
            if not i%2:
                box(35, y-6, W-70, 20, light)
            fields = [p["id"], f'{p["outside"]} / {p["bore"]:g}', p["insulation"], f'{p["length"]:.2f}', f'{p["flow"]:.2f}']
            fields.extend(["–"]*4 if p["side"] == "D" else [f'{p["velocity"]:.2f}', round(p["gradient"]), f'{p["fittings"]:.1f}', round(p["loss"])])
            desc = p["note"].split(".")[0]
            if len(desc) > 42:
                desc = desc[:41].rsplit(" ", 1)[0]+"…"
            fields.extend([len(p["users"]), desc])
            for j, (x, s) in enumerate(zip(columns, fields)):
                text(46+x, y, s, 9.6, "B" if not j else "R", ink if j else colors[p["side"]])
        text(35, 62, "K is the sum of trial local resistance coefficients. Drain flow is the sum of connected condensate maxima. Confirm invert, venting, trap and cleaning access on site.", 10, "R", grey)
        c.showPage()


def basis():
    start("M02", "Design basis & open interfaces", "03    /    Verification",
          "Proposed dimensions follow the registered digital house. Sub-millimetre CAD coordinates support file alignment only. Do not set out from these dimensions.")
    sections = [
        ("01   /   Heatwave", "168 hourly steps with a repeated hot week for warm-up. Outside 22–36°C with an 18°C dew point, 94 kPa reference pressure. Room limits 70°F at 22–07 h and 75°F otherwise, 55% RH. Shading assumed. Confirm glass, leakage, outdoor air and weather. Zones group some support rooms. Check transfer paths with doors shut."),
        ("02   /   Air selection", "Use the larger of 9 K sensible cooling and 2 g/kg moisture removal at 1.12 kg/m³. Account for 0.15 W per m³/h fan heat, trial 95% RH off the coil, excess condensation and neutral trim. Allow 30 Pa filter, 55 Pa wet coil, 20 Pa air path and 15 Pa reserve. Select from measured curves with a dirty filter and verify throw and noise. No fan or coil has manufacturer approval."),
        ("03   /   Terminal construction", "18 mm oak outer skin and end access. 170 mm pitch, 130 mm clear throats, 55% return and 60% supply free areas. Four rows of ten passes. Filter sections ≤510 mm. Lift off the front to withdraw. Drawings show tube axes and idealized rotors. Coil fins, seals, frame strength, valve sets, trim element, vibration isolation, condensate safety and electrics need detailed supplier design."),
        ("04   /   Water calculation", "Use 1.163 Wh/L·K at 5 K rise. Size shared segments to concurrent flow. Drawn copper trial schedule, 1.2 m/s and 200 Pa/m caps. Darcy–Weisbach with 1.5 µm roughness and Swamee–Jain turbulent friction. Local losses K × velocity pressure. Coil ceiling 25 kPa. Index estimate sums section peaks and valve allowance. Check pump curve and actual terminal authority."),
        ("05   /   Gravity drainage", "Ø32 and Ø40 trial drains with 9 mm wrap. Horizontal axes fall at least 1%. Verify negative pan pressure, traps, access, cleanouts, air gaps and the receiving inverts. The basement low outlets may need alarmed lifts. Confirm frost protection in unheated routes and an unbroken vapour barrier at every joint."),
        ("06   /   Scope of the fit check", "Oriented case and front clearance against selected static building bounds. Insulated line sweeps checked for proximity. Modeled pitched linings and exposed framing checked. Verify actual timbers, door swings, fixings, union take-outs and overhead access. Confirm reduced headroom under collectors. Trace radiant circuits before any penetration."),
        ("07   /   CAD registration", "World X, Y, Z in mm are viewer X, negative viewer Z and viewer Y. Plan rotation is counterclockwise from X. Terminal datum under the valve bay. S and R geometry runs from the plant unions to each unit. Actual R flow is reversed. Drain paths end at proposed handoffs. Fit the DXF to a surveyed grid before coordination."),
        ("08   /   Boundaries", "The study ends at the indoor plant and waste interfaces. Ground probes, soil balance, passive exchange, winter heat emitters, radiant loops, DHW, pool, gas backup and separate ventilation need independent design. Require an on-site TGA engineer, structural and fire review and an acoustic mock-up before release.")]
    for i, (heading, body) in enumerate(sections):
        x, y = 35+(i//4)*575, 671-(i%4)*156
        label(x, y, heading)
        para(x, y-23, 524, body, 11.6)
    c.showPage()


if __name__ == "__main__":
    for key, variant in [("oak", "Oak Corner"), ("base", "Existing layout")]:
        net, scan, building = [io.data(key+suffix) for suffix in ["", "-scan", "-building"]]
        units = net["units"]
        geometry = [[*v["center"], v["width"], v["length"], v["rotation"]] for v in scan["roofs"]]
        c = Canvas(str(Path(sys.argv[1])/key/"Room-book.pdf"), pagesize=(W, H), pageCompression=1)
        c.setTitle("Reitweg 25   /   "+variant+"   /   Distribution study")
        index()
        table()
        basis()
        risers()
        basement()
        for i, u in enumerate(units):
            room(i, u)
        routes()
        c.save()
