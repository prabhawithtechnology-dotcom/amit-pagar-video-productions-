const TYPES=['Poster','Banner','Thumbnail','Logo','Social Creative','Ad Design','Reel','Promotional Video','Educational Video','Advertisement','YouTube Video'];
export async function work(F,db,me,uid,box){
  const admin=me.role==='admin', sub=me.role==='sub', boss=admin||sub;
  if(['client','student','faculty'].includes(me.role))return;
  const h=(t,x='')=>Object.assign(document.createElement(t),{textContent:x});
  const inp=(ph,type='text')=>Object.assign(h('input'),{placeholder:ph,type});
  const sel=list=>{const s=h('select');s.append(...list.map(([v,t])=>new Option(t,v)));return s};
  const card=t=>{const c=h('section');c.append(h('h3',t));box.append(c);return c};
  const btn=(t,fn)=>{const b=h('button',t);b.onclick=async()=>{b.disabled=true;try{await fn()}catch(e){alert(e.message)}b.disabled=false};return b};
  const all=async q=>(await F.getDocs(q)).docs.map(d=>({id:d.id,...d.data()}));
  const col=n=>F.collection(db,n), where=F.where;
  const redo=()=>{box.replaceChildren();return work(F,db,me,uid,box)};

  // Tasks
  const depts=admin?['video','design','marketing']:me.perms?.includes('tasks')?me.depts||[]:[];
  if(boss&&depts.length){
    const people=await all(admin?F.query(col('users'),where('role','==','assistant')):F.query(col('users'),where('role','==','assistant'),where('dept','in',depts)));
    const c=card('Assign task'), title=inp('Title'), client=inp('Client / project'), due=inp('Deadline','date'), ref=inp('Reference / attachment link','url'), info=inp('Description');
    const dept=sel(depts.map(d=>[d,d])), type=sel(TYPES.map(t=>[t,t])), prio=sel(['High','Medium','Low'].map(t=>[t,t]));
    const who=sel(people.filter(p=>p.active).map(p=>[p.id,p.name+' ('+(p.dept||'video')+')']));
    c.append(title,info,client,dept,type,who,prio,due,ref,btn('Assign',async()=>{
      const p=people.find(x=>x.id===who.value);
      if(!title.value||!p)throw Error('Title and employee are required');
      if((p.dept||'video')!==dept.value)throw Error('Employee is not in this department');
      await F.addDoc(col('tasks'),{title:title.value,info:info.value,client:client.value,dept:dept.value,type:type.value,prio:prio.value,due:due.value,ref:ref.value,final:'',uid:p.id,uname:p.name,by:me.name,status:'Assigned',history:[{s:'Assigned',by:me.name,at:Date.now(),note:''}]});
      await redo();
    }));
  }
  const tasks=admin?await all(col('tasks')):sub?(depts.length?await all(F.query(col('tasks'),where('dept','in',depts))):[]):await all(F.query(col('tasks'),where('uid','==',uid)));
  const tc=card('Tasks ('+tasks.length+')');
  for(const t of tasks){
    const d=h('div');d.className='row';
    d.append(h('b','#'+t.id.slice(0,6).toUpperCase()+' · '+t.title+' · '+t.status),h('div',[t.info,t.type,t.client,t.uname,t.prio,t.due].filter(Boolean).join(' · ')));
    for(const [label,url] of [['Reference',t.ref],['Final design',t.final]])
      if(/^https?:/.test(url)){const a=h('a',label+' ');a.href=url;a.target='_blank';a.rel='noopener';d.append(a)}
    const det=h('details');det.append(h('summary','History'),...t.history.map(x=>h('div',new Date(x.at).toLocaleString()+' · '+x.s+' · '+x.by+(x.note?' · '+x.note:''))));d.append(det);
    const move=(s,extra={},note='')=>F.updateDoc(F.doc(db,'tasks',t.id),{status:s,...extra,history:F.arrayUnion({s,by:me.name,at:Date.now(),note})}).then(redo);
    if(t.uid===uid){
      if(t.status==='Assigned')d.append(btn('Start',()=>move('In Progress')));
      if(['In Progress','Changes Requested'].includes(t.status)){
        const link=inp('Final file link (Drive)','url');
        d.append(link,btn('Submit',()=>{if(!/^https?:/.test(link.value))throw Error('Paste a link');return move(t.status==='In Progress'?'Submitted':'Resubmitted',{final:link.value})}));
      }
    }
    if(boss&&['Submitted','Resubmitted'].includes(t.status))d.append(btn('Start review',()=>move('Under Review')));
    if(boss&&['Submitted','Resubmitted','Under Review'].includes(t.status)){
      const note=inp('Changes needed');
      d.append(btn('Approve',()=>move('Approved')),note,btn('Request changes',()=>{if(!note.value)throw Error('Write the changes');return move('Changes Requested',{},note.value)}));
    }
    if(admin&&t.status==='Approved'&&!t.sent)d.append(btn('Send to Marketing',async()=>{
      const entry={s:'Sent to Marketing',by:me.name,at:Date.now(),note:''};
      const batch=F.writeBatch(db);
      batch.set(F.doc(db,'posts',t.id),{client:t.client,platform:'',content_type:t.type,caption:t.title,link:t.final,uid,by:me.name,at:Date.now(),status:'Draft',history:[entry]});
      batch.update(F.doc(db,'tasks',t.id),{sent:true,history:F.arrayUnion(entry)});
      await batch.commit();await redo();
    }));
    tc.append(d);
  }

  // Attendance
  if(sub&&!me.perms?.includes('attendance'))return;
  const cfg=(await F.getDoc(F.doc(db,'settings','attendance'))).data()||{full:8,half:4};
  const ac=card('Monthly attendance'), month=inp('Month','month'), out=h('div');
  const local=d=>new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,10);
  month.value=local(new Date()).slice(0,7);ac.append(month,out);
  const mine=n=>all(boss?col(n):F.query(col(n),where('uid','==',uid)));
  const [att,leaves]=await Promise.all([mine('attendance'),mine('leaves')]);
  const people=boss?await all(F.query(col('users'),where('role','==','assistant'))):[{id:uid,name:me.name,joined:me.joined}];
  let rows=[];
  const show=()=>{
    const [y,m]=month.value.split('-').map(Number), today=local(new Date());
    rows=[['Name','Working days','Full','Half','Absent','Leave','Pending','Hours','Average']];
    for(const p of people){
      let days=0,full=0,half=0,ab=0,lv=0,pend=0,hrs=0,worked=0;
      for(let i=1;i<=new Date(y,m,0).getDate();i++){
        const day=month.value+'-'+String(i).padStart(2,'0');
        const s=att.filter(a=>a.uid===p.id&&a.date===day);
        const sunday=new Date(y,m-1,i).getDay()===0;
        if(day>today||(p.joined&&day<p.joined)||(sunday&&!s.length))continue;
        days++;
        const t=s.reduce((n,a)=>n+(a.logoutAt&&a.loginAt?(a.logoutAt.toMillis()-a.loginAt.toMillis())/36e5:0),0);
        hrs+=t;if(t)worked++;
        if(leaves.some(l=>l.uid===p.id&&l.date===day))lv++;
        else if(s.some(a=>!a.logoutAt))pend++;
        else if(t>=cfg.full)full++;
        else if(t>=cfg.half)half++;
        else ab++;
      }
      rows.push([p.name,days,full,half,ab,lv,pend,hrs.toFixed(1),(worked?hrs/worked:0).toFixed(1)]);
    }
    out.replaceChildren(...rows.slice(1).map(r=>{const d=h('div',rows[0].map((k,i)=>k+': '+r[i]).join(' · '));d.className='row';return d}));
  };
  month.onchange=show;show();
  ac.append(btn('Download CSV',()=>{
    const csv=rows.map(r=>r.map(v=>'"'+String(v).replace(/^[=+\-@]/,"'$&").replace(/"/g,'""')+'"').join(',')).join('\n');
    const a=h('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv'}));a.download='attendance-'+month.value+'.csv';a.click();
  }));
  if(admin){
    const c=card('Attendance settings and leave'), full=inp('Full day hours','number'), half=inp('Half day hours','number');
    full.value=cfg.full;half.value=cfg.half;
    const who=sel(people.map(p=>[p.id,p.name])), date=inp('Leave date','date');
    c.append(h('div','Full day / half day hours'),full,half,btn('Save hours',async()=>{if(!(+half.value>0&&+full.value>+half.value))throw Error('Invalid hours');await F.setDoc(F.doc(db,'settings','attendance'),{full:+full.value,half:+half.value});await redo()}),
      who,date,btn('Mark leave',async()=>{if(!who.value||!date.value)throw Error('Select employee and date');await F.setDoc(F.doc(db,'leaves',who.value+'_'+date.value),{uid:who.value,date:date.value,by:me.name});await redo()}));
  }
}
