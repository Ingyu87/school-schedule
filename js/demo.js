const demoDialog = document.getElementById('demo-dialog');
const demoContent = document.getElementById('demo-content');
const demoPointer = document.getElementById('demo-pointer');
const demoPause = document.getElementById('demo-pause');
const sceneMenu = document.getElementById('demo-scenes');
const field = (label,value) => ({type:'field',label,value});
const pick = (label,options,value) => ({type:'pick',label,options,value});
const press = (label,result) => ({type:'button',label,result});
const cell = (label,value) => ({type:'cell',label,value});
const done = (label,result) => ({type:'check',label,result});
const demoScenes = [
    [
        ['학급 수와 요일별 시수',field('3학년 학급 수','4'),field('3학년 월요일 시수','5')],
        ['급식 차례와 시정표',pick('급식 운영',['전교 동일','2부제','3부제'],'3부제'),pick('3학년 급식 차례',['1부','2부','3부'],'2부'),field('2부 점심','12:10 ~ 13:00'),press('시정표 적용','시정표 적용됨')],
        ['시설과 연결 과목',press('시설 추가','새 시설'),field('시설 이름','음악실'),field('연결 과목','음악')],
        ['교육과정과 전담 목표 시수',field('3학년 영어 · 주당 시수','2'),field('3학년 전담 목표 시수','2')],
        ['학년별 공통 전담 과목',pick('3학년 과목',['체육','영어'],'영어'),field('시수','2'),press('추가','영어 · 주 2시간')],
        ['전담교사 설정과 기초 설정 완료',field('전담교사 인원','2'),field('교사 이름','영어 전담'),field('목표 시수','18'),done('기초 설정 완료','시설 시간표 열림')]
    ],[
        ['시설 칸에 학급 배정',cell('체육관 · 월요일 1교시','3-1')],
        ['같은 시간의 중복 배정 수정',cell('도서관 · 월요일 1교시','3-1'),press('확인','3-1은 이 시간에 체육관 사용'),cell('도서관 · 화요일 1교시','3-1')],
        ['시설별 완료',done('체육관 완료','1 / 2 완료'),done('도서관 완료','교과전담 시간표 열림')]
    ],[
        ['추가 지원 수업 등록 · 해당 시',field('학년·반','3학년 1반'),field('과목','음악'),field('시수','1'),press('추가','3-1 음악 · 1시간')],
        ['교사에게 학급·과목 배정',press('영어 전담','배정할 학급 선택'),press('3-1 영어','3-1 영어 · 주 2시간')],
        ['교사 시간표에 수업 배치',press('시간표','영어 전담 시간표'),press('3-1 영어','배치할 수업 선택됨'),cell('영어 전담 · 화요일 2교시','3-1(영어)')],
        ['교사별 확인과 완료',done('영어 전담 완료','1 / 2 완료'),done('체육 전담 완료','담임 학급 시간표 열림')]
    ],[
        ['학급 선택과 고정 수업 확인',pick('학년',['1학년','2학년','3학년'],'3학년'),pick('반',['2반','1반'],'1반'),press('시설·전담 배정 확인','월 1교시 체육 · 화 2교시 영어')],
        ['남은 시수를 보고 과목 배치',press('국어 · 남은 시수 2','국어 선택됨'),cell('3학년 1반 · 수요일 1교시','국어')],
        ['자동채우기와 결과 확인',press('자동채우기','남은 과목 배치'),cell('3학년 1반 · 목요일 2교시','수학')],
        ['학급 완료와 엑셀 다운로드',done('현재 학급 완료','3학년 1반 완료'),press('엑셀 다운로드','3학년 1반 시간표.xlsx'),press('전교 기준 시간표 생성','전교 기준 시간표.xlsx')]
    ]
];
const overviewScenes = [
    ['접속과 공동 작업',press('담당자 Google 로그인','학교 시간표 열기'),press('공동 접속 설정','학교명과 공동 비밀번호 설정'),press('공동 시간표 열기','동료가 같은 시간표에 참여')],
    ...demoScenes.map((scenes,i)=>[workflowLabelsForHelp()[i],...scenes.at(-1).slice(1)]),
    ['탭 열람과 미완료 항목 찾기',press('다음 단계 탭','보기 전용'),press('미완료 항목으로 이동','현재 작성 단계의 완료 항목으로 이동')]
];
function workflowLabelsForHelp(){return ['기초 설정','시설 시간표','교과전담 시간표','담임 학급 시간표'];}
let playlist;
let demoTimer, demoIndex, sceneIndex, actionIndex, paused, actions;
function openDemo(index, feature) {
    demoIndex=index;
    playlist=index===4 ? overviewScenes : feature===undefined ? demoScenes[index] : [demoScenes[index][feature]];
    document.getElementById('demo-title').textContent=index===4?'앱 전체 도움말':feature===undefined?workflowLabels[index]+' · 탭 도움말':playlist[0][0]+' · 기능별 도움말';
    sceneMenu.replaceChildren(...playlist.map(([name],i)=>new Option((i+1)+'. '+name,i)));
    if(!demoDialog.open) demoDialog.showModal();
    startScene(0);
}
function startScene(index) {
    clearTimeout(demoTimer);
    sceneIndex=index;actionIndex=0;paused=false;actions=[];
    sceneMenu.value=String(index);
    demoPause.disabled=false;demoPause.textContent='일시정지';
    demoContent.replaceChildren();
    const [, ...steps]=playlist[index];
    const result=document.createElement('output');
    for(const step of steps){
        const label=document.createElement('label');
        let el;
        if(step.type==='cell'){
            const table=document.createElement('table');
            table.innerHTML='<caption></caption><thead><tr><th>교시</th><th>월</th><th>화</th><th>수</th><th>목</th><th>금</th></tr></thead><tbody></tbody>';
            table.caption.textContent=step.label.split(' · ')[0];
            const day='월화수목금'.indexOf(step.label.split(' · ')[1][0]);
            const period=Number(step.label.match(/(\d+)교시/)[1]);
            for(let r=1;r<=2;r++){
                const tr=table.tBodies[0].insertRow();tr.insertCell().textContent=r+'교시';
                for(let c=0;c<5;c++){const td=tr.insertCell();if(c===day&&r===period)el=td;}
            }
            demoContent.append(table);
        } else {
            el=document.createElement(step.type==='button'?'button':step.type==='pick'?'select':'input');
            if(step.type==='button'){el.textContent=step.label;demoContent.append(el);}
            else {
                if(step.type==='pick') step.options.forEach(v=>el.add(new Option(v,v)));
                if(step.type==='check') el.type='checkbox';
                label.append(step.label,' ',el);demoContent.append(label);
            }
        }
        actions.push({el,step});
    }
    demoContent.append(result);demoContent.inert=true;
    document.getElementById('demo-status').textContent=(index+1)+' / '+playlist.length;
    demoTimer=setTimeout(playAction,300);
}
function playAction(){
    if(!demoDialog.open||paused)return;
    if(actionIndex===actions.length){
        if(sceneIndex+1<playlist.length)startScene(sceneIndex+1);
        else {document.getElementById('demo-status').textContent='전체 시범 완료';demoPause.disabled=true;}
        return;
    }
    const {el,step}=actions[actionIndex];
    const rect=el.getBoundingClientRect(),stage=document.getElementById('demo-stage').getBoundingClientRect();
    demoPointer.style.left=(rect.left-stage.left+rect.width/2)+'px';demoPointer.style.top=(rect.top-stage.top+rect.height/2)+'px';
    demoTimer=setTimeout(()=>{
        if(step.type==='check')el.checked=true;
        else if(step.type==='field'||step.type==='pick')el.value=step.value;
        else if(step.type==='cell')el.textContent=step.value;
        el.classList.add('demo-selected');
        if(step.result)demoContent.querySelector('output').textContent=step.result;
        actionIndex++;
        demoTimer=setTimeout(playAction,actionIndex===actions.length?1400:700);
    },450);
}
sceneMenu.onchange=()=>startScene(Number(sceneMenu.value));
demoPause.onclick=()=>{
    paused=!paused;clearTimeout(demoTimer);demoPause.textContent=paused?'계속 보기':'일시정지';
    if(!paused)playAction();
};
document.getElementById('demo-restart').onclick=()=>startScene(sceneIndex);
demoDialog.addEventListener('close',()=>clearTimeout(demoTimer));
