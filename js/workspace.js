const remoteMarks = new Map();
let markTimer;
function recordRemoteCells(before, after) {
    const until = Date.now() + 9000;
    let last = '', count = 0;
    function compare(id, name, oldGrid, newGrid) {
        (newGrid || []).forEach((row,r) => row.forEach((value,c) => {
            if ((oldGrid?.[r]?.[c] ?? '') === value) return;
            remoteMarks.set(JSON.stringify([id,r,c]), until);
            const period = id.startsWith('class:') ? (r+1)+'교시' : getPeriods()[r] || '';
            last = name+' · '+['월','화','수','목','금'][c]+'요일 '+period;
            count++;
        }));
    }
    for (const [id,rows] of Object.entries(after.facilities)) compare(id,after.facilityNames[id] || id,before.facilities[id],rows);
    for (const t of after.teachers) compare('teacher:'+t.id,t.name,before.teachers.find(old=>old.id===t.id)?.schedule,t.schedule);
    for (const [id,rows] of Object.entries(after.timetables)) compare('class:'+id,id,before.timetables[id],rows);
    if (!count) return;
    const note=document.getElementById('remote-note');
    note.textContent='공동 편집 · '+last+(count>1?' 등 '+count+'칸':'');
    note.hidden=false;
    paintRemoteCells();
    clearTimeout(markTimer);
    markTimer=setTimeout(()=>{paintRemoteCells();note.hidden=true;},9100);
}
function paintRemoteCells() {
    const now=Date.now();
    for(const [key,expiry] of remoteMarks) if(expiry<=now) remoteMarks.delete(key);
    document.querySelectorAll('[data-grid][data-row][data-col]').forEach(el=>{
        const {grid,row,col}=el.dataset;
        el.classList.toggle('remote-cell',remoteMarks.has(JSON.stringify([grid,+row,+col])));
    });
}
function updateWorkNav() {
    const nav=document.querySelector('#work-nav nav');
    nav.replaceChildren();
    const headings=document.getElementById(activeTab).querySelectorAll('.card h2, .editor-layout h3, #facility-timetables-container h3');
    for(const heading of headings){
        const btn=document.createElement('button');
        btn.textContent=heading.textContent.trim().replace(/^[\d.\s\p{Extended_Pictographic}]+/u,'');
        btn.onclick=()=>heading.scrollIntoView({block:'start'});
        nav.append(btn);
    }
    document.querySelector('main').dataset.step=activeTab;
}
