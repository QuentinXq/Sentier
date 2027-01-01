"""Une base PostgreSQL et le serveur de comptes, jetables, pour les essais."""
import glob, os, shutil, subprocess, sys, tempfile, time, urllib.request
B = sorted(glob.glob('/usr/lib/postgresql/*/bin'))[-1]
class Banc:
    def __init__(s, port=8790, pg=5477):
        s.d = tempfile.mkdtemp(prefix='neve-pg-'); os.chmod(s.d, 0o700); s.u = []
        if os.geteuid() == 0: shutil.chown(s.d, 'postgres'); s.u = ['runuser', '-u', 'postgres', '--']
        r = lambda *a: subprocess.run([*s.u, *a], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, cwd='/tmp')
        r(B + '/initdb', '-D', s.d + '/b', '-A', 'trust', '-U', 'neve', '-E', 'UTF8', '--no-sync'); r(B + '/pg_ctl', '-D', s.d + '/b', '-w', '-o', f'-p {pg} -k /tmp -h 127.0.0.1 -F', '-l', s.d + '/j', 'start')
        s.dsn = f'host=127.0.0.1 port={pg} user=neve dbname=postgres'; s.port = port; s.poste = tempfile.mktemp(prefix='neve-courrier-'); open(s.poste, 'w').close(); s.p = None; s.lance()
    def lance(s):
        if s.p: s.p.terminate(); s.p.wait()
        s.p = subprocess.Popen([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'serveur', 'comptes.py')], env={**os.environ, 'NEVE_BASE': s.dsn, 'NEVE_SECRET': 'x' * 40, 'NEVE_ESSAI': s.poste, 'NEVE_PORT': str(s.port)})
        for _ in range(60):
            try: urllib.request.urlopen(f'http://127.0.0.1:{s.port}/v1/compte/sante', timeout=2).read(); return
            except OSError: time.sleep(.25)
        raise SystemExit('le serveur ne démarre pas')
    def fin(s):
        s.p.terminate(); subprocess.run([*s.u, B + '/pg_ctl', '-D', s.d + '/b', '-m', 'immediate', 'stop'], stdout=subprocess.DEVNULL, cwd='/tmp'); shutil.rmtree(s.d, ignore_errors=True)
