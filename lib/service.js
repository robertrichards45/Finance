'use strict';
const {random,hash,normalizeEmail,fail}=require('./security');
const {validateIntake,text}=require('./intake');
const {generateApplication,validateApplicationDraft,reviewApplication}=require('./application-ai');
const {generatePackage}=require('./application-documents');
const {newOrderId}=require('./order-state');
const {assertApproval}=require('./review-checklist');
const {draftWarnings}=require('./application-quality');
const {applicationReadiness}=require('./application-readiness');
const telemetry=require('./telemetry');
const {generateLinkedIn}=require('./linkedin');
const {generateInterview}=require('./interview');
class Service{
 constructor(store,config,{generate=generateApplication,documents=generatePackage,review=reviewApplication,linkedin=generateLinkedIn,interview=generateInterview,sendEmail}={}){this.store=store;this.config=config;this.generate=generate;this.linkedinImpl=linkedin;this.interviewImpl=interview;this.documents=documents;this.review=review;this.sendEmail=sendEmail||this.resend.bind(this);this.busy=false;}
 emailId(email){return hash(email,this.config.authSecret);}
 enqueueMail(email,subject,message,key){if(this.store.get('mail',key))return;this.store.put('mail',key,this.emailId(email),'queued',{email,subject,message,attempts:0,nextAttempt:Date.now()});}
 async resend({email,subject,message},id){const r=await fetch('https://api.resend.com/emails',{method:'POST',signal:AbortSignal.timeout(15000),headers:{Authorization:'Bearer '+this.config.emailKey,'Content-Type':'application/json','Idempotency-Key':id},body:JSON.stringify({from:this.config.emailFrom,to:[email],subject,text:message,...(subject==='Your CareerLaunch AI sign-in link'?{html:'<p>Use this private link within 15 minutes. Do not forward it.</p><p><a href="'+message.match(/https:\/\/[^\s]+/)?.[0]+'" style="display:inline-block;padding:12px 20px;background:#1d4ed8;color:#ffffff;text-decoration:none;border-radius:6px">Sign in to CareerLaunch AI</a></p><p>If the button does not work, copy the link from the plain-text version of this email.</p>'}:{})})});if(!r.ok){console.error('Resend rejected email:',r.status, 'category:',subject==='Your CareerLaunch AI sign-in link'?'login':'other');throw Error('Email delivery failed');}const result=await r.json();console.info('Resend accepted email:',subject==='Your CareerLaunch AI sign-in link'?'login':'other');return {providerId:typeof result.id==='string'?result.id:null};}
 requestLogin(email,planId,continueBuilder=false){email=normalizeEmail(email);const owner=this.emailId(email);if(!this.store.quota('login:'+owner,5,3600000)||!this.store.quota('login:global',30,3600000))return;
  const token=random(),id=hash(token,this.config.authSecret);this.store.put('login',id,owner,'pending',{email,expires:Date.now()+15*60000});
  this.enqueueMail(email,'Your CareerLaunch AI sign-in link','Use this private link within 15 minutes. Do not forward it.\n\n'+this.config.baseUrl+'/portal'+(['access7','monthly','annual','federal'].includes(planId)?'?plan='+planId:'')+(continueBuilder?(['access7','monthly','annual'].includes(planId)?'&':'?')+'continue=builder':'')+'#token='+token,'login-'+id);
 }
 verifyLogin(token){if(typeof token!=='string'||token.length>100)fail(401,'Sign-in link is invalid or expired.');return this.store.transaction(()=>{
  const id=hash(token,this.config.authSecret),record=this.store.get('login',id);if(!record||record.data.expires<Date.now())fail(401,'Sign-in link is invalid or expired.');
  this.store.delete('login',id);if(!this.store.get('account',record.owner)){this.store.put('account',record.owner,record.owner,'active',{createdAt:Date.now(),email:record.data.email});telemetry.hit(this.store,'account_created');}telemetry.hit(this.store,'sign_in');const session=random(),sid=hash(session,this.config.authSecret),csrf=random();
  this.store.put('session',sid,record.owner,'active',{email:record.data.email,csrf,expires:Date.now()+12*3600000});return {session,csrf};
 });}
 session(token){if(!token||token.length>100)return null;const record=this.store.get('session',hash(token,this.config.authSecret));if(!record||record.data.expires<Date.now())return null;return {...record,admin:record.data.email===this.config.adminEmail};}
 logout(token){this.store.delete('session',hash(token,this.config.authSecret));}
 own(id,session){const r=this.store.get('order',id);if(!r||r.owner!==session.owner)fail(404,'Order not found.');return r;}
 view(r){const d=r.data;return {interview:this.hasPaidAccess(r)?d.interview||null:null,linkedin:this.hasPaidAccess(r)?d.linkedin||null:null,id:r.id,status:r.status,version:d.version||1,createdAt:r.created,updatedAt:r.updated,type:d.input.type,role:d.input.role,name:d.input.name,input:d.input,readiness:applicationReadiness(d.input),draft:this.hasPaidAccess(r)||this.isFree(r)?d.draft||null:null,quality:this.hasPaidAccess(r)||this.isFree(r)?d.quality||null:null,free:this.isFree(r),revisions:d.revisions,error:d.error||null,downloadCount:d.downloadCount||0,paymentStatus:d.payment?.status||'unpaid'};}
 hasPaidAccess(r){return Boolean(this.billing?.access(r.owner).active);}
 freeOrder(owner){return this.store.get('free_order',owner)?.data.orderId||null;}
 isFree(r){return Boolean(this.billing)&&!this.hasPaidAccess(r)&&this.freeOrder(r.owner)===r.id;}
 authorizeOrder(session,r,{claim=false}={}){
  // Paid plans unlock everything. Without one, each account gets one free résumé: manual writing and a PDF résumé.
  if(!this.billing||this.billing.access(session.owner).active||this.billing.access(session.owner).onHold)return this.authorize(session);
  let free=this.freeOrder(session.owner);
  if(!free&&claim){this.store.put('free_order',session.owner,session.owner,'active',{orderId:r.id,claimedAt:Date.now()});free=r.id;}
  if(free===r.id)return {active:false,free:true,ai:false};
  return this.authorize(session);
 }
 authorize(session,action='access'){if(!this.billing)fail(402,'Verified paid access is required.');return this.billing.require(session.owner,action);}
 create(input,session){const data=validateIntake(input,{partial:true});if(this.store.list('order',session.owner).length>=20)fail(429,'You can keep 20 applications. Delete an unused draft to make room.');if(!this.store.quota('orders:'+session.owner,5,86400000))fail(429,'Daily order limit reached.');
  const id=newOrderId();this.store.put('order',id,session.owner,'draft',{input:data,version:1,email:session.data.email,consentedAt:Date.now(),policyVersion:'2026-10-29',revisions:0,attempts:0,history:[{status:'draft',at:Date.now()}]});telemetry.hit(this.store,'draft_saved');return this.view(this.store.get('order',id));}
 list(session){return this.store.list('order',session.owner).map(r=>({id:r.id,status:r.status,role:r.data.input.role,type:r.data.input.type,createdAt:r.created,updatedAt:r.updated}));}
 archive(r){if(!r.data.draft)return r.data.versions||[];return [...(r.data.versions||[]),{at:Date.now(),input:r.data.input,draft:r.data.draft}].slice(-5);}
 versions(id,session){this.authorize(session);return {versions:(this.own(id,session).data.versions||[]).map(v=>({at:v.at,role:v.input.role,draft:v.draft}))};}
 set(r,status,data={}){const value={...r.data,...data,history:[...r.data.history.slice(-39),{status,at:Date.now()}]};this.store.put('order',r.id,r.owner,status,value);return this.view(this.store.get('order',r.id));}
 update(id,session,input){const r=this.own(id,session);if(input.expectedVersion!==undefined&&input.expectedVersion!==(r.data.version||1))fail(409,'This application changed in another tab. Reload before saving so no work is overwritten.');if(!['draft','failed','review'].includes(r.status))fail(409,'This order cannot be edited now.');return this.set(r,'draft',{versions:this.archive(r),input:validateIntake(input,{partial:true}),version:(r.data.version||1)+1,draft:null,files:null,quality:null,error:null});}
 queue(id,session,revision,section){const r=this.own(id,session);this.authorize(session,'ai');validateIntake(r.data.input);if(!['draft','review','failed'].includes(r.status))fail(409,'Order is not ready to generate.');
  if(section&&!['summary','skills','experience','coverLetter'].includes(section))fail(400,'Choose a supported section to rewrite.');if(section&&!r.data.draft)fail(400,'Generate a draft before rewriting a section.');
  if(r.status==='review'&&r.data.revisions>=3)fail(400,'Three AI revisions are included. Contact support for help.');
  if((r.data.totalAttempts||0)>=10)fail(429,'Generation limit reached. Contact support.');
  this.billing.reserveGeneration(session.owner);
  return this.set(r,'queued',{rewriteSection:section||null,revision:text(revision||'','revision notes',1200),revisions:r.data.revisions+(r.status==='review'?1:0),attempts:0,nextAttempt:Date.now(),error:null,files:null,quality:null});}
 manual(id,session){const r=this.own(id,session);if(!['draft','failed'].includes(r.status))fail(409,'This application is already being edited.');const input=validateIntake(r.data.input);this.authorizeOrder(session,r,{claim:true});const draft={summary:input.jobs[0]?.facts.slice(0,850)||input.education.slice(0,850),skills:input.skills.split(/[,;\n]/).map(s=>s.trim()).filter(Boolean).slice(0,12),experience:input.jobs.map(job=>({jobId:job.id,bullets:job.facts.split(/(?<=\.)\s+|\n/).filter(s=>s.trim().length>=10).slice(0,5).map(s=>({text:s.trim().slice(0,500),evidence:s.trim().slice(0,1500)}))})),coverLetter:'Dear Hiring Manager,\nI am applying for the '+input.role+' role.',verificationQuestions:['Write and verify your summary and cover letter, then save corrections to run the writing review.']};return this.set(r,'review',{draft:validateApplicationDraft(draft,input),files:null,quality:null,error:null});}
 reserveCall(){return this.store.quota('ai-calls:'+new Date().toISOString().slice(0,10),this.config.maxJobsPerDay*6,86400000);}
 async editDraft(id,session,raw,{manualReviewOnly=false}={}){const r=this.own(id,session);this.authorizeOrder(session,r);if(r.status!=='review')fail(409,'Draft is not ready for review.');if(!this.store.quota('editorial:'+session.owner,30,86400000))fail(429,'Daily document review allowance reached. Try again tomorrow.');let useAI=this.billing.access(session.owner).ai&&!manualReviewOnly;if(useAI){try{this.billing.reserveGeneration(session.owner);}catch(e){if(e.status!==429)throw e;useAI=false;}}const draft=validateApplicationDraft(raw,r.data.input),reviewed=useAI?await this.review(r.data.input,draft,{apiKey:this.config.apiKey,model:this.config.model,reserveCall:()=>this.reserveCall()}):this.manualReview(r.data.input,draft);if(!reviewed.editorial.passed)fail(422,'Please revise before saving: '+reviewed.editorial.issues.map(i=>i.problem).join(' ').slice(0,1000));const bundle=await this.documents(r.data.input,draft);bundle.quality.editorial=reviewed.editorial;this.authorizeOrder(session,r);if(this.own(id,session).updated!==r.updated)fail(409,'Order changed. Refresh and try again.');return this.set(r,'review',{versions:this.archive(r),draft,quality:bundle.quality,files:Object.fromEntries(Object.entries(bundle.files).map(([k,v])=>[k,v.toString('base64')]))});}
 manualReview(input,draft){const warnings=draftWarnings(draft,input);return {editorial:{version:1,source:'manual-checks',passed:warnings.length===0,checks:{accuracy:'customer-review-required'},issues:warnings.map(problem=>({problem})),requirements:[]}};}
 duplicate(id,session){const r=this.own(id,session);return this.create(r.data.input,session);}
 approve(id,session,answers){const r=this.own(id,session);this.authorizeOrder(session,r);if(r.status!=='review'||!r.data.files||r.data.quality?.editorial?.passed!==true||r.data.draft.verificationQuestions.length)fail(409,'Resolve all verification questions before approving.');
  try{assertApproval(answers);}catch{fail(400,'Confirm all six factual review checks.');}
  this.set(r,'approved',{approvedAt:Date.now()});const fresh=this.own(id,session);this.set(fresh,'delivered');telemetry.hit(this.store,'document_delivered');
  const freeDoc=this.isFree(r);this.enqueueMail(r.data.email,'Your application documents are ready',(freeDoc?'Your free PDF résumé is ready in your private portal:\n':'Your reviewed Word and PDF documents are ready in your private portal:\n')+this.config.baseUrl+'/portal'+(freeDoc?'\n\nWant the editable Word file, a matching cover letter or AI help tailoring it to each job? Plans start at $4.99 for 7 days and never renew.':''),'approved-'+id);return this.view(this.own(id,session));}
 downloadLink(id,session,filename){const r=this.own(id,session);if(this.authorizeOrder(session,r).free&&filename!=='resume.pdf')fail(402,'Your free résumé includes the PDF. Choose a plan for the Word file and cover letter.');if(r.status!=='delivered'||!['resume.pdf','resume.docx','cover.pdf','cover.docx'].includes(filename)||!r.data.files?.[filename])fail(404,'Document is not available.');
  const token=random(),tid=hash(token,this.config.authSecret);this.store.put('download',tid,session.owner,'active',{orderId:id,filename,expires:Date.now()+5*60000});return '/api/download/'+token;}
 download(token,session){const id=hash(token,this.config.authSecret),link=this.store.get('download',id);if(!link||link.owner!==session.owner||link.data.expires<Date.now())fail(404,'Download link expired.');const r=this.own(link.data.orderId,session);if(this.authorizeOrder(session,r).free&&link.data.filename!=='resume.pdf')fail(402,'Your free résumé includes the PDF.');if(r.status!=='delivered'||!r.data.files?.[link.data.filename])fail(404,'Document unavailable.');
  this.store.delete('download',id);this.store.put('order',r.id,r.owner,r.status,{...r.data,downloadCount:(r.data.downloadCount||0)+1});telemetry.hit(this.store,'download');return {filename:link.data.filename,bytes:Buffer.from(r.data.files[link.data.filename],'base64')};}
 remove(id,session){const r=this.own(id,session);this.store.delete('order',r.id);for(const link of this.store.list('download',session.owner))if(link.data.orderId===id)this.store.delete('download',link.id);for(const m of this.store.list('mail',session.owner))if(m.id.includes(id))this.store.delete('mail',m.id);}
 support(session,message){const id='support_'+random();this.store.put('support',id,session.owner,'open',{message:text(message,'support message',2000,10),email:session.data.email});this.enqueueMail(session.data.email,'We received your support request','Your request is recorded. You can check its status in your private portal. Reference: '+id,'ack-'+id);this.enqueueMail(this.config.adminEmail,'CareerLaunch AI: support request','A new request is waiting in the administrator dashboard.\n'+this.config.baseUrl+'/admin','alert-'+id);return {id};}
 salesByDay(days=30){
  // Daily sign-ups, free résumés started, verified live payments and revenue for the admin sales view.
  const day=t=>new Date(t).toISOString().slice(0,10),now=Date.now(),since=now-days*86400000,rows={};
  for(let i=days-1;i>=0;i--)rows[day(now-i*86400000)]={accounts:0,freeResumes:0,payments:0,revenueCents:0};
  for(const r of this.store.list('account'))if(r.created>=since&&rows[day(r.created)])rows[day(r.created)].accounts++;
  for(const r of this.store.list('free_order'))if(r.created>=since&&rows[day(r.created)])rows[day(r.created)].freeResumes++;
  for(const r of this.store.list('billing_payment:live'))if(r.status==='verified'&&r.data.liveMode===true&&r.created>=since&&rows[day(r.created)]){rows[day(r.created)].payments++;rows[day(r.created)].revenueCents+=Number(r.data.amountCents)||0;}
  const list=Object.entries(rows).map(([d,v])=>({day:d,...v}));
  const total=k=>list.reduce((n,r)=>n+r[k],0);
  return {days:list,totals:{accounts:total('accounts'),freeResumes:total('freeResumes'),payments:total('payments'),revenueCents:total('revenueCents')}};
 }
 async interview(id,session){
  // Ten likely interview questions for this order's job posting, with answer outlines from the applicant's facts.
  const r=this.own(id,session);this.authorize(session,'ai');
  if(!['review','delivered'].includes(r.status)||!r.data.draft)fail(409,'Finish your résumé draft first.');
  if(!String(r.data.input.jobPosting||'').trim())fail(409,'Add the job posting to this application first, so the questions fit the job.');
  if(!this.store.quota('interview:'+session.owner,10,86400000))fail(429,'Daily interview practice limit reached. Try again tomorrow.');
  this.billing.reserveGeneration(session.owner);
  let result;try{result=await this.interviewImpl(r.data.input,r.data.draft,{apiKey:this.config.apiKey,model:this.config.model,reserveCall:()=>this.reserveCall()});}catch(error){fail(422,error.message==='Unsupported numeric claim'?'The AI added a number that is not in your facts, so it was discarded. Please try again.':'Interview questions could not be written right now. Please try again.');}
  const fresh=this.own(id,session);this.store.put('order',fresh.id,fresh.owner,fresh.status,{...fresh.data,interview:{...result.value,createdAt:Date.now()}});
  return result.value;
 }
 async linkedin(id,session){
  // LinkedIn headline + About from the approved facts and draft. Paid AI plans only; uses one AI request.
  const r=this.own(id,session);this.authorize(session,'ai');
  if(!['review','delivered'].includes(r.status)||!r.data.draft)fail(409,'Finish your résumé draft first.');
  if(!this.store.quota('linkedin:'+session.owner,10,86400000))fail(429,'Daily LinkedIn limit reached. Try again tomorrow.');
  this.billing.reserveGeneration(session.owner);
  let result;try{result=await this.linkedinImpl(r.data.input,r.data.draft,{apiKey:this.config.apiKey,model:this.config.model,reserveCall:()=>this.reserveCall()});}catch(error){fail(422,error.message==='Unsupported numeric claim'?'The AI added a number that is not in your facts, so it was discarded. Please try again.':'LinkedIn text could not be written right now. Please try again.');}
  const fresh=this.own(id,session);this.store.put('order',fresh.id,fresh.owner,fresh.status,{...fresh.data,linkedin:{...result.value,createdAt:Date.now()}});
  return result.value;
 }
 nudges(now=Date.now()){
  // Two one-time emails to account holders who haven't paid: (1) 2-7 days after their free résumé is ready, what the
  // $4.99 pass adds; (2) 3 hours to 3 days after a checkout they didn't finish. Same rules as followUps: postal address,
  // unsubscribe link, never to buyers, never twice.
  if(!this.config.postalAddress||!this.config.authSecret)return 0;let sent=0;const hour=3600000,day=86400000;
  const emailOf=owner=>this.store.list('account',owner)[0]?.data.email||null;
  const paid=owner=>Boolean(this.billing?.access(owner).active)||this.store.list('billing_payment:live',owner).length>0;
  const footer=owner=>'\n\n—\nCareerLaunch AI · '+this.config.postalAddress+'\nYou got this one-time email because you have an account at resumebuilder.shop. Unsubscribe: '+this.config.baseUrl+'/unsubscribe?u='+encodeURIComponent(owner)+'&t='+this.unsubscribeToken(owner);
  for(const f of this.store.list('free_order')){
   const owner=f.owner,r=this.store.get('order',f.data.orderId);if(!r||!['review','approved'].includes(r.status))continue;
   const age=now-r.updated;if(age<2*day||age>7*day||this.store.get('nudge-free',owner)||this.store.get('unsubscribed',owner)||paid(owner))continue;
   const email=emailOf(owner);if(!email)continue;
   this.enqueueMail(email,'Your free résumé is done. Here is what $4.99 adds',
    'Your free PDF résumé is in your portal: '+this.config.baseUrl+'/portal\n\nIf you want more help landing interviews, 7-Day Access is $4.99 once and never renews. It adds:\n'+
    '• 3 AI requests to rewrite your bullets for a specific job posting\n• The editable Word file, not just the PDF\n• A matching cover letter\n• LinkedIn headline and About text, plus interview practice questions\n\n'+
    'Veterans get 20% off. Applying for federal jobs? The Federal Résumé Package is $39 for 30 days.\n\nGet 7-Day Access: '+this.config.baseUrl+'/portal'+footer(owner),'nudge-free-'+owner);
   this.store.put('nudge-free',owner,owner,'sent',{at:now});sent++;
  }
  const seen=new Set();
  for(const c of this.store.list('billing_checkout')){
   const owner=c.owner;if(seen.has(owner))continue;seen.add(owner);  // newest checkout per person only
   if(!['pending','expired'].includes(c.status))continue;const age=now-c.created;if(age<3*hour||age>3*day)continue;
   if(this.store.get('nudge-checkout',owner)||this.store.get('unsubscribed',owner)||paid(owner))continue;
   const email=emailOf(owner);if(!email)continue;const plan=c.data.planId==='federal'?'Federal Résumé Package':c.data.planId==='access7'?'7-Day Access':'CareerLaunch AI plan';
   this.enqueueMail(email,'Your checkout didn\'t finish',
    'You started buying the '+plan+' but the payment wasn\'t completed, so you haven\'t been charged. Your résumé details are still saved.\n\n'+
    'If you\'d like to finish, sign in and choose the plan again: '+this.config.baseUrl+'/portal\n\nIf something went wrong at checkout, reply through '+this.config.baseUrl+'/contact and we\'ll help. If you changed your mind, no action is needed; this is the only reminder.'+footer(owner),'nudge-checkout-'+owner);
   this.store.put('nudge-checkout',owner,owner,'sent',{at:now});sent++;
  }
  return sent;
 }
 unsubscribeToken(owner){return hash('unsubscribe:'+owner,this.config.authSecret);}
 unsubscribe(owner,token){if(typeof owner!=='string'||typeof token!=='string'||owner.length>200||token!==this.unsubscribeToken(owner))return false;this.store.put('unsubscribed',owner,owner,'active',{at:Date.now()});return true;}
 followUps(now=Date.now()){
  // One friendly reminder 1-7 days after sign-up to people who haven't bought. Commercial email rules need a
  // postal address and an unsubscribe link, so nothing is sent until FOLLOWUP_POSTAL_ADDRESS is set.
  if(!this.config.postalAddress||!this.config.authSecret)return 0;let sent=0;
  for(const a of this.store.list('account')){
   const age=now-(a.data.createdAt||a.created);if(age<86400000||age>7*86400000||!a.data.email)continue;
   if(this.store.get('followup',a.owner)||this.store.get('unsubscribed',a.owner))continue;
   if(this.billing?.access(a.owner).active||this.store.list('billing_payment:live',a.owner).length)continue;
   const hasDraft=this.store.list('order',a.owner).length>0,unsub=this.config.baseUrl+'/unsubscribe?u='+encodeURIComponent(a.owner)+'&t='+this.unsubscribeToken(a.owner);
   const body=(hasDraft?'Your résumé details are saved in your CareerLaunch AI portal. You can pick up where you left off:':'You created a CareerLaunch AI account but haven\'t started a résumé yet. It takes about 10 minutes:')+'\n\n'+this.config.baseUrl+'/portal\n\n'+
    'Your first résumé is free: write it yourself and download the PDF.\nWant AI help, the Word file and a cover letter? 7-Day Access is $4.99 once and never renews.\nApplying for federal jobs? The Federal Résumé Package is $39 for 30 days.\n\nNot sure your résumé fits a job? Try the free match checker: '+this.config.baseUrl+'/job-match-checker\n\n'+
    '—\nCareerLaunch AI · '+this.config.postalAddress+'\nYou got this one-time reminder because you signed up at resumebuilder.shop. Unsubscribe: '+unsub;
   this.enqueueMail(a.data.email,hasDraft?'Your résumé is saved and ready to finish':'Ready to start your résumé?',body,'followup-'+a.owner);
   this.store.put('followup',a.owner,a.owner,'sent',{at:now});sent++;
  }
  return sent;
 }
 admin(session){if(!session.admin)fail(403,'Administrator access required.');const orders=this.store.list('order');return {sales:this.salesByDay(30),operations:telemetry.summary(this.store),backup:this.store.get('operations','backup')?.data||null,backupStatus:this.store.get('operations','backup')?.status||'not_configured',accounts:this.store.list('account').length,activeSubscriptions:(this.billing?.store?.list('billing_subscription')||[]).filter(r=>r.status==='active').length,counts:orders.reduce((a,r)=>(a[r.status]=(a[r.status]||0)+1,a),{}),orders:orders.map(r=>({id:r.id,status:r.status,type:r.data.input.type,createdAt:r.created,updatedAt:r.updated,error:r.data.error||null,attempts:r.data.totalAttempts||0})),mail:this.store.list('mail').reduce((a,r)=>(a[r.status]=(a[r.status]||0)+1,a),{}),support:this.store.list('support').map(r=>({id:r.id,status:r.status,message:r.data.message,createdAt:r.created})),billingHolds:(this.billing?.store?.list('billing_hold')||[]).filter(r=>r.status==='open').map(r=>({id:r.id,type:r.data.type,createdAt:r.created})),readiness:{blockers:this.config.blockers,intakeEnabled:this.config.enabled,checkoutEnabled:Boolean(this.config.checkoutEnabled),testMode:!this.config.stripeLive}};}
 cleanup(){const cutoff=Date.now()-this.config.retentionDays*86400000;for(const kind of ['login','session','download'])for(const r of this.store.list(kind))if(r.data.expires<Date.now())this.store.delete(kind,r.id);
  for(const kind of ['order','support','mail'])for(const r of this.store.list(kind))if(r.updated<cutoff)this.store.delete(kind,r.id);
 }
 async tick(){if(this.busy)return;this.busy=true;try{
  this.cleanup();
  for(const r of this.store.list('order'))if(r.status==='generating'&&r.updated<Date.now()-300000)this.set(r,'failed',{error:'Generation interrupted. Please retry.',files:null});
  const row=this.store.list('order').reverse().find(r=>r.status==='queued'&&(r.data.nextAttempt||0)<=Date.now());
  if(row){const day=new Date().toISOString().slice(0,10);if(!this.store.quota('ai:'+day,this.config.maxJobsPerDay,86400000)){this.set(row,'failed',{error:'Daily generation capacity reached. Try again tomorrow.'});}else{
   this.set(row,'generating',{attempts:row.data.attempts+1,totalAttempts:(row.data.totalAttempts||0)+1});
   try{this.billing.require(row.owner,'ai');const result=await this.generate(row.data.input,{apiKey:this.config.apiKey,model:this.config.model,revision:row.data.revision,previous:row.data.draft,section:row.data.rewriteSection,reserveCall:()=>this.reserveCall()});if(result.editorial?.passed!==true)throw Error('Editorial review is required');const bundle=await this.documents(row.data.input,result.draft),current=this.store.get('order',row.id);
    if(current?.status==='generating'){this.billing.require(current.owner,'ai');telemetry.hit(this.store,'generation_completed',{tokens:result.usage?.total_tokens||0});this.set(current,'review',{versions:this.archive(current),draft:result.draft,usage:result.usage,quality:{...bundle.quality,editorial:result.editorial},files:Object.fromEntries(Object.entries(bundle.files).map(([k,b])=>[k,b.toString('base64')])),error:null});this.enqueueMail(row.data.email,'Your application draft is ready to review','Review your draft and verify every claim before approving it.\n'+this.config.baseUrl+'/portal','review-'+row.id+'-'+row.data.revisions);}
   }catch(error){const current=this.store.get('order',row.id);if(current?.status==='generating'){if(current.data.attempts<3&&error.code!=='EDITORIAL_REVIEW_FAILED')this.set(current,'queued',{nextAttempt:Date.now()+current.data.attempts*15000,error:'Generation will retry automatically.'});else{telemetry.hit(this.store,'generation_failed');this.set(current,'failed',{error:error.code==='EDITORIAL_REVIEW_FAILED'?'Your draft did not pass the writing review. Add more specific facts or contact support.':'Generation needs attention. Retry or contact support.'});this.enqueueMail(this.config.adminEmail,'CareerLaunch AI: generation failure','An order failed after three attempts. Review the administrator dashboard. Order '+row.id,'failed-'+row.id+'-'+row.data.revisions);}}}
  }}
  const mail=this.store.list('mail').reverse().find(r=>r.status==='queued'&&r.data.nextAttempt<=Date.now());if(mail)try{const receipt=await this.sendEmail(mail.data,mail.id);this.store.put('mail',mail.id,mail.owner,'sent',{sentAt:Date.now(),providerId:receipt?.providerId||null,deliveryStatus:'accepted_not_delivery_confirmed'});}catch(error){console.error('Queued email attempt failed:',error?.message||'unknown');const attempts=mail.data.attempts+1;this.store.put('mail',mail.id,mail.owner,attempts>=4?'failed':'queued',{...mail.data,attempts,nextAttempt:Date.now()+60000*2**attempts});}
 }finally{this.busy=false;}}
}
module.exports={Service};
