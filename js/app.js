// 앱 초기화 및 탭 관리

window.switchTab = function(id) {
    activeTab = id;
    ['tab0','tab1','tab2','tab3'].forEach(t => {
        const el = document.getElementById(t);
        if (el) el.classList.add('hidden');
    });
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    const tab = document.getElementById(id);
    if (tab) tab.classList.remove('hidden');
    const btn = document.getElementById('btn-' + id);
    if (btn) btn.classList.add('active');
    renderCurrentTab();
};

function renderCurrentTab() {
    if(activeTab === 'tab0') renderTab0();
    if(activeTab === 'tab1') renderTab1();
    if(activeTab === 'tab2') renderTab2();
    if(activeTab === 'tab3') { initEditorSelector(); renderTab3(); }
    updateTabAccessibility();
}

// 탭 및 버튼 활성화 제어
function updateTabAccessibility() {
    // 탭 완료 상태 확인
    const tab0Completed = state.tabCompletion?.tab0 || false;
    let tab1Completed = state.tabCompletion?.tab1 || false;
    const allTeachersCompleted = state.teachers.every(t => t.completed);
    
    // Tab 1 (시설 시간표) 활성화/비활성화
    const tab1Btn = document.getElementById('btn-tab1');
    if (tab1Btn) {
        if (tab0Completed) {
            tab1Btn.disabled = false;
            tab1Btn.classList.remove('opacity-50', 'cursor-not-allowed');
            tab1Btn.title = '';
        } else {
            tab1Btn.disabled = true;
            tab1Btn.classList.add('opacity-50', 'cursor-not-allowed');
            tab1Btn.title = '0번 탭(기초 설정)을 완료해야 합니다';
        }
    }
    
    // Tab 1 완료 상태는 모든 시설이 완료되면 자동으로 완료됨
    if (tab0Completed && typeof checkAllFacilitiesCompleted === 'function') {
        const allFacilitiesCompleted = checkAllFacilitiesCompleted();
        if (allFacilitiesCompleted && !tab1Completed) {
            state.tabCompletion = state.tabCompletion || {};
            state.tabCompletion.tab1 = true;
            saveData({ tabCompletion: state.tabCompletion });
            tab1Completed = true;
        }
    }
    
    // Tab 2 (교과전담 교사별 시간표) 활성화/비활성화
    const tab2Btn = document.getElementById('btn-tab2');
    if (tab2Btn) {
        if (tab0Completed && tab1Completed) {
            tab2Btn.disabled = false;
            tab2Btn.classList.remove('opacity-50', 'cursor-not-allowed');
            tab2Btn.title = '';
        } else {
            tab2Btn.disabled = true;
            tab2Btn.classList.add('opacity-50', 'cursor-not-allowed');
            if (!tab0Completed) {
                tab2Btn.title = '0번 탭(기초 설정)을 완료해야 합니다';
            } else if (!tab1Completed) {
                tab2Btn.title = '1번 탭(시설 시간표)을 완료해야 합니다';
            }
        }
    }
    
    // Tab 3 (학급 시간표) 활성화/비활성화
    const tab3Btn = document.getElementById('btn-tab3');
    if (tab3Btn) {
        if (tab0Completed && tab1Completed && allTeachersCompleted) {
            tab3Btn.disabled = false;
            tab3Btn.classList.remove('opacity-50', 'cursor-not-allowed');
            tab3Btn.title = '';
        } else {
            tab3Btn.disabled = true;
            tab3Btn.classList.add('opacity-50', 'cursor-not-allowed');
            if (!tab0Completed) {
                tab3Btn.title = '0번 탭(기초 설정)을 완료해야 합니다';
            } else if (!tab1Completed) {
                tab3Btn.title = '1번 탭(시설 시간표)을 완료해야 합니다';
            } else {
                tab3Btn.title = '모든 전담 교사 시간표를 완료해야 합니다';
            }
        }
    }
    
    // 모든 학급 완료 확인
    const allClassKeys = [];
    Object.keys(state.config).forEach(gr => {
        for (let i = 1; i <= state.config[gr].classes; i++) {
            allClassKeys.push(`${gr}-${i}반`);
        }
    });
    const allClassesCompleted = allClassKeys.every(k => state.timetableCompletion[k]);
    const anyClassCompleted = allClassKeys.some(k => state.timetableCompletion[k]);
    
    // 최종 엑셀 생성 버튼 활성화/비활성화
    const finalBtn = document.getElementById('final-excel-btn');
    if (finalBtn) {
        if (anyClassCompleted) {
            finalBtn.disabled = false;
            finalBtn.classList.remove('disabled:bg-gray-300', 'disabled:cursor-not-allowed');
            finalBtn.classList.add('hover:bg-purple-700');
        } else {
            finalBtn.disabled = true;
            finalBtn.classList.add('disabled:bg-gray-300', 'disabled:cursor-not-allowed');
            finalBtn.classList.remove('hover:bg-purple-700');
        }
    }
    
    // 전체 전담 시간표 버튼 활성화/비활성화
    const allTeachersBtn = document.getElementById('all-teachers-excel-btn');
    if (allTeachersBtn) {
        if (allTeachersCompleted) {
            allTeachersBtn.disabled = false;
        } else {
            allTeachersBtn.disabled = true;
        }
    }
}

