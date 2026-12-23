"""Derive shared Planner, Open Calc and Pile Plan attributes from the curated archive."""
from decimal import Decimal


def pile_plan(read):
    ground = read("ground/foundation")["data"]
    plan, = (v["attributes"]["openaec::foundation::pilePlan"] for v in ground
             if "openaec::foundation::pilePlan" in v["attributes"])
    planned = {v["path"] for v in read("models/foundation")["data"]
               if v["attributes"].get("openaec::pile", {}).get("status") == "planned"}
    loads = plan["loads"]
    if (plan["status"] != "synthetic-integration-test" or len(loads) != 36
            or len(planned) != 36 or planned != {p["element"] for p in loads}):
        raise ValueError("Unexpected Beatrix pile plan or IFC membership")
    children = {}
    yield dict(path="/project", children=dict(pilePlan="/pile-plan"))
    yield dict(path="/pile-plan", children=children, attributes={
        "openaec::label": "Palenplan · fictief",
        "openaec::foundation::pilePlan": dict(variantId="beatrix-example"),
        "openaec::project::units": dict(coordinates="mm", pileSize="mm", levels="m", force="kN", costs="EUR"),
    })
    # Contribute to the existing IfcPile paths. Keep the 3D geometry in model.ifcx.
    for load in loads:
        number = load["number"]
        point = f"/pile-plan/load-{number}"
        children[f"load-{number}"] = point
        children[f"pile-{number}"] = load["element"]
        yield dict(path=point, attributes={
            "openaec::label": f"Belastingpunt {number}",
            "openaec::foundation::loadPoint": dict(number=number, x=load["xMm"], y=load["yMm"],
                                                  fed=load["designLoadKn"]),
        })
        yield dict(path=load["element"], attributes={
            "openaec::foundation::pile": dict(loadPoint=point, pileNumber=f"P{number}",
                                             pileSize=load["diameterMm"], tipLevel=load["tipNapM"]),
        })
    for cpt in plan["cpts"]:
        number = cpt["number"]
        path = f"/pile-plan/cpt-{number}"
        children[f"cpt-{number}"] = path
        yield dict(path=path, attributes={
            "openaec::label": f"Sondering {number} · indicatief",
            "openaec::cpt": dict(number=number, x=cpt["xMm"], y=cpt["yMm"]),
        })


def layers(read, uri):
    tasks = read("planning/work-packages")["data"]
    quantities = read("quantities/elements")["data"]
    items = read("cost/estimates")["data"]

    def targets(attrs, relation):
        links = attrs.pop("openaec::links")
        if not links or any(e["relation"] != relation for e in links):
            raise ValueError(relation)
        return [e["target"] for e in links]

    work = []
    sequences = []
    by_element = {}
    floors = {"ground": "Begane grond", "first": "Eerste verdieping",
              "roof": "Dak", "upper-roof": "Hoog dak"}
    for task in tasks:
        attrs = task["attributes"]
        floor, category = attrs["openaec::label"].split(" · ")
        name = f"{floors[floor]} · {category}"
        attrs["openaec::label"] = name
        activity = attrs["openaec::planning::activity"]
        if activity.pop("status") != "example":
            raise ValueError("Expected illustrative activities")
        activity.update(name=name, predefinedType="CONSTRUCTION")
        previous = activity.pop("predecessor", None)
        if previous:
            # The archived example only records a predecessor. Model the five
            # non-overlapping monthly transitions as finish-to-start.
            if not any(t["path"] == previous and
                       t["attributes"]["openaec::planning::activity"]["endExclusive"] <= activity["start"]
                       for t in tasks):
                raise ValueError(f"Unexpected predecessor {previous}")
            sequences.append(dict(path=task["path"] + "/sequence", attributes={
                "openaec::planning::sequence": dict(
                    relatingProcess=previous, relatedProcess=task["path"], sequenceType="FINISH_START")
            }))
        path = task["path"].replace("/planning/", "/work/")
        elements = targets(attrs, "schedules")
        for element in elements:
            if element in by_element:
                raise ValueError(f"Ambiguous work for {element}")
            by_element[element] = path
        work.append(dict(path=path, attributes={"openaec::work": dict(name=name, elements=elements)}))
        attrs["openaec::work::reference"] = [dict(work=path)]

    quantities_by_path = {}
    for node in quantities:
        attrs = node["attributes"]
        element, = targets(attrs, "quantifies")
        quantity = attrs["openaec::quantity"]
        quantity["element"] = element
        quantities_by_path[node["path"]] = quantity

    schedule = dict(path="/estimates", attributes={
        "openaec::label": "Beatrix · Voorbeeldbegroting",
        "openaec::calc::schedule": dict(status="draft", kind="budget", currency="EUR"),
    }, children={})
    priced = set()
    for i, item in enumerate(items):
        attrs = item["attributes"]
        element, = targets(attrs, "costs")
        cost = attrs["openaec::cost::estimateItem"]
        quantity = quantities_by_path[cost["quantity"]]
        if (quantity["element"] != element or cost["currency"] != "EUR"
                or cost["unit"] != "EUR/" + quantity["unit"] or cost["status"] != "example"):
            raise ValueError(item["path"])
        # Preserve the source amount, including per-line rounding.
        attrs["openaec::calc::estimateLine"] = dict(
            kind="item", sortOrder=i, unit=quantity["unit"], quantity=quantity["value"])
        attrs["openaec::calc::price"] = dict(unitPrice=cost["rate"], total=cost["total"])
        attrs["openaec::work::reference"] = [dict(work=by_element[element], elements=[element])]
        schedule["children"][f"item-{i}"] = item["path"]
        priced.add(element)

    total = sum(Decimal(str(e["attributes"]["openaec::cost::estimateItem"]["total"])) for e in items)
    if (len(work), len(quantities), len(items), len(priced), total) != (
            22, 2746, 2703, 2703, Decimal("397443.12")) or priced != by_element.keys():
        raise ValueError("Unexpected Beatrix coverage or illustrative costs")

    if len(sequences) != 5:
        raise ValueError("Unexpected number of planning dependencies")
    # Each optional discipline contributes its own child, so disabling the
    # layer removes the membership as well as the data. The source has no
    # working calendar, so this is a grouping node, not a Planner workplan.
    planning = [
        dict(path="/project", children=dict(planning="/planning")),
        dict(path="/planning", attributes={"openaec::label": "Voorbeeldplanning"},
             children={task["path"].split("/")[-1]: task["path"] for task in tasks}),
        *tasks, *sequences,
    ]
    budget = [dict(path="/project", children=dict(budget="/estimates")), schedule, *items]
    for name, nodes in [("work", work), ("planning", planning), ("quantities", quantities),
                        ("budget", budget), ("piles", list(pile_plan(read)))]:
        header = dict(id="urn:openaec:beatrix:" + name, ifcxVersion="ifcx_alpha", dataVersion="1",
                      author="OpenAEC Foundation", timestamp="2026-12-23T00:00:00Z")
        yield f"{name}.ifcx", dict(
            header=header, imports=[dict(uri=uri)], schemas={}, data=nodes)
