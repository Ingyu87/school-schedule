// Tab 3: 학급 시간표

function initEditorSelector() {
    const gradeSel = document.getElementById('editor-grade-select');
    const classSel = document.getElementById('editor-class-select');
    if (!gradeSel || !classSel) return;
    
    const grades = ['1학년', '2학년', '3학년', '4학년', '5학년', '6학년'];
    gradeSel.innerHTML = '';
    grades.forEach(gr => {
        if (state.config[gr]?.classes > 0) {
            gradeSel.innerHTML += `<option value="${gr}">${gr}</option>`;
        }
    });
    
    // 현재 선택 상태에서 학년/반 추출
    let currentGrade = null;
    let currentClass = null;
    if (editorState.classKey) {
        const parts = editorState.classKey.split('-'); // "3학년-1반"
        currentGrade = parts[0] + (parts[0].endsWith('학년') ? '' : '학년');
        const clsPart = parts[1] || '';
        currentClass = parseInt(clsPart.replace('반','')) || 1;
    }
    
    if (!currentGrade || !state.config[currentGrade]?.classes) {
        currentGrade = gradeSel.options[0]?.value;
    }
    populateEditorClassOptions(currentGrade, currentClass);
    
    gradeSel.value = currentGrade;
    const finalClass = classSel.value || '1';
    const key = `${currentGrade}-${finalClass}반`;
    loadEditor(key);
}

function populateEditorClassOptions(gradeLabel, selectedClassNum) {
    const classSel = document.getElementById('editor-class-select');
    if (!classSel) return;
    classSel.innerHTML = '';
    
    const count = state.config[gradeLabel]?.classes || 0;
    for (let i = 1; i <= count; i++) {
        const selected = selectedClassNum === i ? 'selected' : '';
        classSel.innerHTML += `<option value="${i}" ${selected}>${i}반</option>`;
    }
}

window.onEditorGradeChange = function() {
    const gradeSel = document.getElementById('editor-grade-select');
    const classSel = document.getElementById('editor-class-select');
    if (!gradeSel || !classSel) return;
    const grade = gradeSel.value;
    if (!grade) return;
    populateEditorClassOptions(grade, 1);
    const cls = classSel.value || '1';
    loadEditor(`${grade}-${cls}반`);
};

window.onEditorClassChange = function() {
    const gradeSel = document.getElementById('editor-grade-select');
    const classSel = document.getElementById('editor-class-select');
    if (!gradeSel || !classSel) return;
    const grade = gradeSel.value;
    const cls = classSel.value;
    if (!grade || !cls) return;
    loadEditor(`${grade}-${cls}반`);
};

window.loadEditor = function(k) { 
    const changedClass = editorState.classKey !== k;
    editorState.classKey = k; 
    if (changedClass) editorState.selectedSubj = null;
    
    // 팔레트 초기 렌더링 (한 번만)
    const paletteJeondam = document.getElementById('palette-jeondam');
    const paletteDamim = document.getElementById('palette-damim');
    if (changedClass || !paletteJeondam || paletteJeondam.children.length === 0) {
    renderPalette(); 
    } else {
        // 이미 렌더링되어 있으면 카운트만 업데이트
        updatePaletteCounts();
    }
    
    renderEditorGrid(); 
    updateClassCompletionCheckbox();
};

function isCurrentClassCompleted() {
    if (!editorState.classKey) return false;
    return !!state.timetableCompletion[editorState.classKey];
}

