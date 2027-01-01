import sys,os,subprocess
D=sys.argv[1]
for c in (['acces.py',D,'x'],['fiabilite.py',D,'x'],['alertes.py',D]):
    r=subprocess.run(['python','-u',*c],capture_output=True,text=True); print(c[0],r.returncode,r.stdout[-6000:],r.stderr[-1500:])
