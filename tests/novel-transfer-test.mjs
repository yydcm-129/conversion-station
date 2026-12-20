import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const html=fs.readFileSync(path.join(root,'转换空间站.html'),'utf8');
const script=html.slice(html.lastIndexOf('<script>')+8,html.lastIndexOf('</script>'));
new Function(script);
function extract(source,name){
  const lines=source.split(/\r?\n/),index=lines.findIndex(line=>new RegExp('^ *(?:async )?function '+name+'\\(').test(line));
  assert(index>=0,'缺少函数 '+name);
  if(lines[index].trimEnd().endsWith('}'))return lines[index];
  const end=lines.findIndex((line,i)=>i>index&&line===lines[index].match(/^ */)[0]+'}');
  assert(end>index,'函数未闭合 '+name);
  return lines.slice(index,end+1).join('\n');
}
const elementMap=new Map();
function element(id){
  if(!elementMap.has(id))elementMap.set(id,{value:'',textContent:'',disabled:false,classList:{add(){},remove(){},toggle(){}},append(){},addEventListener(){}});
  return elementMap.get(id);
}
const state={novel:{chapters:[],title:'',author:''}};
const names=['studioText','studioList','studioVolumes','studioLore','buildStudioBook','safeText','makeId','normalizeNovelTransferCharacter','copyNovelTransferValue','normalizeNovelTransferBook','convertMojanNovelBook','parseNovelTransferJson','parseNovelTransferTxt','parseMojanReadingFile','isNovelHeadingLine','splitNovelText','guessNovelTitleFromText','guessNovelAuthorFromText','collectNovelVolumeBounds','readNovelExtractFields','buildNovelMoyunOutput','novelTransferSummary','activateNovelTransferBook','saveNovelTransferEdits','buildNovelTxtParts'];
const constants=['novelChapterHeadingPattern','novelVolumeHeadingPattern'].map(name=>script.split(/\r?\n/).find(line=>line.startsWith('    const '+name+'=')));
const api=new Function('$','state',"const VERSION='v0.1.7';function renderNovelChapters(){}function clearStatus(id){$(id).textContent=''}\n"+constants.join('\n')+'\n'+names.map(name=>extract(script,name)).join('\n')+'\nreturn {'+names.join(',')+'};')(element,state);

// 合成夹具只包含人为编写的短文本，结构来自墨匠小说页公开的 storage/app/workflow 实现。
const source={id:'source-book',title:'雨港来信',genre:'悬疑',style:'第三人称有限视角',premise:'调查员在雨港寻找一封信。',rules:['不提前揭示信件来历'],arc:{opening:'收到来信',ending:'查明真相'},volumeOutline:[{title:'远航',goal:'寻找证人'}],pace:'slow',apiKey:'DO_NOT_EXPORT',
  lore:[{id:'char-a',category:'character',name:'林舟',content:'调查员 {{user}}',state:'健康',enabled:true},{id:'char-b',category:'character',name:'未登场者',content:'隐藏身份',enabled:false},{id:'world-a',category:'world',name:'雨港',content:'潮汐规律异常',enabled:true},{id:'world-off',category:'world',name:'弃用城',content:'不得自动启用',enabled:false},{id:'plot-a',category:'plot',name:'来信',content:'信封上的印记',status:'planted',plantedIn:'c1',enabled:true}],
  volumes:[{id:'v1',title:'第一卷 来信',plan:{goal:'发现线索',events:[{title:'灯灭'}]},chapters:[{id:'c1',title:'第一章',content:'  原文 {{user}} 与你。\r\n\r\n\r\n灯灭了。  ',summary:'收到来信',outline:'雨中收到信',versions:[{content:'原稿 {{user}}',summary:'旧摘要',at:1700000000000,label:'改稿前'}],finalized:{content:'定稿正文',summary:'定稿摘要',changes:[{id:'char-a',fields:{state:'手部受伤'}},{item:{id:'world-new',category:'world',name:'渡口',content:'唯一航线',enabled:true}}]}},{id:'c2',title:'第二章',content:'',outline:'尚未写出的细纲'}]},{id:'v2',title:'第二卷 计划',chapters:[]}]};
