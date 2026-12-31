# Ember on gxt-native: starter app

A small Ember app that renders with [`@lifeart/gxt`](https://github.com/lifeart/glimmer-next) instead of the Glimmer VM. It uses the `gxt-native` build of Ember from the pull request [emberjs/ember.js#21340](https://github.com/emberjs/ember.js/pull/21340).

**Preview.** That build is not released and not covered by Ember's SemVer guarantees. This repository exists so you can try it without building Ember yourself.

**Live demo:** <https://lifeart.github.io/ember-gxt-native-starter/>. The `Pages` workflow builds `main` and deploys it to GitHub Pages on every push and after every run of `Refresh Ember build`, then checks the deployed page in headless Chromium.

## Run it

You need Node 20.19 or newer.

```sh
git clone https://github.com/lifeart/ember-gxt-native-starter.git
cd ember-gxt-native-starter
npm install
npm run dev
```

`npm run dev` prints the URL it serves. The page shows a greeting, a counter and a link to a second route.

A production build, and a server for it:

```sh
npm run build
npm run preview
```

The tests run in headless Chromium:

```sh
npx playwright install chromium
npm test
```

## What is in it

- `app/`: two routes, a Glimmer component with `@tracked` state (`counter.gjs`), a typed component (`greeting.gts`) and a service written in TypeScript.
- `tests/`: a rendering test and an application test with `@ember/test-helpers` and `ember-qunit`.
- `vite.config.mjs`: the `emberGxtNative()` preset from `ember-source/vite`, and Babel for decorators and TypeScript.
- `vite.pages.config.mjs` and `scripts/check-pages.mjs`: the build of the live demo, which sets the router's `rootURL` to the path of the site, and the check of the deployed page. The app itself does not need them.

The app is the starter that ships inside the Ember package (`starter/` in the tarball). Ember's CI builds, boots and tests it on every push.

## Where Ember comes from

`ember-source` in `package.json` points at a tarball attached to a release of this repository. The tarball is the package `ember-source-gxt-native`, built from the pull request's branch. `ember-build.json` names the commit it was built from. `@lifeart/gxt` comes from npm as a dependency of that package.

The `Refresh Ember build` workflow builds the tarball again from the branch, takes the starter app out of it, installs, builds and tests the app, and then commits the result and attaches the tarball to a new release.

## The guide

The package's README is the guide: starting a new app, moving an `@embroider/vite` app, TypeScript, tests, what is supported and what is not. After `npm install` it is at `node_modules/ember-source/README.md`. It is also [in the pull request's branch](https://github.com/lifeart/ember.js/blob/glimmer-next-fresh/scripts/gxt-native-package/README.md).

## Limits

- Vite 7 only. ember-cli and `@embroider/vite` builds are not supported.
- Classic `@ember/component` components, `<Input>` / `<Textarea>`, engines, `.hbs` files and server-side rendering are not part of the native build.
- Problems with the build itself belong on the pull request.
