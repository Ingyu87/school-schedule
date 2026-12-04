let scheduleRef;
let unsubscribeSchedule;
let scheduleReady = false;
let pendingSave = Promise.resolve();
let latestWrite = 0;

async function initFirebase() {
    const { auth, db, assignedSchool, onAuthStateChanged } = await import('./auth.js');
    const { onSnapshot } = await import('https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js');
    await auth.authStateReady();
    const user = auth.currentUser;
    const school = await assignedSchool(user);
    if (!school) {
        location.replace('login.html');
        return;
    }
    onAuthStateChanged(auth, current => {
        if (current?.uid !== user.uid) {
            document.body.hidden = true;
            scheduleReady = false;
            unsubscribeSchedule?.();
            location.replace('login.html');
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
    scheduleRef = school.ref;
    unsubscribeSchedule = onSnapshot(scheduleRef, { includeMetadataChanges: true }, snapshot => {
        if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return;
        const data = snapshot.data();
        if (data && latestWrite && data._lastSaved === latestWrite && scheduleReady) return;
        if (data) {
            if(data.config) state.config = data.config;
            if(data.dailyCounts) state.dailyCounts = data.dailyCounts;
            if(data.targetJeondam) state.targetJeondam = data.targetJeondam;
            if(data.targetBogun) state.targetBogun = data.targetBogun;
            if(data.facilities) {
                state.facilities = {};
                const facList = data.facilityList || state.facilityList || ['gym', 'lib'];
                facList.forEach(facId => {
                    if (data.facilities[facId]) {
                        try {
                            state.facilities[facId] = typeof data.facilities[facId] === 'string'
                                ? JSON.parse(data.facilities[facId])
                                : data.facilities[facId];
                        } catch(e) {
                            state.facilities[facId] = grid(7, 5);
                        }
                    } else {
                        state.facilities[facId] = grid(7, 5);
                    }
                    // 7행 미만이면 보충
                    if (state.facilities[facId] && state.facilities[facId].length < 7) {
                        while (state.facilities[facId].length < 7) {
                            state.facilities[facId].push(Array(5).fill(''));
                        }
                    }
                });
            }
            if(data.allocations) state.allocations = data.allocations;
            if(data.specialSupport) state.specialSupport = data.specialSupport;
            if(data.teachers) {
                state.teachers = data.teachers.map(t => {
                    const teacher = {
                        ...t,
                        assignments: t.assignments || [],
                        schedule: typeof t.schedule === 'string' ? JSON.parse(t.schedule) : (t.schedule || grid(7,5))
                    };
                    migrateTeacherSchedule(teacher);
                    return teacher;
                });
            }
            if(data.timetables) {
                state.timetables = {};
                Object.keys(data.timetables).forEach(k => {
                    try {
                        state.timetables[k] = typeof data.timetables[k] === 'string'
                            ? JSON.parse(data.timetables[k])
                            : (data.timetables[k] || grid(6,5));
                    } catch(e) { state.timetables[k] = grid(6,5); }
                });
            }
            if(data.curriculum) state.curriculum = data.curriculum;
            if(data.teacherConfig) state.teacherConfig = data.teacherConfig;
            if(data.scheduleTimes) state.scheduleTimes = data.scheduleTimes;
            if(data.scheduleGroups) state.scheduleGroups = data.scheduleGroups;
            if(data.facilityNames) state.facilityNames = data.facilityNames;
            if(data.facilityList) state.facilityList = data.facilityList;
            if(data.facilitySubject) state.facilitySubject = data.facilitySubject;
            else if(!state.facilitySubject) state.facilitySubject = { gym: '체육', lib: '국어' };
            if(data.facilityCompletion) state.facilityCompletion = data.facilityCompletion;
            if(data.tabCompletion) state.tabCompletion = data.tabCompletion;
            if(data.timetableCompletion) state.timetableCompletion = data.timetableCompletion;
        }
        scheduleReady = true;
        initTimetables();
        renderCurrentTab();

        document.body.style.visibility = '';
    }, () => {
        scheduleReady = false;
        document.body.hidden = true;
        alert('시간표를 열 수 없습니다. 담당자 계정으로 다시 로그인해 주세요.');
        location.replace('login.html');
    });
}

const initialSchedule = structuredClone(state);

function saveData(changes, replace = false) {
    if (!scheduleReady) return Promise.reject(new Error('시간표를 아직 열지 못했습니다.'));
    const payload = { ...(replace ? {} : state), ...changes, _lastSaved: Math.max(Date.now(), latestWrite + 1) };
    latestWrite = payload._lastSaved;
    if (payload.facilities) {
        const serializedFacilities = {};
        Object.keys(payload.facilities).forEach(facId => {
            serializedFacilities[facId] = JSON.stringify(payload.facilities[facId] || []);
        });
        payload.facilities = serializedFacilities;
    }
    if (payload.timetables) {
        const serialized = {};
        Object.keys(payload.timetables).forEach(k => {
            serialized[k] = JSON.stringify(payload.timetables[k]);
        });
        payload.timetables = serialized;
    }
    if (payload.teachers) {
        payload.teachers = payload.teachers.map(t => ({
            ...t,
            schedule: JSON.stringify(t.schedule || grid(7,5))
        }));
    }

    showSync('saving');
    const write = async () => {
        const { setDoc } = await import('https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js');
        await setDoc(scheduleRef, payload, { merge: !replace });
        if (latestWrite === payload._lastSaved) showSync('saved', payload._lastSaved);
    };
    pendingSave = pendingSave.catch(() => {}).then(write);
    pendingSave.catch(() => showSync('error'));
    return pendingSave;
}
