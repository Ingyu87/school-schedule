import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, collection, getDocs, getDoc, setDoc, deleteDoc } from 'firebase/firestore';

test('school staff permissions', async t => {
    const env = await initializeTestEnvironment({
        projectId: 'demo-schedule',
        firestore: { rules: await readFile(new URL('../firestore.rules', import.meta.url), 'utf8') }
    });
    try {
        await env.clearFirestore();
        await env.withSecurityRulesDisabled(async ctx => {
            for (const [id, school] of [['alice', 'A'], ['bob', 'B']]) {
                await setDoc(doc(ctx.firestore(), 'schoolStaff', id + '@example.com'), { school });
            }
        });
        function staff(id, provider = 'google.com', verified = true) {
            return env.authenticatedContext(id, {
                email: id + '@example.com', email_verified: verified,
                firebase: { sign_in_provider: provider }
            }).firestore();
        }
        const alice = staff('alice');
        const schedule = (db, school) => doc(db, 'schools', school, 'data', 'schedule');
        const a = schedule(alice, 'A');
        const allowed = [
            ['read own assignment', () => getDoc(doc(alice, 'schoolStaff/alice@example.com'))],
            ['create own schedule', () => setDoc(a, { sample: 1 })],
            ['update own schedule', () => setDoc(a, { sample: 2 })],
            ['read own schedule', () => getDoc(a)],
            ['second school can save', () => setDoc(schedule(staff('bob'), 'B'), { sample: 3 })]
        ];
        for (const [name, run] of allowed) await t.test(name, () => assertSucceeds(run()));
        const personal = doc(alice, 'workspaces/alice');
        const ownSchedule = doc(personal, 'data/schedule');
        const bob = staff('bob');
        await t.test('owner creates an independent workspace with an existing school name', () => assertSucceeds(setDoc(personal, { school: 'B' })));
        await t.test('owner saves personal schedule', () => assertSucceeds(setDoc(ownSchedule, { sample: 9 })));
        await t.test('owner reads personal schedule', () => assertSucceeds(getDoc(ownSchedule)));
        const denied = [
            ['other workspace read', () => getDoc(doc(bob, ownSchedule.path))],
            ['other workspace write', () => setDoc(doc(bob, ownSchedule.path), { sample: 6 })],
            ['create workspace for another account', () => setDoc(doc(alice, 'workspaces/someone'), { school: 'B' })],
            ['anonymous create workspace', () => setDoc(doc(staff('new', 'anonymous'), 'workspaces/new'), { school: 'A' })],
            ['list workspaces', () => getDocs(collection(alice, 'workspaces'))],
            ['read other school', () => getDoc(schedule(alice, 'B'))],
            ['write other school', () => setDoc(schedule(alice, 'B'), { sample: 4 })],
            ['delete own schedule', () => deleteDoc(a)],
            ['read other assignment', () => getDoc(doc(alice, 'schoolStaff/bob@example.com'))],
            ['change assignment', () => setDoc(doc(alice, 'schoolStaff/alice@example.com'), { school: 'B' })],
            ['self-register', () => setDoc(doc(staff('new'), 'schoolStaff/new@example.com'), { school: 'A' })],
            ['list assignments', () => getDocs(collection(alice, 'schoolStaff'))],
            ['list schools', () => getDocs(collection(alice, 'schools'))],
            ['read old passwords', () => getDoc(doc(alice, 'schools/A'))],
            ['read legacy schedule', () => getDoc(doc(alice, 'artifacts/app/public/data/schedules/old'))]
        ];
        for (const [name, db] of [
            ['unassigned', staff('new')], ['anonymous', staff('alice', 'anonymous')],
            ['signed out', env.unauthenticatedContext().firestore()],
            ['unverified', staff('alice', 'google.com', false)], ['password', staff('alice', 'password')]
        ]) {
            denied.push([name + ' read', () => getDoc(schedule(db, 'A'))],
                        [name + ' write', () => setDoc(schedule(db, 'A'), { sample: 5 })]);
        }
        for (const [name, run] of denied) await t.test(name, () => assertFails(run()));
    } finally {
        await env.cleanup();
    }
});
