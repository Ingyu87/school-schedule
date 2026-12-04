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
    const step=Number(activeTab.slice(-1));
    const mobile=document.querySelector('#mobile-functions nav');
    mobile.replaceChildren();
    const heading=document.createElement('strong');
    heading.textContent='기능별 도움말';
    nav.append(heading);
    demoScenes[step].forEach(([name],i)=>{
        for(const menu of [nav,mobile]){
            const button=document.createElement('button');
            button.textContent='▷ '+name;
            button.onclick=()=>openDemo(step,i);
            menu.append(button);
        }
    });
    document.querySelector('main').dataset.step=activeTab;
}
function goToIncomplete(){
    const step=currentStep();
    switchTab('tab'+step);
    let target;
    if(step===0) target=document.querySelector(document.querySelector('#bell-form')?.dataset.dirty ? '#bell-form button' : '#tab0-completed-checkbox');
    if(step===1){
        const facility=state.facilityList.find(id=>!state.facilityCompletion?.[id]);
        target=document.getElementById('facility-'+facility+'-completed-checkbox');
    }
    if(step===2) target=document.getElementById('teacher-complete-'+state.teachers.findIndex(t=>!t.completed));
    if(!target)return;
    const hint=document.getElementById('phase-hint');
    hint.hidden=false;
    hint.querySelector('span').textContent=workflowLabels[step]+' 단계를 먼저 완료해 주세요. 미완료 항목을 표시했습니다.';
    hint.querySelector('button').hidden=true;
    target.focus({preventScroll:true});
    target.scrollIntoView({block:'center'});
    target.animate([{boxShadow:'0 0 0 5px #ffbd40'},{boxShadow:'0 0 0 3px #2762dd'},{boxShadow:'none'}],{duration:2200});
}
function guardStageInput(event){
    const target=event.target;
    const section=target.closest('#tab0,#tab1,#tab2,#tab3,#teacher-timetable-modal');
    if(!section)return;
    const viewed=section.id==='teacher-timetable-modal'?2:Number(section.id.slice(-1));
    if(viewed===currentStep())return;
    if(target.closest('.demo-open,[data-preview],#editor-grade-select,#editor-class-select,button[onclick^="download"],button[onclick^="generate"]'))return;
    const control=target.closest('input,select,textarea,button,label,[onclick],[onchange],[data-grid],form,td.tt-cell');
    if(!control||control===section)return;
    if(event.type==='keydown' && !['Enter',' ','Backspace','Delete'].includes(event.key) && !(event.key.length===1&&!event.ctrlKey&&!event.metaKey))return;
    event.preventDefault();event.stopImmediatePropagation();
    if(event.type==='pointerdown'&&!control.matches(':disabled'))return;
    if(viewed>currentStep())goToIncomplete();
    else {
        const hint=document.getElementById('phase-hint');
        hint.hidden=false;hint.querySelector('span').textContent='완료된 단계입니다. 입력한 내용은 보기만 할 수 있습니다.';
    }
}
for(const type of ['pointerdown','click','keydown','beforeinput','change','paste','cut','drop','submit'])
    document.addEventListener(type,guardStageInput,true);
const menuButton = document.getElementById('mobile-menu-button');
const scheduleActions = document.getElementById('schedule-actions');
function setMobileMenu(open) {
    menuButton.setAttribute('aria-expanded',String(open));
    scheduleActions.classList.toggle('mobile-open',open);
}
menuButton.onclick = () => setMobileMenu(menuButton.getAttribute('aria-expanded') !== 'true');
document.addEventListener('click', event => {
    if (!menuButton.contains(event.target)) setMobileMenu(false);
});
document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menuButton.getAttribute('aria-expanded') === 'true') {
        setMobileMenu(false);
        menuButton.focus();
    }
});

const mobileSubject = document.getElementById('mobile-subject');
function syncMobileSubjects() {
    const options = [new Option('과목 선택','')];
    for (const [id,label] of [['palette-jeondam','전담'],['palette-damim','담임']]) {
        const group = document.createElement('optgroup');
        group.label = label+' 과목';
        for (const item of document.getElementById(id).querySelectorAll('.palette-item')) {
            const name = item.firstElementChild.textContent;
            group.append(new Option(name+'  '+item.lastElementChild.textContent,name));
        }
        if (group.children.length) options.push(group);
    }
    mobileSubject.replaceChildren(...options);
    mobileSubject.value = editorState.selectedSubj || '';
    mobileSubject.disabled = isCurrentClassCompleted();
}
mobileSubject.onchange = () => {
    const subject = mobileSubject.value || editorState.selectedSubj;
    if (subject) selSubj(subject);
    syncMobileSubjects();
};
const paletteObserver = new MutationObserver(syncMobileSubjects);
for (const id of ['palette-jeondam','palette-damim']) {
    paletteObserver.observe(document.getElementById(id),{childList:true,subtree:true,attributes:true,attributeFilter:['class']});
}
