"""Real WebAuthn ceremonies on an isolated local server with virtual devices."""
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

base=os.getenv('PRYSM_URL','http://localhost:3210')
assert urlparse(base).hostname=='localhost', 'Use an isolated localhost database'
out=os.getenv('PRYSM_SCREENSHOTS')
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    def device(width,theme):
        c=browser.new_context(viewport={'width':width,'height':900},color_scheme=theme,reduced_motion='reduce')
        p=c.new_page()
        p.set_default_timeout(35000)
        session=c.new_cdp_session(p)
        session.send("WebAuthn.enable")
        session.send("WebAuthn.addVirtualAuthenticator",{"options":{
         "protocol":"ctap2","transport":"internal","hasResidentKey":True,
         "hasUserVerification":True,"isUserVerified":True,"automaticPresenceSimulation":True}})
        p.on('pageerror',lambda e:print('Client error',str(e)[:120],flush=True))
        return p
    def post(page,path,body,origin=base):
        return page.request.post(base+'/api/'+path,data=body,headers={'Origin':origin})
    def shot(p,name):
        assert p.evaluate('document.body.scrollWidth<=window.innerWidth')
        if out:p.screenshot(path=str(Path(out)/(name+'.png')),full_page=True)
    def signup(p,name):
        p.goto(base+'/signup',wait_until="domcontentloaded")
        p.get_by_role("button",name="Create with a passkey").click()
        p.get_by_label("Display name").fill(name)
        p.locator(".pkArea input[type=checkbox]").check()
        shot(p,'create'+str(p.viewport_size['width']))
        with p.expect_response(lambda r:r.url.endswith('account/passkey') and r.request.post_data_json['action']=='verify') as event:
            p.get_by_role("button",name="Save passkey and continue").click()
        assert event.value.status==200,event.value.text()
        p.wait_for_url(base+'/onboarding**',wait_until="domcontentloaded")
        for _ in range(3):
            p.get_by_role("button",name="Continue",exact=True).click()
        p.get_by_role("button",name="Open dashboard").click()
        p.wait_for_url(base+'/app',wait_until="domcontentloaded")
        u=p.request.get(base+'/api/account').json()['user']
        assert u['id'].startswith('passkey:') and not u['email']
        assert u['user_metadata']['display_name']==name
        assert post(p,'account/passkey',event.value.request.post_data_json).status==401
        return u['id']
    first=device(1440,'dark')
    assert post(first,'account/passkey',{'action':'login'},'https://example.org').status==403
    assert post(first,'account/passkey',{'action':'register','name':'Test'}).status==400
    assert first.request.get(base+'/api/workspace').status==401
    owner=signup(first,'Alex')
    print("Registration, rejected cross-origin requests, terms and replay checks passed",flush=True)
    first.get_by_role('button',name='Profile').wait_for()
    if os.getenv('PRYSM_TEST_LIVE')=='1':
        first.locator('.plot .price strong').first.wait_for()
        first.locator('.story').first.wait_for()
        assert 'replay' not in first.locator('body').inner_text().lower()
        shot(first,'dashboard')
        print('Provider chart and ledger loaded',flush=True)
    cookie=next(x for x in first.context.cookies() if x['name']=='prysm-passkey')
    assert cookie['httpOnly'] and cookie['sameSite']=='Lax'
    saved=first.request.get(base+'/api/workspace').json()
    state=saved.get("state") or {"watch":["BTC"],"s":"BTC","day":"2025-04-01"}
    state['name']='Saved workspace'
    change={"state":state,"owner":owner,"revision":saved['revision']}
    res=post(first,'workspace',change)
    assert res.ok,res.text()
    first.get_by_role("button",name="Profile").click()
    first.get_by_role("button",name="Sign out",exact=True).click()
    first.wait_for_url(base+'/',wait_until="domcontentloaded")
    assert first.request.get(base+'/api/workspace').status==401
    assert first.request.get(base+'/api/workspace',headers={'Cookie':'prysm-passkey='+cookie['value']}).status==401
    first.goto(base+'/login?next=%2Fapp%2Fsettings',wait_until='domcontentloaded')
    first.get_by_role("button",name="Sign in with a passkey").wait_for()
    shot(first,'login')
    first.get_by_role("button",name="Sign in with a passkey").click()
    first.wait_for_url(base+'/app/settings',wait_until='domcontentloaded')
    assert first.request.get(base+'/api/account').json()['user']['id']==owner
    assert first.request.get(base+'/api/workspace').json()['state']['name']=='Saved workspace'
    print("Sign-out, revocation, returning sign-in, deep link and workspace persistence passed",flush=True)
    second=device(360,'light')
    other=signup(second,'Alex')
    assert owner!=other
    assert second.request.get(base+'/api/workspace').json().get('state',{}).get('name')!='Saved workspace'
    assert post(second,'workspace',change).status==400
    assert post(second,'billing',{'action':'checkout'}).status==400
    assert post(second,'billing',{'action':'checkout','receiptEmail':'not-an-email'}).status==400
    assert post(second,'billing',{'action':'checkout','receiptEmail':'receipt@example.org','plan':'invalid'}).status==409
    print("Mobile registration, same-name isolation and receipt validation passed",flush=True)
    second.goto(base+'/app/billing?plan=Pro',wait_until='domcontentloaded')
    second.get_by_text('Passkey verified',exact=False).first.wait_for()
    assert 'stay on Free' not in second.locator('body').inner_text()
    shot(second,'membership')
    if os.getenv('PRYSM_TEST_LOCAL_AI')=='1':
        assert second.request.get(base+'/api/usage').json()['model']=='Qwen3'
        response=second.request.post(base+'/api/ask',data={'s':'BTC','q':'What was the closing price?','period':'1M'},timeout=100000)
        assert response.ok and response.json().get('facts') and response.json().get('citation'),response.status
        print('Local AI completed, grounded answer present:',bool(response.json().get('answer')),flush=True)
    browser.close()