function renderEditorGrid() {
    const k = editorState.classKey;
    if (!k) return;
    const gr = k.split('-')[0];
    const gradeNum = parseInt(gr);
    const classNum = parseInt(k.split('-')[1]);
    const shortK = k.replace('학년-','-').replace('반','');
    const dailyLimit = state.dailyCounts[gr] || [4,5,5,5,4];
    const tb = document.getElementById('editor-grid-body');
    if (!tb) return;
    
    let h = '';
    const classPeriodsLabels = ["1교시","2교시","3교시","4교시","5교시","6교시"];
    const schedGroup = getScheduleGroup(gradeNum);
    const times = state.scheduleTimes?.[schedGroup] || {};
    
    for(let i = 0; i < 6; i++) {
        const periodKey = classPeriodsLabels[i];
        const timeStr = times[periodKey] || '';
        const timeHtml = timeStr ? `<br><span class="text-[10px] text-gray-400 font-normal">${timeStr}</span>` : '';
        h += `<tr style="height:55px;"><td class="font-bold bg-gray-50 text-xs w-16">${periodKey}${timeHtml}</td>`;
        for(let j = 0; j < 5; j++) {
            if (i >= dailyLimit[j]) {
                h += `<td class="tt-cell cell-disabled"></td>`;
                continue;
            }
            
            // 시설 배정 확인 (동적 시설 지원)
            let fac = '';
            const facRow = slotFor(i, gradeNum);
            
            if (state.facilityList) {
                const assignedFacilities = [];
                for (const facId of state.facilityList) {
                    if (state.facilities[facId] && state.facilities[facId][facRow]) {
                        if (checkFacilityAssignment(state.facilities[facId][facRow][j], shortK)) {
                            const displayName = typeof getFacilityDisplayName === 'function'
                                ? getFacilityDisplayName(facId) : (state.facilityNames[facId] || facId);
                            assignedFacilities.push(displayName);
                        }
                    }
                }
                if (assignedFacilities.length > 0) {
                    fac = assignedFacilities.join('+');
                }
            } else {
                // 기존 호환성
                if (state.facilities.gym && state.facilities.gym[facRow] && checkFacilityAssignment(state.facilities.gym[facRow][j], shortK)) {
                    fac = '체육(강당)';
                }
                if (state.facilities.lib && state.facilities.lib[facRow] && checkFacilityAssignment(state.facilities.lib[facRow][j], shortK)) {
                    fac = fac ? fac + '+도서관' : '국어(도서관)';
                }
            }
            
            // 전담 교사 시간표에서 배정 확인 (보건 제외)
            // 교사 시간표는 7행 (시설과 동일), 학급은 6행이므로 facRow 사용
            let teacherSubjs = [];
            state.teachers.forEach(t => {
                if (t.schedule && t.schedule[facRow] && t.schedule[facRow][j]) {
                    const entries = parseScheduleEntries(t.schedule[facRow][j]);
                    entries.forEach(entry => {
                        if (entry.classKey === shortK) {
                            let displaySubj = entry.subject;
                            if (!displaySubj) {
                                const assign = (t.assignments || []).find(a => a.grade == gradeNum && a.classNum == classNum);
                                if (assign) displaySubj = assign.subject.replace('[특수]', '');
                            }
                            if (displaySubj && !displaySubj.includes('보건') && !teacherSubjs.includes(displaySubj)) {
                                teacherSubjs.push(displaySubj);
                            }
                        }
                    });
                }
            });
            const teacherSubj = teacherSubjs.join(', ');
            
            let v = state.timetables[k] ? state.timetables[k][i][j] : '';
            let cls = 'tt-cell '; 
            let txt = '';
            let isFixed = false;
            const isCompleted = state.timetableCompletion[k] || false;
            
            if (fac) {
                txt = fac;
                cls += 'cell-fixed';
                isFixed = true;
            } else if (teacherSubj) {
                txt = teacherSubj;
                cls += 'cell-jeondam';
                isFixed = true;  // 전담 시간표에서 배정된 것은 수정 불가
            } else if (v) {
                txt = v;
                // 전담 교사/시설이 아닌 기존 값은 모두 담임 과목으로 취급 (수정 가능)
                cls += 'cell-damim';
            } else {
                cls += 'bg-white';
            }
            
            const isLocked = isCompleted && !isFixed;
            if (isLocked) {
                cls += ' cell-locked';
            }
            
            // Delete 키 지원을 위한 tabindex 추가
            const tabindex = (!isFixed && !isLocked) ? 'tabindex="0"' : '';
            const keydownHandler = (!isFixed && !isLocked) ? `onkeydown="handleClassCellKeydown(event, ${i}, ${j})"` : '';
            
            if (isFixed || isLocked) {
                h += `<td data-grid="class:${k}" data-row="${i}" data-col="${j}" class="${cls}">${txt}</td>`;
            } else {
                h += `<td data-grid="class:${k}" data-row="${i}" data-col="${j}" class="${cls}" onclick="clickCell(${i},${j})" ${tabindex} ${keydownHandler}>${txt}</td>`;
            }
        }
        h += '</tr>';
    }
    tb.innerHTML = h;
}

function checkFacilityAssignment(cellValue, classKey) {
    if (!cellValue) return false;
    const classes = cellValue.split('/').map(x => x.trim());
    return classes.includes(classKey);
}

