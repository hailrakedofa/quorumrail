'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const fs=require('node:fs/promises');
const os=require('node:os');
const axePath=require.resolve('axe-core/axe.min.js');
const source=process.env.QR_ENTRY||path.resolve(__dirname,'../Quorumrail.html');
async function main(){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox']});
  let checks=0,network=[],errors=[];
  const ok=(v,msg)=>{checks++;assert.ok(v,msg)};
  const eq=(a,b,m)=>{checks++;assert.equal(a,b,m)};
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'quorumrail-'));
  try{
    const context=await browser.newContext({offline:true,acceptDownloads:true,viewport:{width:1360,height:890},hasTouch:true});
    context.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url())});
    const page=await context.newPage();
    page.on('pageerror',e=>errors.push(String(e)));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    const local=pathToFileURL(source).href;
    await page.goto(local);
    const title=()=>page.locator('#results-title').innerText();
    const value=id=>page.locator('#'+id).inputValue();
    eq(await title(),'Final voting tick');eq(await page.locator('#result-badge').innerText(),'ACTIVE');
    ok((await page.locator('#quorum-note').innerText()).startsWith('Met'));
    ok((await page.locator('#approval-note').innerText()).startsWith('Against leads'));
    ok((await page.locator('#counter').innerText()).includes('75,001'));
    await page.getByRole('button',{name:/After deadline/}).click();eq(await title(),'Closed · tally fails');
    await page.getByRole('button',{name:/Snapshot/}).click();eq(await title(),'Voting has not opened');
    ok((await page.locator('#phase-note').innerText()).includes('1 block'));
    await page.getByRole('button',{name:/Last vote/}).tap();eq(await title(),'Final voting tick');
    await page.locator('#for').fill('820001');
    await page.getByRole('button',{name:/After deadline/}).click();eq(await title(),'Closed · tally passes');
    const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Export JSON'}).click();
    const d=await pending;eq(d.suggestedFilename(),'quorumrail-report.json');
    const dest=path.join(dir,d.suggestedFilename());await d.saveAs(dest);
    const rep=JSON.parse(await fs.readFile(dest,'utf8'));eq(rep.input.for,'820001');
    eq(rep.result.tallyOutcome,'pass');
    eq(rep.result.possibleNextForWeight,null);
    await page.getByRole('button',{name:'Timestamp example'}).click();eq(await value('mode'),'timestamp');
    ok((await page.locator('#now-label').innerText()).includes('UTC'));eq(await title(),'Voting is open');
    ok((await page.locator('#quorum-note').innerText()).includes('800,000'));
    await page.locator('#file').setInputFiles(dest);await page.waitForFunction(()=>document.querySelector('#mode').value==='blocknumber');eq(await title(),'Closed · tally passes');
    await page.locator('#file').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{"schema":"different"}')});
    await page.locator('#import-error').waitFor({state:'visible'});
    eq(await title(),'Closed · tally passes');
    await page.locator('#for').fill('1e12');eq(await title(),'Input needs attention');
    ok(await page.getByRole('button',{name:'Export JSON'}).isDisabled());ok(await page.locator('#rules').isHidden());
    eq(await page.locator('#for').getAttribute('aria-invalid'),'true');
    await page.getByRole('button',{name:'Block example'}).click();eq(await title(),'Final voting tick');
    await page.locator('#current').fill('281474976710655');ok((await page.locator('#now-label').innerText()).includes('OFF SCALE'));
    await page.locator('#deadline').fill('22610420');ok(await page.getByRole('button',{name:/Last vote/}).isDisabled());
    await page.getByRole('button',{name:'Block example'}).click();
    await page.locator('#jump-after').focus();await page.keyboard.press('Enter');eq(await title(),'Closed · tally fails');
    await page.getByRole('button',{name:'Block example'}).click();
    for(const width of [320,360,390,420,500,640,768,810,811,950,1160,1360,1600]){
      await page.setViewportSize({width,height:900});
      for(const demo of ['Block example','Timestamp example']){
        await page.getByRole('button',{name:demo}).click();
        ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'horizontal overflow '+width);
        ok(await page.getByRole('button',{name:'Export JSON'}).isVisible(),'download '+width);
      }
    }
    const axe=await fs.readFile(axePath,'utf8');
    for(const width of [320,390,811,1100,1360]){
      await page.setViewportSize({width,height:910});
      for(const mode of ['Block example','Timestamp example','Block example']){
        await page.getByRole('button',{name:mode}).click();
        if(mode==='Timestamp example') await page.locator('#quorum').fill('invalid');
        const violations=await page.evaluate(axe+'\n;axe.run().then(r=>r.violations.map(v=>[v.id,v.nodes.map(n=>n.target)]))');
        eq(JSON.stringify(violations),'[]','axe at '+width);
      }
    }
    await page.setViewportSize({width:1340,height:925});
    await page.getByRole('button',{name:'Block example'}).click();
    if(process.env.QR_SCREENSHOT){await page.locator('#announce').evaluate(n=>n.setAttribute('style','visibility:hidden'));await page.screenshot({path:process.env.QR_SCREENSHOT,type:'jpeg',quality:81});}
    eq(network.length,0,network.join(', '));eq(errors.length,0,errors.join('\n'));
    console.log(checks+' browser checks; 26 responsive states; 15 axe scans; 0 HTTP requests; 0 app errors');
  }finally{await browser.close();await fs.rm(dir,{recursive:true,force:true});}
}
main().catch(e=>{console.error(e);process.exitCode=1});
