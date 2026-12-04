const demoDialog = document.getElementById('demo-dialog');
const frame = document.getElementById('demo-frame');
const sceneMenu = document.getElementById('demo-scenes');
const clickAction = fn => '[onclick^="'+fn+'"]';
const changeField = fn => '[onchange^="'+fn+'"]';
const gymCell = '[data-grid="gym"][data-row="0"][data-col="0"]';
const libCell = '[data-grid="lib"][data-row="0"]';
const demoScenes = [
    [
        ['학급 수와 요일별 시수','학급 수를 입력하고 요일별 수업 시수를 정하세요.',[changeField("updateClassConfig('3학년"),'4'],[changeField("updateDailyCount('3학년"),'5']],
        ['급식 차례와 시정표','급식 운영 방식을 선택하고 학년별 차례와 점심시간을 확인한 뒤 적용하세요.',['#bell-form [name=mode]','3'],['#bell-form [name="3학년"]','upper'],['#bell-form [aria-label="2부 점심"]'],['#bell-form button']],
        ['시설과 연결 과목','시설을 추가하고 이름과 연결 과목을 정하세요.',[clickAction('addNewFacility')],['.modal-btn-primary'],['#facility-name-input-fac1','음악실'],[changeField("updateFacilitySubject('fac1"),'음악']],
        ['교육과정과 전담 목표 시수','학년별 과목 시수와 전담교사가 맡을 시수를 입력하세요.',[changeField("updateCurriculum('3학년', '영어"),'2'],[changeField('updateTargetJeondam(3'),'2']],
        ['학년별 공통 전담 과목','해당 학년에서 전담교사가 맡을 과목과 주당 시수를 골라 추가하세요.',['#sel-grade-3','영어'],['#hrs-grade-3','2'],[clickAction('addAlloc(3')]],
        ['전담교사 설정과 완료','전담교사의 이름과 목표 시수를 입력하고 기초 설정 완료에 체크하세요.',['#teacher-count-input','2'],[changeField('updateTeacherName(0'),'영어 전담'],[changeField('updateTeacherTargetHours(0'),'18'],['#tab0-completed-checkbox']]
    ],[
        ['시설에 학급 배정','체육관을 사용할 요일과 교시 칸에 학년과 반을 입력하세요.',[gymCell,'3-1']],
        ['겹치는 시간 수정','도서관 배정이 체육관과 겹치면 알림을 확인하고 다른 요일에 입력하세요.',[libCell+'[data-col="0"]','3-1'],['.modal-btn-primary'],[libCell+'[data-col="1"]','3-1']],
        ['시설별 완료','각 시설의 배정을 확인한 뒤 시설별 완료에 체크하세요.',['#facility-gym-completed-checkbox'],['#facility-lib-completed-checkbox']]
    ],[
        ['추가 지원 수업','지원 수업이 있는 반은 학년·반·과목·시수를 선택하고 추가하세요.',['#special-grade-sel','3'],['#special-class-sel','1'],['#special-subj-sel','음악'],['#special-hrs-input','1'],[clickAction('addSpecialSupport')]],
        ['교사에게 수업 배정','전담교사 카드에서 맡을 반과 과목을 누르세요.',[clickAction('toggleTeacherAssignment(0')]],
        ['교사 시간표에 배치','교사 시간표를 열어 수업을 고른 뒤 빈 교시를 누르세요.',[clickAction('toggleTeacherTimetable(0')],['#teacher-timetable-modal '+clickAction('selectTeacherClass')],['#teacher-timetable-modal '+clickAction('clickTeacherCell(0, 0, 1')]],
        ['교사별 완료','배정을 마친 교사의 완료란에 차례로 체크하세요.',['#teacher-complete-0'],['#teacher-complete-1']]
    ],[
        ['학급 선택','학년과 반을 선택하고 시설 수업이 배정된 칸을 확인하세요.',['#editor-grade-select','3학년'],['#editor-class-select','1'],['#editor-grid-body td[data-row="0"]','view']],
        ['담임 과목 배치','국어를 선택하고 수업할 교시를 누르세요.',['#mobile-subject, #palette-damim [onclick*="국어"]','subject'],['#editor-grid-body td[onclick]']],
        ['자동채우기','자동채우기를 누르고 확인을 선택해 남은 과목을 배치하세요.',[clickAction('autoFill')],['.modal-btn-danger']],
        ['학급 완료와 내려받기','현재 학급 완료에 체크한 뒤 엑셀 다운로드 버튼을 확인하세요.',['#current-class-completed'],['#tab3 button[onclick^="download"]','view']]
    ]
];
let playlist, position, timer, frameReady=false;
function openDemo(tab, feature) {
    playlist=demoScenes.flatMap((items,t)=>items.map((scene,i)=>({scene,t,i})))
        .filter(s=>tab===4 || (s.t===tab && (feature===undefined || s.i===feature)));
    document.getElementById('demo-title').textContent=tab===4?'앱 전체 도움말':workflowLabels[tab]+' 도움말';
    sceneMenu.replaceChildren(...playlist.map(({scene,t},i)=>new Option((i+1)+'단계 · '+(tab===4?workflowLabels[t]+' · ':'')+scene[0],i)));
    demoDialog.showModal();
    startScene(0);
    if(!frame.hasAttribute('src'))frame.src='index.html#help-preview';
}
function preparePreview(tab, feature) {
    state=structuredClone(initialSchedule);
    state.teachers.length=2;
    state.tabCompletion.tab0=tab>0;
    state.facilityCompletion={gym:tab>1,lib:tab>1};
    if(tab>1 || tab===1 && feature>0)state.facilities.gym[0][0]='3-1';
    if(tab===1 && feature===2)state.facilities.lib[0][1]='3-1';
    if(tab>1)state.allocations.common['3학년']=['영어(2)'];
    if(tab===2 && feature>=2)state.teachers[0].assignments=[{grade:3,classNum:1,subject:'영어',hours:2}];
    state.teachers.forEach(t=>{t.completed=tab>2;migrateTeacherSchedule(t);});
    initTimetables();
    editorState.classKey='3학년-1반';
    document.querySelectorAll('.modal-overlay,#teacher-timetable-modal').forEach(el=>el.remove());
    document.body.style.overflow='';
    delete document.querySelector('#bell-form').dataset.dirty;
    document.querySelector('#school-name-display').textContent='예시 학교';
    scheduleReady=true;
    lastWorkflowStep=tab;
    switchTab('tab'+tab);
    if (tab === 3 && feature === 3) doAutoFill();
}
frame.onload=()=>{frameReady=true;if(demoDialog.open)startScene(position);};
function startScene(index){
    clearTimeout(timer);
    position=index;
    const {scene,t,i}=playlist[index];
    sceneMenu.value=String(index);
    document.getElementById('demo-hint').textContent=scene[1];
    document.getElementById('demo-prev').disabled=index===0;
    document.getElementById('demo-next').textContent=index===playlist.length-1?'마치기':'다음 단계';
    if(!frameReady)return;
    frame.contentWindow.preparePreview(t,i);
    const doc=frame.contentDocument;
    function play(n){
        doc.querySelectorAll('.help-target').forEach(el=>el.classList.remove('help-target'));
        if(n>=scene.length)return;
        const [selector,value]=scene[n];
        const el=Array.from(doc.querySelectorAll(selector)).find(node=>node.getClientRects().length);
        if(!el){document.getElementById('demo-hint').textContent='이 장면을 표시할 수 없습니다.';return;}
        el.scrollIntoView({block:'center',inline:'nearest'});
        el.classList.add('help-target');
        timer=setTimeout(()=>{
            if(value==='subject' && el.tagName!=='SELECT')el.click();
            else if(value!==undefined && value!=='view'){
                el.value=value==='subject'?'국어':value;
                el.dispatchEvent(new Event('change',{bubbles:true}));
            }else if(value!=='view' && !el.matches('input:not([type=checkbox])'))el.click();
            if(n+1<scene.length)timer=setTimeout(()=>play(n+1),650);
        },950);
    }
    timer=setTimeout(()=>play(2),80);
}
sceneMenu.onchange=()=>startScene(Number(sceneMenu.value));
document.getElementById('demo-prev').onclick=()=>startScene(position-1);
document.getElementById('demo-next').onclick=()=>position+1<playlist.length?startScene(position+1):demoDialog.close();
document.getElementById('demo-restart').onclick=()=>startScene(position);
demoDialog.addEventListener('close',()=>clearTimeout(timer));
