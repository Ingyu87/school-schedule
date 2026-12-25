let scheduleRef;
let unsubscribeSchedule;
let scheduleReady = false;
let pendingSave = Promise.resolve();
let baseline;
let latestRemote;
let revision = -1;
let edits = [];
let syncTools;
let storeTools;
const writerId = crypto.randomUUID();
const initialSchedule = structuredClone(state);
let currentRoom;

async function initFirebase() {
    const { auth, db, assignedSchool, onAuthStateChanged } = await import('./auth.js?v=20261226');
    syncTools = await import('./collaboration.mjs');
    storeTools = await import('https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js');
    await auth.authStateReady();
    const user = auth.currentUser;
    const school = await assignedSchool(user);
    if (!school) {
        location.replace('login.html' + location.search);
        return;
    }
    onAuthStateChanged(auth, current => {
        if (current?.uid !== user.uid) {
            document.body.hidden = true;
            scheduleReady = false;
            unsubscribeSchedule?.();
            location.replace('login.html' + location.search);
        }
    });
    document.getElementById('school-name-display').textContent = school.name;
    document.title = school.name + ' 스마트 스케줄러';
    const alternate = document.getElementById('alternate-schedule');
    if (school.personalAvailable || school.linkedAvailable) {
        alternate.href = school.personalAvailable ? '?personal' : 'index.html';
        alternate.textContent = school.personalAvailable ? '별도로 만든 시간표' : '연결된 기존 시간표';
        alternate.hidden = false;
    }
    currentRoom = school;
    document.getElementById('share-room').hidden = !!school.guest;
    scheduleRef = school.ref;
    unsubscribeSchedule = storeTools.onSnapshot(scheduleRef, { includeMetadataChanges: true }, snapshot => {
        if (snapshot.metadata.fromCache) { if (scheduleReady) showSync('offline'); return; }
        if (snapshot.metadata.hasPendingWrites) return;
        const data = snapshot.data();
        if ((data?._revision || 0) < revision) return;
        revision = data?._revision || 0;
        const incoming = syncTools.unpack(data, initialSchedule);
        if (latestRemote && data?._writer !== writerId) recordRemoteCells(latestRemote, incoming);
        latestRemote = incoming;
        if (!edits.length && (!scheduleReady || document.getElementById('sync-indicator').dataset.status === 'offline'))
            showSync(data?._lastSaved ? 'saved' : 'ready', data?._lastSaved);
        refreshSharedState();
        document.body.style.visibility = '';
        if (!school.guest && new URLSearchParams(location.search).has('setup')) {
            history.replaceState(null, '', location.pathname);
            configureRoom();
        }
    }, () => {
        scheduleReady = false;
        document.body.hidden = true;
        alert('시간표를 열 수 없습니다. 담당자 계정으로 다시 로그인해 주세요.');
        location.replace('login.html' + location.search);
    });
}


function refreshSharedState() {
    let next = latestRemote;
    for (const edit of edits) next = edit.replace ? edit.after : syncTools.mergeEdit(edit.before, edit.after, next);
    if (scheduleReady && JSON.stringify(next) === JSON.stringify(baseline)) return;
    const field = document.activeElement;
    if (scheduleReady && field?.matches('main input:not([type=checkbox]), main textarea') && field.value !== field.defaultValue) {
        if (!field.dataset.syncOnBlur) {
            field.dataset.syncOnBlur = '1';
            field.addEventListener('blur', () => {
                delete field.dataset.syncOnBlur;
                setTimeout(refreshSharedState, 0);
            }, { once: true });
        }
        return;
    }
    state = structuredClone(next);
    state.teachers.forEach(migrateTeacherSchedule);
    initTimetables();
    baseline = structuredClone(state);
    scheduleReady = true;
    renderCurrentTab();
    const modal = document.getElementById('teacher-timetable-modal');
    if (modal) {
        const idx = state.teachers.findIndex(t => String(t.id) === modal.dataset.teacher);
        if (activeTab === 'tab2' && idx >= 0) toggleTeacherTimetable(idx);
        else modal.remove();
        paintRemoteCells();
    }
}

