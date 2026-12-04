import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js';
import { getFirestore, doc, getDocFromServer } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js';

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
    return assignment.data()?.school || null;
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
            await signOut(auth);
            status.textContent = '학교 담당자로 등록된 계정을 선택해 주세요.';
        } catch (error) {
            status.textContent = error.code === 'auth/popup-closed-by-user'
                ? '로그인을 취소했습니다.'
                : '로그인할 수 없습니다. 팝업 허용 여부와 Google 로그인 설정을 확인해 주세요.';
        } finally {
            loginButton.disabled = false;
        }
    });
}
