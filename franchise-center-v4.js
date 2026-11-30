/* COMEBUY MAPS — Project Center V4: one master record, three read-only views. */
(function(){
'use strict';
const PHASES=['加盟開發','加盟簽約','教育訓練','店面開發','工程裝潢','開幕籌備','正式開幕','營運輔導'];
const SIGNED=['已簽約','受訓中','已開幕'];
const ESC=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today=()=>{const parts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());const get=k=>parts.find(x=>x.type===k)?.value||'';return get('year')+'-'+get('month')+'-'+get('day')};
const taskDate=t=>t.confirmedDate||t.deadline||t.plannedEnd||t.plannedStart||t.suggestedDate||'';
const done=t=>t.status==='已完成'||t.status==='已取消';
const iso=s=>/^\d{4}-\d{2}-\d{2}$/.test(String(s||''));
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(cls==='cb-v4-section-title')e.style.cssText='display:table;width:max-content;max-width:100%;background:#fbe9ea;color:#a71924;border-radius:5px;padding:3px 7px;box-sizing:border-box';if(text!=null)e.textContent=text;return e};
const btn=(text,fn,cls)=>{const b=el('button',cls,text);b.type='button';b.onclick=fn;return b};
let context=null,tab='calendar',folderId=null,month=today().slice(0,7),pickedDay=today(),active=false;
function signed(l){return SIGNED.includes(l.stage)||!!l.signedAt}
function tasks(l){return (Array.isArray(l.scheduleTasks)?l.scheduleTasks:[]).filter(t=>t&&String(t.leadId)===String(l.id))}
function all(){return context.getLeads()}
function get(id){return all().find(l=>String(l.id)===String(id))}
function work(){return all().flatMap(lead=>tasks(lead).filter(t=>taskDate(t)&&!done(t)&&t.status!=='暫停').map(task=>({lead,task,date:taskDate(task)})))}
function address(l){return context.linked(l)||l.storeAddress||'尚未選定店址'}
function matchingVacancy(l){const byId=Array.isArray(l.vacancyIds)?l.vacancyIds.map(String):[String(l.vacancyId||'')];return context.vacancies().filter(v=>byId.includes(String(v.id))||String(v.franchiseLeadId||'')===String(l.id))}
function fullAddress(l){const list=matchingVacancy(l);return list.length?list.map(v=>v.address).join('；'):address(l)}
function nextTask(l){return tasks(l).filter(t=>taskDate(t)&&!done(t)).sort((a,b)=>taskDate(a).localeCompare(taskDate(b)))[0]}
function taskByTitle(l,title){return tasks(l).find(t=>t.title===title)}
function dayOf(l,title){const t=taskByTitle(l,title);return t?taskDate(t):''}
function progress(l){const rows=tasks(l),doneCount=rows.filter(t=>t.status==='已完成').length;return {total:rows.length,done:doneCount,pct:rows.length?Math.round(doneCount/rows.length*100):0}}
function record(l,kind,changes){if(!Array.isArray(l.projectHistory))l.projectHistory=[];l.projectHistory.push({at:new Date().toISOString(),type:kind,actor:'local-user',changes})}
function safeSeed(){
 const leads=all(), ids=leads.map(l=>String(l.id));
 if(ids.some(x=>!x)||new Set(ids).size!==ids.length){alert('案件 ID 存在重複或缺漏；為保護原有資料，本次停止整合操作。');return false}
 // An untouched copy of the original local data gives a reversible migration checkpoint.
 const key='cb_project_v4_precutover_v1';
 if(localStorage.getItem(key)===null){
  try{localStorage.setItem(key,localStorage.getItem('comebuy_franchise_leads_v1')||'[]')}
  catch(e){alert('無法建立改版前安全快照，請先匯出 JSON 備份。');return false}
 }
 const snapshot=JSON.stringify(leads);
 try{
  let changed=false;
  for(const l of leads){
   if(!Array.isArray(l.scheduleTasks)){changed=true}
   if(window.ComebuySchedule?.seed(l))changed=true;
  }
  if(ids.some((id,i)=>String(leads[i].id)!==id)||leads.length!==ids.length)throw Error('案件 ID 或數量異動');
  if(changed&&!context.save())throw Error('流程初始化儲存失敗');
  return true;
 }catch(e){
  // Never rewrite the master with an incomplete migration.
  try{const old=JSON.parse(snapshot);leads.forEach((l,i)=>{Object.keys(l).forEach(k=>delete l[k]);Object.assign(l,old[i])})}catch(_){}
  alert('無法安全初始化項目中心：'+e.message);return false;
 }
}
function page(){
 if(!active||!context)return;
 context.setLayout('compact');context.setNav();context.drawer.classList.add('open');
 context.setHeading();context.title.textContent=context.projectMode?'加盟開發':context.calendarMode?'行程':'工作';
 context.body.replaceChildren();
 if(context.projectMode){if(!context.embeddedProject)context.body.append(btn('‹ 返回專案',()=>{active=false;context.home()},'cb-v4-back'));if(folderId)folder();else list();return}
 if(context.calendarMode){calendar();return}
 const tabs=el('div','cb-v4-tabs');tabs.style.gridTemplateColumns='repeat(2,minmax(0,1fr))';
 for(const [id,name] of [['work','工作待辦'],['history','歷史工作']]){
  const b=btn(name,()=>{tab=id;folderId=null;render()},'cb-v4-tab'+(tab===id?' active':''));b.style.cssText='min-width:0;white-space:nowrap;padding-left:2px;padding-right:2px;font-size:clamp(11px,3.2vw,14px)';
  b.setAttribute('aria-selected',String(tab===id));tabs.append(b)
 }
 context.body.append(tabs);
 if(folderId&&tab!=='calendar'){folder();return}
 if(tab==='calendar')calendar();else if(tab==='work')workPage();else if(tab==='history')taskHistory(context.body.appendChild(el('div','cb-v4-history-page')));else list();
}
function render(){page()}
function addHeader(label,action,fn){const row=el('div','cb-v4-bar');row.append(el('strong','',label));if(action)row.append(btn(action,fn,'cb-v4-button'));context.body.append(row)}
function list(){
 const leads=all();if(context.embeddedProject)context.body.append(el('h3','cb-v4-section-title','加盟開發（'+leads.length+'）'));else addHeader('加盟開發（'+leads.length+'）','＋ 新增加盟開發',openAdd);
 for(const signedMode of [false,true]){const group=leads.filter(l=>signed(l)===signedMode);context.body.append(el('h3','cb-v4-section-title',(signedMode?'已簽約案件':'未簽約開發')+'（'+group.length+'）'));
 if(!leads.length)context.body.append(el('p','cb-v4-empty','目前沒有此類加盟專案'));
 for(const l of group){
  const card=btn('',()=>{folderId=String(l.id);render()},'cb-v4-folder');
  const heading=el('div','cb-v4-folder-title');heading.append(el('strong','',l.name||'未命名加盟主'),el('span','','›'));card.append(heading);
  const lines=signedMode?[
   fullAddress(l),'階段：'+(tasks(l).find(t=>t.status==='進行中')?.phase||l.stage||'加盟簽約'),
   '下一重要日期：'+(nextTask(l)?nextTask(l).title+' '+taskDate(nextTask(l)):'未安排'),
   '預計開幕：'+(dayOf(l,'預計正式開幕日期')||l.expectedOpeningDate||'未安排'),
   '流程進度：'+progress(l).pct+'%（'+progress(l).done+'/'+progress(l).total+'）'
  ]:[
   (l.city||'')+(l.district||'')+'｜'+(l.phone||'未填電話'),
   '意向：'+(l.stage||'未設定')+'｜最近接洽：'+(l.lastContactDate||l.firstContactDate||'未記錄'),
   '下次追蹤：'+(dayOf(l,'首次追蹤日期')||l.nextFollowUpDate||'未安排'),
   '處理狀態：'+(l.stage||'未設定')
  ];
  for(const line of lines)card.append(el('div','cb-v4-folder-sub',line));
  const late=tasks(l).filter(t=>!done(t)&&taskDate(t)&&taskDate(t)<today()).length;
  if(late)card.append(el('span','cb-v4-alert','⚠ '+late+' 項逾期'));
  const id=el('div','cb-v4-caseid','案件 ID：'+l.id);card.append(id);
  context.body.append(card)
 }}
}
function folder(){
 const l=get(folderId);if(!l){folderId=null;render();return}
 const go=()=>{folderId=null;render()};
 const top=el('div','cb-v4-project-head');top.append(btn('‹ 返回清單',go,'cb-v4-back'),el('strong','',l.name||'未命名加盟主'));context.body.append(top);
 context.body.append(el('p','cb-v4-project-meta','案件 ID：'+l.id+'｜'+fullAddress(l)));
 const opts=el('div','cb-v4-project-actions');
 opts.append(btn('店舖／聯絡資訊',()=>editLead(l),'cb-v4-button'));
 if(!signed(l))opts.append(btn('正式簽約',()=>signLead(l),'cb-v4-button primary'));
 const remove=btn('刪除加盟主',()=>deleteLead(l),'cb-v4-button');remove.style.color='#d71920';opts.append(remove);
 context.body.append(opts);
 for(const phase of PHASES){
  const rows=tasks(l).filter(t=>t.phase===phase);
  const completed=rows.filter(t=>t.status==='已完成').length;
  const button=btn('',()=>openPhase(l,phase),'cb-v4-phase');
  button.append(el('strong','',phase),el('span','',completed+'／'+rows.length+'　›'));
  context.body.append(button)
 }
 const related=matchingVacancy(l);if(related.length)context.body.append(el('p','cb-v4-project-meta','關聯空舖 ID：'+related.map(v=>v.id).join('、')));
 const history=el('details','cb-v4-history');history.append(el('summary','','案件修改紀錄（'+(l.projectHistory||[]).length+'）'));
 for(const h of l.projectHistory||[])history.append(el('p','',new Date(h.at).toLocaleString('zh-TW')+'｜'+h.type+'｜'+JSON.stringify(h.changes)));
 context.body.append(history);
}
function deleteLead(l){
 const related=matchingVacancy(l);
 popup('刪除加盟主確認',(body,close)=>{
  body.append(el('p','cb-v4-help','確定刪除「'+(l.name||'未命名加盟主')+'」？案件資料及其時程將一併移除，空舖資料不會刪除。此操作無法直接復原。'));
  if(related.length){body.append(el('p','cb-v4-help','此案件仍有 '+related.length+' 筆關聯空舖，請先解除關聯後再刪除，以避免留下無效關聯。'));body.append(btn('返回',close,'cb-v4-button'));return}
  const actions=el('div','cb-v4-project-actions');
  const confirm=btn('確認刪除',()=>{const leads=all(),i=leads.findIndex(x=>String(x.id)===String(l.id));if(i<0)return;const removed=leads.splice(i,1)[0];try{if(!context.save())throw Error('儲存失敗')}catch(e){leads.splice(i,0,removed);alert('刪除失敗，原資料已保留');return}close();folderId=null;render()},'cb-v4-button primary');confirm.style.background='#d71920';confirm.style.color='#fff';actions.append(btn('取消',close,'cb-v4-button'),confirm);body.append(actions)
 })
}
function openPhase(lead,phase,taskId=''){
 if(!window.ComebuySchedule){alert('流程模組尚未載入');return}
 window.ComebuySchedule.open(context.getLeads,context.save,()=>{render()},context.linked,String(lead.id),phase,taskId)
}
function popup(title,draw){
 const mask=el('div','cb-v4-mask'),modal=el('section','cb-v4-modal');
 modal.setAttribute('role','dialog');modal.setAttribute('aria-modal','true');
 const header=el('header','cb-v4-modal-head');header.append(el('strong','',title),btn('×',()=>mask.remove(),'cb-v4-close'));
 const body=el('div','cb-v4-modal-content');modal.append(header,body);mask.append(modal);document.body.append(mask);
 mask.onclick=e=>{if(e.target===mask)mask.remove()};draw(body,()=>mask.remove());return mask;
}
function openAdd(){
 popup('新增加盟開發', (body,close)=>{
  const form=el('form','cb-v4-form');
  const fields=[['name','加盟主名稱','text',true],['phone','聯絡電話','tel',true],['messenger','通訊帳號','text'],['city','城市','text'],['district','區域','text'],['storeAddress','展店地址','text'],['firstContactDate','首次接洽日期','date'],['note','接洽備註','textarea']];
  for(const [key,label,type,required] of fields){const wrap=el('label','',label);let input=el(type==='textarea'?'textarea':'input');if(type!=='textarea')input.type=type;input.name=key;input.required=!!required;wrap.append(input);form.append(wrap)}
  form.append(btn('建立加盟專案',()=>{},'cb-v4-primary'));form.lastElementChild.type='submit';
  form.onsubmit=e=>{
   e.preventDefault();const data=Object.fromEntries(new FormData(form).entries());
   if(!String(data.name||'').trim()||!String(data.phone||'').trim())return;
   const id=String(Date.now())+'-'+Math.random().toString(36).slice(2);
   if(get(id)){alert('案件 ID 重複，請重新建立');return}
   const l={id,franchiseType:'新加盟主',stage:'新名單',...data,region:(data.city||'')+(data.district||''),scheduleTasks:[],projectHistory:[]};
   record(l,'建立加盟開發',{id,name:l.name,firstContactDate:l.firstContactDate||''});
   all().unshift(l);
   // A real first-contact date is an actual completed event; auto-rules then
   // suggest the first follow-up in 7 days, never a duplicated task.
   if(window.ComebuySchedule?.seed(l)&&iso(l.firstContactDate)){
    const contact=taskByTitle(l,'首次接洽日期');
    if(contact&&!contact.confirmedDate){
     contact.confirmedDate=l.firstContactDate;
     contact.completedAt=l.firstContactDate;
     contact.status='已完成';
     contact.changes.push({at:new Date().toISOString(),reason:'首次接洽建檔',actor:'local-user',changes:{confirmedDate:{from:'',to:l.firstContactDate}}});
    }
    window.ComebuySchedule.seed(l);
   }
   if(!context.save()){all().shift();return}
   close();folderId=id;render()
  };
  body.append(form)
 })
}
function editLead(l){
 popup('加盟專案資料', (body,close)=>{
  const form=el('form','cb-v4-form');
  const defs=[['name','加盟主名稱'],['phone','聯絡電話'],['messenger','通訊帳號'],['city','城市'],['district','區域'],['storeAddress','展店地址'],['firstContactDate','首次接洽日期'],['lastContactDate','最近接洽日期'],['nextFollowUpDate','下次追蹤日期'],['expectedOpeningDate','預計開幕日期'],['actualOpeningDate','正式開幕日期'],['note','備註']];
  for(const [key,label] of defs){const wrap=el('label','',label),input=el('input');input.type=key.toLowerCase().includes('date')?'date':'text';input.name=key;input.value=l[key]||'';if(key==='name'||key==='phone')input.required=true;
   if(key==='storeAddress'&&matchingVacancy(l).length)input.readOnly=true;
   wrap.append(input);form.append(wrap)}
  form.append(btn('儲存修改',()=>{},'cb-v4-primary'));form.lastElementChild.type='submit';
  form.onsubmit=e=>{
   e.preventDefault();const previous=JSON.parse(JSON.stringify(l)),changes={};
   for(const [key] of defs){const v=String(form.elements.namedItem(key).value||'').trim();if(v!==String(l[key]||'')){changes[key]={from:l[key]||'',to:v};l[key]=v}}
   if(!l.name||!l.phone){Object.assign(l,previous);return}
   l.region=(l.city||'')+(l.district||'');
   if(Object.keys(changes).length)record(l,'修改案件主檔',changes);
   if(!context.save()){Object.keys(l).forEach(k=>delete l[k]);Object.assign(l,previous);return}
   close();render()
  };body.append(form)
 })
}
function signLead(l){
 popup('正式簽約確認',(body,close)=>{
  const form=el('form','cb-v4-form'),label=el('label','','正式簽約日期'),date=el('input');
  date.type='date';date.required=true;date.value=today();label.append(date);form.append(label);
  form.append(el('p','cb-v4-help','確認後會保留原接洽資料，並將同一案件移入「加盟案件」。'));
  form.append(btn('確認正式簽約',()=>{},'cb-v4-primary'));form.lastElementChild.type='submit';
  form.onsubmit=e=>{
   e.preventDefault();if(!iso(date.value))return;
   const previous=JSON.parse(JSON.stringify(l));
   const schedule=tasks(l).find(t=>t.title==='正式簽約日期');
   if(!schedule){alert('簽約工作尚未建立，請重新載入案件');return}
   if(schedule.confirmedDate&&schedule.confirmedDate!==date.value&&!window.confirm('已存在不同的正式簽約日期，確認變更？'))return;
   const old=schedule.confirmedDate||'';
   schedule.confirmedDate=date.value;schedule.status='已完成';schedule.completedAt=date.value;
   if(!Array.isArray(schedule.changes))schedule.changes=[];
   schedule.changes.push({at:new Date().toISOString(),reason:'正式簽約確認',actor:'local-user',changes:{confirmedDate:{from:old,to:date.value}}});
   l.stage='已簽約';l.signedAt=date.value;
   record(l,'正式簽約',{stage:{from:previous.stage,to:'已簽約'},signedAt:{from:previous.signedAt||'',to:date.value}});
   if(!context.save()){Object.keys(l).forEach(k=>delete l[k]);Object.assign(l,previous);return}
   close();folderId=null;tab='develop';render()
  };body.append(form)
 })
}

