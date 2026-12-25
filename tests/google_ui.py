"""Exercise both GIS controls locally without an account or a request to Google.
Run the isolated server on localhost:3211 with PRYSM_ORIGIN=http://localhost:3211
and GOOGLE_CLIENT_ID=123456-prysm.apps.googleusercontent.com.
"""
from playwright.sync_api import sync_playwright
import os
base = "http://localhost:3211"
client = "123456-prysm.apps.googleusercontent.com"
script = """
window.google = {accounts:{id:{
    initialize: (options) => {window.settings=options},
    renderButton: (el, options) => {
        const button=document.createElement('button');
        button.textContent=options.text;
        el.appendChild(button);
    }
}}};
"""
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"), args=["--no-sandbox"])
    page = browser.new_page(viewport={"width":360, "height":850})
    page.route("https://accounts.google.com/gsi/client*", lambda route: route.fulfill(content_type="text/javascript", body=script))
    for path, label in (("/signup", "signup_with"), ("/login", "signin_with")):
        page.goto(base+path, wait_until="domcontentloaded")
        page.locator(".gisLogin button",has_text=label).wait_for(timeout=12000)
        assert page.evaluate("settings.client_id") == client
        assert len(page.evaluate("settings.nonce")) == 64
        assert page.evaluate("document.body.scrollWidth<=window.innerWidth")
        cookie=next(x for x in page.context.cookies() if x['name']=='prysm-google-nonce')
        assert cookie["httpOnly"] and cookie["sameSite"]=="Lax"
        page.evaluate("settings.callback({credential:'invalid'})")
        page.locator(".gisLogin [role=alert]").wait_for()
        assert page.request.get(base+"/api/workspace").status == 401
        assert not any(x["name"]=="prysm-google-nonce" for x in page.context.cookies())
    browser.close()
    print("Both Google controls, challenge cookies and invalid identity handling passed offline")