function renderPalette() {
    const k = editorState.classKey;
    if (!k) return;
    const gr = k.split('-')[0];
    const pj = document.getElementById('palette-jeondam'); 
    if (!pj) return;
    
    pj.innerHTML = '';
    let jList = getGradeAllocations(gr);
    
    // 특수부장 과목도 전담 과목 목록에 추가
    const gradeNum = parseInt(gr);
    const classNum = parseInt(k.split('-')[1]);
    (state.specialSupport || []).forEach(sp => {
        if (sp.grade == gradeNum && sp.classNum == classNum) {
            // 이미 전담 과목 목록에 있는지 확인 (같은 과목이 일반 전담으로도 있는 경우)
            const exists = jList.some(s => s.split('(')[0] === sp.subject);
            if (!exists) {
                jList.push(`${sp.subject}(${sp.hours})`);
            }
        }
    });
    
    jList.forEach(s => {
        let name = s.split('(')[0];
        let tgt = parseFloat(s.match(/\(([\d.]+)\)/)?.[1] || 0);
        let cur = countUse(k, name);
        let active = editorState.selectedSubj === name ? 'active' : '';
        let st = cur >= tgt ? 'done' : '';
        // 전담 과목도 학급 시간표에서 선택 가능 (단, 전담/시설 배정 시간은 여전히 잠금)
        pj.innerHTML += `<div class="palette-item ${active}" onclick="selSubj('${name}')"><span class="text-sm font-bold">${name}</span><span class="count-badge ${st}">${cur}/${tgt}</span></div>`;
    });

    const pd = document.getElementById('palette-damim'); 
    if (!pd) return;
    
    pd.innerHTML = '';
    let subjs = state.curriculum[gr] || {};
    Object.keys(subjs).forEach(s => {
        let tgt = subjs[s];
        if(tgt > 0) {
            let cur = countUse(k, s);
            let active = editorState.selectedSubj === s ? 'active' : '';
            let st = cur >= tgt ? 'done' : '';
            pd.innerHTML += `<div class="palette-item ${active}" onclick="selSubj('${s}')"><span class="text-sm">${s}</span><span class="count-badge ${st}">${cur}/${tgt}</span></div>`;
        }
    });
}

function countUse(k, s) {
    let c = 0;
    const gr = k.split('-')[0];
    const gradeNum = parseInt(gr);
    const classNum = parseInt(k.split('-')[1]);
    const sk = k.replace('학년-','-').replace('반','');
    
    // 시간표에서 직접 입력된 과목 카운트
    if (state.timetables[k]) {
        state.timetables[k].forEach(r => r.forEach(v => { if(v === s) c++; }));
    }
    
    // 시설 배정 카운트 (동적 시설 지원)
    // 체육과 국어는 기본 시설(gym, lib)에만 해당하지만, 다른 시설도 확인
    if (state.facilityList) {
        state.facilityList.forEach(facId => {
            if (state.facilities[facId]) {
                state.facilities[facId].forEach(r => {
                    if (r) r.forEach(v => {
                        if (v) {
                            const classes = v.split('/').map(x => x.trim());
                            if (classes.includes(sk)) {
                                // 체육은 gym, 국어는 lib에만 카운트 (기존 로직 유지)
                                if ((s === '체육' && facId === 'gym') || (s === '국어' && facId === 'lib')) {
                                    c += 1;
                                }
                            }
                        }
                    });
                });
            }
        });
    } else {
        // 기존 호환성
        if(s === '체육' && state.facilities.gym) {
            state.facilities.gym.forEach(r => {
                if (r) r.forEach(v => {
                    if (v) {
                        const classes = v.split('/').map(x => x.trim());
                        if (classes.includes(sk)) {
                            c += 1;
                        }
                    }
                });
            });
        }
        if(s === '국어' && state.facilities.lib) {
            state.facilities.lib.forEach(r => {
                if (r) r.forEach(v => {
                    if (v) {
                        const classes = v.split('/').map(x => x.trim());
                        if (classes.includes(sk)) {
                            c += 1;
                        }
                    }
                });
            });
        }
    }
    
    // 전담 교사 시간표에서 배정된 과목 카운트 (보건 제외)
    state.teachers.forEach(t => {
        // 이 교사가 해당 반에 해당 과목을 가르치는지 확인
        const assignment = (t.assignments || []).find(a => {
            const displaySubj = a.subject.replace('[특수]', '');
            // 보건은 전담 시간표에서 카운트하지 않음
            if (displaySubj.includes('보건')) return false;
            return a.grade == gradeNum && a.classNum == classNum && 
                   (a.subject === s || displaySubj === s);
        });
        
        if (assignment && t.schedule) {
            t.schedule.forEach(row => {
                row.forEach(cell => {
                    if (!cell) return;
                    const entries = parseScheduleEntries(cell);
                    entries.forEach(entry => {
                        if (entry.classKey === sk) {
                            // 과목명이 명시되어 있을 때만 카운트 (과목명 없으면 카운트하지 않음)
                            if (entry.subject && entry.subject === s) {
                                c++;
                            }
                        }
                    });
                });
            });
        }
    });
    
    return c;
}