source.volumes[0].chapters[0].adaptation={parts:[{content:'PRIVATE_ORIGINAL_CHAT'}]};
const transferred=api.parseNovelTransferJson(source,'工程.json');
const book=transferred.books[0];
assert.equal(transferred.sourceType,'墨匠工程备份');
assert.equal(book.chapters.length,2);
assert.equal(book.chapters[0].content,source.volumes[0].chapters[0].content);
assert.equal(book.chapters[0].versions[0].savedAt,1700000000000);
assert.equal(book.chapters[0].conversionSource.finalized.content,'定稿正文');
assert.equal(book.chapterOutlines[1].content,'尚未写出的细纲');
assert.equal(book.novel.volumes.length,2);
assert(book.novel.volumes[0].summary.includes('灯灭'));
assert.equal(book.foreshadowMatrix[0].status,'埋设');
assert.equal(book.foreshadowMatrix[0].setupChapter,'c1');
assert(!JSON.stringify(book).includes('PRIVATE_ORIGINAL_CHAT'));
assert(book.characters[0].desc.includes('手部受伤'));
assert(book.characters[0].desc.includes('{{user}}'));
assert(book.storyBible.world.entries.some(item=>item.id==='world-new'));
assert.equal(book.storyBible.world.entries.find(item=>item.id==='world-off').contextPolicy,'never');
assert.deepEqual(book.storyBible.context.excludedCharacterIds,['char-b']);
assert.equal(book.writingStyles[0].prompt,source.style);
assert.equal(book.activeStyleIds[0],book.writingStyles[0].id);
assert.equal(book.storyBible.project.narrativeRules,source.rules[0]);
assert(!JSON.stringify(book).includes('DO_NOT_EXPORT'));
assert(!book.novel.worldView.includes('不得自动启用'));
assert.equal(api.parseNovelTransferJson({data:JSON.stringify({book:source})}).books[0].title,source.title);
assert.equal(api.parseNovelTransferJson({title:'仅设定',volumes:[],lore:source.lore}).books[0].chapters.length,0);
const library=api.parseNovelTransferJson({currentBookId:'b',characters:[{name:'镜像'}],books:[{id:'a',novel:{title:'甲'}},{id:'b',novel:{title:'乙'}}]});
assert.equal(library.books[0].characters.length,0);
assert.equal(library.books[1].characters[0].name,'镜像');
assert.throws(()=>api.parseNovelTransferJson({title:'坏数据',volumes:[{}]}));
assert.throws(()=>api.parseNovelTransferJson({novel:{title:5},chapters:[]}));
assert.throws(()=>api.parseNovelTransferJson({novel:{title:'x'},chapters:[{content:{bad:true}}]}));
console.log('PASS 墨匠工程映射、定稿变更、停用设定、细纲、文风、无正文项目和异常输入');

