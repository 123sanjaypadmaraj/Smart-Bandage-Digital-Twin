"""Regenerate src/twin3d/characterize.fixture.json from the Python bandage twin.

Run from the Smart Sense repository root (the folder containing digital_twin/):
    python -B path/to/make_design_fixture.py > characterize.fixture.json
"""
import json
import math
import sys
from concurrent.futures import ProcessPoolExecutor
from dataclasses import replace

sys.path.insert(0, ".")
from digital_twin.bandage.analysis import characterize  # noqa: E402
from digital_twin.bandage.design import LayerSpec, standard_design  # noqa: E402

# gel um, pad um, membrane um (0 = none), area mm2, Kd nM, sample s, battery mAh, ADC bits, AFE noise nA
CASES = {
    "standard": (80, 200, 30, 1.0, 100, 30, 50, 12, 0.8),
    "low_power": (80, 200, 30, 1.0, 100, 300, 30, 12, 0.8),
    "fast_response": (40, 100, 30, 2.0, 100, 15, 50, 12, 0.8),
    "thick": (150, 300, 60, 2.0, 50, 60, 100, 10, 1.6),
    "thin": (20, 60, 0, 0.5, 300, 10, 20, 16, 0.4),
}


def run(item):
    name, (gel, pad, mem, area, kd, every, cap, bits, noise) = item
    d = standard_design()
    membrane = LayerSpec("antifouling_membrane", mem, 40.0, 40.0) if mem else None
    els = []
    for e in d.electrodes:
        e = replace(e, membrane=membrane if e.analyte != "pH" else None)
        if e.analyte == "pathogen_marker":
            e = replace(e, area_mm2=area, transducer=replace(e.transducer, kd_nM=float(kd)))
        els.append(e)
    layers = (replace(d.layers[0], thickness_um=float(gel)), replace(d.layers[1], thickness_um=float(pad)))
    if name == "fast_response":
        layers = (replace(layers[0], hydration_tau_s=300.0), replace(layers[1], hydration_tau_s=900.0))
    d = replace(d, name=name, layers=layers, electrodes=tuple(els), sample_interval_s=float(every),
                power=replace(d.power, capacity_mAh=float(cap)),
                electronics=replace(d.electronics, adc_bits=bits, noise_nA_rms=noise))
    r = characterize(d)
    return name, {
        "input": dict(gelUm=gel, padUm=pad, membraneUm=mem, areaMm2=area, kdNm=kd, sampleS=every,
                      batteryMah=cap, adcBits=bits, noiseNa=noise),
        "batteryH": r.battery_life_h,
        "channels": {c.analyte: dict(sensitivity=c.sensitivity_au_per_unit, noise=c.noise_au_rms, lod=c.lod,
                                     t90=c.t90_s, wearH=None if math.isinf(c.wear_life_h) else c.wear_life_h)
                     for c in r.channels},
    }


if __name__ == "__main__":
    with ProcessPoolExecutor(3) as ex:
        json.dump(dict(ex.map(run, CASES.items())), sys.stdout, indent=1)
