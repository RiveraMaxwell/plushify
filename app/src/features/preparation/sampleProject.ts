// Sample project entry points.
// The mesh ships as a static asset at /samples/sample-plush.obj: a nine-piece plush cut-out
// template (body, head, two ears, two arms, two legs, tail) whose pieces are domed discs laid out
// side by side, each one UV island. Served like /credits/credits.json instead of being embedded so
// the JS bundle stays lean. It must carry a UV map — processObj rejects face corners without `v/vt`
// and derives pattern pieces from UV islands — so sampleProject.test.ts parses the real file.
export const SAMPLE_OBJ_URL = '/samples/sample-plush.obj'
export const SAMPLE_OBJ_FILE_NAME = 'sample-plush.obj'

export function sampleProjectName(): string {
  return 'Sample plush'
}
