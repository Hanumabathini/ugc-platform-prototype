/* Browser regression fixture for actual workroom modules.
   Run from repository root: node tests/cc-workroom.e2e.js
   Requires the same Playwright installation as tests/profiles.e2e.js.
   This fixture intentionally does not simulate production authentication:
   it tests the browser-local workroom only, using fictional data. */
"use strict";
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const http = require("node:http");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const server = http.createServer((req, res) => {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.end('<!doctype html><html lang="en"><head><title>Workroom test fixture</title></head><body><main id="workroom" class="ccx"></main></body></html>');
});
(async () => {
  let browser;
  try {
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    const url = "http://127.0.0.1:" + server.address().port;
    browser = await chromium.launch();
    const page = await browser.newPage({viewport:{width:390,height:844}});
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.goto(url);
    const boot = async () => {
      await page.addStyleTag({path:path.join(root,"command-center","cc.css")});
      for (const file of ["cc-store.js","cc-ui.js","cc-deals.js"]) {
        await page.addScriptTag({path:path.join(root,"command-center",file)});
      }
      await page.evaluate(() => {
        const S = window.CCStore, D = window.CCDeals;
        S.load();
        if (!S.state.deals.length) {
          const d=S.newDeal({title:"Fictional workroom",creatorName:"Creator Test",businessName:"Business Test",creatorLocal:true,businessLocal:true});
          S.state.deals.push(d);
          S.propose(d,{...D.emptyTerms(),feeCents:50000,deliverables:"One video",deadline:"2099-01-01",revisionsIncluded:2},"business");
          S.accept(d,"creator");
          S.save();
        }
        window.fixtureRole="creator";
        window.CC={refresh(){document.querySelector("#workroom").innerHTML=D.detail(S.state.deals[0],window.fixtureRole);}};
        document.querySelector("#workroom").addEventListener("click", e => {
          const b=e.target.closest("[data-act]");
          if(b) D.act(b.dataset.act,b,window.fixtureRole);
        });
        window.CC.refresh();
      });
    };
    await boot();
    const role = async r => page.evaluate(r => {window.fixtureRole=r;window.CC.refresh();},r);
    const button = action => page.locator('button[data-act="'+action+'"]').first();
    const form = page.locator(".ccx-dialog form");
    const submit = async () => {await form.locator('button[type="submit"]').click();};
    const text = async () => page.locator("#workroom").innerText();
    await button("deal-milestone-add").click();
    await form.locator('[name="title"]').fill("Film demonstration");
    await form.locator('[name="due"]').fill("2098-12-20");
    await submit();
    assert.match(await text(),/Film demonstration/);
    await role("business");
    assert.match(await text(),/Film demonstration/);
    assert.equal(await button("deal-milestone-start").count(),0);
    await role("creator");
    await button("deal-milestone-start").click(); await submit();
    assert.match(await text(),/In progress/);
    await button("deal-milestone-block").click();
    await form.locator('[name="reason"]').fill("Waiting for product");
    await submit();
    await role("business");
    assert.match(await text(),/Waiting for product/);
    await role("creator");
    await button("deal-milestone-start").click(); await submit();
    await button("deal-milestone-complete").click(); await submit();
    assert.match(await text(),/1 of 1 completed/);
    // Add the agreed fictional draft through the same stored record, without hosting media.
    await page.evaluate(() => {
      const S=window.CCStore;
      S.state.deals[0].drafts.push({n:1,status:"pending",submittedOn:S.today(),ref:"fictional.mp4"});
      S.save();window.CC.refresh();
    });
    await role("business");
    await button("deal-note-add").click();
    await form.locator('[name="at"]').fill("00:03");
    await form.locator('[name="body"]').fill("Improve the opening hook");
    await submit();
    assert.match(await text(),/Improve the opening hook/);
    await role("creator");
    await button("deal-note-update").click(); await submit();
    assert.match(await text(),/Addressed/);
    await role("business");
    await button("deal-note-update").click(); await submit();
    assert.match(await text(),/Resolved/);
    await page.reload();
    await boot();
    assert.match(await text(),/Film demonstration/);
    assert.match(await text(),/1 of 1 completed/);
    assert.match(await text(),/Resolved/);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),"mobile layout must not overflow viewport");
    await page.setViewportSize({width:1440,height:900});
    await role("business");
    assert.match(await text(),/Improve the opening hook/);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),"desktop layout must not overflow viewport");
    assert.deepEqual(errors,[]);
    console.log("PASS: browser-local milestone, role handoff, feedback resolution, reload, mobile and desktop rendering fixture");
  } finally {
    if(browser) await browser.close();
    await new Promise(resolve=>server.close(resolve));
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