window.selSubj = function(s) { 
    if (isCurrentClassCompleted()) {
        showAlert('완료 상태에서는 수정할 수 없습니다.<br>완료를 해제한 뒤 수정하세요.');
        return;
    }
    // 같은 과목을 다시 클릭하면 선택 해제
    if (editorState.selectedSubj === s) {
        editorState.selectedSubj = null;
    } else {
    editorState.selectedSubj = s; 
    }
    
    // 팔레트 재렌더링하지 않고 CSS 클래스만 업데이트
    const paletteJeondam = document.getElementById('palette-jeondam');
    const paletteDamim = document.getElementById('palette-damim');
    
    if (paletteJeondam) {
        paletteJeondam.querySelectorAll('.palette-item').forEach(item => {
            item.classList.remove('active');
        });
    }
    if (paletteDamim) {
        paletteDamim.querySelectorAll('.palette-item').forEach(item => {
            item.classList.remove('active');
        });
    }
    
    // 선택된 과목에 active 클래스 추가
    if (editorState.selectedSubj) {
        const allItems = [
            ...(paletteJeondam ? paletteJeondam.querySelectorAll('.palette-item') : []),
            ...(paletteDamim ? paletteDamim.querySelectorAll('.palette-item') : [])
        ];
        
        allItems.forEach(item => {
            const subjName = item.querySelector('span:first-child')?.textContent;
            if (subjName === editorState.selectedSubj) {
                item.classList.add('active');
            }
        });
    }
};

// 팔레트의 시수 카운트만 업데이트 (HTML 재생성 안 함)
function updatePaletteCounts() {
    const k = editorState.classKey;
    if (!k) return;
    const gr = k.split('-')[0];
    
    // 전담 과목
    const paletteJeondam = document.getElementById('palette-jeondam');
    if (paletteJeondam) {
        paletteJeondam.querySelectorAll('.palette-item').forEach(item => {
            const subjName = item.querySelector('span:first-child')?.textContent;
            const badge = item.querySelector('.count-badge');
            if (subjName && badge) {
                const cur = countUse(k, subjName);
                const tgt = badge.textContent.split('/')[1];
                badge.textContent = `${cur}/${tgt}`;
                badge.className = `count-badge ${cur >= parseFloat(tgt) ? 'done' : ''}`;
            }
        });
    }
    
    // 담임 과목
    const paletteDamim = document.getElementById('palette-damim');
    if (paletteDamim) {
        paletteDamim.querySelectorAll('.palette-item').forEach(item => {
            const subjName = item.querySelector('span:first-child')?.textContent;
            const badge = item.querySelector('.count-badge');
            if (subjName && badge) {
                const cur = countUse(k, subjName);
                const tgt = badge.textContent.split('/')[1];
                badge.textContent = `${cur}/${tgt}`;
                badge.className = `count-badge ${cur >= parseFloat(tgt) ? 'done' : ''}`;
            }
        });
    }
}

function getFacilityRow(classRow, gradeNum) {
    return slotFor(classRow, gradeNum);
}

function isFacilityAssigned(classRow, col, classKey, gradeNum) {
    const facRow = getFacilityRow(classRow, gradeNum);
    
    // 동적 시설 지원
    if (state.facilityList) {
        for (const facId of state.facilityList) {
            if (state.facilities[facId] && state.facilities[facId][facRow]) {
                const facVal = state.facilities[facId][facRow][col] || '';
                if (checkFacilityAssignment(facVal, classKey)) {
                    return true;
                }
            }
        }
        return false;
    } else {
        // 기존 호환성
        const gymVal = state.facilities.gym && state.facilities.gym[facRow] ? state.facilities.gym[facRow][col] : '';
        const libVal = state.facilities.lib && state.facilities.lib[facRow] ? state.facilities.lib[facRow][col] : '';
        return checkFacilityAssignment(gymVal, classKey) || checkFacilityAssignment(libVal, classKey);
    }
}

