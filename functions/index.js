const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore, Timestamp } = require('firebase-admin/firestore');
const { randomBytes, scrypt, timingSafeEqual, createHash } = require('node:crypto');
const derive = require('node:util').promisify(scrypt);
initializeApp();
const db = getFirestore();
const digest = text => createHash('sha256').update(text).digest('hex');
const options = { region: 'asia-northeast3', maxInstances: 5, concurrency: 8 };
function credentials(data) {
    const name = typeof data?.name === 'string' ? data.name.normalize('NFC').trim() : '';
    const password = data?.password;
    if (!name || name.length > 80 || name.includes('/') || typeof password !== 'string' || !password.length || password.length > 128)
        throw new HttpsError('invalid-argument', '학교명과 비밀번호를 확인해 주세요.');
    return { name, password, room: db.collection('sharedRooms').doc(digest(name)) };
}
exports.configureSchoolRoom = onCall(options, async request => {
    const { auth, data } = request;
    if (auth?.token.firebase.sign_in_provider !== 'google.com' || !auth.token.email_verified)
        throw new HttpsError('permission-denied', '담당자 로그인이 필요합니다.');
    const { name, password, room } = credentials(data);
    const target = data.target;
    if (password.length < 10 || typeof target !== 'string' || !/^(schools|workspaces)\/[^/]+$/.test(target))
        throw new HttpsError('invalid-argument', '비밀번호는 10자 이상 입력해 주세요.');
    const salt = randomBytes(16).toString('hex');
    const hash = (await derive(password, salt, 32)).toString('hex');
    await db.runTransaction(async tx => {
        const legacy = target.startsWith('schools/');
        const ownerRef = legacy ? db.collection('schoolStaff').doc(auth.token.email) : db.doc('workspaces/'+auth.uid);
        const owner = await tx.get(ownerRef);
        if (!owner.exists || (legacy ? target !== 'schools/'+owner.get('school') : target !== ownerRef.path))
            throw new HttpsError('permission-denied', '이 시간표의 담당자만 설정할 수 있습니다.');
        const reserved = db.collection('schools').doc(name);
        const [saved, oldSchool, oldSchedule] = await tx.getAll(room, reserved, reserved.collection('data').doc('schedule'));
        if ((saved.exists && saved.get('target') !== target) ||
            ((oldSchool.exists || oldSchedule.exists) && reserved.path !== target))
            throw new HttpsError('already-exists', '사용 중인 학교명입니다. 구분할 이름을 덧붙여 주세요.');
        const binding = db.collection('roomBindings').doc(digest(target));
        const previous = await tx.get(binding);
        if (previous.exists && previous.get('room') !== room.id) tx.delete(db.collection('sharedRooms').doc(previous.get('room')));
        tx.set(binding, { room: room.id });
        tx.set(room, { name, target, salt, hash, version: randomBytes(16).toString('hex') });
    });
    return { name };
});
exports.joinSchoolRoom = onCall(options, async request => {
    if (request.auth?.token.firebase.sign_in_provider !== 'anonymous')
        throw new HttpsError('unauthenticated', '공동 접속을 다시 시도해 주세요.');
    const { name, password, room } = credentials(request.data);
    const bucket = db.collection('roomAttempts').doc(digest(room.id+'|'+request.rawRequest.ip));
    await db.runTransaction(async tx => {
        const snap = await tx.get(bucket);
        const now = Date.now();
        const hits = (snap.get('hits') || []).filter(t => t > now - 600000);
        if (hits.length >= 20) throw new HttpsError('resource-exhausted', '잠시 뒤 다시 시도해 주세요.');
        tx.set(bucket, { hits: [...hits, now] });
    });
    const saved = await room.get();
    const hash = await derive(password, saved.get('salt') || 'unavailable', 32);
    if (!saved.exists || !timingSafeEqual(hash, Buffer.from(saved.get('hash'), 'hex')))
        throw new HttpsError('permission-denied', '학교명 또는 비밀번호를 확인해 주세요.');
    await db.collection('roomSessions').doc(request.auth.uid).set({
        name, room: room.id, target: saved.get('target'), version: saved.get('version'),
        expires: Timestamp.fromMillis(Date.now()+12*3600000)
    });
    return { name };
});
