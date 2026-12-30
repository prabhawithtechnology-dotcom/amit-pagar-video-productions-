export async function extras(F,db,me,uid,box){
  const admin=me.role==='admin', sub=me.role==='sub', depts=me.perms?.includes('tasks')?me.depts||[]:[];
  if(!admin&&!sub&&me.role!=='assistant')return;
  const h=(t,x='')=>Object.assign(document.createElement(t),{textContent:x});
  const get=async(n,...w)=>(await F.getDocs(w.length?F.query(F.collection(db,n),...w):F.collection(db,n))).docs.map(d=>d.data());
  const tasks=admin?await get('tasks'):sub?(depts.length?await get('tasks',F.where('dept','in',depts)):[]):await get('tasks',F.where('uid','==',uid));
  const day=n=>{const d=new Date(Date.now()+n*864e5);return new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,10)};
  const today=day(0), soon=day(2);
  const alerts=[];
  for(const t of tasks){
    if(t.status==='Approved')continue;
    const waiting=['Submitted','Resubmitted','Under Review'].includes(t.status);
    if(!waiting&&t.due&&t.due<today)alerts.push('Overdue: '+t.title+' ('+t.uname+')');
    else if(!waiting&&t.due&&t.due<=soon)alerts.push('Due '+t.due+': '+t.title);
    if(waiting&&(admin||sub))alerts.push('Awaiting approval: '+t.title);
    if(t.uid===uid&&t.status==='Assigned')alerts.push('New task: '+t.title);
    if(t.uid===uid&&t.status==='Changes Requested')alerts.push('Changes requested: '+t.title);
  }
  if(admin||(sub&&me.perms?.includes('inquiries'))||['marketing','telecaller'].includes(me.dept)){
    for(const i of await get('inquiries'))
      if(i.follow_up&&i.follow_up<=today&&!['Converted','Not Interested'].includes(i.status))alerts.push('Follow-up: '+i.name+' ('+i.follow_up+')');
  }
  const card=t=>{const s=h('section');s.append(h('h3',t));box.append(s);return s};
  const a=card('Alerts ('+alerts.length+')');a.append(...alerts.map(x=>h('div',x)));
  const k=card('Task board'), board=h('div');board.style.cssText='display:flex;gap:8px;overflow-x:auto';
  for(const s of ['Assigned','In Progress','Submitted','Under Review','Changes Requested','Resubmitted','Approved']){
    const list=tasks.filter(t=>t.status===s).sort((x,y)=>(x.due||'9').localeCompare(y.due||'9'));
    const col=h('div');col.style.cssText='min-width:170px';col.append(h('b',s+' ('+list.length+')'));
    for(const t of list){const c=h('div',[t.title,t.uname,t.due].filter(Boolean).join(' · '));c.className='row';col.append(c)}
    board.append(col);
  }
  k.append(board);
  const cal=card('Calendar'), month=Object.assign(h('input'),{type:'month',value:today.slice(0,7)}), days=h('div');
  const show=()=>{
    const list=tasks.filter(t=>(t.due||'').startsWith(month.value)).sort((x,y)=>x.due.localeCompare(y.due));
    days.replaceChildren(...list.map(t=>{const c=h('div',[t.due,t.title,t.type,t.uname,t.status].filter(Boolean).join(' · '));c.className='row';return c}));
    if(!list.length)days.append(h('div','No deadlines'));
  };
  month.onchange=show;cal.append(month,days);show();
}
