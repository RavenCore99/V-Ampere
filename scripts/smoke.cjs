const { app } = require('electron');
const assert = require('node:assert/strict');
const { mkdtempSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');

app.setPath('userData', mkdtempSync(join(tmpdir(), 'v-ampere-test-')));
delete process.env.V_AMPERE_DEV_URL;
setTimeout(() => app.exit(1), 20000).unref();
app.once('browser-window-created', (_, window) => {
  const web = window.webContents;
  web.once('did-finish-load', async () => {
    try {
      const result = await web.executeJavaScript(`(async () => {
        const tabs = Array.from(document.querySelectorAll('[role=tab]'));
        const tick = () => new Promise(resolve => requestAnimationFrame(resolve));
        const seen = [];
        for (const tab of tabs) {
          tab.click();
          await tick();
          const image = document.querySelector('.stage img');
          await image.decode();
          if (tab.getAttribute('aria-selected') !== 'true' ||
              document.querySelector('h2').textContent !== tab.textContent) throw Error(tab.id);
          seen.push(image.naturalWidth);
        }
        tabs.at(-1).dispatchEvent(new KeyboardEvent('keydown', {key:'ArrowRight', bubbles:true}));
        await tick();
        document.querySelector('.zoom').click();
        await tick();
        await document.querySelector('.brand-logo').decode();
        return {seen, wrap: tabs[0].getAttribute('aria-selected'), zoom: !!document.querySelector('.stage-actual')};
      })()`);
      assert.equal(result.wrap, 'true');
      assert(result.zoom && result.seen.length === 7 && result.seen.every(width => width >= 1000));
      console.log('Electron gallery OK', result);
      app.exit(0);
    } catch (error) {
      console.error(error);
      app.exit(1);
    }
  });
});
require('../electron/main.cjs');
