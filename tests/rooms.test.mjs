import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { initializeTestEnvironment, assertFails } from '@firebase/rules-unit-testing';
import { doc, setDoc, getDocFromServer, runTransaction, onSnapshot, updateDoc } from 'firebase/firestore';
import { mergeEdit, pack, unpack } from '../js/collaboration.mjs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

test('password admission, concurrent edits, rotation and isolation', async () => {
    if (!process.env.FIRESTORE_EMULATOR_HOST?.startsWith('127.0.0.1:')) throw Error('local emulator required');
    const projectId = 'demo-rooms';
    process.env.GCLOUD_PROJECT = projectId;
    const api = require('../functions/index.js');
    const env = await initializeTestEnvironment({projectId, firestore:{rules:await readFile(new URL('../firestore.rules',import.meta.url),'utf8')}});
    const call = (uid, provider, data) => ({auth:{uid,token:{email:'owner@example.com',email_verified:true,firebase:{sign_in_provider:provider}}},data,rawRequest:{ip:'127.0.0.1'}});
    const params = {name:'가상학교',password:'1234',target:'workspaces/owner'};
    const login = (uid, password=params.password) => api.joinSchoolRoom.run(call(uid,'anonymous',{...params,password}));
    const configure = (uid, password) => api.configureSchoolRoom.run(call(uid,'google.com',{...params,password}));
    const room = uid => doc(env.authenticatedContext(uid,{firebase:{sign_in_provider:'anonymous'}}).firestore(),'workspaces/owner/data/schedule');
    const defaults = { facilities:{},teachers:[],timetables:{A:[['','']]} };
    try {
        await env.clearFirestore();
        await env.withSecurityRulesDisabled(async c=>{await setDoc(doc(c.firestore(),'workspaces/owner'),{school:params.name});});
        await assert.rejects(configure('stranger',params.password));
        await assert.rejects(configure('owner','123'));
        await configure('owner',params.password);
        await assert.rejects(login('stranger','wrong-password'));
        await assertFails(getDocFromServer(room('stranger')));
        await Promise.all([login('first'),login('second')]);
        const a=room('first'), b=room('second');
        await setDoc(a,pack(defaults));
        const edit = (ref,col,value) => runTransaction(ref.firestore,async tx=>{
            const remote=unpack((await tx.get(ref)).data(),defaults);
            const local=structuredClone(defaults);
            local.timetables.A[0][col]=value;
            tx.set(ref,pack(mergeEdit(defaults,local,remote)));
        });
        const observed = new Promise((resolve,reject)=>{
            const timer=setTimeout(()=>{stop();reject(Error('listener timed out'));},15000);
            const stop=onSnapshot(b,s=>{
                if(s.exists() && !s.metadata.hasPendingWrites && JSON.stringify(unpack(s.data(),defaults).timetables.A)==='[["국어","수학"]]'){
                    clearTimeout(timer);stop();resolve();
                }
            },reject);
        });
        await Promise.all([edit(a,0,'국어'),edit(b,1,'수학'),observed]);
        for(const ref of [a,b]) assert.deepEqual(unpack((await getDocFromServer(ref)).data(),defaults).timetables.A,[['국어','수학']]);
        await assertFails(updateDoc(doc(a.firestore,'roomSessions/first'),{target:'schools/other'}));
        await configure('owner','replacement-password');
        await assertFails(getDocFromServer(a));
        await assert.rejects(login('first'));
        await login('first','replacement-password');
        assert.ok((await getDocFromServer(a)).exists());
    } finally { await env.cleanup(); }
});