const native={id:'native',novel:{title:'原生书',author:'作者',theme:'主题',synopsis:'简介',worldView:'世界 {{user}}',outline:'大纲',negativePrompt:'限制',volumes:[{id:'v',title:'原卷',startChapter:1,endChapter:1}]},chapters:[{id:'n1',branchId:'side',title:'支线',content:'第一人称我，第二人称你，{{user}}。\r\n\n\n尾段。',summary:'原摘要',storyTime:'初春',versions:[{title:'旧稿',content:'旧正文',savedAt:1700000000000}],activeVersionIdx:1}],characters:[{id:'a',name:'甲',desc:'甲 {{user}}',relationships:[{targetId:'b',targetName:'乙',description:'友人',changeReason:'共同经历'}]},{id:'b',name:'乙',desc:'乙'}],branchList:[{id:'main',name:'主线'},{id:'side',name:'支线',parentId:'main'}],activeBranchId:'side',branchData:{main:{outline:'主线大纲'},side:{outline:'支线大纲'}},chapterOutlines:[{id:'o1',chapterNo:1,content:'原细纲'}],chapterIndexDrafts:[{id:'i1',content:'索引'}],foreshadowMatrix:[{id:'f1',content:'伏笔'}],summaries:[{id:'s1',content:'总结'}],storyBible:null,memoryLibrary:{memories:[{chapterId:'n1',text:'事实'}]},writingStyles:[{id:'ws',name:'原文风',prompt:'原约束'}],activeStyleIds:['ws'],narrativePerson:'first',globalSettings:{apiKey:'NEVER'},imageProfiles:[{apiKey:'NEVER'}]};
const nativeBook=api.parseNovelTransferJson({data:{books:[native,source],currentBookId:source.id}});
assert.equal(nativeBook.activeIndex,1);
state.novel.transferBooks=nativeBook.books;
api.activateNovelTransferBook(0);
const output=api.buildNovelMoyunOutput();
assert.equal(output.id,native.id);
assert.equal(output.chapters[0].id,'n1');
assert.equal(output.chapters[0].content,native.chapters[0].content);
assert.equal(output.chapters[0].branchId,'side');
assert.equal(output.chapters[0].summary,'原摘要');
assert.equal(output.chapters[0].storyTime,'初春');
assert.deepEqual(output.chapters[0].versions,native.chapters[0].versions);
assert.deepEqual(output.characters[0].relationships,native.characters[0].relationships);
assert.deepEqual(output.branchData,native.branchData);
assert.deepEqual(output.novel,native.novel);
assert.deepEqual(output.memoryLibrary,native.memoryLibrary);
assert(!JSON.stringify(output).includes('NEVER'));
element('novelSynopsis').value='本页编辑';
api.saveNovelTransferEdits();api.activateNovelTransferBook(1);api.activateNovelTransferBook(0);
assert.equal(element('novelSynopsis').value,'本页编辑');
const poisoned=api.copyNovelTransferValue(JSON.parse('{"__proto__":{"polluted":true},"apiKey":"secret","safe":"正文"}'));
assert.equal(poisoned.safe,'正文');assert.equal(Object.hasOwn(poisoned,'__proto__'),false);assert.equal({}.polluted,undefined);
console.log('PASS 墨韵已有设定、原文、人称、ID、关系、分支、旧稿和记忆保留，书库切换不串书');

const txt=api.buildNovelTxtParts(output).join('\n');
const txtBook=api.parseNovelTransferTxt(txt,'roundtrip.txt');
assert.equal(txtBook.chapters.length,output.chapters.length);
assert.equal(txtBook.chapters[0].title,'支线');
assert.equal(txtBook.chapters[0].content,output.chapters[0].content.replace(/\r\n?/g,'\n').trim());
assert.equal(txtBook.novel.author,'作者');
assert.equal(api.isNovelHeadingLine('序 章 雨中来信'),'序 章 雨中来信');
const mdBook=api.parseMojanReadingFile('# 雨港\n\n> 题材：悬疑\n\n## 核心大纲\n\n寻找来信。\n\n## 第一卷\n\n### 雨中\n\n正文甲\n\n### 灯灭\n\n正文乙','雨港.md',true);
assert.equal(mdBook.chapters.length,2);assert.equal(mdBook.novel.synopsis,'寻找来信。');assert.equal(mdBook.chapters[1].content,'正文乙');
const divider='='.repeat(30);
const mojanText=['《雨港》','','【简介】','寻找来信。','',divider,'卷一',divider,'','雨中','','正文甲','','','灯灭','','（本章暂无正文）','','',divider,'卷二',divider,'','远航','','正文乙'].join('\n');
const readingBook=api.parseMojanReadingFile(mojanText,'雨港.txt',false);
assert.deepEqual(readingBook.chapters.map(c=>c.content),['正文甲','','正文乙']);
assert.equal(readingBook.novel.volumes[1].startChapter,3);
assert.equal(readingBook.novel.synopsis,'寻找来信。');
assert.equal(api.parseMojanReadingFile('《雨港》\n第一章\n正文','普通.txt',false),null);
console.log('PASS 本站 TXT 往返、带括号标题、墨匠 TXT 和 Markdown');