function isTeacherAssigned(classRow, col, classKey) {
    const gradeNum = parseInt(classKey.split('-')[0]);
    const classNum = parseInt(classKey.split('-')[1]);
    
    // 학급 시간표 행 → 교사 시간표 행 (7행 구조)
    const teacherRow = getFacilityRow(classRow, gradeNum);
    
    for (const t of state.teachers) {
        if (t.schedule && t.schedule[teacherRow] && t.schedule[teacherRow][col]) {
            const entries = t.schedule[teacherRow][col].split('/').map(x => {
                // "4-1(과학)" 형태면 "4-1"만 추출
                const match = x.trim().match(/^(\d+-\d+)/);
                return match ? match[1] : x.trim();
            });
            
            // 해당 반이 배정되어 있는지 확인
            if (entries.includes(classKey)) {
                // 보건이 아닌 과목이 있는지 확인
                const hasNonBogun = (t.assignments || []).some(a => {
                    if (a.grade == gradeNum && a.classNum == classNum) {
                        const displaySubj = a.subject.replace('[특수]', '');
                        return !displaySubj.includes('보건');
                    }
                    return false;
                });
                if (hasNonBogun) {
                    return true;
                }
            }
        }
    }
    return false;
}

// 학급 시간표 셀 키보드 핸들러
window.handleClassCellKeydown = function(e, r, c) {
    if (isCurrentClassCompleted()) {
        showAlert('완료 상태에서는 수정할 수 없습니다.<br>완료를 해제한 뒤 수정하세요.');
        return;
    }
    if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        const k = editorState.classKey;
        if (!k) return;
        
        // 시설이나 전담 배정된 시간은 삭제 불가
        const gr = k.split('-')[0];
        const gradeNum = parseInt(gr);
        const sk = k.replace('학년-','-').replace('반','');
        
        if(isFacilityAssigned(r, c, sk, gradeNum)) {
            showAlert('시설 배정된 시간은 삭제할 수 없습니다.');
            return;
        }
        
        if(isTeacherAssigned(r, c, sk)) {
            showAlert('전담 교사가 배정된 시간은 삭제할 수 없습니다.<br>전담 시간표에서 수정하세요.');
            return;
        }
        
        // 삭제
        if (state.timetables[k]) {
            state.timetables[k][r][c] = '';
            renderEditorGrid();
            updatePaletteCounts();
            saveData({timetables: state.timetables});
        }
    }
};

window.clickCell = function(r, c) {
    if (isCurrentClassCompleted()) {
        showAlert('완료 상태에서는 수정할 수 없습니다.<br>완료를 해제한 뒤 수정하세요.');
        return;
    }
    const k = editorState.classKey;
    const gr = k.split('-')[0];
    const gradeNum = parseInt(gr);
    const sk = k.replace('학년-','-').replace('반','');
    
    if(isFacilityAssigned(r, c, sk, gradeNum)) { 
        showAlert('시설 배정된 시간입니다.'); 
        return; 
    }
    
    if(isTeacherAssigned(r, c, sk)) {
        showAlert('전담 교사가 배정된 시간입니다.<br>전담 시간표에서 수정하세요.');
        return;
    }
    
    // 이미 채워진 셀을 클릭하면 삭제
    const currentValue = state.timetables[k] ? state.timetables[k][r][c] : '';
    if (currentValue) {
        state.timetables[k][r][c] = '';
        renderEditorGrid(); 
        updatePaletteCounts(); // 팔레트 재렌더링 대신 카운트만 업데이트
        saveData({timetables: state.timetables});
        return;
    }
    
    // 과목이 선택되지 않았으면 아무것도 하지 않음
    if(!editorState.selectedSubj) {
        return;
    }
    
    // 목표 시수 확인 - 전담 과목도 교육과정 전체 시수를 기준으로 함
        const jList = getGradeAllocations(gr);
        const isJeondam = jList.some(x => x.startsWith(editorState.selectedSubj));
    
    // 전담 과목이든 담임 과목이든 교육과정 전체 시수를 목표로 함
    // (전담 배정 시수는 이미 전담 교사가 배정한 것이므로, 담임은 나머지를 채울 수 있음)
    const targetHours = state.curriculum[gr]?.[editorState.selectedSubj] || 0;
        
        const currentHours = countUse(k, editorState.selectedSubj);
        
        // 목표 시수에 도달했으면 더 이상 입력 불가
        if (currentHours >= targetHours && targetHours > 0) {
            showAlert(`${editorState.selectedSubj}은(는) 이미 ${targetHours}시간이 모두 배정되었습니다.`);
            return;
        }
        
        state.timetables[k][r][c] = editorState.selectedSubj;
    
    renderEditorGrid(); 
    updatePaletteCounts(); // 팔레트 재렌더링 대신 카운트만 업데이트
    saveData({timetables: state.timetables});
};

