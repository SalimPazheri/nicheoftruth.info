import { rolldown } from 'rolldown'

const routes = ['auth','site','uam']

for (const r of routes) {
  const bundle = await rolldown({
    input: 'apps/uam-web/api/'+r+'/[action].ts',
    platform: 'node',
    external: ['pg','zod','web-push','@vercel/functions',/^node:/]
  })

  const file = 'api/'+r+'/[action].js'

  await bundle.write({
    file,
    format:'esm',
    sourcemap:false
  })

  await bundle.close()

  const mod = await import('./'+file)

  if (
    typeof mod.POST !== 'function' ||
    (r !== 'auth' && typeof mod.GET !== 'function')
  ) throw Error(file)

  console.log('Loaded '+file)
}

console.log('ALL THREE API BUNDLES VALIDATED')
