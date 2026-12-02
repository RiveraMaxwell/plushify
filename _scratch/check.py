import subprocess

# Runs a verify command and prints its own output; cmd redirection kept coming back empty.
def run(name, cmd, cwd, keep=None):
    done = subprocess.run(cmd, cwd=cwd, shell=True, capture_output=True, text=True, errors='replace')
    out = (done.stdout or '') + (done.stderr or '')
    if keep:
        out = '\n'.join(line for line in out.splitlines() if keep.lower() in line.lower())
    print('=== %s exit %d' % (name, done.returncode))
    print(out[-8000:])


run('tsc', 'npx tsc --noEmit -p tsconfig.app.json', r'd:\source_code\plushify\app', keep='error TS')
run('vitest', 'npx vitest run --config vitest.config.ts src/features/preview/viewportTools.test.tsx src/features/preview/projectScenes.test.ts src/features/preview/scenePackage.test.ts --reporter=basic', r'd:\source_code\plushify\app')