const WEEKLY_KEY='comebuy_weekly_tasks_v1';
function weeklyRead(){try{const a=JSON.parse(localStorage.getItem(WEEKLY_KEY)||'[]');return Array.isArray(a)?a:[]}catch{return []}}
function weeklySave(a){try{localStorage.setItem(WEEKLY_KEY,JSON.stringify(a));return true}catch{alert('儲存失敗，請檢查本機空間');return false}}
function weeklyStart(d){return addDays(d,-((new Date(d+'T00:00:00Z').getUTCDay()+6)%7))}
function weeklyEdit(task){popup(task?'編輯每週任務':'新增每週任務',(body,close)=>{
 const form=el('form','cb-v4-form'),label=el('label','','任務名稱'),input=el('input');input.required=true;input.maxLength=120;input.value=task?.title||'';input.placeholder='智能升級專案會議';label.append(input);form.append(label);
 const dayLabel=el('label','','固定星期（選填）'),day=el('select');['不限星期','週一','週二','週三','週四','週五','週六','週日'].forEach((n,i)=>{const o=el('option','',n);o.value=String(i);day.append(o)});day.value=String(task?.day||0);dayLabel.append(day);form.append(dayLabel);
 const linkedStores=workStoreField(form,task?.linkedStores);const note=taskNote(form,task?.note);
 const save=btn('儲存任務',()=>{},'cb-v4-primary');save.type='submit';const actions=el('div');actions.style.cssText='display:grid;grid-template-columns:'+(task?'minmax(0,2fr) minmax(0,1fr)':'minmax(0,1fr)')+';gap:8px;align-items:stretch;width:100%';save.style.cssText='width:100%;min-width:0;margin:0;box-sizing:border-box';actions.append(save);form.onsubmit=e=>{e.preventDefault();const title=input.value.trim();if(!title)return;const a=weeklyRead(),v={...task,id:task?.id||String(Date.now())+'-'+Math.random().toString(36).slice(2),title,linkedStores:linkedStores(),createdDate:task?.createdDate||today(),note:note.value.trim(),day:Number(day.value)};const i=a.findIndex(x=>x.id===v.id);if(i<0)a.push(v);else a[i]=v;if(weeklySave(a)){close();render()}};
 if(task){const del=btn('刪除任務',()=>{if(confirm('確定刪除此每週任務？')&&weeklySave(weeklyRead().flatMap(x=>x.id!==task.id?[x]:Object.values(x.completed||{}).some(Boolean)?[{...x,archived:true}]:[]))){close();render()}},'cb-v4-secondary');del.style.cssText='width:100%;min-width:0;margin:0;box-sizing:border-box';actions.append(del)}form.append(actions);body.append(form)
})}
function workEditIcon(fn){const b=workAction('',fn);b.type='button';b.setAttribute('aria-label','編輯');b.title='編輯';b.style.cssText+=';display:inline-flex;align-items:center;justify-content:center;width:26px;padding:0';b.innerHTML='<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m16 3 5 5L8 21l-5 1 1-5L16 3zM13 6l5 5"/></svg>';return b}
function workAction(text,fn){const b=btn(text,fn,'cb-v4-button');b.style.cssText='flex:0 0 auto;width:auto;min-width:0;min-height:26px;height:26px;padding:2px 7px;margin:0;font-size:11px;line-height:20px;white-space:nowrap;box-sizing:border-box';return b}
function taskSubheading(label,action,buttonLabel='＋ 新增任務'){const row=el('div');row.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:8px;width:calc(100% - 12px);margin:6px auto;box-sizing:border-box;padding:5px 8px;border-radius:6px;background:linear-gradient(90deg,#c51d29 0%,#fbe9ea 100%)';const title=el('strong','',label);title.style.cssText='color:#fff;font-size:14px;line-height:22px';const b=workAction('+',action);b.setAttribute('aria-label',buttonLabel.replace(/^＋\s*/,''));b.title=buttonLabel.replace(/^＋\s*/,'');b.style.cssText+=';width:26px;height:26px;padding:0;font-size:18px;line-height:1';row.append(title,b);context.body.append(row)}
function weeklySection(){const week=weeklyStart(pickedDay),a=workOrderSort('weekly',weeklyRead().filter(t=>!t.archived));taskSubheading('每週任務（'+a.length+'）',()=>weeklyEdit(null));
 if(!a.length)context.body.append(el('p','cb-v4-empty','尚無每週任務'));
 for(const t of a){const row=el('div','cb-v4-job');row.style.cssText='display:flex;flex-direction:row;flex-wrap:nowrap;align-items:center;justify-content:flex-start;gap:6px;padding:4px 8px;margin:2px 0;min-height:30px;height:auto;box-sizing:border-box';const check=taskCompleteIcon(t.title,()=>completeWork('weekly',t,week));const title=el('strong','',t.title+'（每週）'+(t.day?'｜週'+'一二三四五六日'[t.day-1]:''));title.style.cssText='flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:13px;line-height:20px';title.title=t.title;const edit=workEditIcon(()=>weeklyEdit(t));row.append(check,title,edit);workOrderHandle(row,'weekly',t);context.body.append(row)}
}


const DAILY_KEY='comebuy_daily_tasks_v1';
function dailyRead(){try{const a=JSON.parse(localStorage.getItem(DAILY_KEY)||'[]');return Array.isArray(a)?a:[]}catch{return []}}
function dailySave(a){try{localStorage.setItem(DAILY_KEY,JSON.stringify(a));return true}catch{alert('儲存失敗');return false}}
function dailyEdit(date,task){const meeting=!task||task.kind==='meeting';popup(meeting?(task?'編輯會議':'新增會議'):'編輯任務',(body,close)=>{
 const form=el('form','cb-v4-form'),fields=[['title',meeting?'會議名稱':'任務名稱','text',task?.title||''],['date','日期','date',date],['time','時間','time',task?.time||''],['note','備註','textarea',task?.note||'']];
 for(const [key,label,type,value] of fields){const l=el('label','',label),i=el(type==='textarea'?'textarea':'input');if(type!=='textarea')i.type=type;i.name=key;i.value=value;i.required=key==='title'||key==='date'||(meeting&&key==='time');l.style.cssText='display:block;min-width:0;max-width:100%;box-sizing:border-box';i.style.cssText='display:block;width:100%;max-width:100%;min-width:0;box-sizing:border-box';if(type==='time'||type==='date'){i.style.webkitAppearance='none';i.style.appearance='none';i.style.textAlign='left'}l.append(i);form.append(l)}
 const linkedStores=workStoreField(form,task?.linkedStores);const b=btn('儲存任務',()=>{},'cb-v4-primary');b.type='submit';const actions=el('div');actions.style.cssText='display:grid;grid-template-columns:'+(task?'minmax(0,2fr) minmax(0,1fr)':'minmax(0,1fr)')+';gap:8px;width:100%;align-items:stretch';b.style.cssText='width:100%;min-width:0;margin:0;box-sizing:border-box';actions.append(b);form.append(actions);form.onsubmit=e=>{e.preventDefault();const v=Object.fromEntries(new FormData(form));v.title=v.title.trim();if(!v.title||!iso(v.date)||(meeting&&!v.time))return;const a=dailyRead(),item={...task,...v,linkedStores:linkedStores(),kind:meeting?'meeting':'task',id:task?.id||String(Date.now())+'-'+Math.random().toString(36).slice(2)};const i=a.findIndex(x=>x.id===item.id);if(i<0)a.push(item);else a[i]=item;if(dailySave(a)){pickedDay=v.date;month=v.date.slice(0,7);close();render()}};
 if(task){const del=btn('刪除任務',()=>{if(confirm('確定刪除任務？')&&dailySave(dailyRead().filter(x=>x.id!==task.id))){close();render()}},'cb-v4-secondary');del.style.cssText='width:100%;min-width:0;margin:0;box-sizing:border-box';actions.append(del)}body.append(form)
})}
function dailyRow(t){const row=el('div','cb-v4-job');row.style.cssText='display:flex;flex-direction:row;align-items:center;gap:6px;padding:4px 8px;min-height:30px';const c=el('input');c.type='checkbox';c.checked=!!t.done;c.style.cssText='width:16px;height:16px;flex:0 0 16px';c.onchange=()=>{const a=dailyRead(),v=a.find(x=>x.id===t.id);if(v){v.done=c.checked;if(dailySave(a))render();else c.checked=!c.checked}};const title=el('strong','',(t.time?t.time+' ':'')+t.title);title.style.cssText='flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px'+(t.done?';text-decoration:line-through':'');row.append(c,title,workEditIcon(()=>dailyEdit(t.date,t)));return row}


const ROUTINE_KEY='comebuy_routine_tasks_v1';
function routineRead(){try{const a=JSON.parse(localStorage.getItem(ROUTINE_KEY)||'[]');return Array.isArray(a)?a:[]}catch{return []}}
function routineSave(a){try{localStorage.setItem(ROUTINE_KEY,JSON.stringify(a));return true}catch{alert('儲存失敗');return false}}
const WORK_CATEGORY_KEY='comebuy_work_categories_v1';
function workChoiceField(form,labelText,initial,multiple,key,core=[]){
 let selected=Array.isArray(initial)?initial.slice():initial?[String(initial)]:[];
 const read=()=>{try{const a=JSON.parse(localStorage.getItem(key)||'[]');return Array.isArray(a)?a.filter(x=>typeof x==='string'):[]}catch{return []}};
 const save=a=>{try{localStorage.setItem(key,JSON.stringify(a));return true}catch{alert('儲存失敗');return false}};
 const label=el('label','',labelText),field=btn('',()=>{let draft=selected.slice(),deleting=false;popup('選擇'+labelText,(body,close)=>{const top=el('div');top.style.cssText='display:flex;justify-content:flex-end;gap:8px;margin-bottom:8px';const list=el('div');list.style.cssText='display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px';const draw=()=>{list.replaceChildren();const options=[...new Set([...core,...read(),...draft])];for(const name of options){const locked=core.includes(name);const b=btn(deleting&&!locked?'－ '+name:name,()=>{if(deleting){if(locked)return;if(!confirm('刪除選項「'+name+'」？既有任務資料保留。'))return;if(save(read().filter(x=>x!==name))){draft=draft.filter(x=>x!==name);draw()}return}draft=multiple?(draft.includes(name)?draft.filter(x=>x!==name):[...draft,name]):[name];draw()},'cb-v4-tab'+(draft.includes(name)?' active':''));b.style.cssText='min-height:42px;white-space:normal';b.disabled=deleting&&locked;b.setAttribute('aria-pressed',String(draft.includes(name)));list.append(b)}if(!options.length)list.append(el('p','cb-v4-empty','尚無選項，請按＋新增'))};const add=btn('＋',()=>popup('新增'+labelText,(body2,close2)=>{const f=el('form','cb-v4-form'),i=el('input');i.required=true;i.maxLength=40;f.append(i);workConfirmButtons(f,close2,()=>{const name=i.value.trim();if(!name)return;if(!core.includes(name)&&!read().includes(name)&&!save([...read(),name]))return;draft=multiple?[...new Set([...draft,name])]:[name];close2();draw()});body2.append(f)}),'cb-v4-secondary');const del=btn('刪除',()=>{deleting=!deleting;del.textContent=deleting?'完成':'刪除';draw()},'cb-v4-secondary');top.append(add,del);const actions=el('div');actions.style.cssText='display:grid;grid-template-columns:2fr 1fr;gap:8px;margin-top:12px';actions.append(btn('確認',()=>{if(!multiple&&!draft.length)return;selected=draft.slice();update();close()},'cb-v4-primary'),btn('取消',close,'cb-v4-secondary'));body.append(top,list,actions);draw()})},'cb-v4-secondary');field.style.cssText='width:100%;text-align:left;min-height:42px;font:inherit;white-space:normal';const update=()=>{field.textContent=(selected.join('、')||'選擇'+labelText)+'  ›'};update();label.style.minWidth='0';label.append(field);form.append(label);return ()=>selected.slice()
}
function workCategoryField(form,initial){return workChoiceField(form,'屬性',initial,true,WORK_CATEGORY_KEY)}
function workStoreField(form,initial){
 const selected=new Map((Array.isArray(initial)?initial:[]).filter(x=>x&&x.id).map(x=>[String(x.id),x]));
 const norm=v=>String(v||'').normalize('NFKC').toLowerCase().replace(/臺/g,'台');
 const stores=(context.getWorkStores?.()||[]).slice().sort((a,b)=>a.name.localeCompare(b.name,'zh-TW'));
 const label=el('label','','關聯門市'),search=el('input'),select=el('select'),summary=el('div');
 const style='display:block;width:100%;min-width:0;box-sizing:border-box;font-size:16px';
 label.style.cssText='display:block;margin:8px 0;font-size:14px';search.type='search';search.placeholder='搜尋門市名稱、編號、地址';search.setAttribute('aria-label','搜尋關聯門市');search.style.cssText=style+';margin-bottom:6px';select.style.cssText=style;select.setAttribute('aria-label','新增關聯門市');summary.style.cssText='display:flex;flex-wrap:wrap;gap:6px;margin-top:6px';
 function draw(){const terms=norm(search.value).trim().split(/\s+/).filter(Boolean);select.replaceChildren(new Option(selected.size?'繼續選擇門市（可多選）':'不關聯門市',''));for(const x of stores){if(!selected.has(String(x.id))&&terms.every(t=>norm(x.name+' '+x.code+' '+(x.address||'')).includes(t)))select.add(new Option([x.code,x.name].filter(Boolean).join('｜'),String(x.id)))}summary.replaceChildren();for(const x of selected.values()){const remove=btn(x.name+' ×',()=>{selected.delete(String(x.id));draw()},'cb-v4-secondary');remove.style.cssText='width:auto;max-width:100%;margin:0;padding:4px 8px;font-size:12px;overflow-wrap:anywhere';remove.setAttribute('aria-label','移除 '+x.name);summary.append(remove)}}
 search.oninput=draw;select.onchange=()=>{const x=stores.find(v=>String(v.id)===select.value);if(x)selected.set(String(x.id),x);draw()};label.append(search,select);form.append(label,summary);draw();return ()=>[...selected.values()]
}
function routineEdit(t,important=!!t?.important){popup(t?(important?'編輯重點任務':'編輯待辦任務'):(important?'新增重點任務':'新增待辦任務'),(body,close)=>{const f=el('form','cb-v4-form'),l=el('label','','任務名稱'),i=el('input');i.required=true;i.value=t?.title||'';l.append(i);f.append(l);const pair=el('div');pair.style.cssText='display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;align-items:start;width:100%;min-width:0';const typeChoice=workChoiceField(pair,'分類',t?.taskClassification||(important?'重點任務':'待辦任務'),false,'comebuy_work_classification_v1',['重點任務','待辦任務']);const categories=workCategoryField(pair,t?.categories);pair.lastElementChild.style.minWidth='0';f.append(pair);const linkedStores=workStoreField(f,t?.linkedStores);const date=el('input'),time=el('input');for(const [label,field,type,value] of [['執行日期（選填）',date,'date',t?.date||''],['時間（選填）',time,'time',t?.time||'']]){const wrap=el('label','',label);field.type=type;field.value=value;field.style.cssText='display:block;width:100%;min-width:0;max-width:100%;box-sizing:border-box;appearance:none;-webkit-appearance:none';wrap.append(field);f.append(wrap)}const note=taskNote(f,t?.note),noteWrap=note.closest('label')||note.parentElement;const detailBox=el('div');detailBox.style.cssText='display:grid;gap:10px;min-width:0';const fields={};for(const [key,label,value] of [['content','工作內容',t?.workContent??t?.note??''],['details','工作細節',t?.workDetails||''],['direction','執行方向',t?.workDirection||'']]){const l=el('label','',label),area=el('textarea');area.rows=4;area.value=value;l.append(area);detailBox.append(l);fields[key]=area}f.append(detailBox);const syncNotes=()=>{const priority=typeChoice()[0]==='重點任務';noteWrap.style.display=priority?'none':'';detailBox.style.display=priority?'grid':'none'};syncNotes();const observer=new MutationObserver(syncNotes);observer.observe(pair,{childList:true,subtree:true,characterData:true});const cleanup=new MutationObserver(()=>{if(!f.isConnected){observer.disconnect();cleanup.disconnect()}});cleanup.observe(document.body,{childList:true,subtree:true});const a=el('div');a.style.cssText='display:grid;gap:8px;grid-template-columns:'+(t?'2fr 1fr':'1fr');const b=btn('儲存任務',()=>{},'cb-v4-primary');b.type='submit';a.append(b);if(t)a.append(btn('刪除任務',()=>{popup('確定刪除任務？',(body,dismiss)=>{const f=el('form','cb-v4-form');f.append(el('p','','確定刪除「'+t.title+'」？'));workConfirmButtons(f,dismiss,()=>{if(routineSave(routineRead().filter(x=>x.id!==t.id))){dismiss();close();render()}});body.append(f)})},'cb-v4-secondary'));f.append(a);f.onsubmit=e=>{e.preventDefault();const title=i.value.trim();if(!title)return;if(time.value&&!date.value){alert('設定時間時請選擇日期');return}const rows=routineRead(),v={...t,title,important:typeChoice()[0]==='重點任務',taskClassification:typeChoice()[0],categories:categories(),linkedStores:linkedStores(),createdDate:t?.createdDate||today(),note:typeChoice()[0]==='重點任務'?[['工作內容',fields.content.value],['工作細節',fields.details.value],['執行方向',fields.direction.value]].filter(x=>x[1].trim()).map(x=>x[0]+'：'+x[1].trim()).join('\n'):note.value.trim(),...(typeChoice()[0]==='重點任務'?{workContent:fields.content.value.trim(),workDetails:fields.details.value.trim(),workDirection:fields.direction.value.trim()}:{}),date:date.value,time:time.value,id:t?.id||String(Date.now())+'-'+Math.random().toString(36).slice(2)},idx=rows.findIndex(x=>x.id===v.id);if(idx<0)rows.push(v);else rows[idx]=v;if(routineSave(rows)){close();render()}};body.append(f)})}
function taskCompleteIcon(title,action){const b=el('button');b.type='button';b.setAttribute('aria-label','完成 '+title);b.title='完成任務';b.style.cssText='display:inline-flex;align-items:center;justify-content:center;flex:0 0 26px;width:26px;height:26px;padding:0;margin:0;border:0;background:transparent;color:#c51d29;cursor:pointer';b.innerHTML='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m8 12 2.5 2.5L16 9"/></svg>';b.onclick=action;return b}
function routineDetails(t){popup(t.important?'重點任務資訊':'待辦任務資訊',(body,close)=>{if(t.important){const modal=body.parentElement,drawer=context?.body?.closest('.drawer')||document.querySelector('.drawer.open'),rect=drawer?.getBoundingClientRect();if(rect&&rect.width>0&&rect.height>0){modal.style.width=rect.width+'px';modal.style.height=rect.height+'px';modal.style.maxWidth='100%';modal.style.maxHeight='100%'}else{modal.style.width='100%';modal.style.height='60svh'}body.style.flex='1 1 auto';body.style.minHeight='0';body.style.overflowY='auto';body.style.overflowX='hidden'}const panel=el('div');panel.style.cssText='display:grid;gap:12px;padding:8px 0;min-width:0';for(const [label,value] of [['任務名稱',t.title],['分類',t.taskClassification||(t.important?'重點任務':'待辦任務')],['屬性',Array.isArray(t.categories)?t.categories.join('、'):t.categories],['建立日期',t.createdDate],['執行日期',t.date],['時間',t.time],['關聯門市',(t.linkedStores||[]).map(x=>x.name).join('、')],...(t.important?[['工作內容',t.workContent??t.note],['工作細節',t.workDetails],['執行方向',t.workDirection]]:[['備註',t.note]])]){const field=el('div');const heading=el('div','',label);heading.style.cssText='font-size:12px;color:#666;margin-bottom:4px';const content=el('div','',value||'—');content.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;font-size:15px';if(label==='關聯門市'&&Array.isArray(t.linkedStores)&&t.linkedStores.length){content.replaceChildren();content.style.cssText='display:flex;flex-wrap:wrap;gap:8px';for(const store of t.linkedStores){const link=btn(store.name,()=>{if(context.openWorkStore?.(store.id,close)===false)alert('找不到此門市')});link.style.cssText='border:0;background:none;color:#a71924;text-decoration:underline;padding:4px 0;font-size:15px;cursor:pointer';content.append(link)}}field.append(heading,content);panel.append(field)}const top=el('div');top.style.cssText='display:flex;justify-content:flex-end;gap:8px';const edit=workEditIcon(()=>{close();routineEdit(t)});top.append(edit);body.append(top,panel,btn('關閉',close,'cb-v4-primary'))})}
function workOrderRead(){try{const data=JSON.parse(localStorage.getItem('comebuy_work_order_v1')||'{}')||{};if(!data.prioritySyncV2){const tasks=routineRead().filter(t=>t.important),dated=tasks.filter(t=>iso(t.date)),weeks=[...new Set(dated.map(workPlanWeek))].sort().reverse(),ids=[];for(const w of weeks){const old=data['focus:'+w]||[],group=dated.filter(t=>workPlanWeek(t)===w).sort((a,b)=>a.date.localeCompare(b.date)),valid=group.map(t=>String(t.id));ids.push(...old.filter(id=>valid.includes(id)),...valid.filter(id=>!old.includes(id)))}const undated=tasks.filter(t=>!iso(t.date)).map(t=>String(t.id));ids.push(...(data.priority||[]).filter(id=>undated.includes(id)),...undated.filter(id=>!(data.priority||[]).includes(id)));data.priority=[...new Set(ids)];data.prioritySyncV2=true;localStorage.setItem('comebuy_work_order_v1',JSON.stringify(data))}return data}catch{return {}}}
function workOrderSort(key,rows){const ids=workOrderRead()[key.startsWith('focus:')?'priority':key]||[],rank=t=>{const i=ids.indexOf(String(t.id));return i<0?Infinity:i};return rows.slice().sort((a,b)=>rank(a)-rank(b)||0)}
function workOrderSave(key,ids){try{const data=workOrderRead();if(key.startsWith('focus:')){const w=key.slice(6),group=routineRead().filter(t=>t.important&&iso(t.date)&&workPlanWeek(t)===w).map(t=>String(t.id)),ordered=[...ids.filter(id=>group.includes(id)),...group.filter(id=>!ids.includes(id))],base=[...(data.priority||[])];for(const id of group)if(!base.includes(id))base.push(id);let n=0;data.priority=base.map(id=>group.includes(id)?ordered[n++]:id)}else if(key==='priority'){const base=[...(data.priority||[])],active=routineRead().filter(t=>t.important&&!t.done).map(t=>String(t.id)),ordered=[...ids.filter(id=>active.includes(id)),...active.filter(id=>!ids.includes(id))];for(const id of active)if(!base.includes(id))base.push(id);let n=0;data.priority=base.map(id=>active.includes(id)?ordered[n++]:id)}else data[key]=ids;localStorage.setItem('comebuy_work_order_v1',JSON.stringify(data));return true}catch{alert('排序儲存失敗');return false}}
function workOrderHandle(row,key,t){row.dataset.workOrderGroup=key;row.dataset.workOrderId=String(t.id);const h=el('button','','☰');h.type='button';h.title='按住拖曳排序';h.setAttribute('aria-label','移動 '+t.title);h.style.cssText='flex:0 0 32px;width:32px;height:36px;border:0;background:transparent;color:#777;font-size:20px;touch-action:none;user-select:none;-webkit-user-select:none;cursor:grab;padding:0';row.append(h);const siblings=()=>Array.from(row.parentElement.children).filter(x=>x.dataset.workOrderGroup===key);const save=()=>{const ids=siblings().map(x=>x.dataset.workOrderId),old=workOrderRead()[key]||[];workOrderSave(key,[...ids,...old.filter(x=>!ids.includes(x))])};let drag=null,frame=0;const start=y=>{if(drag)return;drag={y,start:y,active:false,original:siblings(),anchor:siblings().at(-1).nextSibling};row.style.opacity='.65'};const move=y=>{if(!drag)return;drag.y=y;if(Math.abs(y-drag.start)>4)drag.active=true;if(!drag.active)return;const a=siblings(),idx=a.indexOf(row);let target=a[idx-1];if(target){const r=target.getBoundingClientRect();if(y<r.top+r.height/2){row.parentElement.insertBefore(row,target);return}}target=a[idx+1];if(target){const r=target.getBoundingClientRect();if(y>r.top+r.height/2)row.parentElement.insertBefore(row,target.nextSibling)}};const tick=()=>{if(!drag)return;if(drag.active){let sc=row.parentElement;while(sc&&sc.scrollHeight<=sc.clientHeight+1)sc=sc.parentElement;if(sc){const r=sc.getBoundingClientRect(),y=drag.y;if(y<r.top+48)sc.scrollTop-=10;else if(y>Math.min(r.bottom,window.innerHeight)-48)sc.scrollTop+=10}move(drag.y)}frame=requestAnimationFrame(tick)};const end=cancel=>{if(!drag)return;cancelAnimationFrame(frame);if(cancel){for(const x of drag.original)row.parentElement.insertBefore(x,drag.anchor)}else if(drag.active)save();drag=null;row.style.opacity=''};h.addEventListener('touchstart',e=>{if(e.touches.length!==1)return;e.preventDefault();e.stopPropagation();start(e.touches[0].clientY);const id=e.touches[0].identifier;const onmove=v=>{const touch=Array.from(v.touches).find(x=>x.identifier===id);if(!touch)return;v.preventDefault();v.stopPropagation();move(touch.clientY)},finish=v=>{if(!Array.from(v.changedTouches).some(x=>x.identifier===id))return;document.removeEventListener('touchmove',onmove,true);document.removeEventListener('touchend',finish,true);document.removeEventListener('touchcancel',finish,true);end(v.type==='touchcancel')};document.addEventListener('touchmove',onmove,{capture:true,passive:false});document.addEventListener('touchend',finish,true);document.addEventListener('touchcancel',finish,true);frame=requestAnimationFrame(tick)},{passive:false});h.onclick=e=>{e.stopPropagation();if(drag)return;popup('調整任務順序',(body,close)=>{const a=siblings(),idx=a.indexOf(row);for(const [label,offset] of [['上移一格',-1],['下移一格',1],['移至最上方',-idx],['移至最下方',a.length-1-idx]]){const target=a[idx+offset];if(!target||target===row)continue;body.append(btn(label,()=>{row.parentElement.insertBefore(row,offset<0?target:target.nextSibling);save();close()},'cb-v4-tab'))}})};h.onpointerdown=e=>{if(e.pointerType==='touch'||e.button!==0)return;e.preventDefault();start(e.clientY);const onmove=v=>move(v.clientY),onup=()=>{document.removeEventListener('pointermove',onmove);document.removeEventListener('pointerup',onup);end(false)};document.addEventListener('pointermove',onmove);document.addEventListener('pointerup',onup);frame=requestAnimationFrame(tick)};h.onkeydown=e=>{if(!['ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();const a=siblings(),i=a.indexOf(row),target=a[i+(e.key==='ArrowUp'?-1:1)];if(target){row.parentElement.insertBefore(row,e.key==='ArrowUp'?target:target.nextSibling);save();h.focus()}}}
function weeklyOrdered(rows){const weeks=[...new Set(rows.map(workPlanWeek))].sort().reverse();return weeks.flatMap(w=>workOrderSort('focus:'+w,rows.filter(t=>workPlanWeek(t)===w).sort((a,b)=>a.date.localeCompare(b.date))))}
function routineSection(important=false){const label=important?'重點任務':'待辦任務';const a=workOrderSort(important?'priority':'routine',routineRead().filter(t=>!t.done&&!!t.important===important));taskSubheading(label+'（'+a.length+'）',()=>routineEdit(null,important));if(!a.length)context.body.append(el('p','cb-v4-empty','尚無'+label));for(const t of a){const row=el('div','cb-v4-job');row.style.cssText='display:flex;flex-direction:row;align-items:center;gap:6px;padding:4px 8px;min-height:30px';const c=taskCompleteIcon(t.title,()=>completeWork('routine',t,today()));const title=el('strong','',t.title+(t.date?'｜'+t.date+(t.time?' '+t.time:''):''));title.style.cssText='flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px'+(t.done?';text-decoration:line-through':'');const info=el('div');info.style.cssText='flex:1;min-width:0;display:flex;flex-direction:column';info.append(title); {const sub=el('span','',(t.taskClassification||(t.important?'重點任務':'待辦任務'))+(Array.isArray(t.categories)&&t.categories.length?' ｜ '+t.categories.join('、'):''));sub.style.cssText='font-size:12px;color:#555;white-space:normal';info.append(sub)}info.setAttribute('role','button');info.tabIndex=0;info.style.cursor='pointer';info.onclick=()=>routineDetails(t);info.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();routineDetails(t)}};row.append(c,info,workEditIcon(()=>routineEdit(t)));workOrderHandle(row,important?'priority':'routine',t);context.body.append(row)}}
function meetingSection(){const meetings=workOrderSort('meeting',dailyRead().filter(t=>t.kind==='meeting'&&!t.done).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time)));taskSubheading('會議（'+meetings.length+'）',()=>dailyEdit(today()),'＋ 新增會議');if(!meetings.length)context.body.append(el('p','cb-v4-empty','尚無會議'));for(const t of meetings){const row=el('div','cb-v4-job');row.style.cssText='display:flex;flex-direction:row;align-items:center;gap:6px;padding:4px 8px;min-height:30px';const title=el('strong','',t.date+' '+t.time+'｜'+t.title);title.style.cssText='flex:1;min-width:0;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';title.title=title.textContent;const edit=workEditIcon(()=>dailyEdit(t.date,t));row.append(taskCompleteIcon(t.title,()=>completeWork('meeting',t,t.date)),title,edit);workOrderHandle(row,'meeting',t);context.body.append(row)}}
const EVERYDAY_KEY='comebuy_everyday_tasks_v1';
function everydayRead(){try{const a=JSON.parse(localStorage.getItem(EVERYDAY_KEY)||'[]');return Array.isArray(a)?a:[]}catch{return []}}
function everydaySave(a){try{localStorage.setItem(EVERYDAY_KEY,JSON.stringify(a));return true}catch{alert('儲存失敗，請檢查本機空間');return false}}
function everydayEdit(task){popup(task?'編輯每日任務':'新增每日任務',(body,close)=>{
 const form=el('form','cb-v4-form'),label=el('label','','任務名稱'),input=el('input');input.required=true;input.maxLength=120;input.value=task?.title||'';input.placeholder='輸入每日任務';label.append(input);form.append(label);
 const linkedStores=workStoreField(form,task?.linkedStores);const note=taskNote(form,task?.note);
 const save=btn('儲存任務',()=>{},'cb-v4-primary');save.type='submit';const actions=el('div');actions.style.cssText='display:grid;grid-template-columns:'+(task?'minmax(0,2fr) minmax(0,1fr)':'minmax(0,1fr)')+';gap:8px;align-items:stretch;width:100%';save.style.cssText='width:100%;min-width:0;margin:0;box-sizing:border-box';actions.append(save);form.onsubmit=e=>{e.preventDefault();const title=input.value.trim();if(!title)return;const a=everydayRead(),v={...task,id:task?.id||String(Date.now())+'-'+Math.random().toString(36).slice(2),title,linkedStores:linkedStores(),note:note.value.trim()};const i=a.findIndex(x=>x.id===v.id);if(i<0)a.push(v);else a[i]=v;if(everydaySave(a)){close();render()}};
 if(task){const del=btn('刪除任務',()=>{if(confirm('確定刪除此每日任務？')&&everydaySave(everydayRead().flatMap(x=>x.id!==task.id?[x]:Object.values(x.completed||{}).some(Boolean)?[{...x,archived:true}]:[]))){close();render()}},'cb-v4-secondary');del.style.cssText='width:100%;min-width:0;margin:0;box-sizing:border-box';actions.append(del)}form.append(actions);body.append(form)
})}
function everydaySection(){const week=today(),a=workOrderSort('everyday',everydayRead().filter(t=>!t.archived));taskSubheading('每日任務（'+a.length+'）',()=>everydayEdit(null));
 if(!a.length)context.body.append(el('p','cb-v4-empty','尚無每日任務'));
 for(const t of a){const row=el('div','cb-v4-job');row.style.cssText='display:flex;flex-direction:row;flex-wrap:nowrap;align-items:center;justify-content:flex-start;gap:6px;padding:4px 8px;margin:2px 0;min-height:30px;height:auto;box-sizing:border-box';const check=taskCompleteIcon(t.title,()=>completeWork('everyday',t,week));const title=el('strong','',t.title);title.style.cssText='flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:13px;line-height:20px';title.title=t.title;const edit=workEditIcon(()=>everydayEdit(t));row.append(check,title,edit);workOrderHandle(row,'everyday',t);context.body.append(row)}
}


function taskNote(form,value){const l=el('label','','備註（選填）'),n=el('textarea');n.rows=3;n.value=value||'';n.style.cssText='width:100%;min-width:0;box-sizing:border-box';l.append(n);form.append(l);return n}
function workSource(k){return k==='meeting'?[dailyRead,dailySave]:k==='routine'?[routineRead,routineSave]:k==='everyday'?[everydayRead,everydaySave]:[weeklyRead,weeklySave]}
function workConfirmButtons(form,close,submit){const a=el('div');a.style.cssText='display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr);gap:8px;width:100%';const yes=btn('確認',()=>{},'cb-v4-primary');yes.type='submit';const no=btn('取消',close,'cb-v4-secondary');for(const b of [yes,no])b.style.cssText='width:100%;min-width:0;margin:0;box-sizing:border-box';a.append(yes,no);form.append(a);form.onsubmit=e=>{e.preventDefault();submit()}}
function completeWork(k,t,period){popup('完成任務',(body,close)=>{const f=el('form','cb-v4-form');f.append(el('strong','',t.title));const l=el('label','','完成日期'),d=el('input');d.type='date';d.required=true;d.value=today();d.style.cssText='width:100%;min-width:0;box-sizing:border-box';l.append(d);f.append(l);const n=taskNote(f,t.restoredCompletionNote||t.note||'');workConfirmButtons(f,close,()=>{if(!iso(d.value))return;const start=k==='routine'?(t.createdDate||''):period;const [read,save]=workSource(k),rows=read(),v=rows.find(x=>x.id===t.id);if(!v)return;const detail={title:v.title,note:v.note||'',completionNote:n.value.trim(),date:d.value,at:new Date().toISOString(),start};delete v.restoredCompletionNote;if(k==='routine'||k==='meeting'){v.done=true;v.completedAt=detail.at;v.completionDetail=detail}else{const recordKey=period+'#'+detail.at;v.completed={...v.completed,[recordKey]:true};v.completionDetails={...v.completionDetails,[recordKey]:detail};if(k==='everyday'||k==='weekly')v.note=''}if(save(rows)){close();render()}});body.append(f)})}
function restoreWork(t,onRestored){popup('是否重置任務？',(body,close)=>{const f=el('form','cb-v4-form');f.append(el('p','','確認後將恢復原任務的未完成狀態。'));workConfirmButtons(f,close,()=>{const [read,save]=workSource(t.key),rows=read(),v=rows.find(x=>x.id===t.id);if(!v)return;const detail=['routine','meeting'].includes(t.key)?v.completionDetail:v.completionDetails?.[t.period];const notes=[v.note,detail?.note,detail?.completionNote].flatMap(n=>String(n||'').split('\n')).map(n=>n.trim()).filter(Boolean);v.note=[...new Set(notes)].join('\n');v.restoredCompletionNote=v.note;if(['routine','meeting'].includes(t.key)){v.done=false;delete v.completedAt;delete v.completionDetail}else{delete v.completed?.[t.period];delete v.completionDetails?.[t.period];v.archived=false;}if(save(rows)){close();render();if(onRestored)onRestored()}});body.append(f)})}
function openTaskHistory(){popup('歷史工作',(body)=>taskHistory(body))}
function historyWorkDetails(t,refresh){popup('工作資訊',(body,close)=>{const top=el('div');top.style.cssText='display:flex;justify-content:flex-end';top.append(workEditIcon(()=>{close();historyWorkEdit(t,refresh)}));body.append(top);for(const [label,value] of [['任務名稱',t.title],['分類',t.kind],['完成日期',String(t.date||t.at||t.period||'').slice(0,10)],['原任務備註',t.note],['完成備註',t.completionNote]]){const field=el('div');field.style.cssText='padding:8px 0;overflow-wrap:anywhere;white-space:pre-wrap';const h=el('div','',label);h.style.cssText='font-size:12px;color:#666;margin-bottom:4px';field.append(h,el('div','',value||'—'));body.append(field)}body.append(btn('關閉',close,'cb-v4-primary'))})}
function historyWorkEdit(t,refresh){popup('修改工作資訊',(body,close)=>{const f=el('form','cb-v4-form'),title=el('input'),date=el('input'),note=el('textarea'),completion=el('textarea');title.required=true;title.value=t.title||'';date.type='date';date.required=true;date.value=String(t.date||t.at||t.period||'').slice(0,10);note.value=t.note||'';completion.value=t.completionNote||'';note.rows=3;completion.rows=6;for(const [label,input] of [['任務名稱',title],['完成日期',date],['原任務備註',note],['完成備註',completion]]){const l=el('label','',label);l.append(input);f.append(l)}workConfirmButtons(f,close,()=>{if(!title.value.trim()||!iso(date.value))return;const [read,save]=workSource(t.key),rows=read(),v=rows.find(x=>x.id===t.id);if(!v){alert('找不到原任務');return}const single=['routine','meeting'].includes(t.key);if(single?!v.done:!v.completed?.[t.period]){alert('此工作已恢復或不存在');return}const old=single?v.completionDetail:v.completionDetails?.[t.period];const detail={...old,title:title.value.trim(),date:date.value,note:note.value,completionNote:completion.value,at:old?.at||t.at||new Date().toISOString()};if(single)v.completionDetail=detail;else v.completionDetails={...v.completionDetails,[t.period]:detail};if(save(rows)){close();refresh()}});body.append(f)})}
function taskHistory(content,dateFilter){content.replaceChildren();const rows=[];for(const t of dailyRead())if(t.kind==='meeting'&&t.done)rows.push({key:'meeting',id:t.id,kind:'會議',title:t.title,note:t.note,at:t.completedAt||'',period:t.date||'',...t.completionDetail});for(const t of routineRead())if(t.done)rows.push({key:'routine',id:t.id,kind:t.important?'重點任務':'待辦任務',title:t.title,note:t.note,at:t.completedAt||'',period:t.date||'',...t.completionDetail});for(const [kind,key,read] of [['每日任務','everyday',everydayRead],['每週任務','weekly',weeklyRead]])for(const t of read())for(const [period,done] of Object.entries(t.completed||{}))if(done){const d=t.completionDetails?.[period];rows.push({key,id:t.id,kind,title:t.title,note:t.note,period,...d})}if(dateFilter){for(let i=rows.length-1;i>=0;i--)if(!dateFilter(String(rows[i].date||rows[i].at||rows[i].period||'').slice(0,10)))rows.splice(i,1)}rows.sort((a,b)=>String(b.date||b.at||b.period||'').slice(0,10).localeCompare(String(a.date||a.at||a.period||'').slice(0,10))||String(b.at||'').localeCompare(String(a.at||'')));const chooseExport=callback=>popup('選擇匯出日期或任務',(body,close)=>{const groups=new Map();for(const t of rows){const day=String(t.date||t.at||t.period||'').slice(0,10);if(!groups.has(day))groups.set(day,[]);groups.get(day).push(t)}const entries=[];const make=(parent,label,checked=true)=>{const row=el('label');row.style.cssText='display:flex;align-items:center;gap:8px;padding:9px 4px;border-bottom:1px solid #eee;overflow-wrap:anywhere';const c=el('input');c.type='checkbox';c.checked=checked;c.style.accentColor='#c51d29';row.append(c,document.createTextNode(label));parent.append(row);return c};const all=make(body,'全部（'+rows.length+'項）');for(const [day,items] of groups){const section=el('details');const summary=el('summary');const c=make(summary,(day||'日期未記錄')+'（'+items.length+'項）');summary.querySelector('label').style.display='inline-flex';c.onclick=e=>e.stopPropagation();section.append(summary);const list=el('div');list.style.paddingLeft='18px';const children=items.map(t=>({t,c:make(list,t.title)}));section.append(list);body.append(section);entries.push({c,children});c.onchange=()=>{children.forEach(x=>x.c.checked=c.checked);sync()};children.forEach(x=>x.c.onchange=()=>sync())}const go=btn('確認匯出',()=>{const chosen=entries.flatMap(e=>e.children.filter(x=>x.c.checked).map(x=>x.t));if(!chosen.length)return;close();callback(chosen)},'cb-v4-primary');go.style.cssText='width:100%;margin-top:12px';const sync=()=>{let n=0;for(const e of entries){const k=e.children.filter(x=>x.c.checked).length;n+=k;e.c.checked=k===e.children.length;e.c.indeterminate=k>0&&k<e.children.length}all.checked=n>0&&n===rows.length;all.indeterminate=n>0&&n<rows.length;go.disabled=!n;go.textContent='確認匯出（'+n+'項）'};all.onchange=()=>{entries.forEach(e=>e.children.forEach(x=>x.c.checked=all.checked));sync()};body.append(go);sync()});const exportButton=workAction('匯出明細',()=>chooseExport(chosen=>{if(typeof window.cbWorkExportPDF!=='function'){alert('匯出模組尚未載入');return}window.cbWorkExportPDF(chosen)}));exportButton.style.cssText='margin:6px 8px;padding:8px 14px;border:1px solid #ddd;border-radius:8px;color:#c51d29;background:#fff;font-size:14px';const textButton=workAction('匯出文字檔',()=>chooseExport(chosen=>{const groups=new Map();for(const t of chosen){const day=String(t.date||t.at||t.period||'').slice(0,10);if(!groups.has(day))groups.set(day,[]);groups.get(day).push(t)}if(!groups.size)groups.set(today(),[]);const numeral=n=>{const digits='零一二三四五六七八九';if(n<10)return digits[n];if(n<100)return (n>=20?digits[Math.floor(n/10)]:'')+'十'+(n%10?digits[n%10]:'');return String(n)};const lines=[];for(const [day,items] of groups){if(lines.length)lines.push('');const label=iso(day)?day.slice(0,4)+'年'+Number(day.slice(5,7))+'月'+Number(day.slice(8,10))+'日':'日期未記錄';lines.push('每日工作彙報',label,'展店事業處 吳書維','');items.forEach((t,i)=>{if(i)lines.push('');lines.push(numeral(i+1)+'、'+String(t.title||'').trim());const note=String(t.completionNote||'').trim();if(note)lines.push(...note.split(/\r?\n/).map(v=>v.trim()).filter(Boolean).map(v=>/^\d+[.、．)）]|^[•・－-]/.test(v)?v:'・'+v))})}popup('每日工作彙報',(body,close)=>{const area=el('textarea');area.value=lines.join('\n');area.wrap='soft';area.setAttribute('aria-label','可編輯每日工作彙報');area.rows=18;area.style.cssText='display:block;width:100%;min-width:0;box-sizing:border-box;font-size:14px;line-height:1.6;white-space:pre-wrap;resize:vertical';body.append(area);const actions=el('div');actions.style.cssText='display:flex;gap:8px;margin-top:10px';const copy=btn('複製文字',async()=>{try{await navigator.clipboard.writeText(area.value);copy.textContent='已複製'}catch{area.focus();area.select();if(document.execCommand('copy'))copy.textContent='已複製'}},'cb-v4-primary');const cancel=btn('關閉',close,'cb-v4-secondary');copy.style.flex='2';cancel.style.flex='1';actions.append(copy,cancel);body.append(actions)})}));textButton.style.cssText=exportButton.style.cssText;const exportActions=el('div');exportActions.style.cssText='display:flex;flex-wrap:wrap;gap:4px';exportActions.append(exportButton,textButton);content.append(exportActions);if(!rows.length)content.append(el('p','cb-v4-empty','尚無完成任務'));const historyDate=t=>String(t.date||t.at||t.period||'').slice(0,10);const counts=new Map();for(const t of rows){const day=historyDate(t);counts.set(day,(counts.get(day)||0)+1)}let previousDay=null;for(const t of rows){const day=historyDate(t);if(day!==previousDay){previousDay=day;const heading=el('div');heading.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:6px;margin:8px 6px 4px;padding:6px 8px;border-radius:6px;background:linear-gradient(90deg,#c51d29,#fbe9ea);font-size:13px;font-weight:700;box-sizing:border-box';const dateLabel=el('span','',/^\d{4}-\d{2}-\d{2}$/.test(day)?day.slice(0,4)+'年'+Number(day.slice(5,7))+'月'+Number(day.slice(8,10))+'日':'日期未記錄');dateLabel.style.color='#fff';const countLabel=el('span','','今日完成'+counts.get(day)+'項任務');countLabel.style.cssText='color:#8e1720;white-space:nowrap;text-align:right;font-size:12px';heading.append(dateLabel,countLabel);content.append(heading)}const row=el('div','cb-v4-job');row.style.cssText='padding:5px 8px;display:block';const line=el('div');line.style.cssText='display:flex;align-items:center;gap:5px';const title=el('strong','',t.title);title.style.cssText='flex:1;min-width:0;font-size:13px;overflow-wrap:anywhere';const refresh=()=>taskHistory(content,dateFilter);row.style.cursor='pointer';row.onclick=()=>historyWorkDetails(t,refresh);const restore=workAction('恢復',()=>restoreWork(t,refresh));restore.addEventListener('click',e=>e.stopPropagation());line.append(title,restore);row.append(line,el('div','',t.kind+'｜'+(t.date||t.at||t.period||'日期未記錄')));const notes=String(t.completionNote||'').trim();if(notes){const note=el('div','','備註：'+notes);note.style.whiteSpace='pre-wrap';row.append(note)}content.append(row)}}
let workView='all',workWeek='';
function workPlanWeek(t){return iso(t.date)?weeklyStart(t.date):''}
function weeklyOutcome(t){return {status:t.done?'已完成':(t.weeklyOutcome?.status==='已完成'?'進行中':t.weeklyOutcome?.status||'未執行'),result:t.weeklyOutcome?.result??t.completionDetail?.completionNote??'',next:t.weeklyOutcome?.next||'',nextDate:t.weeklyOutcome?.nextDate||''}}
function weeklyOutcomeEdit(t){popup('編輯工作成果',(body,close)=>{const f=el('form','cb-v4-form'),o=weeklyOutcome(t),status=el('select'),result=el('textarea'),next=el('textarea'),date=el('input');for(const name of ['未執行','進行中','已完成','延期']){const option=el('option','',name);option.value=name;status.append(option)}status.value=o.status;result.rows=5;result.value=o.result;next.rows=5;next.value=o.next;date.type='date';date.value=o.nextDate;f.append(el('strong','',t.title),el('p','','工作重點：'+(t.note||'—')));for(const [label,input] of [['執行狀態',status],['工作成果',result],['下一步規劃',next],['下次執行日期',date]]){const l=el('label','',label);l.append(input);f.append(l)}workConfirmButtons(f,close,()=>{const rows=routineRead(),v=rows.find(x=>x.id===t.id);if(!v)return;if(v.done&&status.value!=='已完成'){alert('已完成任務請先從歷史工作恢復');return}v.weeklyOutcome={status:status.value,result:result.value.trim(),next:next.value.trim(),nextDate:date.value};if(status.value==='已完成'&&!v.done){if(!routineSave(rows))return;close();completeWork('routine',v,v.date||today());return}if(routineSave(rows)){close();render()}});body.append(f)})}
function weeklyOutcomeText(t){const o=weeklyOutcome(t);return ['執行狀態：'+o.status,'工作成果：'+(o.result||'—'),'下一步規劃：'+(o.next||'—'),'下次執行日期：'+(o.nextDate||'—')].join('\n')}
function exportWeeklyWork(){popup('匯出明細',(body,close)=>{const f=el('form','cb-v4-form'),records=routineRead().filter(t=>t.important&&iso(t.date)),day=new Date(today()+'T00:00:00Z').getUTCDay(),current=addDays(weeklyStart(today()),day===0||day===6?7:0),weeks=[...new Set([current,...records.map(workPlanWeek)])].sort().reverse();const choice=(label,options,initial,columns)=>{const state={value:initial},group=el('div'),heading=el('label','',label),grid=el('div');grid.style.cssText='display:grid;grid-template-columns:repeat('+columns+',minmax(0,1fr));gap:8px;width:100%';const buttons=[];for(const [value,name] of options){const b=btn(name,()=>{state.value=value;for(const [v,button] of buttons){button.classList.toggle('active',v===value);button.setAttribute('aria-pressed',String(v===value))}},'cb-v4-tab'+(value===initial?' active':''));b.type='button';b.style.cssText='min-height:42px;min-width:0;white-space:normal;font:inherit;box-sizing:border-box';b.setAttribute('aria-pressed',String(value===initial));buttons.push([value,b]);grid.append(b)}group.append(heading,grid);f.append(group);return state};const type=choice('匯出類別',[['focus','本週工作重點'],['results','本週工作成果'],['both','工作重點及工作成果']],workView==='results'?'results':'focus',1),week=choice('週次',[['all','All（全部週次）'],...weeks.map(w=>[w,w+' ～ '+addDays(w,6)])],weeks.includes(workWeek)||workWeek==='all'?workWeek:current,1);workConfirmButtons(f,close,()=>{const mode=type.value,chosen=weeklyOrdered(records.filter(t=>week.value==='all'||workPlanWeek(t)===week.value));if(!chosen.length){alert('所選週次尚無資料');return}if(typeof window.cbWorkExportPDF!=='function'){alert('匯出模組尚未載入');return}const rows=chosen.map(t=>({title:t.title+'｜'+t.date+(t.time?' '+t.time:'')+(mode==='both'?'｜'+(t.done?'已完成':'未完成'):''),sections:[['工作內容',t.workContent??t.note??''],...(mode==='focus'?[['工作細節',t.workDetails||''],['執行方向',t.workDirection||'']].filter(x=>String(x[1]).trim()):[['工作細節',t.workDetails||''],['執行方向',t.workDirection||'']]),...(mode==='focus'?[]:[['工作成果及下一步規劃',weeklyOutcomeText(t)]])],date:t.date,weekLabel:workPlanWeek(t)+' ～ '+addDays(workPlanWeek(t),6),completionNote:mode==='focus'?(t.note||''):mode==='results'?('工作重點：'+(t.note||'—')+'\n'+weeklyOutcomeText(t)):('工作重點：'+(t.note||'—')+'\n'+weeklyOutcomeText(t))}));close();window.cbWorkExportPDF(rows,{title:mode==='focus'?'本週工作重點':mode==='results'?'本週工作成果':'每週工作重點及成果',column:'工作備註'})});body.append(f)})}
function workPage(){pickedDay=today();if(workView==='focus'||workView==='results'){const root=context.body;const style=el('style');style.textContent='.cb-weekly-vertical{width:100%;max-width:100%;min-width:0;box-sizing:border-box;overflow-x:hidden;touch-action:pan-y;overscroll-behavior-x:none}.cb-weekly-vertical>*{min-width:0;max-width:100%;box-sizing:border-box}.cb-weekly-vertical .cb-v4-job{overflow-wrap:anywhere}.cb-weekly-vertical .cb-v4-job>*{min-width:0;max-width:100%;box-sizing:border-box}';root.append(style);const wrapper=el('div','cb-weekly-vertical');root.append(wrapper);const original=context.body;context.body=wrapper;try{weeklyWorkPage()}finally{context.body=original}return}weeklyWorkPage()}
function weeklyWorkPage(){pickedDay=today();const bar=el('div','cb-v4-tabs');bar.style.cssText='display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px';for(const [key,label] of [['all','全部'],['focus','本週工作重點'],['results','本週工作成果']]){const b=btn(label,()=>{workView=key;render()},'cb-v4-tab'+(workView===key?' active':''));b.style.cssText='min-width:0;white-space:normal;font-size:13px;padding:6px 2px';b.setAttribute('aria-pressed',String(workView===key));bar.append(b)}context.body.append(bar);const exportAction=workAction('匯出明細',exportWeeklyWork);exportAction.style.cssText='margin:6px 8px;padding:8px 14px;border:1px solid #ddd;border-radius:8px;color:#c51d29;background:#fff;font-size:14px';context.body.append(exportAction);if(workView==='all'){routineSection(true);meetingSection();routineSection();everydaySection();weeklySection();return}
const day=new Date(today()+'T00:00:00Z').getUTCDay(),current=addDays(weeklyStart(today()),day===0||day===6?7:0),records=routineRead().filter(t=>t.important&&iso(t.date)).map(t=>({t,k:'routine'})),weeks=[...new Set([current,addDays(current,7),...records.map(x=>workPlanWeek(x.t))])].sort().reverse(),selected=workWeek||current;
const filter=el('select');filter.style.cssText='flex:0 1 auto;width:auto;max-width:68%;min-width:0;height:26px;padding:2px 6px;margin:0;box-sizing:border-box;font-family:inherit;font-size:12px;color:#333;background:#fff;border:1px solid #ddd;border-radius:6px';filter.setAttribute('aria-label','選擇週次');for(const w of ['all',...weeks]){const o=el('option','',w==='all'?'全部週次':w+' ～ '+addDays(w,6)+(w===current?'（本週）':''));o.value=w;filter.append(o)}filter.value=selected;filter.onchange=()=>{workWeek=filter.value;render()};
const rows=weeklyOrdered(records.map(x=>x.t).filter(t=>selected==='all'||workPlanWeek(t)===selected)).map(t=>({t,k:'routine'}));
const heading=el('div');heading.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:8px;width:calc(100% - 12px);margin:6px auto;box-sizing:border-box;padding:5px 8px;border-radius:6px;background:linear-gradient(90deg,#c51d29 0%,#fbe9ea 100%)';const headingTitle=el('strong','',(workView==='focus'?'工作重點':'工作成果')+'（'+rows.length+'）');headingTitle.style.cssText='color:#fff;font-size:14px;line-height:22px;white-space:nowrap';heading.append(headingTitle,filter);context.body.append(heading);if(workView==='focus'){const key='comebuy_weekly_direction_v1';const read=()=>{try{return JSON.parse(localStorage.getItem(key)||'{}')||{}}catch{return {}}};const targets=selected==='all'?weeks:[selected];for(const w of targets){const card=el('div','cb-v4-job');card.style.cssText='margin:6px 6px 14px;padding:12px;border:1px solid #e5c3c6;border-left:4px solid #c51d29;border-radius:8px;background:#fff;display:block';const top=el('div');top.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:8px';const title=el('strong','','本週工作方針'+(selected==='all'?'｜'+w+' ～ '+addDays(w,6):''));title.style.cssText='color:#a51b25;font-size:14px';const edit=workEditIcon(()=>popup('編輯本週工作方針',(body,close)=>{const f=el('form','cb-v4-form'),area=el('textarea');area.rows=6;area.value=read()[w]||'';area.placeholder='輸入本週工作方針';f.append(el('p','',w+' ～ '+addDays(w,6)),area);workConfirmButtons(f,close,()=>{try{const data=read();data[w]=area.value.trim();localStorage.setItem(key,JSON.stringify(data));close();render()}catch{alert('儲存失敗')}});body.append(f)}));top.append(title,edit);const note=el('div','',read()[w]||'尚未設定本週工作方針');note.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;margin-top:8px;font-size:14px';card.append(top,note);context.body.append(card)}}if(!rows.length)context.body.append(el('p','cb-v4-empty','尚無任務'));let previous='';for(const {t,k} of rows){const w=workPlanWeek(t);if(selected==='all'&&w!==previous){context.body.append(el('h3','cb-v4-section-title',w+' ～ '+addDays(w,6)));previous=w}const row=el('div','cb-v4-job');row.style.cssText='display:flex;flex-direction:row;align-items:center;gap:6px;padding:4px 8px;min-height:30px';const info=el('div');info.style.cssText='flex:1;min-width:0;display:flex;flex-direction:column;cursor:pointer';const title=el('strong','',t.title+(t.date?'｜'+t.date+(t.time?' '+t.time:''):''));title.style.cssText='font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';info.append(title);const label=k==='meeting'?(t.kind==='meeting'?'會議':'待辦任務'):t.important?'重點任務':'待辦任務';const sub=el('span','',label+(Array.isArray(t.categories)&&t.categories.length?' ｜ '+t.categories.join('、'):'')+(t.done?'｜已完成':''));sub.style.cssText='font-size:12px;color:#555';info.append(sub);if(workView==='results'){const note=el('div','','工作重點：'+(t.note||'—')+'\n'+weeklyOutcomeText(t));note.style.cssText='font-size:12px;white-space:pre-wrap;overflow-wrap:anywhere';info.append(note)}info.onclick=()=>workView==='results'?weeklyOutcomeEdit(t):k==='routine'?routineDetails(t):dailyEdit(t.date,t);row.append(t.done?el('span','','✓'):taskCompleteIcon(t.title,()=>completeWork(k,t,t.date||today())),info);if(workView==='results')row.append(workEditIcon(()=>weeklyOutcomeEdit(t)));else if(!t.done)row.append(workEditIcon(()=>k==='routine'?routineEdit(t):dailyEdit(t.date,t)));if(workView==='focus')workOrderHandle(row,'focus:'+w,t);context.body.append(row)}}

let calendarSource='all';
function calendar(){
 const filter=el('div','cb-v4-tabs');for(const [key,label] of [['all','全部'],['work','工作'],['project','專案']]){const b=btn(label,()=>{calendarSource=key;render()},'cb-v4-tab'+(calendarSource===key?' active':''));b.style.cssText='min-width:0;white-space:nowrap;padding-left:2px;padding-right:2px;font-size:clamp(11px,3.2vw,14px)';b.setAttribute('aria-pressed',String(calendarSource===key));filter.append(b)}context.body.append(filter);
 const meetings=calendarSource==='project'?[]:dailyRead().filter(t=>t.kind==='meeting'&&!t.done),personal=calendarSource==='project'?[]:[...dailyRead().filter(t=>t.kind!=='meeting'),...routineRead().filter(t=>iso(t.date)).map(t=>({...t,routine:true}))],jobs=calendarSource==='work'?[]:work(),projectTodos=calendarSource==='work'?[]:(context.getProjectTodos?.()||[]).filter(t=>iso(t.date)),todayStr=today();const year=Number(month.slice(0,4)),mon=Number(month.slice(5,7));
 const heading=el('div','cb-v4-month');heading.append(btn('‹',()=>{month=new Date(Date.UTC(year,mon-2,1)).toISOString().slice(0,7);calendarRefresh()},'cb-v4-month-arrow'),el('strong','',month),btn('›',()=>{month=new Date(Date.UTC(year,mon,1)).toISOString().slice(0,7);calendarRefresh()},'cb-v4-month-arrow'));context.body.append(heading);
 const grid=el('div','cb-v4-calendar');for(const day of ['日','一','二','三','四','五','六'])grid.append(el('span','cb-v4-week',day));
 const first=new Date(Date.UTC(year,mon-1,1)),offset=first.getUTCDay(),last=new Date(Date.UTC(year,mon,0)).getUTCDate();
 for(let i=0;i<offset;i++)grid.append(el('span','cb-v4-empty',''));
 for(let n=1;n<=last;n++){
  const d=month+'-'+String(n).padStart(2,'0'),count=projectTodos.filter(x=>x.date===d).length+jobs.filter(x=>x.date===d).length+personal.filter(x=>x.date===d&&!x.done).length+meetings.filter(x=>x.date===d).length;
  const day=btn(String(n),()=>{pickedDay=d;render()},'cb-v4-day'+(d===todayStr?' today':'')+(d===pickedDay?' selected':''));
  if(count)day.append(el('span','cb-v4-dot','●'));const events=[...meetings,...personal,...projectTodos.map(t=>({...t,title:t.n+'｜'+t.label}))].filter(x=>x.date===d);if(events.length){day.title=events.map(x=>(x.time||'')+' '+x.title).join('\n');day.setAttribute('aria-label',d+' '+day.title)}
  grid.append(day)
 }context.body.append(grid);
 const weekStart=addDays(todayStr,-((new Date(todayStr+'T00:00:00Z').getUTCDay()+6)%7)),nextWeek=addDays(weekStart,7),weekAfter=addDays(weekStart,14);
 const sections=[['本日待辦',d=>d===pickedDay]];
 if(calendarSource==='all')sections.push(['本週待辦',d=>d>=todayStr&&d<nextWeek&&d!==pickedDay],['下週待辦',d=>d>=nextWeek&&d<weekAfter&&d!==pickedDay]);
 sections.push(['尚未完成',d=>d<todayStr&&d!==pickedDay]);
 const byDate=(a,b)=>String(a.date||'').localeCompare(String(b.date||''))||String(a.time||'').localeCompare(String(b.time||''));
 for(const [label,matches] of sections){
  const items=jobs.filter(x=>matches(x.date)).sort(byDate);
  const linked=projectTodos.filter(t=>matches(t.date)).sort(byDate);const extra=[...personal,...(label==='尚未完成'?[]:meetings.map(t=>({...t,calendarMeeting:true})))].filter(t=>!t.done&&matches(t.date)).sort(byDate);context.body.append(el('h3','cb-v4-section-title',label+'（'+(items.length+extra.length+linked.length)+'）'));for(const t of extra){if(t.calendarMeeting){const b=btn('工作｜'+(label==='本日待辦'?'':t.date+' ')+(t.time||'')+'｜會議：'+t.title,()=>dailyEdit(t.date,t),'cb-v4-job');context.body.append(b)}else if(t.routine){const b=btn('工作｜'+t.date+' '+(t.time||'')+'｜'+t.title,()=>routineEdit(t),'cb-v4-job');context.body.append(b)}else context.body.append(dailyRow(t));}
  for(const t of linked){const b=btn('',()=>context.openProjectTodo?.(t),'cb-v4-job');b.append(el('strong','','專案｜'+t.n+'｜'+t.label),el('span','',t.date+'｜'+t.value));context.body.append(b)}
  if(!items.length&&!extra.length&&!linked.length)context.body.append(el('p','cb-v4-empty','無待辦項目'));
  for(const x of items.slice(0,40)){
   const button=btn('',()=>openPhase(x.lead,x.task.phase,x.task.id),'cb-v4-job');
   button.append(el('strong','','專案｜'+x.lead.name+'｜'+x.task.title),el('span','',x.date+'｜'+x.task.phase+'｜'+fullAddress(x.lead)));
   context.body.append(button)
  }
 }
 context.body.append(el('h3','cb-v4-section-title','加盟主專案清單（'+all().length+'）'));
 for(const lead of all()){
  const b=btn((lead.name||'未命名')+'｜'+fullAddress(lead),()=>{tab='develop';folderId=String(lead.id);render()},'cb-v4-project-link');
  context.body.append(b)
 }
}
function addDays(date,n){const d=new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)}
function calendarRefresh(){render()}
function open(ctx){
 context=ctx;tab=ctx.projectMode?'develop':ctx.calendarMode?'calendar':'work';folderId=null;month=today().slice(0,7);pickedDay=today();active=true;
 if(!window.ComebuySchedule||!safeSeed()){active=false;return}
 render()
}
function refresh(){if(active&&context?.isCurrent?.()!==false)render()}
document.addEventListener('cb:franchise-schedule-saved',refresh);
window.ComebuyProjectV4={open,refresh,add:()=>{if(context?.projectMode)openAdd()},phases:PHASES};
})();