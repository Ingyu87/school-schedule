import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signInAnonymously, signOut, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js';
import { getFirestore, doc, getDocFromServer, runTransaction } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js';

const firebaseConfig = {
    apiKey: "AIzaSyATebSC3BCAlTVUO_ybyg1OoIdqgBlxFBc",
    authDomain: "school-schedule-d16bc.firebaseapp.com",
    projectId: "school-schedule-d16bc",
    storageBucket: "school-schedule-d16bc.firebasestorage.app",
    messagingSenderId: "173998479308",
    appId: "1:173998479308:web:b1ea6a69c743d838a5ef69",
    measurementId: "G-NPPXKJCGGB"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export { signOut, onAuthStateChanged };

export async function checkAllowance() {
    const r=await fetch('/api/class-budget',{method:'POST',credentials:'same-origin',signal:AbortSignal.timeout(8500)});
    if(r.status!==204)throw new Error('지금은 시간표를 동기화할 수 없습니다. 잠시 후 다시 시도해 주세요.');
}
export async function assignedSchool(user) {
    if (user) await checkAllowance();
    if (user?.isAnonymous) {
        const session = (await getDocFromServer(doc(db, 'roomSessions', user.uid))).data();
        if (!session || session.expires.toMillis() <= Date.now()) return null;
        return { name: session.name, ref: doc(db, session.target, 'data', 'schedule'), guest: true };
    }
    if (!user?.emailVerified) return null;
    const token = await user.getIdTokenResult();
    if (token.signInProvider !== 'google.com') return null;
    const assignment = await getDocFromServer(doc(db, 'schoolStaff', user.email));
    const linked = assignment.data()?.school;
    const personalRef = doc(db, 'workspaces', user.uid);
    const personal = await getDocFromServer(personalRef);
    const personalName = personal.data()?.school;
    if (linked && !(personalName && location.search === '?personal')) {
        return { name: linked, ref: doc(db, 'schools', linked, 'data', 'schedule'), personalAvailable: !!personalName };
    }
    if (personalName) return { name: personalName, ref: doc(personalRef, 'data', 'schedule'), linkedAvailable: !!linked };
    return null;
}

const loginButton = document.getElementById('google-login');
if (loginButton) {
    document.getElementById('browser-guide').hidden = !/KAKAOTALK/i.test(navigator.userAgent);
    if (new URLSearchParams(location.search).has('setup')) {
        document.getElementById('join-room').hidden = true;
        loginButton.textContent = 'Google 로그인 후 공동 비밀번호 설정';
    }
    loginButton.addEventListener('click', async () => {
        loginButton.disabled = true;
        const status = document.getElementById('login-status');
        status.textContent = '';
        try {
            const provider = new GoogleAuthProvider();
            provider.setCustomParameters({ prompt: 'select_account' });
            const { user } = await signInWithPopup(auth, provider);
            if (await assignedSchool(user)) {
                location.replace('index.html' + location.search);
                return;
            }
            document.getElementById('owner-entry').hidden = true;
            document.getElementById('join-room').hidden = true;
            document.getElementById('new-workspace').hidden = false;
            document.getElementById('workspace-name').focus();
            status.textContent = user.email + ' 계정으로 로그인했습니다.';
        } catch (error) {
            status.textContent = error.code === 'auth/popup-closed-by-user'
                ? '로그인을 취소했습니다.'
                : '로그인할 수 없습니다. 팝업 허용 여부와 Google 로그인 설정을 확인해 주세요.';
        } finally {
            loginButton.disabled = false;
        }
    });
}

document.getElementById('new-workspace')?.addEventListener('submit', async event => {
    event.preventDefault();
    const user = auth.currentUser;
    const name = document.getElementById('workspace-name').value.trim();
    if (!name || !user) return;
    const ref = doc(db, 'workspaces', user.uid);
    try {
        await checkAllowance();
        await runTransaction(db, async tx => {
            if (!(await tx.get(ref)).exists()) tx.set(ref, { school: name });
        });
        location.replace('index.html?setup=1');
    } catch {
        document.getElementById('login-status').textContent = '새 시간표를 만들지 못했습니다. 다시 시도해 주세요.';
    }
});

export async function roomAction(action, data) {
    const { getFunctions, httpsCallable } = await import('https://www.gstatic.com/firebasejs/11.6.1/firebase-functions.js');
    await checkAllowance();
    return httpsCallable(getFunctions(app, 'asia-northeast3'), action)(data);
}
document.getElementById('join-room')?.addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector('button');
    button.disabled = true;
    try {
        if (auth.currentUser && !auth.currentUser.isAnonymous) await signOut(auth);
        await signInAnonymously(auth);
        await roomAction('joinSchoolRoom', { name: form.elements.school.value, password: form.elements.password.value });
        form.reset();
        location.replace('index.html');
    } catch (error) {
        document.getElementById('login-status').textContent = error.code === 'functions/resource-exhausted'
            ? '시도 횟수를 초과했습니다. 10분 뒤 다시 시도해 주세요.' : '학교명과 공동 비밀번호를 확인해 주세요. 공동 비밀번호를 아직 정하지 않았다면 담당자가 먼저 설정해야 합니다.';
    } finally { button.disabled = false; }
});
