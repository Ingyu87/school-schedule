import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const script = (await Promise.all(['bells','state'].map(name=>readFile(new URL('../js/'+name+'.js',import.meta.url),'utf8')))).join('\n');
const ctx=vm.createContext({structuredClone});
vm.runInContext(script,ctx);
const run=expr=>vm.runInContext(expr,ctx);
test('legacy fourth period keeps its stored indices',()=>{
    assert.equal(run('slotFor(3,1)'),4);
    assert.equal(run('slotFor(3,6)'),3);
});
test('three sittings retain class allocations in their new rows',()=>{
    const result=run(`(()=>{
        const before=bellSlots(), config=structuredClone(state);
        config.bellMode=3;
        config.scheduleGroups['6학년']='third';
        config.scheduleTimes.third={...config.scheduleTimes.upper,'4교시':'12:55 ~ 13:35'};
        const after=bellSlots(config),old=grid(7,5);
        old[3][0]='6-1(영어)';old[4][1]='2-3';
        const mapped=shiftGrid(old,before,after);
        return [after.length,mapped[slotFor(3,6,after)][0],mapped[slotFor(3,2,after)][1]];
    })()`);
    assert.deepEqual(Array.from(result),[8,'6-1(영어)','2-3']);
});
test('merging occupied rows refuses to overwrite either assignment',()=>{
    assert.throws(()=>run(`(()=>{
        const before=bellSlots(), config=structuredClone(state);
        config.bellMode=1;Object.keys(config.scheduleGroups).forEach(k=>config.scheduleGroups[k]='lower');
        const old=grid(7,5);old[3][0]='6-1';old[4][0]='2-1';
        shiftGrid(old,before,bellSlots(config));
    })()`),/겹칩니다/);
});
