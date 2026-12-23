"""Derive shared Planner and Open Calc attributes from the curated archive."""
from decimal import Decimal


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
        dict(path="/beatrix", children=dict(planning="/planning")),
        dict(path="/planning", attributes={"openaec::label": "Voorbeeldplanning"},
             children={task["path"].split("/")[-1]: task["path"] for task in tasks}),
        *tasks, *sequences,
    ]
    budget = [dict(path="/beatrix", children=dict(budget="/estimates")), schedule, *items]
    for name, nodes in [("work", work), ("planning", planning), ("quantities", quantities),
                        ("budget", budget)]:
        header = dict(id="urn:openaec:beatrix:" + name, ifcxVersion="ifcx_alpha", dataVersion="1",
                      author="OpenAEC Foundation", timestamp="2026-12-23T00:00:00Z")
        yield f"{name}.ifcx", dict(
            header=header, imports=[dict(uri=uri)], schemas={}, data=nodes)
