// Put a finished look in place, keeping anything a person added.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { constants, copyFileSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path'

const record = '.company-branding.json'
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
// Git may check the same text out with different line endings.
const digestOf = (name, data) => hash(name.endsWith('.png') ? data : data.toString().replaceAll('\r\n', '\n'))
const info = path => lstatSync(path, { throwIfNoEntry: false })
const fail = message => { throw new Error(message) }
const inside = (root, path) => {
  const name = relative(root, path)
  return !isAbsolute(name) && name !== '..' && !name.startsWith('..' + sep)
}

// Resolve each parent before making the next one. A shared skills folder can be a link.
function skillsIn(root, paths) {
  let path = root
  for (const name of ['.claude', 'skills']) {
    path = join(path, name)
    if (!info(path)) mkdirSync(path)
    if (info(path).isSymbolicLink()) paths.push(path)
    path = realpathSync(path)
    if (!inside(root, path)) fail(`${path} is outside the repository`)
  }
  return path
}

// Before the file list, the hooks were the same for every company except for the plugin id.
function earlier(read, bytes, slug, plugin) {
  const signature = (name, digest) => hash(read(name).replaceAll(`custom:${plugin}:`, 'custom:__PLUGIN__:').replaceAll('\r\n', '\n').replaceAll(`'${plugin}'`, "'__PLUGIN__'")) === digest
  if (!signature('hooks/register.tsx', 'e05e34d72fe7140b6562e256500aa4387cd50dbd0085d9d2eeeb2f1481bee317') ||
      !signature('hooks/look.ts', '31b0316c2bd3fe4adcd9cd04a46cbd0b1e47c1206d279f0d57b09525e760b223') ||
      !signature('types/index.d.ts', '08c69728d82ca3d98a754468cd1a54c1231bc1faf159b247b8f163b9a32d5309')) return
  const data = read('hooks/brand.ts').match(/^export const BRAND = (\{[\s\S]*?\r?\n\}) as \{/m)
  if (!data) return
  const brand = JSON.parse(data[1])
  const guide = read('README.md')
  if (brand.slug !== slug || JSON.parse(read('.claude-plugin/plugin.json')).name !== plugin ||
      !guide.startsWith(`# ${brand.name} look`) || !guide.includes('Built with [Company Branding]') ||
      read('hooks/hooks.json').trim() !== '{ "modules": ["./register.tsx"] }') return
  const files = ['hooks/register.tsx', 'hooks/look.ts', 'hooks/hooks.json', 'hooks/brand.ts', 'types/index.d.ts', '.claude-plugin/plugin.json', 'README.md']
  for (const mode of ['dark', 'light']) {
    const theme = `themes/${slug}${mode === 'light' ? '-light' : ''}.json`
    if (JSON.parse(read(theme)).base !== mode) return
    files.push(theme)
    const picture = `assets/logo-on-${mode}.png`
    if (brand.has.logo && brand.logo[mode] && bytes(picture)?.toString('hex', 0, 8) === '89504e470d0a1a0a') files.push(picture)
  }
  if (guide.includes(`${plugin}@skills-dir`) && read('.gitignore').replaceAll('\r\n', '\n').trim() === '.claude-plugin/types/\ntsconfig.json') files.push('.gitignore')
  const tests = read('tests/look.test.tsx').replaceAll('\r\n', '\n').replaceAll(`custom:${plugin}:${slug}`, 'custom:__PLUGIN__:__SLUG__').replaceAll(`'${plugin}'`, "'__PLUGIN__'")
  if (hash(tests) === 'b122c6641064edf04ce32fde734d963d160eac5f9d8a0104bd536860f6d44ecb') files.push('tests/look.test.tsx')
  return files
}

function owned(folder, slug, plugin, files, page) {
  const optional = ['.gitignore', 'tests/look.test.tsx', 'assets/logo-on-dark.png', 'assets/logo-on-light.png']
  // Only known files, one directory deep. Never follow a link in the old look.
  const bytes = name => {
    const path = join(folder, name)
    if (info(dirname(path))?.isSymbolicLink()) fail(`link at ${dirname(path)}`)
    const file = info(path)
    if (!file) return
    if (!file.isFile()) fail(`expected a regular file at ${path}`)
    return readFileSync(path)
  }
  const read = name => bytes(name)?.toString('utf8') ?? ''
  const foreign = () => fail(`${folder} is there already and isn't a recognised look. Give the brand another slug.`)
  if (!info(folder).isDirectory()) foreign()
  let saved
  try {
    if (!info(join(folder, record))) {
      const names = earlier(read, bytes, slug, plugin)
      if (!names || (info(page) && !readFileSync(page, 'utf8').includes('<h2>Terminal</h2>'))) foreign()
      return new Set(names)
    }
    saved = JSON.parse(read(record))
  } catch { foreign() }
  if (saved?.plugin !== plugin || !saved.files) foreign()
  for (const name of files.keys()) if (!optional.includes(name) && !Object.hasOwn(saved.files, name)) foreign()
  if (info(page) && digestOf(page, readFileSync(page)) !== saved.preview) fail(`${page} was edited. Move it before rebuilding.`)
  for (const [name, digest] of Object.entries(saved.files)) {
    if ((!files.has(name) && !optional.includes(name)) || !/^[a-f0-9]{64}$/.test(digest)) foreign()
    const data = bytes(name)
    if (data && digestOf(name, data) !== digest) fail(`${name} was edited. Save your changes elsewhere and restore or remove that file before rebuilding.`)
  }
  return new Set([record, ...Object.keys(saved.files)])
}

// Carry extra files into the new tree, links as links. A name clash stops the build.
function keep(from, to, skip, prefix = '') {
  for (const name of readdirSync(from)) {
    if (skip.has(prefix + name)) continue
    const source = join(from, name), dest = join(to, name)
    if (info(source).isDirectory()) {
      if (!info(dest)) mkdirSync(dest, { mode: info(source).mode })
      keep(source, dest, skip, prefix + name + '/')
    } else if (info(source).isSymbolicLink()) symlinkSync(readlinkSync(source), dest)
    else copyFileSync(source, dest, constants.COPYFILE_EXCL)
  }
}

function shared(root, paths, sources) {
  // Git shares the link itself as well as the file it leads to.
  for (const source of sources) {
    let path = source
    while (inside(root, path) && path !== root) {
      if (info(path)?.isSymbolicLink()) paths.push(join(realpathSync(dirname(path)), basename(path)))
      path = dirname(path)
    }
    paths.push(realpathSync(source))
  }
  const files = new Set(paths.filter(path => inside(root, path)).map(path => relative(root, path).split(sep).join('/')))
  const git = spawnSync('git', ['-C', root, 'check-ignore', '--stdin', '-z'], { input: [...files].join('\0') + '\0', encoding: 'utf8' })
  if (git.error || ![0, 1].includes(git.status))
    return { isGit: false, ignored: null, gitError: git.error?.message ?? (git.stderr.trim() || `git exited ${git.status}`) }
  return { isGit: true, ignored: git.stdout.split('\0').filter(Boolean) }
}

export function install(root, brand, plugin, files, html, repo, pages) {
  if (!repo) mkdirSync(root, { recursive: true })
  root = realpathSync(root)
  const paths = []
  const parent = repo ? skillsIn(root, paths) : root
  let folder = join(parent, plugin)
  if (info(folder)?.isSymbolicLink()) {
    paths.push(folder)
    folder = realpathSync(folder)
    if (!inside(root, folder) || inside(folder, parent)) fail(`invalid look folder at ${folder}`)
  }
  const page = join(pages ?? parent, plugin + '-preview.html')
  if (info(page) && (!info(page).isFile() || !info(folder))) fail(`move the existing preview at ${page} before building`)
  const old = info(folder) && owned(folder, brand.slug, plugin, files, page)
  const saved = Object.fromEntries([...files].map(([name, data]) => [name, digestOf(name, data)]))
  files.set(record, JSON.stringify({ plugin, files: saved, preview: repo ? undefined : digestOf(page, html) }, null, 2) + '\n')
  for (const name of files.keys()) paths.push(join(folder, name))
  const git = repo && shared(root, paths, brand.sources)
  const work = mkdtempSync(join(dirname(folder), '.branding-'))
  const next = join(work, 'next'), previous = join(work, 'previous')
  try {
    for (const [name, data] of files) {
      const path = join(next, name)
      mkdirSync(dirname(path), { recursive: true })
      writeFileSync(path, data, { flag: 'wx' })
    }
    if (old) keep(folder, next, old)
    const preview = repo ? page : join(work, 'preview.html')
    writeFileSync(preview, html, { flag: 'wx' })
    if (old) renameSync(folder, previous)
    try {
      renameSync(next, folder)
      if (!repo) renameSync(preview, page)
    } catch (error) {
      if (!info(next)) renameSync(folder, next)
      if (old) renameSync(previous, folder)
      throw error
    }
    if (old) rmSync(previous, { recursive: true })
    return { folder, page, ...git }
  } finally {
    // If even rollback failed, leave the original intact.
    if (!info(previous)) rmSync(work, { recursive: true })
  }
}
