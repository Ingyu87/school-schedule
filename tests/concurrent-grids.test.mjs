import test from 'node:test';
import assert from 'node:assert/strict';
import { checkConcurrentGrids } from '../js/collaboration.mjs';

const base = { facilities:{gym:[['','']],lib:[['','']]}, timetables:{A:[['','']]} };
const compare = (ours,theirs) => checkConcurrentGrids(base,ours,theirs,(a,b)=>a===b);
test('simultaneous edits preserve independent cells and reject conflicting bookings',()=>{
    const ours=structuredClone(base), theirs=structuredClone(base);
    ours.facilities.gym[0][0]='3-1';
    theirs.facilities.lib[0][1]='3-1';
    assert.doesNotThrow(()=>compare(ours,theirs));
    theirs.facilities.lib[0][0]='3-1';
    assert.throws(()=>compare(ours,theirs),/같은 시간/);
});
test('class completion and simultaneous changes to a cell require review',()=>{
    const ours=structuredClone(base), theirs=structuredClone(base);
    ours.timetables.A[0][0]='국어';
    theirs.timetables.A[0][0]='수학';
    assert.throws(()=>compare(ours,theirs),/같은 칸/);
    theirs.timetables.A[0][0]='';
    theirs.timetableCompletion={A:true};
    assert.throws(()=>compare(ours,theirs),/완료/);
    assert.throws(()=>compare(theirs,ours),/완료/);
});
