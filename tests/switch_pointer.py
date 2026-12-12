"""Playwright regression. CHROME may point to a local Chromium binary."""
from pathlib import Path
import json, os
from playwright.sync_api import sync_playwright

def exercise(page, language, save=None):
    page.locator('#lang-' + language).click()
    page.locator('[data-hsr-tab=switch]').click()
    page.locator('[data-seg=cmtype][data-value=icm]').click()
    page.evaluate("""() => {
      window.events = [];
      window.snapshot = () => {
        const tip = document.querySelector('#abbr-tooltip');
        const group = document.querySelector('[data-seg=icm].active');
        return {group: group?.dataset.value, pressed: group?.getAttribute('aria-pressed'),
          unknown: document.querySelector('[data-seg=icm][data-value=unknown]').getAttribute('aria-pressed'),
          output: document.querySelector('#switchOutput').textContent.trim(),
          tip: tip.hidden ? null : tip.getBoundingClientRect().toJSON()};
      };
      for (const type of ['mouseover','pointerdown','mousedown','focusin','pointerup','mouseup','click'])
        document.addEventListener(type, e => events.push({type, target: e.target.tagName,
          id:e.target.id, value:e.target.closest('button')?.dataset.value, x:e.clientX,y:e.clientY,
          trusted:e.isTrusted, ...snapshot()}),true);
    }""")
    for value in ['D', 'unknown']:
        control = page.locator(f'[data-seg=icm][data-value={value}]')
        control.evaluate("el=>el.scrollIntoView({block:'center'})")
        page.wait_for_timeout(85)
        r = control.bounding_box()
        page.mouse.move(r['x']+18, r['y']+14, steps=5)
        if value == 'unknown':
            before = page.evaluate('snapshot()')
            if save: save('D')
        page.mouse.down()
        page.wait_for_timeout(75)
        if value == 'unknown' and save: save('down')
        page.mouse.up()
        page.wait_for_timeout(95)
        if value == 'unknown' and save: save('up')
        if value == 'D':
            page.keyboard.press('Escape')
            page.locator('.switch-safety').evaluate("e=>e.scrollIntoView({block:'center'})")
    return dict(before=before, box=r, after=page.evaluate('snapshot()'), events=page.evaluate('events'))

def check(trace):
    before, after = trace['before'], trace['after']
    assert before['group'] == 'D' and before['pressed'] == 'true'
    assert after['group'] == 'unknown' and after['pressed'] == after['unknown'] == 'true', trace
    assert after['output'] and after['output'] != before['output'] and not after['tip']
    for event in ['mousedown', 'mouseup', 'click']:
        assert any(e['type']==event and e.get('value')=='unknown' and e['trusted'] for e in trace['events'])

if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROME'))
        for w, h in [(1024, 768), (1440, 900)]:
            for lang in ['de', 'en']:
                p = browser.new_page(viewport=dict(width=w,height=h))
                p.goto((Path(__file__).resolve().parents[1]/'index.html').as_uri())
                trace = exercise(p, lang)
                print(w, lang, json.dumps(trace['after'], ensure_ascii=False))
                check(trace)
                p.close()
        browser.close()
