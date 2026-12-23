"""Runs all steps in the current folder, or those from the named one on:  python ../map/make.py [step]"""
import os, subprocess, sys, time

STEPS = "fetch rasters river cover houses dress trees landmarks bridges lines relief walls pack".split()
here = os.path.dirname(os.path.abspath(__file__))
for step in STEPS[STEPS.index(sys.argv[1]) if len(sys.argv) > 1 else 0 :]:
    t = time.time()
    print("==", step, flush=True)
    subprocess.run([sys.executable, os.path.join(here, step + ".py")], check=True)
    print(f"   {time.time() - t:.0f} s", flush=True)
