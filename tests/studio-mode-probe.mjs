import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {chromium} from 'playwright-core';

// 不需要工坊服务器。提供原版 ZIP 时，在隔离的浏览器里打开其中的书架并读回备份。
const zip=process.env.STUDIO_SOURCE_ZIP,samples=process.env.NOVEL_SAMPLE_DIR;
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const page=await browser.newPage(),errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.setDefaultTimeout(7000);
const data={_type:'moyun_full_book_backup',id:'one',novel:{title:'潮汐',theme:'悬疑',worldView:'双月',synopsis:'潮汐站'},
  chapters:[{id:'m',title:'抵达',content:'  原文。\n{{user}}  ',versions:[{content:'旧稿',savedAt:123}]},{branchId:'b',title:'离开',content:'支线原文'}],
  branchList:[{id:'main',name:'主线'},{id:'b',name:'归航',parentId:'main',forkChapterId:'m',forkIndex:0}],activeBranchId:'b',
  branchData:{main:{volumes:[{title:'主卷',startChapter:1,endChapter:2}],chapterOutlines:[{chapterNo:2,title:'待写',content:'细纲'}]},b:{volumes:[{title:'支卷',startChapter:1,endChapter:1}]}},
  characters:[{id:'a',name:'小林',desc:'观测员',profile:{currentState:'失联'}}],storyBible:{context:{excludedCharacterIds:['a']}},
  foreshadowMatrix:[{tag:'潮声',status:'回收',resolvedChapter:'三'}],apiKey:'PRIVATE',memoryLibrary:{requests:['PRIVATE']}};
const file=(name,buffer)=>({name,buffer:Buffer.from(buffer),mimeType:'application/octet-stream'});
async function convert(input){
  await page.setInputFiles('#studioFile',input);
  await page.waitForSelector('#studioImportStatus.ok,#studioImportStatus.err');
  assert(!await page.isDisabled('#studioDownload'),await page.textContent('#studioImportStatus'));
}
async function download(){
  const [out]=await Promise.all([page.waitForEvent('download'),page.click('#studioDownload')]);
  const bytes=fs.readFileSync(await out.path());await out.delete();
  return JSON.parse(bytes.toString('utf8'));
}
async function readBack(book){
  if(!zip)return;
  const target=await browser.newPage();target.setDefaultTimeout(10000);
  target.on('pageerror',e=>errors.push(e.message));
  await target.route('**/*',route=>{
    const url=new URL(route.request().url()),entry=url.pathname.slice(1),type=entry.split('.').pop();
    if(url.host!=='studio.test'||!/^novel\/[\w-]+\.(js|css|html)$/.test(entry))return route.abort();
    return route.fulfill({contentType:({html:'text/html',css:'text/css',js:'application/javascript'})[type]+'; charset=utf-8',body:execFileSync('tar',['-xOf',zip,entry])});
  });
  await target.goto('https://studio.test/novel/index.html');
  await target.click('[data-nav=shelf]');
  await target.waitForSelector('#ns-book-list .ns-book-card');
  await target.setInputFiles('#ns-import-json',file('backup.json',JSON.stringify(book)));
  const title=book.title;
  await target.waitForFunction(title=>document.querySelector('.ns-cover-title')?.textContent===title,title);
  await target.reload();await target.click('[data-nav=shelf]');
  await target.waitForFunction(title=>document.querySelector('.ns-cover-title')?.textContent===title,title);
  const stored=await target.evaluate(async()=> (await window.NovelStorage.loadAllBooks())[0]);
  assert.deepEqual(stored.volumes,book.volumes);assert.deepEqual(stored.lore,book.lore);
  await target.locator('[data-act=open-book]').first().click();
  await target.waitForSelector('#ns-editor');
  assert.equal(await target.inputValue('#ns-editor'),book.volumes[0].chapters[0].content);
  if(book.branches){
    await target.selectOption('#ns-write-branch-select',book.branches.find(b=>b.isMain).id);
    await target.waitForFunction(()=>document.querySelector('#ns-editor').value.includes('原文。'));
  }
  console.log('PASS 工坊书架导入、刷新和打开',title,book.volumes.flatMap(v=>v.chapters).length,'章');
  await target.close();
}
try{
  await page.goto(new URL('../转换空间站.html#studio',import.meta.url).href);
  assert(await page.isVisible('#studioWorkspace'));
  await convert(file('书库.json',JSON.stringify({books:[{id:'other',novel:{title:'空书'}},data],currentBookId:'one'})));
  assert.equal(await page.inputValue('#studioTitle'),'潮汐');
  await page.fill('#studioTitle','潮汐站');await page.selectOption('#studioBook','0');
  assert.equal((await download()).volumes[0].chapters.length,0);
  await page.selectOption('#studioBook','1');
  const book=await download();assert.equal(book.title,'潮汐站');assert.equal(book.volumes[0].title,'支卷');
  assert(!JSON.stringify(book).includes('PRIVATE'));assert.equal(book.lore[0].enabled,false);
  assert.equal(book.lore.find(row=>row.category==='plot').status,'resolved');
  assert.equal(book.branches[0].volumes[0].chapters[1].outline,'细纲');
  assert.equal(book.branches[0].volumes[0].chapters[0].versions[0].content,'旧稿');
  await readBack(book);
  await page.selectOption('#studioBranch','0');assert.equal((await download()).volumes[0].title,'主卷');
  await convert(file('纯文本.txt','第一卷 起航\n第一章 启程\n第一段。\n第二卷 回港\n第二章 归航\n第二段。'));
  const txt=await download();assert.equal(txt.volumes.length,2);assert.deepEqual(txt.volumes.map(v=>v.chapters.length),[1,1]);assert.equal(txt.volumes[1].chapters.at(-1).content,'第二段。');
  await page.click('#novelModeBtn');
  await page.setInputFiles('#novelFile',file('星河.txt','第一章 清晨\n逐渐醒来。\n第二章 夜晚\n月亮升起。'));
  await page.waitForSelector('[data-novel-stage="2"].active');
  await page.click('[data-novel-step="4"]');await page.selectOption('#novelExportFormat','epub');
  const [epub]=await Promise.all([page.waitForEvent('download'),page.click('#novelDownload')]);
  await page.click('#studioModeBtn');await convert(file('星河.epub',fs.readFileSync(await epub.path())));await epub.delete();
  const ebook=await download();assert.equal(ebook.title,'星河');
  assert.deepEqual(ebook.volumes[0].chapters.map(ch=>ch.content),['逐渐醒来。','月亮升起。']);
  await readBack(ebook);
  for(const width of [320,390,1280]){
    await page.setViewportSize({width,height:820});await page.click('#themeBtn');
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'页面溢出 '+width);
  }
  if(samples)for(const name of ['龙族.txt','龙族_小说.txt','龙族_Moyun_设定.json']){
    const source=path.join(samples,name);if(!fs.existsSync(source))continue;
    await convert(source);const output=await download(),chapters=output.volumes.flatMap(v=>v.chapters);
    assert.equal(chapters.length,name==='龙族.txt'?108:107);
    console.log(name,await page.textContent('#studioStats'));await readBack(output);
  }
  await page.setInputFiles('#studioFile',file('损坏.json','{'));
  await page.waitForSelector('#studioImportStatus.err');assert(await page.isDisabled('#studioDownload'));
  assert.deepEqual(errors,[]);console.log('PASS 书库选择、分支、空章、普通小说、手机布局、异常文件');
}finally{await browser.close()}
