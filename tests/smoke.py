"""Browser checks with generated records only. Run from the repository root."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from pathlib import Path
from struct import pack
import sqlite3
import os
from playwright.sync_api import sync_playwright

def string(s):
    return pack('<Q',len(s))+s.encode()

def cat(name):
    raw=bytes(12)+pack('<Q',len(name))+name.encode('utf-16le')
    raw+=string('')+bytes(16)+string('')+bytes(80)+pack('<i',300)+bytes(284)
    raw+=string('voice')+bytes(8)+pack('<7i',1,2,3,4,5,6,7)+bytes(56)+string('ok')+bytes(5)
    raw+=string('DefaultMove')+string('TestSkill')*9+(string('TestPassive')+pack('<I',1))*4
    raw+=string('Cleric')+pack('<Idqq',4,0,12,-1)
    n=len(raw)-15
    return pack('<IB',len(raw),240)+b'\xff'*(n//255)+bytes([n%255])+raw

def fixture():
    db=sqlite3.connect(':memory:')
    for table in ('properties','files','cats','furniture'):
        db.execute(f'create table {table}(key primary key,data)')
    db.execute("insert into properties values ('current_day',20)")
    house=pack('<II',0,3)
    for i,name in enumerate(['Pip','Dot','Kit'],1):
        db.execute('insert into cats values (?,?)',(i,cat(name)))
        house+=pack('<Q',i)+string('Attic')+bytes(24)
        db.execute('insert into furniture values (?,?)',(i,bytes(4)+string('chair')+pack('II',2 if i==1 else 0,0)+string('Attic')))
    ped=pack('<qqq',0,2,3)+bytes([0,0,128,128])+bytes(16)
    ped+=pack('<qqqd',1,9,10,0)+pack('<qqqd',2,9,11,0)+bytes(64)
    db.executemany('insert into files values (?,?)',[('house_state',house),('pedigree',ped)])
    return db.serialize()

server=ThreadingHTTPServer(('127.0.0.1',0),SimpleHTTPRequestHandler)
Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'))
    page=browser.new_page(viewport={'width':768,'height':1024},has_touch=True)
    page.set_default_timeout(4000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    def respond(route):
        file=route.request.url.split('/')[-1]
        if os.getenv('CATALOG_DIR') and file.endswith('.json'):
            return route.fulfill(path=Path(os.environ['CATALOG_DIR'])/file,headers={'Access-Control-Allow-Origin':'*'})
        data={'furniture_db.json':[dict(furniture_code='chair',furniture_name='Chair',stats={'comfort':2},shape_matrix=['11'])],
              'abilities_combined.json':{'abilities':[dict(ability_name='Skill',ability_code='TestSkill',description='Test effect')]}}
        route.fulfill(json=data.get(file,[]),headers={'Access-Control-Allow-Origin':'*'})
    page.route('https://**/*',respond)
    page.goto(f'http://127.0.0.1:{server.server_port}/')
    def upload(data):
        page.set_input_files('#save',dict(name='generated.sav',mimeType='application/octet-stream',buffer=data))
        page.wait_for_selector('#save:enabled')
        print(page.inner_text('#status'),errors)
    def tab(name):
        page.locator('nav').get_by_text(name,exact=True).click()
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),name
    upload(fixture())
    assert 'Rare (inferred)' in page.inner_text('#cards')
    tab('Colony')
    assert page.locator('.catcard').count()==3
    page.fill('#catSearch','Pip')
    page.click('.catcard button')
    detail=page.inner_text('#detailbody')
    print(detail)
    for value in ['Age 8','Level 4','Cleric','LUCK','DefaultMove','body 300']:
        assert value in detail,value
    page.select_option('#detailbody select','Tank')
    page.click('#detail > button')
    upload(fixture())
    assert 'TANK' in page.inner_text('#catCards')
    tab('Breeding')
    assert 'Related through Cat #9' in page.inner_text('#comparison')
    page.locator('#comparison button').first.click()
    assert 'No shared ancestry' in page.inner_text('#comparison')
    tab('Adventures')
    page.click('#party summary')
    page.click('#scan')
    page.wait_for_function("document.querySelector('#memorial').textContent.includes('0 death flags')")
    page.click('#suggest')
    page.fill('[name=location]','Test room')
    page.fill('[name=outcome]','Won')
    page.click('#logRun button')
    upload(fixture())
    assert 'Won' in page.inner_text('#runs')
    tab('Designer')
    page.evaluate("movePiece(1,'Floor1_Large')")
    page.click('#undoMove')
    assert page.evaluate("draft[0].room==='Attic'")
    tab('House & planner')
    page.select_option('#goal','comfort')
    page.click('#plan')
    if not os.getenv('CATALOG_DIR'):
        assert '3 recommended' in page.inner_text('#result')
        page.fill('#budget','4')
        page.click('#plan')
        assert '2 recommended' in page.inner_text('#result')
        assert page.evaluate("""()=>{
          catalog.set('bench',{stats:{comfort:3},shape_matrix:['111']})
          items.push({id:4,code:'bench',room:'Attic'})
          return optimize('Attic','comfort',3,4).map(f=>f.code)
        }""")==['chair','chair']
    tab('Guide')
    page.wait_for_function("document.querySelector('#guideStatus').textContent.includes('records loaded')")
    page.wait_for_selector('#reloadGuide:enabled')
    print(page.inner_text('#guideStatus'))
    page.fill('#query','Putrefy' if os.getenv('CATALOG_DIR') else 'Test effect')
    assert page.locator('#entries article').count()>0
    upload(b'bad')
    assert 'Import error' in page.inner_text('#status')
    assert not errors,errors
    print('PASS')
