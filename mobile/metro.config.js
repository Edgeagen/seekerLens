const { getDefaultConfig } = require('expo/metro-config')
const path = require('path')

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname)

// Worklets 0.13.0's published `src` entry references a file omitted from the
// package tarball. Resolve the package root to its complete compiled module so
// Metro can bundle consumers such as react-native-nitro-modules.
const workletsModuleEntry = path.join(
  __dirname,
  'node_modules',
  'react-native-worklets',
  'lib',
  'module',
  'index.js',
)
const defaultResolveRequest = config.resolver.resolveRequest
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === 'react-native-worklets') {
    return context.resolveRequest(context, workletsModuleEntry, platform)
  }
  return defaultResolveRequest
    ? defaultResolveRequest(context, moduleName, platform)
    : context.resolveRequest(context, moduleName, platform)
}

// Cache transforms per project; the machine-wide Metro cache can serve stale transforms from other projects.
config.cacheStores = ({ FileStore }) => [
  new FileStore({ root: path.join(__dirname, 'node_modules', '.cache', 'metro') }),
]

module.exports = config
