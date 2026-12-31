// Checks a deployed copy of the app in headless Chromium:
//
//   node scripts/check-pages.mjs https://lifeart.github.io/ember-gxt-native-starter/ [commit]
//
// With a commit, it first waits until the site serves the build of that
// commit (deploy.json, which the Pages workflow writes). Then: the index
// route renders, the counter counts, the links change the route and the URL,
// a direct load of the second route renders it, scripts and style sheets come
// from the site's path with status 200, and the page reports no errors.
// Exits 1 on the first thing that is not so.
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium } from 'playwright';

const [siteArgument, commit] = process.argv.slice(2);
if (!siteArgument) {
  throw new Error('usage: node scripts/check-pages.mjs <site URL> [commit]');
}
const site = new URL(siteArgument.endsWith('/') ? siteArgument : `${siteArgument}/`);
const about = new URL('about', site);

if (commit) await deployed(commit);

const browser = await chromium.launch();
try {
  // A visit that starts on the index route.
  const first = await visit(site);
  assert.equal(first.status, 200, `${site} answered ${first.status}`);
  await text(first.page, '[data-test-greeting]', 'Hello, EMBER!');
  await text(first.page, '[data-test-count]', 'Count: 0');
  await first.page.click('[data-test-increment]');
  await text(first.page, '[data-test-count]', 'Count: 1');
  await text(first.page, '[data-test-total]', 'Total: 1');

  assert.equal(
    await first.page.getAttribute('[data-test-link-about]', 'href'),
    about.pathname,
    'the href of the link to the about route'
  );
  await first.page.click('[data-test-link-about]');
  await text(first.page, '[data-test-about]', 'Clicks so far: 1');
  assert.equal(first.page.url(), about.href, 'the URL after a click on the link to the about route');
  await first.page.click('[data-test-link-index]');
  await text(first.page, '[data-test-greeting]', 'Hello, EMBER!');
  assert.equal(first.page.url(), site.href, 'the URL after a click on the link to the index route');
  finish(first);

  // A visit that starts on the about route. No file of the site has that
  // path: GitHub Pages answers with 404.html, a copy of index.html, and
  // status 404, which Chromium reports as an error of that one request.
  const second = await visit(about);
  assert.ok(
    second.status === 200 || second.status === 404,
    `${about} answered ${second.status}`
  );
  await text(second.page, '[data-test-about]', 'Clicks so far: 0');
  assert.equal(second.page.url(), about.href, 'the URL after a direct load of the about route');
  await second.page.click('[data-test-link-index]');
  await text(second.page, '[data-test-greeting]', 'Hello, EMBER!');
  assert.equal(second.page.url(), site.href, 'the URL after a click on the link to the index route');
  finish(second, second.status === 404 ? about.href : undefined);

  console.log(
    [
      `ok: ${site.href}`,
      `  index route: status ${first.status}, greeting, counter, links to both routes`,
      `  ${about.pathname} loaded directly: status ${second.status}, the about route`,
      `  scripts: ${[...new Set([...first.scripts, ...second.scripts])].join(', ')}`,
      `  style sheets: ${[...new Set([...first.styles, ...second.styles])].join(', ') || 'none'}`,
      '  no page errors, no console errors, no failed requests',
    ].join('\n')
  );
} finally {
  await browser.close();
}

// Waits until the site serves the build of the commit.
async function deployed(expected) {
  const url = new URL('deploy.json', site);
  const deadline = Date.now() + 5 * 60_000;
  let seen;
  for (;;) {
    const response = await fetch(url, { cache: 'no-store' });
    seen = response.ok ? (await response.json()).commit : `status ${response.status}`;
    if (seen === expected) return;
    if (Date.now() > deadline) {
      throw new Error(`${url} is still at ${seen} after 5 minutes: expected the commit ${expected}`);
    }
    console.log(`${url}: ${seen}, waiting for ${expected}`);
    await sleep(10_000);
  }
}

// Opens the URL in a browser context of its own (no cache, no history) and
// records what the page loads and reports.
async function visit(url) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const visited = { page, status: 0, scripts: [], styles: [], errors: [] };
  page.on('pageerror', (error) => visited.errors.push({ text: `page error: ${error.stack}` }));
  page.on('console', (message) => {
    if (message.type() === 'error') {
      visited.errors.push({ text: `console error: ${message.text()}`, url: message.location().url });
    }
  });
  page.on('requestfailed', (request) => {
    visited.errors.push({
      text: `request failed: ${request.url()} (${request.failure()?.errorText})`,
    });
  });
  page.on('response', (response) => {
    const type = response.request().resourceType();
    if (type !== 'script' && type !== 'stylesheet') return;
    (type === 'script' ? visited.scripts : visited.styles).push(response.url());
    if (response.status() !== 200) {
      visited.errors.push({ text: `${type} ${response.url()} answered ${response.status()}` });
    }
    if (!response.url().startsWith(site.href)) {
      visited.errors.push({ text: `${type} ${response.url()} is not under ${site.href}` });
    }
  });
  const response = await page.goto(url.href);
  assert.ok(response, `no response for ${url}`);
  visited.status = response.status();
  return visited;
}

// Waits for the element to have exactly the text.
async function text(page, selector, expected) {
  const deadline = Date.now() + 30_000;
  for (;;) {
    const actual = await page.evaluate(
      (selector) => document.querySelector(selector)?.textContent ?? null,
      selector
    );
    if (actual === expected) return;
    if (Date.now() > deadline) {
      assert.equal(actual, expected, `the text of ${selector} at ${page.url()}`);
    }
    await sleep(100);
  }
}

// Ends a visit: the page loaded a script, and reported no error. The one
// error let through is Chromium's report of the status 404 of the document
// itself, where the caller names that document.
function finish(visited, documentWithStatus404) {
  assert.ok(visited.scripts.length > 0, `${visited.page.url()} loaded no script`);
  const errors = visited.errors.filter(
    ({ text, url }) =>
      !(
        documentWithStatus404 &&
        url === documentWithStatus404 &&
        text.startsWith('console error: Failed to load resource')
      )
  );
  assert.deepEqual(
    errors.map(({ text }) => text),
    [],
    `errors at ${visited.page.url()}`
  );
}
