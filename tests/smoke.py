"""Run against the local static server in an isolated Chromium profile."""
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
    ctx = browser.new_context(viewport={'width':430,'height':932}, has_touch=True, is_mobile=True, locale='ru-RU', reduced_motion='reduce')
    p = ctx.new_page()
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.set_default_timeout(4000)
    p.goto(os.getenv('URL','http://127.0.0.1:3000'))
    p.evaluate('navigator.serviceWorker.ready.then(()=>true)')
    p.wait_for_function('!!navigator.serviceWorker.controller')

    def click(action):
        p.locator('[data-act="'+action+'"]').first.click()

    def fill(**kw):
        for k,v in kw.items():
            p.locator('form [name="'+k+'"]').first.fill(str(v))

    def submit(**kw):
        fill(**kw)
        p.click('form .submit')
        assert not p.locator('dialog').is_visible(), p.inner_text('form [role=alert]')

    def get(expr):
        return p.evaluate(expr)

    def shot(name):
        if os.getenv('SHOTS'):
            p.wait_for_timeout(300)
            p.screenshot(path='/tmp/'+name+'.png')

    assert get('balance(data)') == 0
    click('in')
    submit(value=5800)
    assert p.inner_text('.big') == '5 800 ₽'
    click('out')
    submit(value=300, note='Обед')
    assert p.inner_text('.big') == '5 500 ₽'
    click('limit')
    submit(value=400)
    assert get('weekly(data).left') == 10000
    assert get('weekly(data).color') == '#ff9f0a'
    shot('wallet')
    click('tab:1')
    p.locator('.donut').click(position={'x':165,'y':28})
    assert get('selected') == 'Еда'
    assert 'Обед' in p.inner_text('main')
    shot('chart')
    p.locator('.donut').click(position={'x':165,'y':28})
    assert get('selected') == ''
    click('unit:week')
    click('prev')
    assert 'Нет операций' in p.inner_text('main')
    click('next')
    click('mode:in')
    assert 'Зарплата' in p.inner_text('main')
    click('unit:custom')
    submit()
    click('tab:2')
    click('goal')
    submit(name='Отпуск',target=5000,saved=100,percent=10)
    gid=get('data.goals[0].id')
    click('goal:'+gid)
    submit(name='Поездка',percent=25)
    click('tab:0')
    click('in')
    submit(value='100,04')
    assert get('data.goals[0].saved') == 12501
    click('in')
    submit(value=200)
    transaction_id=get('data.log[1].id')
    click('detail:'+transaction_id)
    click('undo:'+transaction_id)
    submit()
    assert get('data.goals[0].saved') == 12501
    click('tab:2')
    click('add:'+gid)
    submit(value=10)
    click('take:'+gid)
    submit(value=5)
    assert get('data.goals[0].saved') == 13001
    click('goal')
    fill(name='Дом',target=10000,percent=80)
    p.click('form .submit')
    assert '100%' in p.inner_text('form [role=alert]')
    click('close')
    click('goal:'+gid)
    click('deleteGoal:'+gid)
    submit()
    assert get('free(data)') == 560004 and get('data.goals.length') == 0
    assert get('data.log.some(t=>t.goal)')

    click('tab:0')
    click('tax')
    submit(value=100)
    click('accounts')
    submit(value=100)
    click('debts')
    click('borrow')
    submit(name='Иван',value=400)
    click('debts')
    click('repay:'+get('data.debts[0].id'))
    submit(value=400)
    assert get('free(data)') == 550004 and get('weekly(data).spent') == 30000
    click('calc')
    fill(value=926)
    assert '2 ч' in p.inner_text('#result')
    click('close')
    click('tab:3')
    click('wish')
    submit(name='Наушники',value=463)
    stamp=get('data.wishes[0].time')
    assert '1 ч 0 мин' in p.inner_text('main')
    click('settings')
    with p.expect_download() as download:
        click('export')
    backup=download.value.path()
    submit(rate=500)
    ctx.set_offline(True)
    p.reload()
    assert get('data.rate') == 50000
    assert get('balance(data)') == 560004
    click('tab:3')
    assert get('data.wishes[0].time') == stamp
    get('()=>{const t=Date.now();Date.now=()=>t+172801000; tick()}')
    assert '48 часов прошли' in p.inner_text('main')
    click('settings')
    p.set_input_files('#backup',backup)
    p.wait_for_selector('form .red')
    submit()
    assert get('data.rate') == 46300
    assert json.loads(Path(backup).read_text()) == get('data')
    click('settings')
    old={'transactions':[{'type':'income','category':'Зарплата','date':'2024-01-01','amount':'123,45'}],'goals':[{'name':'Права','saved':1,'target':10}]}
    p.set_input_files('#backup',{'name':'old.json','mimeType':'application/json','buffer':json.dumps(old).encode()})
    p.wait_for_selector('form .red')
    submit()
    assert get('free(data)') == 12245
    click('settings')
    click('restore')
    submit()
    assert get('free(data)') == 550004
    click('tab:0')
    for cat,amount in [('Транспорт',120),('Покупки',180),('Жильё',250),('Здоровье',50)]:
        click('out')
        p.locator('input[value="'+cat+'"]').check()
        submit(value=amount)
    assert get('weekly(data).left') == -50000
    assert get('weekly(data).color') == '#ff3b30'
    click('tab:1')
    click('mode:out')
    assert p.locator('.donut circle').count()==5
    p.locator('.donut').click(position={'x':300,'y':165})
    assert get('selected') == 'Еда'
    p.locator('.donut').click(position={'x':30,'y':165})
    assert get('selected') == 'Покупки'
    p.locator('button[data-act="segment:2"]').click()
    assert get('selected') == ''
    for width in (320,375,390,430,768,1280):
        p.set_viewport_size({'width':width,'height':760})
        for i in range(4):
            click('tab:'+str(i))
            assert get('document.body.scrollWidth <= innerWidth'), (width,i)
    assert not errors, errors
    print('Passed: wallet, limits, analytics, goals, tax, transfer, debt, calculator, wishes, offline, backup, import, layout')
    browser.close()