function saveData(changes, replace = false) {
    if (!scheduleReady) return Promise.reject(new Error('시간표를 아직 열지 못했습니다.'));
    const after = structuredClone(replace ? changes : { ...state, ...changes });
    if (!replace && JSON.stringify(baseline) === JSON.stringify(after)) return pendingSave;
    const edit = { before: baseline, after, replace };
    baseline = after;
    edits.push(edit);
    showSync('saving');
    const commit = async () => {
        let committed, committedRevision;
        try {
            const {checkAllowance}=await import('./auth.js?v=20261226');
            await checkAllowance();
            await storeTools.runTransaction(scheduleRef.firestore, async tx => {
                const snap = await tx.get(scheduleRef);
                const remote = syncTools.unpack(snap.data(), initialSchedule);
                if (!replace && currentStep(edit.before) !== currentStep(remote)) {
                    throw Error('공동 작업자가 단계를 변경했습니다. 현재 단계에서 다시 확인해 주세요.');
                }
                const layout = data => JSON.stringify([data.bellMode,
                    Array.from({length:6},(_,i)=>data.scheduleGroups[i+1+'학년']),
                    mealGroups.map(group=>bellPeriods.map(period=>data.scheduleTimes[group]?.[period]))]);
                if (!replace && layout(edit.before) !== layout(remote)) throw Error('다른 담당자가 시정표를 변경했습니다. 최신 시간표에서 다시 입력해 주세요.');
                if (layout(edit.before) !== layout(after) && (JSON.stringify(edit.before.facilities) !== JSON.stringify(remote.facilities) || JSON.stringify(edit.before.teachers) !== JSON.stringify(remote.teachers))) {
                    throw Error('시설 또는 전담 배정이 변경되었습니다. 최신 자료에서 시정표를 다시 적용해 주세요.');
                }
                if (!replace && JSON.stringify(edit.before) !== JSON.stringify(remote)) {
                    const slots = bellSlots(remote);
                    syncTools.checkConcurrentGrids(edit.before, after, remote,
                        (a,b) => a === b || (slots[a] && slots[b] && overlappingSlots(slots,a,b)));
                }
                committed = replace ? after : syncTools.mergeEdit(edit.before, after, remote);
                committedRevision = (snap.data()?._revision || 0) + 1;
                tx.set(scheduleRef, { ...syncTools.pack(committed), _revision: committedRevision, _writer: writerId });
            });
            if (committedRevision >= revision) {
                revision = committedRevision;
                latestRemote = committed;
            }
            if (edits.length === 1) showSync('saved', Date.now());
        } catch (error) {
            showSync('error');
            if (error.message?.includes('다시')) showAlert(error.message);
            throw error;
        } finally {
            edits = edits.filter(item => item !== edit);
            refreshSharedState();
        }
    };
    pendingSave = pendingSave.catch(() => {}).then(commit);
    pendingSave.catch(() => {});
    return pendingSave;
}

function configureRoom() {
    const form = document.getElementById('room-settings');
    form.reset();
    form.elements.school.value = currentRoom.name;
    document.getElementById('room-dialog').showModal();
}
document.getElementById('room-settings').addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector('button:not([type])');
    button.disabled = true;
    try {
        const { roomAction } = await import('./auth.js?v=20261226');
        await roomAction('configureSchoolRoom', { target: scheduleRef.parent.parent.path, name: form.elements.school.value, password: form.elements.password.value });
        form.reset();
        form.closest('dialog').close();
        alert('공동 접속을 설정했습니다. 참여자에게 학교명과 비밀번호를 전달해 주세요.');
    } catch (error) {
        alert(error.code === 'functions/already-exists' ? '사용 중인 학교명입니다. 구분할 이름을 덧붙여 주세요.' : '설정하지 못했습니다. 다시 시도해 주세요.');
    } finally { button.disabled = false; }
});
