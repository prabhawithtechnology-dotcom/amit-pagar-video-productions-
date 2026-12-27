export async function dash(F,db,me,box){
  if(me.role!=='admin')return;
  const h=(t,x='')=>Object.assign(document.createElement(t),{textContent:x});
  const names=['users','attendance','clients','projects','reels','tasks','batches','posts','campaigns','inquiries'];
  const D=Object.fromEntries(await Promise.all(names.map(async n=>[n,(await F.getDocs(F.collection(db,n))).docs.map(d=>({id:d.id,...d.data()}))])));
  const now=new Date(), today=new Date(now-now.getTimezoneOffset()*6e4).toISOString().slice(0,10), month=today.slice(0,7);
  const staff=D.users.filter(u=>u.role==='assistant'&&u.active);
  const present=staff.filter(u=>D.attendance.some(a=>a.uid===u.id&&a.date===today)).length;
  const count=(list,fn)=>list.filter(fn).length;
  const stats=[['Employees',staff.length],['Present today',present],['Not logged in today',staff.length-present],['Clients',D.clients.length],['Projects',D.projects.length],
    ['Pending tasks',count(D.tasks,t=>t.status!=='Approved')],['Awaiting approval',count(D.tasks,t=>['Submitted','Resubmitted','Under Review'].includes(t.status))],['Completed tasks',count(D.tasks,t=>t.status==='Approved')],
    ['Upcoming batches',count(D.batches,b=>b.status==='Upcoming')],['Active students',count(D.users,u=>u.role==='student'&&u.active)],
    ['Posts this month',count(D.posts,p=>p.status==='Published'&&(p.upload_date||'').startsWith(month))],['Published reels',count(D.reels,r=>r.st==='Published')],
    ['Active campaigns',count(D.campaigns,c=>c.status==='Active')],['Inquiries',D.inquiries.length],['Converted',count(D.inquiries,i=>i.status==='Converted')]];
  const card=t=>{const s=h('section');s.append(h('h3',t));box.append(s);return s};
  const c=card('Dashboard'), max=Math.max(1,...stats.map(s=>s[1]));
  for(const [k,v] of stats){const bar=h('div');bar.style.cssText=`height:6px;border-radius:3px;background:#0875C9;width:${v/max*100}%`;c.append(h('div',k+': '+v),bar)}

  const table=(title,head,rows)=>{
    const s=card(title), wrap=h('div'), t=h('table');wrap.style.overflowX='auto';t.style.cssText='width:100%;text-align:left';
    for(const r of [head,...rows]){const tr=h('tr');tr.append(...r.map(v=>h(r===head?'th':'td',v)));t.append(tr)}
    const b=h('button','Download CSV (Excel)');
    b.onclick=()=>{
      const cell=v=>'"'+String(v??'').replace(/^[=+\-@]/,"'$&").replace(/"/g,'""')+'"';
      const a=h('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+[head,...rows].map(r=>r.map(cell).join(',')).join('\n')],{type:'text/csv'}));a.download=title+'.csv';a.click();
    };
    wrap.append(t);s.append(wrap,b);
  };
  table('Employee performance',['Name','Tasks','Approved','Overdue','Reels'],staff.map(u=>{
    const t=D.tasks.filter(x=>x.uid===u.id);
    return [u.name,t.length,count(t,x=>x.status==='Approved'),count(t,x=>x.status!=='Approved'&&x.due&&x.due<today),count(D.reels,r=>r.by===u.id)];
  }));
  table('Client-wise work',['Client','Reels','Published','Posts'],D.clients.map(cl=>{
    const r=D.reels.filter(x=>x.cid===cl.id);
    return [cl.name,r.length,count(r,x=>x.st==='Published'),count(D.posts,p=>p.client===cl.name)];
  }));
  const p=h('button','Print / Save PDF');p.onclick=()=>print();box.append(p);
}
