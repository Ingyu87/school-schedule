import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js';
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

export async function assignedSchool(user) {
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
    loginButton.addEventListener('click', async () => {
        loginButton.disabled = true;
        const status = document.getElementById('login-status');
        status.textContent = '';
        try {
            const provider = new GoogleAuthProvider();
            provider.setCustomParameters({ prompt: 'select_account' });
            const { user } = await signInWithPopup(auth, provider);
            if (await assignedSchool(user)) {
                location.replace('index.html');
                return;
            }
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
        await runTransaction(db, async tx => {
            if (!(await tx.get(ref)).exists()) tx.set(ref, { school: name });
        });
        location.replace('index.html');
    } catch {
        document.getElementById('login-status').textContent = '새 시간표를 만들지 못했습니다. 다시 시도해 주세요.';
    }
});
