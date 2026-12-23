import sys,os,traceback,runpy
f=sys.argv[1]; sys.argv=sys.argv[1:]
sys.path.insert(0,'.')
c=0
try: runpy.run_path(f,run_name='__main__')
except SystemExit as e: c=e.code or 0
except BaseException: traceback.print_exc(); c=1
sys.stdout.flush(); sys.stderr.flush(); os._exit(c)
