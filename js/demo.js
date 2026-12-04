const demoDialog = document.getElementById('demo-dialog');
const demoContent = document.getElementById('demo-content');
const demoPointer = document.getElementById('demo-pointer');
const demoPause = document.getElementById('demo-pause');
let demoTimer, demoStep, demoIndex, demoPaused, demoActions;

function openDemo(index) {
    clearTimeout(demoTimer);
    demoIndex = index;
    demoStep = 0;
    demoPaused = false;
    const title = workflowLabels[index];
    document.getElementById('demo-title').textContent = title+' · 도움말';
    document.getElementById('demo-status').textContent = '작성 시범';
    const check = '<label class="demo-check"><input type="checkbox" data-complete> 완료</label>';
    const table = '<table><thead><tr><th>교시</th><th>월</th><th>화</th><th>수</th></tr></thead><tbody><tr><th>1교시</th><td data-cell></td><td></td><td></td></tr><tr><th>2교시</th><td></td><td></td><td></td></tr></tbody></table>';
    if (index === 0) {
        demoContent.innerHTML = '<label>급식 운영 <select data-mode><option>전교 동일</option><option>2부제</option><option>3부제</option></select></label><label>1부 점심 <input data-time readonly></label><button data-apply>시정표 적용</button> '+check;
        demoActions = [['[data-mode]', el=>el.selectedIndex=1], ['[data-time]',el=>el.value='11:20 ~ 12:10'], ['[data-apply]',el=>el.textContent='적용됨'], ['[data-complete]',el=>el.checked=true]];
    } else {
        const choice = index === 2 ? '3-1 영어' : '국어';
        demoContent.innerHTML = '<b>'+['','체육관','전담교사 시간표','1학년 1반'][index]+'</b>'+(index===1?'':'<button data-choice>'+choice+'</button>')+table+check;
        if (index === 1) {
            demoActions = [['[data-cell]',el=>el.textContent='1'],['[data-cell]',el=>el.textContent='1-'],['[data-cell]',el=>el.textContent='1-1']];
        } else {
            demoActions = [['[data-choice]',el=>el.classList.add('demo-selected')], ['[data-cell]',el=>el.textContent=index===2?'3-1(영어)':'국어']];
        }
        demoActions.push(['[data-complete]',el=>el.checked=true]);
    }
    demoContent.inert = true;
    demoPointer.style.left='12px'; demoPointer.style.top='12px';
    if (!demoDialog.open) demoDialog.showModal();
    demoPause.disabled=false; demoPause.textContent='일시정지';
    demoTimer=setTimeout(playDemoStep,350);
}

function playDemoStep() {
    if (!demoDialog.open || demoPaused) return;
    const [selector,act]=demoActions[demoStep];
    const el=demoContent.querySelector(selector);
    const rect=el.getBoundingClientRect(), stage=document.getElementById('demo-stage').getBoundingClientRect();
    demoPointer.style.left=(rect.left-stage.left+rect.width/2)+'px';
    demoPointer.style.top=(rect.top-stage.top+rect.height/2)+'px';
    demoTimer=setTimeout(()=>{
        act(el);
        el.animate([{outline:'3px solid #1d56d3'},{outline:'0 solid transparent'}],{duration:500});
        demoStep++;
        if(demoStep < demoActions.length) demoTimer=setTimeout(playDemoStep,750);
        else {
            document.getElementById('demo-status').textContent='시범 완료';
            demoPause.disabled=true;
        }
    },450);
}
demoPause.onclick=()=>{
    demoPaused=!demoPaused;
    clearTimeout(demoTimer);
    demoPause.textContent=demoPaused?'계속 보기':'일시정지';
    if(!demoPaused) playDemoStep();
};
document.getElementById('demo-restart').onclick=()=>openDemo(demoIndex);
demoDialog.addEventListener('close',()=>clearTimeout(demoTimer));