// 在本地安装存在时直接执行最新版墨韵的真实导入函数，外部源码不入库。
const moyunFile=process.env.MOYUN_SOURCE||'F:/yydcm129/codex 墨韵接手/Moyun/assets/js/moyun.js';
if(fs.existsSync(moyunFile)){
  const text=fs.readFileSync(moyunFile,'utf8');
  const fields=text.match(/^    const PRESET_FIELDS=.*$/m)[0]+'\n'+text.match(/^    const BOOK_FIELDS=.*$/m)[0];
  const helpers=['validateTransferJson','validateBookPayload','resolveImportedBookData','restoreLegacyBookContext','mergeBookTransfer','normalizeImportedChapter','normalizeSnowwingStoryTime','splitSnowwingChapterStoryTime','normalizeSnowwingChapterStoryTimeRecord','normalizeChapterOutline','normalizeNovelVolumes','normalizeForeshadowMatrix','normalizeDarklineStatus','createStoryBibleEntry','normalizeStoryBibleEntry','normalizeStoryBibleTextList','normalizeStoryBibleIdList'];
  // 提供宿主的 ID、复制、字数统计与类型列表，运行真实读取、合并和工作台字段规范化函数。
  const actual=new Function('deepClone','uid','getCleanWordCount',"const TRANSFER_LABELS={}, STORY_BIBLE_ENTRY_TYPES=[{id:'custom'}];\n"+fields+'\n'+helpers.map(name=>extract(text,name)).join('\n')+'\nreturn {'+helpers.join(',')+'};')(structuredClone,api.makeId,text=>text.replace(/\s/g,'').length);
  for(const result of [book,output,mdBook]){
    assert.equal(actual.validateBookPayload(result),result);
    assert.equal(actual.resolveImportedBookData({data:JSON.stringify(result)}).novel.title,result.novel.title);
  }
  assert.throws(()=>actual.validateBookPayload({novel:{title:5}}));
  const merged=actual.mergeBookTransfer({id:'new-book'},book,'replace');
  assert.equal(merged.chapters[0].content,book.chapters[0].content);
  assert.equal(merged.chapters[0].versions[0].content,'原稿 {{user}}');
  assert.equal(actual.normalizeChapterOutline(merged.branchData.main.chapterOutlines[1]).content,'尚未写出的细纲');
  assert.equal(actual.normalizeNovelVolumes(merged.branchData.main.volumes)[0].endChapter,2);
  assert.equal(actual.normalizeForeshadowMatrix(merged.foreshadowMatrix)[0].tag,'来信');
  assert.equal(actual.normalizeStoryBibleEntry(merged.storyBible.world.entries.find(row=>row.id==='world-off')).contextPolicy,'never');
  assert.equal(merged.characters[0].id,'char-a');
  assert.equal(merged.currentWritingStyleId,merged.writingStyles[0].id);
  if(process.env.NOVEL_BROWSER_DOWNLOAD){
    const download=JSON.parse(fs.readFileSync(process.env.NOVEL_BROWSER_DOWNLOAD,'utf8'));
    const payload=actual.validateBookPayload(actual.resolveImportedBookData(download));
    const imported=actual.mergeBookTransfer({id:'download'},payload,'replace');
    assert.deepEqual(imported.chapters.map(ch=>ch.content),payload.chapters.map(ch=>ch.content));
    assert.equal(imported.branchData.main.volumes.length,payload.novel.volumes.length);
    assert.equal(imported.characters.length,payload.characters.length);
    console.log('PASS 浏览器下载的 JSON 经墨韵读取并合并为新书');
  }
  console.log('PASS 墨韵 v0.0.20 源码读取、校验、合并、正文旧稿、细纲、卷纲、暗线及停用条目');
}else console.log('SKIP 未提供 MOYUN_SOURCE，未执行外部墨韵源码验证');

