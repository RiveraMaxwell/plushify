// Is the dev server that serves `/__lab/fixtures` up? Scratch check.
const response = await fetch('http://localhost:5199/__lab/fixtures').catch((error) => error)
if (response instanceof Error) console.log(`no dev server on :5199 (${response.message})`)
else console.log(`:5199 → ${response.status}, ${response.ok ? (await response.json()).join(' ') : 'not the fixture route'}`)
