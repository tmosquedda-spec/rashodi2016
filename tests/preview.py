"""Regression coverage for HTML embedded without native form submission."""
from pathlib import Path
import json
import os
from playwright.sync_api import sync_playwright

url = os.getenv('URL', 'http://127.0.0.1:3000/')
html = os.getenv('STANDALONE')
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
    for restricted in (True, False):
        ctx = browser.new_context(viewport={'width': 440, 'height': 980},
                                  has_touch=True, is_mobile=True, reduced_motion="reduce")
        page = ctx.new_page()
        page.set_default_timeout(4000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(url)
        page.evaluate("""({sandbox,html,url})=>{
            const frame = document.createElement('iframe')
            frame.setAttribute('sandbox', sandbox)
            frame.width = 430
            frame.height = 930
            if (html) frame.srcdoc=html
            else frame.src=url
            document.body.replaceChildren(frame)
        }""", {'sandbox': 'allow-scripts' if restricted else 'allow-scripts allow-same-origin',
               'html': Path(html).read_text() if html else '', 'url': url})
        f = page.frame_locator('iframe')
        def tap(action):
            f.locator('[data-act="'+action+'"]').first.tap()
        def save(**fields):
            for name, value in fields.items():
                f.locator('form [name="'+name+'"]').fill(value)
            f.locator('form .submit').tap()
            assert not f.locator('dialog').is_visible(), f.locator('form [role=alert]').text_content()
        tap('in')
        save(value='5800')
        assert f.locator('.big').inner_text() == '5 800 ₽'
        tap('tab:2')
        tap('goal')
        save(name='Поездка',target='10000',saved='100')
        assert 'Поездка' in f.locator('main').inner_text()
        f.locator('[data-act^="add:"]').tap()
        save(value='20')
        assert '120 ₽' in f.locator('main').inner_text()
        tap('tab:3')
        tap('wish')
        save(name='Часы',value='550')
        assert 'Часы' in f.locator('main').inner_text()
        if restricted:
            tap('copy')
            backup = f.locator('textarea').input_value()
            assert json.loads(backup)['goals'][0]['saved'] == 12000
            page.goto(url)
            page.click('[data-act=settings]')
            page.click('[data-act=paste]')
            page.fill('textarea', backup)
            page.click('form .submit')
            page.click('form .submit')
        page.goto(url)
        assert page.inner_text('.big') == '5 800 ₽'
        assert page.evaluate('data.goals[0].saved===12000 && data.wishes[0].name==="Часы"')
        assert not errors, errors
        print('Passed income, goal, deposit, wish, transfer and reload. Restricted storage:',restricted)
        ctx.close()
    browser.close()