// 工坊的导入按钮只接收一本以 volumes 为根目录的工程。书库和敏感配置不进入工程。
const studio=api.buildStudioBook(nativeBook.books[0]);
assert.deepEqual(studio.volumes,studio.branches.find(b=>b.id===studio.activeBranchId).volumes);
assert.equal(studio.volumes[0].chapters[0].content,native.chapters[0].content);
assert.equal(studio.volumes[0].chapters[0].versions[0].at,1700000000000);
assert.equal(studio.branches.find(b=>b.isMain).volumes[0].chapters[0].outline,'原细纲');
assert.equal(studio.style,'原约束');
assert(studio.lore.some(item=>item.category==='character'&&item.content.includes('友人')));
assert(!JSON.stringify(studio).includes('NEVER')&&!studio.memoryLibrary&&!studio.books);
const fromStudio=api.buildStudioBook(book);
assert.equal(fromStudio.lore.find(row=>row.name===book.characters[1].name).enabled,false);
assert.equal(fromStudio.volumes[0].chapters[1].content,'');
assert.equal(fromStudio.volumes[0].chapters[1].outline,'尚未写出的细纲');
assert.equal(fromStudio.volumes[1].chapters.length,0);
const gaps=api.buildStudioBook(api.normalizeNovelTransferBook({novel:{title:'跨卷',volumes:[{title:'卷一',startChapter:2,endChapter:3},{title:'卷二',startChapter:3,endChapter:3}]},chapters:['序','甲','乙','尾'].map(content=>({content}))}));
assert.deepEqual(gaps.volumes.flatMap(v=>v.chapters.map(c=>c.content)),['序','甲','乙','尾']);
assert.equal(api.buildStudioBook(api.normalizeNovelTransferBook({novel:{title:'仅设定'}})).volumes.length,1);
console.log('PASS 工坊单书工程、完整正文、独立分支、旧稿、设定集、空章和跨卷边界');

// 用户文件只读核验，任何正文或派生输出都不写入仓库。
const sampleDir=process.env.NOVEL_SAMPLE_DIR||'';
const jsonFile=path.join(sampleDir,'龙族_Moyun_设定.json');
if(sampleDir&&fs.existsSync(jsonFile)){
  const raw=JSON.parse(fs.readFileSync(jsonFile,'utf8')),result=api.parseNovelTransferJson(raw).books[0];
  state.novel.transferBooks=[result];api.activateNovelTransferBook(0);
  const exported=api.buildNovelMoyunOutput();
  assert.equal(exported.chapters.length,raw.chapters.length);
  raw.chapters.forEach((chapter,index)=>assert.equal(exported.chapters[index].content,chapter.content));
  const textFile=path.join(sampleDir,'龙族_小说.txt');
  if(fs.existsSync(textFile)){
    const parsed=api.parseNovelTransferTxt(fs.readFileSync(textFile,'utf8'),'龙族_小说.txt');
    assert.equal(parsed.chapters.length,raw.chapters.length);
    raw.chapters.forEach((chapter,index)=>assert.equal(parsed.chapters[index].content,chapter.content.replace(/\r\n?/g,'\n').trim()));
    console.log('PASS 用户 JSON 与导出 TXT '+raw.chapters.length+' 章逐章正文一致');
  }
}
const rawTxtFile=path.join(sampleDir,'龙族.txt');
if(sampleDir&&fs.existsSync(rawTxtFile)){
  const raw=fs.readFileSync(rawTxtFile,'utf8').replace(/\r\n?/g,'\n'),parsed=api.parseNovelTransferTxt(raw,'龙族.txt');
  assert(parsed.chapters.length>20,'原始合集应切出多个章节');
  const sourceBody=raw.split('\n').filter(line=>!api.isNovelHeadingLine(line)).join('').replace(/\s/g,'');
  const transferredBody=parsed.chapters.map(chapter=>chapter.content).join('').replace(/\s/g,'');
  assert.equal(transferredBody,sourceBody,'原始合集有非标题正文丢失');
  console.log('PASS 用户原始 TXT '+parsed.chapters.length+' 章，全部非标题正文保留');
}
