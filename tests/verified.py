"""Smoke test the public pages and private access boundaries without sending any email."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
base=os.environ.get("PRYSM_URL","http://localhost:3000")
out=os.environ.get("PRYSM_SCREENSHOTS")
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv("CHROMIUM","/usr/bin/chromium"),args=["--no-sandbox"])
    tab=browser.new_page(viewport={"width":1440,"height":920},color_scheme="dark")
    tab.set_default_timeout(20000)
    errors=[]
    tab.on('pageerror',lambda e:errors.append(str(e)))
    for route in ('/demo','/demo/analyst','/billing','/admin/payments','/api/webhooks/polar'):
        assert tab.request.get(base+route).status==404,route
    for route in ('billing','workspace','usage','directory','comparison','market'):
        assert tab.request.get(base+'/api/'+route).status==401,route
    for route in ('billing','workspace','ask','analyst','read-chart'):
        assert tab.request.post(base+'/api/'+route,data={}).status==401,route
    assert tab.request.get(base+'/app/analyst',max_redirects=0).status==307
    assert tab.request.post(base+'/api/webhooks/chapa',data={'status':'success'}).status==403
    print("Private endpoints and removed routes passed",flush=True)
    for width,theme in [(1440,"dark"),(390,"light"),(320,"dark")]:
        tab.set_viewport_size({"width":width,"height":920})
        tab.emulate_media(color_scheme=theme,reduced_motion="reduce" if width<400 else "no-preference")
        tab.goto(base+'/pricing',wait_until="domcontentloaded")
        tab.locator('.mTier1').wait_for()
        tab.wait_for_timeout(600)
        has_offer='PRYSMXMAS' in tab.locator('body').inner_text()
        assert tab.locator('.mTier1 .mPrice strong').inner_text()==('$13.30' if has_offer else '$19')
        if out:tab.screenshot(path=str(Path(out)/f"pricing{width}.png"),full_page=True)
        tab.get_by_role("button",name="Yearly").click()
        tab.get_by_role("button",name="ETB").click()
        assert tab.locator('.mTier1 .mPrice strong').inner_text()==('ETB 12,600' if has_offer else 'ETB 18,000')
        assert tab.locator('.mTier2 .mPrice strong').inner_text()==('ETB 32,900' if has_offer else 'ETB 47,000')
        assert tab.evaluate("document.body.scrollWidth")<=width
        tab.get_by_role('link',name='Choose Pro').click()
        tab.locator('input[name=email]').wait_for()
        assert 'login?next=' in tab.url and 'yearly' in tab.url and 'ETB' in tab.url,tab.url
        tab.goto(base+'/',wait_until="domcontentloaded")
        tab.locator('.r3hero .chart').wait_for()
        tab.wait_for_timeout(850)
        assert tab.evaluate("document.body.scrollWidth")<=width
        assert not any(s in tab.locator('body').inner_text().lower() for s in ('demo','sandbox','guest','pro trial'))
        if out:tab.screenshot(path=str(Path(out)/f"home{width}.png"))
        tab.locator('.r3ctas .primary').click()
        tab.get_by_text("Create your account",exact=True).wait_for()
        tab.wait_for_timeout(400)
        if out:tab.screenshot(path=str(Path(out)/f"signup{width}.png"))
        assert tab.evaluate("document.body.scrollWidth")<=width
        tab.goto(base+'/app/analyst',wait_until="domcontentloaded")
        tab.locator('input[name=email]').wait_for()
        assert 'login?next=' in tab.url
        print(width,theme,'passed',flush=True)
    assert not errors,errors
