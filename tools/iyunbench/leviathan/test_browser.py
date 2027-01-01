"""Optional local UI interaction check; needs a previously installed browser/playwright."""
import json, os, threading, unittest
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from server import Application, Server, Sources, ROOT
class BrowserTests(unittest.TestCase):
    def exercise(self,source,output):
        server=Server(0,Application(source));worker=threading.Thread(target=server.serve_forever,daemon=True);worker.start();url=f'http://127.0.0.1:{server.server_address[1]}'
        try:
            with sync_playwright() as p:
                browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage']);page=browser.new_page(viewport={'width':1440,'height':960});errs=[];remote=[];page.on('pageerror',lambda e:errs.append(str(e)));page.on('request',lambda q:remote.append(q.url) if not q.url.startswith(url+'/') else None)
                page.goto(url);expect(page.locator('#sources .source').first).to_be_visible();page.screenshot(path=str(ROOT/output))
                page.locator('#sources .source').first.click();expect(page.locator('.window').first).to_be_visible();page.locator('.window').first.get_by_role('button',name='Inspect').click();expect(page.locator('#citation')).to_be_visible();expect(page.locator('#citation')).to_contain_text('Quote SHA-256')
                if source.demo:expect(page.locator('#citation')).to_contain_text('Fictional example only')
                else:expect(page.locator('#citation')).to_contain_text('Exact raw bytes unavailable')
                page.locator('.window').first.get_by_role('button',name='Add to question').click();expect(page.locator('#selected .chip')).to_have_count(1);page.locator('#question').fill('What can be confirmed?');page.get_by_role('button',name='Ask').click();expect(page.locator('.msg.assistant')).to_be_visible()
                if source.demo:expect(page.locator('.msg.assistant')).to_contain_text('No model is connected')
                else:expect(page.locator('.msg.assistant')).to_contain_text('No quotation or answer generated')
                page.screenshot(path=str(ROOT/('interaction-'+output)));page.set_viewport_size({'width':390,'height':844});expect(page.get_by_role('button',name='Ask')).to_be_visible();assert page.evaluate('document.documentElement.scrollWidth <= innerWidth');page.screenshot(path=str(ROOT/('mobile-'+output)),full_page=True)
                self.assertEqual(errs,[]);self.assertEqual(remote,[]);browser.close()
        finally:server.shutdown();server.server_close();worker.join(3)
    def test_fictional_demo_ui(self):self.exercise(Sources(demo=True),'demo.png')
    def test_actual_pinned_metadata_ui(self):self.exercise(Sources(Path(os.environ.get('CHECKPOINTS',ROOT.parent/'private-data/checkpoints'))),'actual.png')
if __name__=='__main__':unittest.main()
