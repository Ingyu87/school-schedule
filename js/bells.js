const mealGroups = ['lower', 'upper', 'third'];
const bellPeriods = ['1교시','2교시','3교시','4교시','점심','5교시','6교시'];
function timeRange(value) {
    const m = String(value || '').match(/^([01]\d|2[0-3]):([0-5]\d)\s*[~–-]\s*([01]\d|2[0-3]):([0-5]\d)$/);
    return m ? [+m[1]*60 + +m[2], +m[3]*60 + +m[4]] : [];
}
function bellSlots(config = state) {
    const groups = config.scheduleGroups;
    const times = config.scheduleTimes;
    const slots = [];
    for (let period = 0; period < 6; period++) {
        const rows = new Map();
        for (let grade = 1; grade <= 6; grade++) {
            const group = groups[grade+'학년'] || (grade <= 3 ? 'lower' : 'upper');
            const time = times[group]?.[(period+1)+'교시'] || '';
            const key = config.bellMode ? time : (period === 3 ? group : 'all');
            if (!rows.has(key)) rows.set(key, {period, time, grades:[]});
            rows.get(key).grades.push(grade);
        }
        const values = [...rows.values()];
        if (!config.bellMode && period === 3) {
            slots.push(...['upper','lower'].map(g => rows.get(g) || {period,time:times[g]['4교시'],grades:[]}));
        } else slots.push(...values.sort((a,b) => a.time.localeCompare(b.time)));
    }
    return slots;
}
function slotFor(period, grade, slots = bellSlots()) {
    return slots.findIndex(s => s.period === period && s.grades.includes(Number(grade)));
}
function overlappingSlots(slots, a, b) {
    const [start,end] = timeRange(slots[a].time), [other,finish] = timeRange(slots[b].time);
    return start < finish && other < end;
}
function shiftGrid(input, oldSlots, slots) {
    const output = grid(slots.length,5);
    input.forEach((row,r) => row.forEach((cell,c) => {
        if (!cell) return;
        for (const entry of String(cell).split('/')) {
            const grade = Number(entry.trim().match(/^(\d+)-/)?.[1]);
            const dest = slotFor(oldSlots[r]?.period, grade, slots);
            if (dest < 0) throw Error('기존 배정의 학년을 확인해 주세요.');
            if (output[dest][c] && output[dest][c].source !== r)
                throw Error('같은 요일과 교시에 기존 배정이 겹칩니다. 해당 배정을 먼저 조정해 주세요.');
            const data = output[dest][c] || {source:r, entries:[]};
            data.entries.push(entry);
            output[dest][c] = data;
        }
    }));
    output.forEach((row,r) => row.forEach((value,c) => {
        if (value && output.some((other,j) => j !== r && other[c] && overlappingSlots(slots,r,j)))
            throw Error('변경한 시각에 시설 또는 전담교사 배정이 겹칩니다.');
    }));
    return output.map(row => row.map(cell => cell ? cell.entries.join('/') : ''));
}
function drawBellForm(n = state.bellMode || 2, keep = false) {
    const root = document.getElementById('bell-form');
    const groupKeys = mealGroups.slice(0,n);
    const old = keep ? Object.fromEntries(new FormData(root)) : {};
    root.oninput = () => { root.dataset.dirty = 'true'; };
    root.replaceChildren();
    function select(parent, name, label, values, selected) {
        const field = document.createElement('label');
        field.textContent = label;
        const input = document.createElement('select');
        input.name = name;
        for (const [id,text] of values) input.add(new Option(text,id,false,String(id) === String(selected)));
        field.append(input); parent.append(field); return input;
    }
    select(root,'mode','급식 운영',[[1,'전교 동일'],[2,'2부제'],[3,'3부제']],n).onchange = e => drawBellForm(+e.target.value,true);
    const grades = document.createElement('div'); grades.className='bell-grades';root.append(grades);
    for(let g=1;g<=6;g++){
        const name = g+'학년';
        const value = keep && n !== (state.bellMode || 2) ? groupKeys[Math.floor((g-1)*n/6)] : old[name] || state.scheduleGroups[name];
        select(grades,name,name,groupKeys.map((k,i)=>[k,(i+1)+'부']),groupKeys.includes(value) ? value : groupKeys[0]);
    }
    const table = document.createElement('table');table.className='base-table bell-table';root.append(table);
    const head=table.insertRow();['구분',...groupKeys.map((_,i)=>(i+1)+'부')].forEach(t=>{const th=document.createElement('th');th.textContent=t;head.append(th);});
    for(const period of bellPeriods){
        const row=table.insertRow();row.insertCell().textContent=period;
        groupKeys.forEach(group=>{
            const input=document.createElement('input');input.name=group+period;
            input.value=old[input.name] ?? state.scheduleTimes[group]?.[period] ?? ({ '점심':'13:00 ~ 13:45','5교시':'12:15 ~ 12:55' }[period] ?? state.scheduleTimes.upper[period]);
            input.setAttribute('aria-label',groupKeys.indexOf(group)+1+'부 '+period);row.insertCell().append(input);
        });
    }
    const button=document.createElement('button');button.textContent='시정표 적용';root.append(button);
}
function applyBellForm(event) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const mode=+values.get('mode'), times=structuredClone(state.scheduleTimes), groups={};
    try {
        for (const group of mealGroups.slice(0,mode)) {
            const intervals=[];
            times[group]={};
            for (const period of bellPeriods) {
                const raw=values.get(group+period).trim(), [a,b]=timeRange(raw);
                if (!(a<b) || intervals.some(([x,y])=>x<b && a<y)) throw Error('각 부의 수업·점심 시간을 09:00 ~ 09:40 형식으로 겹치지 않게 입력해 주세요.');
                intervals.push([a,b]);times[group][period]=raw.replace(/\s*[~–-]\s*/,' ~ ');
            }
            const starts=Array.from({length:6},(_,i)=>timeRange(times[group][(i+1)+'교시'])[0]);
            if(starts.some((t,i)=>i && t<=starts[i-1])) throw Error('교시 순서대로 수업 시작 시간을 입력해 주세요.');
        }
        for(let g=1;g<=6;g++) groups[g+'학년']=values.get(g+'학년');
        const settings={bellMode:mode,scheduleGroups:groups,scheduleTimes:times};
        const before=bellSlots(), after=bellSlots(settings);
        const facilities=Object.fromEntries(Object.entries(state.facilities).map(([id,rows])=>[id,shiftGrid(rows,before,after)]));
        const teachers=state.teachers.map(t=>({...t,schedule:shiftGrid(t.schedule,before,after)}));
        Object.assign(state,settings,{facilities,teachers});
        delete event.currentTarget.dataset.dirty;
        saveData();drawBellForm();showAlert('시정표를 적용했습니다.','success');
    } catch(error){showAlert(error.message);}
}
