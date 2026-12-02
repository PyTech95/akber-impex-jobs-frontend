/* Offline design review only. Never load this adapter in the deployed application.
 * Uses synthetic in-memory data and performs no network requests or real login.
 * Input: window.__AKBER_REVIEW_CONFIG. Parent receives state/navigation messages.
 */
'use strict';
(() => {
  const config = window.__AKBER_REVIEW_CONFIG || {};
  const clone = value => value == null ? value : JSON.parse(JSON.stringify(value));
  const stamp = '2026-12-03T08:00:00Z';
  const origin = 'https://akber-review.example.test';
  let current = new URL(config.path || '/ru/', origin);
  let language = config.lang === 'en' ? 'en' : 'ru';
  let mode = config.mode || (current.pathname.startsWith('/admin') ? 'admin' : 'website');
  const admin = {id:'review-admin',name:'Review administrator',email:'admin@example.test',role:'admin',active:true,preferred_language:language,created_at:stamp};
  const resume = {id:'review-resume-1',kind:'resume',filename:'Sample-CV.pdf',mime_type:'application/pdf',size:2048,url:'#review-file=review-resume-1'};
  const photo = {id:'review-photo-1',kind:'photo',filename:'Sample-photo.svg',mime_type:'image/svg+xml',size:1024,url:'#review-file=review-photo-1'};
  const profile = {id:'review-candidate-1',user_id:'review-user-1',name:'Мария Смирнова',email:'candidate@example.test',phone:'',city:'Москва',headline:'Специалист по работе с клиентами',experience:'3 года в клиентском сервисе и сопровождении корпоративных клиентов.',skills:'Клиентский сервис, CRM, русский, английский',preferred_language:'ru',resume:clone(resume),photo:clone(photo),admin_notes:'Пример записи для проверки интерфейса.',active:true,created_at:stamp,updated_at:stamp};
  function makeJob(id, ru, en, city, slug, category, modeName, min, max) {
    return {id:'review-job-'+id,slug:'review-'+id,title_ru:ru,title_en:en,description_ru:'Работа с командой, сопровождение текущих задач и взаимодействие с клиентами. Эта вакансия — пример для просмотра интерфейса, не действующее предложение о работе.',description_en:'Work with the team, manage day-to-day responsibilities and support clients. This vacancy is sample review content, not a live job offer.',requirements_ru:'Опыт работы по направлению. Ответственность, внимание к деталям и хорошие коммуникативные навыки.',requirements_en:'Relevant experience, attention to detail, reliability and strong communication skills.',city,city_slug:slug,country_code:'RU',category,employment_type:'full_time',remote_mode:modeName,salary_min:min,salary_max:max,currency:'RUB',status:'published',valid_until:null,applications_count:0,created_at:stamp,updated_at:stamp};
  }
  function seed() {
    const jobs = [
      makeJob(1,'Менеджер по работе с клиентами','Client relationship manager','Москва','moskva','customer_service','hybrid',85000,120000),
      makeJob(2,'Координатор логистики','Logistics coordinator','Санкт-Петербург','sankt-peterburg','logistics','onsite',75000,105000),
      makeJob(3,'Специалист по подбору персонала','Recruitment specialist','Москва','moskva','administration','hybrid',80000,110000),
      makeJob(4,'Инженер технической поддержки','Technical support engineer','Казань','kazan','it','remote',100000,145000),
      makeJob(5,'Менеджер по продажам','Sales manager','Москва','moskva','sales','onsite',90000,150000),
      makeJob(6,'Офис-менеджер','Office manager','Казань','kazan','administration','onsite',55000,75000)
    ];
    const second = {...clone(profile),id:'review-candidate-2',user_id:'review-user-2',name:'Алексей Волков',email:'alexey@example.test',city:'Казань',headline:'Инженер технической поддержки',skills:'Linux, сети, техническая поддержка',photo:null};
    const third = {...clone(profile),id:'review-candidate-3',user_id:'review-user-3',name:'Анна Морозова',email:'anna@example.test',city:'Санкт-Петербург',headline:'Координатор логистики',skills:'Логистика, планирование, документооборот',photo:null};
    const applications = [
      {id:'review-application-1',candidate_id:profile.id,job_id:jobs[2].id,job_title_ru:jobs[2].title_ru,job_title_en:jobs[2].title_en,job_city:jobs[2].city,status:'reviewing',message:'Пример сопроводительного сообщения.',resume:clone(resume),photo:clone(photo),admin_notes:'Пример заметки рекрутера.',created_at:stamp,updated_at:stamp},
      {id:'review-application-2',candidate_id:second.id,job_id:jobs[3].id,job_title_ru:jobs[3].title_ru,job_title_en:jobs[3].title_en,job_city:jobs[3].city,status:'interview',message:'Sample review application.',resume:clone(resume),photo:null,admin_notes:'',created_at:stamp,updated_at:stamp},
      {id:'review-application-3',candidate_id:third.id,job_id:jobs[1].id,job_title_ru:jobs[1].title_ru,job_title_en:jobs[1].title_en,job_city:jobs[1].city,status:'new',message:'Sample review application.',resume:clone(resume),photo:null,admin_notes:'',created_at:stamp,updated_at:stamp}
    ];
    return {sequence:10,jobs,candidates:[clone(profile),second,third],applications,enquiries:[{id:'review-enquiry-1',type:'employer',name:'Sample employer',company:'Example Logistics',email:'employer@example.test',phone:'',role:'Координатор логистики',city:'Москва',message:'Пример запроса на подбор персонала для просмотра интерфейса.',status:'new',admin_notes:'',created_at:stamp,updated_at:stamp}],audit:[{id:'review-audit-1',action:'job.created',entity_type:'job',entity_id:jobs[0].id,actor_name:'Review administrator',created_at:stamp}],company:{name:'AKBER IMPEX',city:'Москва, Россия',contact_email:'',contact_phone:'',website_url:'',privacy_email:''},fileData:{}};
  }
  const data = config.data ? clone(config.data) : seed();
  data.fileData ||= {};
  const candidate = () => data.candidates.find(item => item.id === (config.candidateId || 'review-candidate-1')) || data.candidates[0];
  const candidateUser = () => {const item=candidate(); return item ? {id:item.user_id,name:item.name,email:item.email,role:'candidate',active:item.active,preferred_language:item.preferred_language,created_at:item.created_at}:null;};
  let user = Object.hasOwn(config,'session') ? clone(config.session) : mode === 'admin' ? clone(admin) : mode === 'candidate' ? candidateUser() : null;
  function snapshot(type, extra = {}) {
    window.parent.postMessage({type,path:current.pathname+current.search+current.hash,lang:language,mode,data:clone(data),session:clone(user),...extra},'*');
  }
  function changed(action, kind, id) {
    if (action) data.audit.unshift({id:'review-audit-'+(++data.sequence),action,entity_type:kind,entity_id:id,actor_name:user?.name || 'Review visitor',created_at:new Date().toISOString()});
    snapshot('akber-review-state');
  }
  function navigate(value) {
    const next = new URL(value,current);
    if (next.origin !== origin) return;
    const match=next.pathname.match(/^\/(ru|en)(?:\/|$)/); if(match) language=match[1];
    if(next.pathname.startsWith('/admin')) {mode='admin';user=clone(admin);} else if(mode==='admin'){mode='website';user=null;}
    current=next;
    snapshot('akber-review-navigate');
  }
  const localStorageValues = {akber_language:language};
  window.reviewStorage = {getItem:key=>localStorageValues[key]??null,setItem:(key,value)=>{localStorageValues[key]=String(value);if(key==='akber_language'&&['ru','en'].includes(value)){language=value;snapshot('akber-review-state');}},removeItem:key=>{delete localStorageValues[key];}};
  Object.defineProperty(window,'reviewCookie',{configurable:true,get:()=>'akber_language='+language,set:value=>{const match=String(value).match(/(?:^|;)\s*akber_language=(ru|en)(?:;|$)/);if(match){language=match[1];localStorageValues.akber_language=language;snapshot('akber-review-state');}}});
  window.reviewLocation = {};
  for(const key of ['href','pathname','search','hash','origin','protocol']) Object.defineProperty(window.reviewLocation,key,{get:()=>current[key],set:value=>{current[key]=value;}});
  Object.assign(window.reviewLocation,{assign:navigate,replace:navigate,reload:()=>snapshot('akber-review-navigate')});
  window.reviewHistory = {pushState(_state,_title,value){if(value)current=new URL(value,current);snapshot('akber-review-state');},replaceState(_state,_title,value){if(value)current=new URL(value,current);snapshot('akber-review-state');}};
  const photoSVG='<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180" viewBox="0 0 180 180"><rect width="180" height="180" rx="32" fill="#e5eee8"/><circle cx="90" cy="67" r="31" fill="#779e88"/><path d="M32 172v-17c0-34 26-53 58-53s58 19 58 53v17" fill="#315d48"/></svg>';
  window.reviewFileURL = file => file?.kind==='photo' ? data.fileData[file.id] || 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(photoSVG) : '#review-file='+encodeURIComponent(file?.id||'');
  function showFile(id) {
    let overlay=document.getElementById('review-file-modal');
    if(overlay)overlay.remove();
    overlay=document.createElement('dialog');overlay.id='review-file-modal';overlay.style.cssText='padding:28px;border:1px solid #dbe4df;border-radius:18px;width:min(520px,92vw);color:#173f35;background:#fff;';
    const heading=document.createElement('h2');heading.textContent=language==='ru'?'Пример резюме':'Sample résumé';
    const text=document.createElement('p');text.textContent=language==='ru'?'Это демонстрационный документ для проверки просмотра. Реальные файлы не загружаются на сервер.':'This is a sample document for reviewing the interface. No files are uploaded to a server.';
    const name=document.createElement('h3');name.textContent=candidate()?.name||'Sample candidate';
    const detail=document.createElement('p');detail.textContent=candidate()?.headline||'Recruitment profile';
    const skills=document.createElement('p');skills.textContent=candidate()?.skills||'';
    const button=document.createElement('button');button.textContent=language==='ru'?'Закрыть':'Close';button.style.cssText='padding:10px 18px;background:#173f35;color:#fff;border:0;border-radius:7px;cursor:pointer;';button.onclick=()=>overlay.close();
    overlay.append(heading,text,name,detail,skills,button);document.body.append(overlay);overlay.showModal();
  }
  document.addEventListener('click',event=>{
    const link=event.target.closest?.('a[href]');if(!link)return;
    const raw=link.getAttribute('href');
    if(raw.startsWith('#review-file=')){event.preventDefault();showFile(decodeURIComponent(raw.slice(13)));return;}
    if(raw.startsWith('#')){event.preventDefault();const node=document.getElementById(raw.slice(1));if(node)node.scrollIntoView({behavior:'smooth'});return;}
    if(raw.startsWith('/api/files/')){event.preventDefault();showFile(raw.slice(11));return;}
    if(raw.startsWith('/')){event.preventDefault();const next=new URL(raw,current);if(next.pathname===current.pathname&&next.search===current.search&&next.hash){document.getElementById(next.hash.slice(1))?.scrollIntoView({behavior:'smooth'});return;}navigate(raw);return;}
    // All external destinations stay inactive inside the review surface.
    if(/^(?:https?:|mailto:|tel:|data:)/i.test(raw))event.preventDefault();
  },true);
  const success=(body,status=200)=>({ok:true,status,json:async()=>clone(body)});
  const failure=(status,code)=>({ok:false,status,json:async()=>({error:{code,message:'Offline review response'}})});
  const page=(items,search)=>{const n=Math.max(1,Number(search.get('page')||1)),size=Math.max(1,Number(search.get('page_size')||20));return{items:items.slice((n-1)*size,n*size),total:items.length,page:n,page_size:size};};
  const publicApplication=item=>{const result=clone(item);delete result.admin_notes;delete result.candidate;return result;};
  const joinedApplication=item=>({...clone(item),candidate:clone(data.candidates.find(record=>record.id===item.candidate_id)||{})});
  function normalizeJobs(){data.jobs.forEach(job=>{job.applications_count=data.applications.filter(item=>item.job_id===job.id).length;});}
  const citySlug=city=>({'Москва':'moskva','Санкт-Петербург':'sankt-peterburg','Казань':'kazan'}[city]||'review-city-'+(++data.sequence));
  window.reviewRequest = async (input,request={}) => {
    if(request.signal?.aborted)throw new DOMException('Aborted','AbortError');
    const address=new URL(String(input),origin);const route=address.pathname;const method=(request.method||'GET').toUpperCase();
    const isForm=request.body instanceof FormData;
    let body=isForm?request.body:request.body?JSON.parse(request.body):{};
    normalizeJobs();
    if(route==='/api/config')return success({company:data.company,setup_required:false,email_enabled:false,registration_enabled:true,application_uploads:{resume_max_mb:8,photo_max_mb:2}});
    if(route==='/api/auth/session')return success({user,csrf_token:user?'offline-review-token':null});
    if(route==='/api/auth/login'||route==='/api/auth/register'||route==='/api/setup'){
      user=mode==='admin'?clone(admin):candidateUser();mode=user?.role==='admin'?'admin':'candidate';changed();return success({user,csrf_token:'offline-review-token'});
    }
    if(route==='/api/auth/logout'){user=null;mode='website';changed();return success({ok:true});}
    if(route==='/api/auth/change-password')return success({ok:true});
    if(route==='/api/meta'){
      const jobs=data.jobs.filter(item=>item.status==='published');const cities=[];
      jobs.forEach(job=>{let item=cities.find(c=>c.slug===job.city_slug);if(item)item.count++;else cities.push({name:job.city,slug:job.city_slug,count:1});});
      return success({cities,categories:[...new Set(jobs.map(item=>item.category))],employment_types:['full_time','part_time','contract','temporary'],remote_modes:['onsite','hybrid','remote']});
    }
    if(route==='/api/jobs'){
      const search=address.searchParams,q=String(search.get('q')||'').toLowerCase();
      const items=data.jobs.filter(job=>job.status==='published'&&(!q||[job.title_ru,job.title_en,job.description_ru,job.description_en].join(' ').toLowerCase().includes(q))&&['city','category','employment_type','remote_mode'].every(key=>!search.get(key)||job[key]===search.get(key)));
      return success(page(items,search));
    }
    if(route.startsWith('/api/jobs/')){const id=decodeURIComponent(route.slice(10));const job=data.jobs.find(item=>(item.slug===id||item.id===id)&&item.status==='published');return job?success(job):failure(404,'job_not_found');}
    if(route==='/api/enquiries'&&method==='POST'){
      const item={...body,id:'review-enquiry-'+(++data.sequence),status:'new',admin_notes:'',created_at:new Date().toISOString()};delete item.consent;data.enquiries.unshift(item);changed();return success({id:item.id},201);
    }
    if(route.startsWith('/api/candidate/')){
      const person=candidate();if(!person||!user)return failure(401,'authentication_required');
      if(route==='/api/candidate/profile'){
        if(method==='PATCH'){Object.assign(person,body,{updated_at:new Date().toISOString()});user=candidateUser();changed();}
        const result=clone(person);delete result.admin_notes;return success(result);
      }
      if(route==='/api/candidate/files'&&method==='POST'&&isForm){
        const kind=body.get('kind'),file=body.get('file');if(!file||!['photo','resume'].includes(kind))return failure(422,'invalid_file_type');
        if(file.size>(kind==='resume'?8:2)*1024*1024)return failure(413,'file_too_large');
        const item={id:'review-file-'+(++data.sequence),kind,filename:file.name,mime_type:file.type,size:file.size};
        if(kind==='photo'&&/^image\/(png|jpeg)$/.test(file.type)){
          data.fileData[item.id]=await new Promise(resolve=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>resolve('');reader.readAsDataURL(file);});
        }
        person[kind]=item;changed();return success(item,201);
      }
      if(route.startsWith('/api/candidate/files/')&&method==='DELETE'){
        const id=decodeURIComponent(route.slice('/api/candidate/files/'.length));if(data.applications.some(item=>item.resume?.id===id||item.photo?.id===id))return failure(409,'file_in_use');
        ['photo','resume'].forEach(kind=>{if(person[kind]?.id===id)person[kind]=null;});delete data.fileData[id];changed();return success({ok:true});
      }
      if(route==='/api/candidate/applications'){
        if(method==='GET')return success(page(data.applications.filter(item=>item.candidate_id===person.id).map(publicApplication),address.searchParams));
        if(method==='POST'){
          const job=data.jobs.find(item=>item.id===body.job_id&&item.status==='published');if(!job)return failure(404,'job_unavailable');
          if(!body.consent)return failure(422,'consent_required');if(!person.resume)return failure(422,'resume_required');
          if(data.applications.some(item=>item.candidate_id===person.id&&item.job_id===job.id))return failure(409,'duplicate_application');
          const item={id:'review-application-'+(++data.sequence),candidate_id:person.id,job_id:job.id,job_title_ru:job.title_ru,job_title_en:job.title_en,job_city:job.city,status:'new',message:body.message||'',resume:clone(person.resume),photo:clone(person.photo),admin_notes:'',created_at:new Date().toISOString(),updated_at:new Date().toISOString()};data.applications.unshift(item);changed();return success(publicApplication(item),201);
        }
      }
      const withdrawn=route.match(/^\/api\/candidate\/applications\/([^/]+)\/withdraw$/);
      if(withdrawn&&method==='PATCH'){const item=data.applications.find(record=>record.id===withdrawn[1]&&record.candidate_id===person.id);if(!item)return failure(404,'application_not_found');item.status='withdrawn';item.updated_at=new Date().toISOString();changed();return success(publicApplication(item));}
    }
    if(route.startsWith('/api/admin/')){
      if(!user||user.role!=='admin')return failure(403,'admin_required');
      if(route==='/api/admin/overview')return success({jobs_total:data.jobs.length,jobs_published:data.jobs.filter(item=>item.status==='published').length,candidates_total:data.candidates.length,applications_total:data.applications.length,enquiries_new:data.enquiries.filter(item=>item.status==='new').length,applications_by_status:data.applications.reduce((result,item)=>(result[item.status]=(result[item.status]||0)+1,result),{}),recent_applications:data.applications.slice(0,6).map(joinedApplication)});
      if(route==='/api/admin/settings'){if(method==='PATCH'){Object.assign(data.company,body);changed('settings.updated','settings','company');}return success(data.company);}
      const match=route.match(/^\/api\/admin\/(jobs|candidates|applications|enquiries|audit)(?:\/([^/]+))?$/);if(!match)return failure(404,'not_found');
      const [,kind,id]=match;const items=data[kind];
      if(method==='GET'&&!id){const search=address.searchParams;const q=String(search.get('q')||'').toLowerCase();const filtered=items.filter(item=>(!q||JSON.stringify(item).toLowerCase().includes(q))&&['status','type','job_id'].every(key=>!search.get(key)||item[key]===search.get(key))&&(!search.get('active')||String(item.active)===search.get('active')));return success(page(kind==='applications'?filtered.map(joinedApplication):filtered,search));}
      const record=items.find(item=>item.id===id);
      if(method==='POST'){
        const record={...body,id:'review-'+kind+'-'+(++data.sequence),created_at:new Date().toISOString(),updated_at:new Date().toISOString()};delete record.password;
        if(kind==='jobs')Object.assign(record,{slug:'review-added-'+data.sequence,city_slug:citySlug(record.city),applications_count:0});
        if(kind==='candidates')Object.assign(record,{user_id:'review-user-'+data.sequence,active:true,resume:null,photo:null,admin_notes:record.admin_notes||''});
        items.unshift(record);changed(kind.slice(0,-1)+'.created',kind,record.id);return success(record,201);
      }
      if(!record)return failure(404,'not_found');
      if(method==='GET')return success(kind==='applications'?joinedApplication(record):kind==='candidates'?{...record,applications:data.applications.filter(item=>item.candidate_id===record.id).map(joinedApplication)}:record);
      if(method==='PATCH'){const oldCity=record.city;Object.assign(record,body,{updated_at:new Date().toISOString()});delete record.password;if(kind==='jobs'&&oldCity!==record.city)record.city_slug=citySlug(record.city);changed(kind.slice(0,-1)+'.updated',kind,id);return success(kind==='applications'?joinedApplication(record):record);}
      if(method==='DELETE'){items.splice(items.indexOf(record),1);if(kind==='candidates')data.applications=data.applications.filter(item=>item.candidate_id!==id);changed(kind.slice(0,-1)+'.deleted',kind,id);return success({ok:true});}
    }
    return failure(404,'not_found');
  };
  // Review controls use synthetic credentials only; never ask for a real password.
  const preparePasswords=()=>document.querySelectorAll('input[type="password"]').forEach(input=>{if(input.dataset.reviewSafe)return;input.dataset.reviewSafe='true';input.value='ReviewOnly-1234';input.readOnly=true;input.autocomplete='off';input.title=language==='ru'?'Пароль не используется в просмотре':'No real password is used in review';});
  new MutationObserver(preparePasswords).observe(document.documentElement,{childList:true,subtree:true});
  preparePasswords();
  window.addEventListener('error',event=>window.parent.postMessage({type:'akber-review-error',message:event.message},'*'));
  window.addEventListener('unhandledrejection',event=>window.parent.postMessage({type:'akber-review-error',message:String(event.reason?.message||event.reason)},'*'));
  snapshot('akber-review-state');
})();