window.autoFill = function() {
    if (isCurrentClassCompleted()) {
        showAlert('완료 상태에서는 수정할 수 없습니다.<br>완료를 해제한 뒤 수정하세요.');
        return;
    }
    showConfirm('전담 과목을 자동 배치하시겠습니까?', doAutoFill);
};

function doAutoFill() {
    const k = editorState.classKey;
    const gr = k.split('-')[0];
    const gradeNum = parseInt(gr);
    const sk = k.replace('학년-','-').replace('반','');
    const dailyLimit = state.dailyCounts[gr] || [4,5,5,5,4];
    let pool = [];
    // 담임 과목만 자동채우기 (전담 과목 제외)
    let subjs = state.curriculum[gr] || {};
    let jList = getGradeAllocations(gr);
    Object.keys(subjs).forEach(s => {
        // 전담 과목이 아닌 담임 과목만
        if(!jList.some(x => x.startsWith(s))) {
            let tgt = subjs[s];
            if(tgt > 0) {
                let cur = countUse(k, s);
                for(let x = 0; x < (tgt - cur); x++) pool.push(s);
            }
        }
    });
    for(let r = 0; r < 6; r++) {
        for(let c = 0; c < 5; c++) {
            if(r >= dailyLimit[c]) continue;
            if(pool.length === 0) break;
            // 시설, 전담교사 배정된 셀은 건너뛰기
            if(!state.timetables[k][r][c] && !isFacilityAssigned(r, c, sk, gradeNum) && !isTeacherAssigned(r, c, sk)) {
                state.timetables[k][r][c] = pool.shift();
            }
        }
    }
    renderEditorGrid(); 
    updatePaletteCounts(); // 팔레트 재렌더링 대신 카운트만 업데이트
    saveData({timetables: state.timetables});
}

window.resetClassTimetable = function() {
    if (isCurrentClassCompleted()) {
        showAlert('완료 상태에서는 수정할 수 없습니다.<br>완료를 해제한 뒤 수정하세요.');
        return;
    }
    const k = editorState.classKey;
    if (!k) return;
    showConfirm(`${k} 시간표를 초기화하시겠습니까?`, () => {
        state.timetables[k] = grid(6, 5);
        saveData({ timetables: state.timetables });
        renderEditorGrid();
        updatePaletteCounts(); // 팔레트 재렌더링 대신 카운트만 업데이트
    });
};

window.downloadExcel = function() {
    const k = editorState.classKey;
    if (!k) {
        showAlert('학급을 선택해주세요.', 'error');
        return;
    }
    
    try {
    const wb = XLSX.utils.book_new();
    const classPeriods = ["1교시","2교시","3교시","4교시","5교시","6교시"];
        
        // 현재 선택된 학급의 시간표만 생성
        const tt = state.timetables[k];
        const data = [['교시', '월', '화', '수', '목', '금']];
        const gr = k.split('-')[0];
        const gradeNum = parseInt(gr);
        const classNum = parseInt(k.split('-')[1]);
        
        classPeriods.forEach((p, i) => {
            const row = [p+" "+(state.scheduleTimes[getScheduleGroup(gradeNum)]?.[p] || "")];
            for (let j = 0; j < 5; j++) {
                const cellValue = tt[i] ? tt[i][j] || '' : '';
                const facilityNames = typeof getFacilityNamesForClass === 'function'
                    ? getFacilityNamesForClass(gradeNum, classNum, i, j)
                    : [];
                row.push(facilityNames.length ? facilityNames.join('+') : (getTeacherSubjectForClass(gradeNum,classNum,i,j) || cellValue));
            }
            data.push(row);
        });
        
        const ws = XLSX.utils.aoa_to_sheet(data);
        
        // 열 너비 설정
        ws['!cols'] = [
            { wch: 8 },  // 교시
            { wch: 12 }, // 월
            { wch: 12 }, // 화
            { wch: 12 }, // 수
            { wch: 12 }, // 목
            { wch: 12 }  // 금
        ];
        
        const sheetName = k.replace('학년-', '').replace('반', '반');
        XLSX.utils.book_append_sheet(wb, ws, sheetName);
        
        const fileName = `${k.replace('-', '')}_시간표_${new Date().toISOString().split('T')[0]}.xlsx`;
        XLSX.writeFile(wb, fileName);
        
        showAlert(`${k} 시간표가 저장되었습니다!`, 'success');
    } catch (error) {
        console.error('엑셀 생성 오류:', error);
        showAlert('엑셀 파일 생성 중 오류가 발생했습니다.', 'error');
    }
};

