export async function dash(F,db,me,box){
  if(me.role!=='admin')return;
  const h=(t,x='')=>Object.assign(document.createElement(t),{textContent:x});
  const names=['users','attendance','clients','projects','reels','tasks','batches','posts','campaigns','inquiries','submissions','assignments','dailyWork'];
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
    const x=h('button','Download Excel');
    x.onclick=async()=>{
      try{
        const X=await import('https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs');
        const book=X.utils.book_new();X.utils.book_append_sheet(book,X.utils.aoa_to_sheet([head,...rows]),'Report');X.writeFile(book,title+'.xlsx');
      }catch(e){alert('Excel: '+e.message)}
    };
    const find=h('input');find.type='search';find.placeholder='Filter';
    find.oninput=()=>[...t.rows].slice(1).forEach(r=>r.hidden=!r.textContent.toLowerCase().includes(find.value.toLowerCase()));
    wrap.append(t);s.append(find,wrap,b,x);
  };
  table('Employee performance',['Name','Tasks','Approved','Overdue','Reels'],staff.map(u=>{
    const t=D.tasks.filter(x=>x.uid===u.id);
    return [u.name,t.length,count(t,x=>x.status==='Approved'),count(t,x=>x.status!=='Approved'&&x.due&&x.due<today),count(D.reels,r=>r.by===u.id)];
  }));
  table('Client-wise work',['Client','Reels','Published','Posts'],D.clients.map(cl=>{
    const r=D.reels.filter(x=>x.cid===cl.id);
    return [cl.name,r.length,count(r,x=>x.st==='Published'),count(D.posts,p=>p.client===cl.name)];
  }));
  for(const [dept,label] of [['video','Video editor'],['design','Graphic designer']])
    table(label+' tasks',['Name','Assigned','Approved','Changes asked'],staff.filter(u=>(u.dept||'video')===dept).map(u=>{
      const t=D.tasks.filter(x=>x.uid===u.id&&x.dept===dept);
      return [u.name,t.length,count(t,x=>x.status==='Approved'),t.reduce((n,x)=>n+count(x.history||[],y=>y.s==='Changes Requested'),0)];
    }));
  table('Digital marketing performance',['Name','Work entries','Hours','Posts','Campaigns'],staff.filter(u=>u.dept==='marketing').map(u=>{
    const w=D.dailyWork.filter(x=>x.uid===u.id);
    return [u.name,w.length,w.reduce((n,x)=>n+(+x.hours||0),0),count(D.posts,x=>x.uid===u.id),count(D.campaigns,x=>x.uid===u.id)];
  }));
  table('Student progress',['Student','Batch','Assignments','Approved','Progress %'],D.users.filter(u=>u.role==='student').map(u=>{
    const all=count(D.assignments,a=>a.batch===u.batch), ok=count(D.submissions,x=>x.uid===u.id&&x.status==='Approved');
    return [u.name,D.batches.find(b=>b.id===u.batch)?.name||'',all,ok,all?Math.round(ok/all*100):0];
  }));
  table('Batch-wise students',['Batch','Course','Status','Students'],D.batches.map(b=>[b.name,b.course,b.status,count(D.users,u=>u.role==='student'&&u.batch===b.id)]));
  table('Inquiry conversion',['Source','Inquiries','Converted','Conversion %'],[...new Set(D.inquiries.map(i=>i.source||'Unknown'))].map(src=>{
    const l=D.inquiries.filter(i=>(i.source||'Unknown')===src), c=count(l,i=>i.status==='Converted');
    return [src,l.length,c,Math.round(c/l.length*100)];
  }));
  const p=h('button','Print / Save PDF');p.onclick=()=>print();box.append(p);
}
