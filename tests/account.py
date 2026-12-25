"""Check both themes, form validation and auth redirects without creating accounts."""
from playwright.sync_api import sync_playwright
import os
base=os.getenv('PRYSM_URL','http://localhost:3000')
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 page=browser.new_page(reduced_motion="reduce",color_scheme="dark")
 errors=[]
 page.on('pageerror', lambda e:errors.append(str(e)))
 for width,theme in [(360,"light"),(1440,"dark")]:
  page.set_viewport_size({'width':width,'height':830})
  page.emulate_media(color_scheme=theme)
  for path in ["/signup","/login","/forgot-password","/verify-email","/auth/confirm","/auth/callback","/app/markets/BRK.B"]:
   page.goto(base+path,wait_until='domcontentloaded')
   page.locator('.authbox').wait_for()
   assert page.evaluate('document.body.scrollWidth')==width,(path,width)
   assert page.locator('html').get_attribute('data-theme')==theme
   if path.startswith('/auth/'): page.get_by_text('This link expired',exact=False).wait_for()
   if path=='/login':
    page.get_by_label('Password',exact=True).wait_for()
    page.wait_for_timeout(400)
    page.get_by_label('Email address').fill('reader@example.org')
    if not page.get_by_role('button',name='Email link',exact=True).count():
     assert page.get_by_role('button',name='Continue with Google').is_visible()
     continue
    page.get_by_label('Password',exact=True).fill('fixture password')
    page.get_by_role('button',name='Email link',exact=True).click()
    assert page.get_by_label('Email address').input_value()=='reader@example.org'
    assert not page.locator('input[type=password]').count()
   if path=='/verify-email':
    page.get_by_label('Code from your email').fill('12-34 56')
    assert page.get_by_label('Code from your email').input_value()=='123456'
   if path=='/signup':
    page.locator('input[type=email]').fill('invalid')
    page.get_by_text('Enter a complete email address.').wait_for()
    page.locator('input[type=email]').fill('reader@example.org')
    page.locator('input[type=password]').fill('example text only')
    page.get_by_role('button',name='Show password').click()
    assert page.locator('input[aria-label=Password]').get_attribute('type')=='text'
    assert not page.evaluate('document.querySelector("form").checkValidity()')
   if path.startswith('/app'):assert '/login?next=' in page.url
 assert not errors,errors
 print('Auth validation, expired links, protected redirect, both themes and widths passed')