function renderTab3() {
    renderClassCompletionPanel();
    const k = editorState.classKey;
    if (k) {
        // 팔레트 초기 렌더링 (한 번만)
        const paletteJeondam = document.getElementById('palette-jeondam');
        if (!paletteJeondam || paletteJeondam.children.length === 0) {
    renderPalette();
        } else {
            updatePaletteCounts();
        }
    renderEditorGrid();
}
}

// 학급 시간표 완료 관련 함수
function renderClassCompletionPanel() {
    const panel = document.getElementById('class-completion-panel');
    const summary = document.getElementById('class-completion-summary');
    if (!panel || !summary) return;
    
    panel.innerHTML = '';
    
    // 모든 학급 키 수집
    const allClasses = [];
    Object.keys(state.config).forEach(gr => {
        for (let i = 1; i <= state.config[gr].classes; i++) {
            allClasses.push(`${gr}-${i}반`);
        }
    });
    
    const completedCount = allClasses.filter(k => state.timetableCompletion[k]).length;
    const totalCount = allClasses.length;
    
    summary.innerHTML = `<span class="${completedCount === totalCount ? 'text-green-600' : 'text-orange-600'}">${completedCount} / ${totalCount} 완료</span>`;
    
    // 학년별로 그룹화하여 표시
    ['1학년', '2학년', '3학년', '4학년', '5학년', '6학년'].forEach(gr => {
        const classCount = state.config[gr]?.classes || 0;
        if (classCount === 0) return;
        
        const gradeClasses = [];
        for (let i = 1; i <= classCount; i++) {
            const k = `${gr}-${i}반`;
            const completed = state.timetableCompletion[k] || false;
            const statusClass = completed ? 'bg-green-100 border-green-300 text-green-700' : 'bg-gray-100 border-gray-300 text-gray-600';
            const icon = completed ? '<i class="fa-solid fa-check mr-1"></i>' : '<i class="fa-regular fa-square mr-1"></i>';
            
            gradeClasses.push(`
                <div class="px-2 py-1 rounded border ${statusClass} text-xs font-bold flex items-center justify-center">
                    ${icon}${i}반
                </div>`);
        }
        
        panel.innerHTML += `
            <div class="border rounded-lg p-3 bg-white">
                <div class="text-sm font-bold text-gray-700 mb-2">${gr}</div>
                <div class="grid grid-cols-3 md:grid-cols-6 gap-1">
                    ${gradeClasses.join('')}
                </div>
            </div>`;
    });
}

function updateClassCompletionCheckbox() {
    const checkbox = document.getElementById('current-class-completed');
    const saveBtn = document.getElementById('class-save-btn');
    
    if (!checkbox || !editorState.classKey) return;
    
    const isCompleted = state.timetableCompletion[editorState.classKey] || false;
    checkbox.checked = isCompleted;
    
    // 저장 버튼 활성화/비활성화
    if (saveBtn) {
        saveBtn.disabled = !isCompleted;
    }
}

window.toggleClassCompletion = function() {
    if (!editorState.classKey) return;
    
    const checkbox = document.getElementById('current-class-completed');
    state.timetableCompletion[editorState.classKey] = checkbox.checked;
    if (checkbox.checked) {
        editorState.selectedSubj = null;
    }
    
    saveData({ timetableCompletion: state.timetableCompletion });
    renderClassCompletionPanel();
    updateTabAccessibility();
    renderEditorGrid();
    updatePaletteCounts();
};

