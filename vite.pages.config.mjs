// @ts-check
// The build of the demo on GitHub Pages (.github/workflows/pages.yml):
//
//   vite build --config vite.pages.config.mjs --base /ember-gxt-native-starter/
//
// It is vite.config.mjs and one more plugin. A site that is not at the root of
// its host needs two things: asset URLs under the base path, which is what
// Vite's `base` does, and a router whose `rootURL` is that path. The app sets
// `rootURL` in app/config/environment.js, a file the `Refresh Ember build`
// workflow replaces with Ember's copy on every run. So the file stays as it
// is, and the plugin gives the app's imports of it a module that sets
// `rootURL` to the build's base path.
import { fileURLToPath } from 'node:url';
import { mergeConfig, normalizePath } from 'vite';
import appConfig from './vite.config.mjs';

const ENVIRONMENT = normalizePath(
  fileURLToPath(new URL('./app/config/environment.js', import.meta.url))
);
const WRAPPER = '\0root-url-from-base';

/** @returns {import('vite').Plugin} */
function rootURLFromBase() {
  /** @type {string} */
  let base;
  let wrapped = false;
  return {
    name: 'root-url-from-base',
    enforce: 'pre',
    configResolved(config) {
      base = config.base;
    },
    async resolveId(source, importer) {
      if (importer === WRAPPER || !source.endsWith('config/environment.js')) return null;
      const resolved = await this.resolve(source, importer, { skipSelf: true });
      return resolved?.id.split('?')[0] === ENVIRONMENT ? WRAPPER : null;
    },
    load(id) {
      if (id !== WRAPPER) return null;
      wrapped = true;
      return [
        `import config from ${JSON.stringify(ENVIRONMENT)};`,
        `config.rootURL = ${JSON.stringify(base)};`,
        'export default config;',
      ].join('\n');
    },
    buildEnd(error) {
      // The app no longer imports the file: the router would keep its own
      // `rootURL`, and the deployed app would not recognise its URL.
      if (!error && !wrapped) {
        this.error(
          `nothing imports ${ENVIRONMENT}: the router's rootURL was not set to the base path "${base}"`
        );
      }
    },
  };
}

export default mergeConfig(appConfig, { plugins: [rootURLFromBase()] });