// 초기화
async function init() {
    try {
        await initFirebase();
    } catch (error) {
        alert('학교 계정을 확인할 수 없습니다. 네트워크 연결과 로그인 상태를 확인해 주세요.');
        location.replace('login.html');
    }
}

window.resetSchoolSchedule = async function() {
    const school = document.getElementById('school-name-display').textContent;
    if (prompt(school + '의 시간표를 초기화하려면 학교 이름을 입력하세요. 이 작업은 되돌릴 수 없습니다.') !== school) return;
    document.body.inert = true;
    try {
        await saveData(initialSchedule, true);
        location.reload();
    } catch {
        document.body.inert = false;
        alert('시간표를 초기화하지 못했습니다.');
    }
};

window.logout = async function() {
    if (!confirm('로그아웃하시겠습니까?')) return;
    try {
        await pendingSave;
    } catch {
        if (!confirm('저장하지 못한 변경 사항이 있습니다. 그래도 로그아웃할까요?')) return;
    }
    const { auth, signOut } = await import('./auth.js');
    await signOut(auth);
    location.replace('login.html');
};

document.addEventListener('DOMContentLoaded', init);

// 도움말 토글
window.toggleHelp = function(helpId) {
    const helpDiv = document.getElementById(helpId);
    const iconDiv = document.getElementById(helpId + '-icon');
    
    if (helpDiv && iconDiv) {
        if (helpDiv.classList.contains('hidden')) {
            helpDiv.classList.remove('hidden');
            iconDiv.classList.remove('fa-chevron-down');
            iconDiv.classList.add('fa-chevron-up');
        } else {
            helpDiv.classList.add('hidden');
            iconDiv.classList.remove('fa-chevron-up');
            iconDiv.classList.add('fa-chevron-down');
        }
    }
};

// Tab 0 완료 토글
window.toggleTab0Completion = function() {
    const checkbox = document.getElementById('tab0-completed-checkbox');
    if (!checkbox) return;
    
    state.tabCompletion = state.tabCompletion || {};
    state.tabCompletion.tab0 = checkbox.checked;
    
    // 저장
    saveData({ tabCompletion: state.tabCompletion });
    
    // 탭 활성화 상태 업데이트
    updateTabAccessibility();
    
    // 체크박스 스타일 업데이트
    const label = document.getElementById('tab0-completion-label');
    if (label) {
        if (checkbox.checked) {
            label.classList.remove('bg-green-50', 'border-green-300');
            label.classList.add('bg-green-100', 'border-green-500');
        } else {
            label.classList.remove('bg-green-100', 'border-green-500');
            label.classList.add('bg-green-50', 'border-green-300');
        }
    }
    
    if (typeof updateTab0CompletionUI === 'function') {
        updateTab0CompletionUI();
    }
    
    if (checkbox.checked) {
        showAlert('기초 설정이 완료되었습니다. 이제 "1. 시설 시간표" 탭을 사용할 수 있습니다.', 'success');
    }
};

// Tab 1 완료 토글 (수동으로는 변경 불가, 모든 시설 완료 시 자동 완료)
window.toggleTab1Completion = function() {
    // 모든 시설이 완료되어야만 수동 변경 가능 (하지만 일반적으로는 자동으로 완료됨)
    const checkbox = document.getElementById('tab1-completed-checkbox');
    if (!checkbox) return;
    
    // 모든 시설이 완료되었는지 확인
    if (typeof checkAllFacilitiesCompleted === 'function' && !checkAllFacilitiesCompleted()) {
        showAlert('모든 시설의 "완료" 체크박스를 선택해야 합니다.', 'warning');
        checkbox.checked = false;
        return;
    }
    
    state.tabCompletion = state.tabCompletion || {};
    state.tabCompletion.tab1 = checkbox.checked;
    
    // 저장
    saveData({ tabCompletion: state.tabCompletion });
    
    // 탭 활성화 상태 업데이트
    updateTabAccessibility();
    
    // 체크박스 스타일 업데이트
    const label = document.getElementById('tab1-completion-label');
    if (label) {
        if (checkbox.checked) {
            label.classList.remove('bg-green-50', 'border-green-300');
            label.classList.add('bg-green-100', 'border-green-500');
        } else {
            label.classList.remove('bg-green-100', 'border-green-500');
            label.classList.add('bg-green-50', 'border-green-300');
        }
    }
};

