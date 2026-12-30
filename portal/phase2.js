export async function more(F,db,me,uid,box){
  const admin=me.role==='admin', student=me.role==='student', fac=me.role==='faculty';
  const can=p=>me.role==='sub'&&!!me.perms?.includes(p);
  const lms=admin||can('lms');
  const mkt=admin||(me.role==='assistant'&&me.dept==='marketing');
  const tele=me.role==='assistant'&&me.dept==='telecaller';
  if(!mkt&&!student&&!fac&&!tele&&me.role!=='sub')return;
  const boss=admin||me.role==='sub';
  const h=(t,x='')=>Object.assign(document.createElement(t),{textContent:x});
  const P=['Instagram','Facebook','YouTube','LinkedIn','X','Other'];
  const M={
    onboarding:['Client onboarding','Client,Brand,Contact:tel,Assigned editor,Start:date,Deadline:date,Monthly videos:number,Requirements,Video references,Brand guidelines,Logo and assets link,Content strategy,Deliverables',['New','In Progress','Completed']],
    dailyWork:['Daily work','Date:date,Client,Task,Completed,Pending,Hours:number,Link',['Open','Done']],
    posts:['Social posts','Client,Platform:P,Content type,Caption,Hashtags,Link,Upload date:date,Upload time:time',['Draft','Scheduled','Published']],
    campaigns:['Ad campaigns','Client,Campaign,Platform:P,Objective,Reason,Audience,Start:date,End:date,Budget:number,Spent:number,Approved by,Ad link,Attachment link,Performance',['Planned','Active','Paused','Completed']],
    inquiries:['Inquiries & calls','Name,Phone:tel,Source,Interest,Calling employee,Call date:date,Call time:time,Notes,Follow-up:date,Next action',['Not Called','Called','Connected','Not Reachable','Interested','Not Interested','Follow-up Required','Converted']],
    courses:['Courses','Name,Description,Duration,Fees:number,Start:date,End:date,Instructor',['Upcoming','Active','Completed']],
    batches:['Batches','Name,Course,Start:date,End:date,Faculty',['Upcoming','Active','Completed']],
    lessons:['Lessons','Batch:B,Title,Date:date,Link'],
    announcements:['Announcements','Batch:B,Message'],
    assignments:['Assignments','Batch:B,Title,Details,Deadline:date,Link']
  };
  let names=tele?['inquiries']:student||fac?['announcements','lessons','assignments']:[...(mkt?['dailyWork','posts','campaigns','inquiries']:[]),...(admin?['onboarding','courses','batches','lessons','announcements','assignments']:[])];
  const LMS=['courses','batches','lessons','announcements','assignments'];
  if(me.role==='sub')names=[...['onboarding','dailyWork','posts','campaigns','inquiries'].filter(can),...(can('lms')?LMS:[])];
  if(!names.length)return;
  const get=async(n,...w)=>(await F.getDocs(w.length?F.query(F.collection(db,n),...w):F.collection(db,n))).docs.map(d=>({id:d.id,...d.data()}));
  const batches=lms?await get('batches'):fac?[{id:me.batch,name:'My batch'}]:[];
  const root=h('div');box.append(root);
  const pick=h('select');pick.append(...names.map(n=>new Option(M[n][0],n)));
  const view=h('div');root.append(pick,view);
  const btn=(t,fn)=>{const b=h('button',t);b.onclick=async()=>{b.disabled=true;try{await fn()}catch(e){alert(e.message)}b.disabled=false};return b};
  const show=async()=>{
    const n=pick.value,[title,spec,states]=M[n];
    const rows=await get(n,...(student||fac?[F.where('batch','==',me.batch)]:n==='dailyWork'&&!boss?[F.where('uid','==',uid)]:[]));
    const subs=n==='assignments'?await get('submissions',...(student?[F.where('uid','==',uid)]:fac?[F.where('batch','==',me.batch)]:[])):[];
    view.replaceChildren(h('h3',title+' ('+rows.length+')'));
    const fields=spec.split(',').map(s=>{const[l,t='text']=s.split(':');return{l,t,k:l.toLowerCase().replace(/[^a-z]+/g,'_')}});
    let els=[],editing=null;
    if(!student){
      els=fields.map(f=>{
        let e;
        if(f.t==='P'||f.t==='B'){e=h('select');e.append(...(f.t==='P'?P.map(p=>new Option(p)):batches.map(b=>new Option(b.name,b.id))))}
        else{e=Object.assign(h('input'),{type:f.t})}
        const w=h('label',f.l);w.append(e);view.append(w);return e;
      });
      view.append(btn('Save',async()=>{
        if(!els[0].value)throw Error(fields[0].l+' is required');
        const data=Object.fromEntries(fields.map((f,i)=>[f.k,els[i].value]));
        if(editing){await F.updateDoc(F.doc(db,n,editing),{...data,editedBy:me.name,editedAt:Date.now()});return show()}
        await F.addDoc(F.collection(db,n),{...data,uid,by:me.name,at:Date.now(),status:states?.[0]||'',history:[]});
        await show();
      }));
    }
    if(rows.length&&boss)view.append(btn('Download CSV',()=>{
      const cell=v=>'"'+String(v??'').replace(/^[=+\-@]/,"'$&").replace(/"/g,'""')+'"';
      const csv=[[...fields.map(f=>f.l),'Status','By'],...rows.map(r=>[...fields.map(f=>r[f.k]),r.status,r.by])].map(r=>r.map(cell).join(',')).join('\n');
      const a=h('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv'}));a.download=n+'.csv';a.click();
    }));
    if(student&&n==='assignments'){const done=subs.filter(x=>x.status==='Approved').length;view.append(h('b','Progress: '+done+' / '+rows.length+' approved ('+(rows.length?Math.round(done/rows.length*100):0)+'%)'))}
    const find=Object.assign(h('input'),{type:'search',placeholder:'Search'});
    find.oninput=()=>view.querySelectorAll('.row').forEach(x=>x.hidden=!x.textContent.toLowerCase().includes(find.value.toLowerCase()));
    view.append(find);
    for(const r of rows){
      const d=h('div');d.className='row';
      for(const f of fields)if(r[f.k]&&f.t!=='B')d.append(h('div',f.l+': '+r[f.k]));
      if(states&&!student){
        const s=h('select'),note=Object.assign(h('input'),{placeholder:'Note'});s.append(...states.map(x=>new Option(x)));s.value=r.status;
        for(const x of r.history)d.append(h('small',new Date(x.at).toLocaleDateString()+' '+x.s+' '+x.by+' '+x.note+' | '));
        d.append(s,note,btn('Update status',async()=>{await F.updateDoc(F.doc(db,n,r.id),{status:s.value,history:F.arrayUnion({s:s.value,note:note.value,by:me.name,at:Date.now()})});await show()}));
      }
      for(const x of subs.filter(x=>x.aid===r.id)){
        d.append(h('div',x.name+' · '+x.status+' · '+x.link+(x.feedback?' · '+x.feedback:'')));
        d.append(...x.history.map(y=>h('small',new Date(y.at).toLocaleDateString()+' '+y.s+' '+y.link+' | ')));
        if((lms||fac)&&x.status==='Submitted'){
          const fb=Object.assign(h('input'),{placeholder:'Feedback'});d.append(fb);
          for(const st of ['Approved','Corrections'])d.append(btn(st,async()=>{await F.updateDoc(F.doc(db,'submissions',x.id),{status:st,feedback:fb.value});await show()}));
        }
      }
      const mine=subs.find(x=>x.aid===r.id);
      if(n==='assignments'&&student&&(!mine||mine.status==='Corrections')){
        const link=Object.assign(h('input'),{type:'url',placeholder:'Drive link'});
        d.append(link,btn('Submit',async()=>{
          if(!/^https?:/.test(link.value))throw Error('Paste a link');
          const ref=F.doc(db,'submissions',r.id+'_'+uid),entry={s:'Submitted',link:link.value,at:Date.now()};
          if(mine)await F.updateDoc(ref,{link:link.value,status:'Submitted',history:F.arrayUnion(entry)});
          else await F.setDoc(ref,{aid:r.id,uid,name:me.name,batch:me.batch,link:link.value,status:'Submitted',feedback:'',history:[entry]});
          await show();
        }));
      }
      if(boss||fac)d.append(btn('Edit',async()=>{editing=r.id;fields.forEach((f,i)=>els[i].value=r[f.k]||'');els[0].scrollIntoView()}));
      view.append(d);
    }
  };
  pick.onchange=()=>show().catch(e=>alert(e.message));
  await show();
}
