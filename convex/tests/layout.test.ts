// Checks the layout README.md describes, and that its map names every file.
import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vite-plus/test'

type Module = Record<string, unknown>

const api = import.meta.glob<Module>('../api/**/*.ts', { eager: true })
const model = import.meta.glob<Module>('../model/**/*.ts', { eager: true })
const lib = import.meta.glob<Module>('../lib/**/*.ts', { eager: true })

const convexDir = new URL('../', import.meta.url)

/** What the root may hold: the folders, and the files Convex reads there. */
const ROOT = [
  '_generated',
  'api',
  'model',
  'lib',
  'tests',
  'README.md',
  'tsconfig.json',
  'schema.ts',
  'convex.config.ts',
  'auth.ts',
  'auth.config.ts',
  'http.ts',
  'crons.ts',
]

/** A query, mutation, action or HTTP action Convex would register. */
function isRegistered(
  value: unknown,
): value is { isPublic?: boolean; isInternal?: boolean } {
  return (
    typeof value === 'function' &&
    ('isQuery' in value ||
      'isMutation' in value ||
      'isAction' in value ||
      'isHttp' in value)
  )
}

/** A glob key as a path from convex/ without its extension: `model/gifts`. */
function pathOf(key: string) {
  return key.replace(/^\.\.\//, '').replace(/\.ts$/, '')
}

/** The `…Api` objects a module exports. */
function apiObjects(module: Module) {
  return Object.entries(module).filter(([name]) => name.endsWith('Api'))
}

/** Every file in a folder of convex/, as a path from convex/. */
function filesIn(folder: string) {
  return readdirSync(new URL(`${folder}/`, convexDir), {
    recursive: true,
    encoding: 'utf8',
  })
    .map((file) => `${folder}/${file.replaceAll('\\', '/')}`)
    .filter((file) => /\.\w+$/.test(file))
}

describe('the root', () => {
  it('keeps only the files Convex reads from there', () => {
    const extra = readdirSync(convexDir).filter((name) => !ROOT.includes(name))
    expect(extra).toEqual([])
  })
})

describe('api/', () => {
  it.each(Object.entries(api))(
    '%s only re-exports the …Api object of the model/ file at its path',
    (key, module) => {
      const twin = `../${pathOf(key).replace(/^api\//, 'model/')}.ts`
      expect(Object.keys(model)).toContain(twin)
      const objects = apiObjects(model[twin])
      expect(objects).toHaveLength(1)
      const object = objects[0][1] as Module
      expect(Object.keys(module).sort()).toEqual(Object.keys(object).sort())
      for (const name of Object.keys(module)) {
        expect(module[name], name).toBe(object[name])
      }
    },
  )
})

describe('model/', () => {
  it.each(Object.entries(model))(
    '%s exports public functions only inside one …Api object',
    (key, module) => {
      const objects = apiObjects(module)
      expect(objects.length).toBeLessThanOrEqual(1)
      for (const [, object] of objects) {
        for (const [name, fn] of Object.entries(object as Module)) {
          expect(isRegistered(fn) && fn.isPublic, name).toBe(true)
        }
        const twin = `../${pathOf(key).replace(/^model\//, 'api/')}.ts`
        expect(Object.keys(api)).toContain(twin)
      }
      for (const [name, value] of Object.entries(module)) {
        if (isRegistered(value)) expect(value.isInternal, name).toBe(true)
      }
    },
  )
})

describe('lib/', () => {
  it.each(Object.entries(lib))('%s registers no functions', (_key, module) => {
    const functions = Object.keys(module).filter((name) =>
      isRegistered(module[name]),
    )
    expect(functions).toEqual([])
  })
})

describe('tests/', () => {
  it('has two dots in every file name, so Convex never deploys one', () => {
    const deployable = filesIn('tests').filter(
      (file) => file.split('.').length < 3,
    )
    expect(deployable).toEqual([])
  })
})

describe('the map in README.md', () => {
  const readme = readFileSync(new URL('README.md', convexDir), 'utf8')
  const root = readdirSync(convexDir).filter((name) => name.endsWith('.ts'))
  const files = [
    ...root,
    ...filesIn('api'),
    ...filesIn('model'),
    ...filesIn('lib'),
    ...filesIn('tests'),
  ]

  it.each(files)('names %s', (file) => {
    expect(readme).toContain(`\`${file}\``)
  })
})
