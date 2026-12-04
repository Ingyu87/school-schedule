// Apply only the differences between two local revisions to the latest shared state.
export function mergeEdit(before, after, remote) {
    if (JSON.stringify(before) === JSON.stringify(after)) return remote;
    if (Array.isArray(after) && Array.isArray(before) && Array.isArray(remote)) {
        if ([...before, ...after, ...remote].every(item => item && typeof item === 'object' && 'id' in item)) {
            const old = new Map(before.map(item => [item.id, item]));
            const next = new Map(after.map(item => [item.id, item]));
            const result = remote.filter(item => !old.has(item.id) || next.has(item.id))
                .map(item => next.has(item.id) ? mergeEdit(old.get(item.id), next.get(item.id), item) : item);
            for (const item of after) {
                if (!old.has(item.id) && !result.some(other => other.id === item.id)) result.push(item);
            }
            return result;
        }
        if (before.length !== after.length) return after;
        return remote.map((value, index) => index < after.length ? mergeEdit(before[index], after[index], value) : value);
    }
    if (after && typeof after === 'object' && !Array.isArray(after)
        && before && typeof before === 'object' && !Array.isArray(before)) {
        const result = { ...remote };
        for (const key of Object.keys(before)) if (!Object.hasOwn(after, key)) delete result[key];
        for (const key of Object.keys(after)) {
            if (!Object.hasOwn(before, key) || JSON.stringify(before[key]) !== JSON.stringify(after[key]))
                result[key] = mergeEdit(before[key], after[key], remote?.[key]);
        }
        return result;
    }
    return after;
}

export function unpack(raw, defaults) {
    const data = { ...structuredClone(defaults), ...raw };
    delete data._lastSaved;
    delete data._revision;
    delete data._writer;
    for (const field of ['facilities', 'timetables']) {
        data[field] = Object.fromEntries(Object.entries(data[field]).map(([key, value]) =>
            [key, typeof value === 'string' ? JSON.parse(value) : value]));
    }
    data.teachers = data.teachers.map(t => ({ ...t, schedule: typeof t.schedule === 'string' ? JSON.parse(t.schedule) : t.schedule }));
    return data;
}

export function pack(data) {
    const result = { ...data, _lastSaved: Date.now() };
    for (const field of ['facilities', 'timetables'])
        result[field] = Object.fromEntries(Object.entries(data[field]).map(([key, value]) => [key, JSON.stringify(value)]));
    result.teachers = data.teachers.map(t => ({ ...t, schedule: JSON.stringify(t.schedule) }));
    return result;
}
function editGrids(data) {
    const grids = new Map();
    for (const [key, cells] of Object.entries(data.timetables || {}))
        grids.set('class:' + key, {cells, completed:data.timetableCompletion?.[key]});
    for (const [id, cells] of Object.entries(data.facilities || {}))
        grids.set('facility:' + id, {cells, completed:data.facilityCompletion?.[id]});
    for (const teacher of data.teachers || [])
        grids.set('teacher:' + teacher.id, {cells:teacher.schedule, completed:teacher.completed});
    return grids;
}

// Called inside the Firestore transaction, including on transaction retries.
export function checkConcurrentGrids(before, after, remote, overlaps) {
    const original = editGrids(before), latest = editGrids(remote);
    const ourBookings = [], theirBookings = [];
    for (const [key, local] of editGrids(after)) {
        const old = original.get(key), other = latest.get(key);
        if (!old || !other) continue;
        const changedHere = JSON.stringify(old.cells) !== JSON.stringify(local.cells);
        const changedThere = JSON.stringify(old.cells) !== JSON.stringify(other.cells);
        if ((changedHere && other.completed && !old.completed) ||
            (changedThere && local.completed && !old.completed))
            throw Error('완료 상태와 시간표가 동시에 변경되었습니다. 최신 시간표를 확인하고 다시 입력해 주세요.');
        if (!changedHere && !changedThere) continue;
        for (let row = 0; row < old.cells.length; row++) {
            for (let day = 0; day < 5; day++) {
                const value = old.cells[row]?.[day] || '';
                const ours = local.cells[row]?.[day] || '', theirs = other.cells[row]?.[day] || '';
                if (ours !== value && theirs !== value && ours !== theirs)
                    throw Error('같은 칸을 다른 선생님이 수정했습니다. ' + '월화수목금'[day] + '요일 시간표를 확인하고 다시 입력해 주세요.');
                if (key.startsWith('class:')) continue;
                for (const [cell, bookings] of [[ours, ourBookings], [theirs, theirBookings]]) {
                    if (cell && cell !== value)
                        bookings.push({key,row,day,classes:cell.split('/').map(x=>x.trim().split('(')[0])});
                }
            }
        }
    }
    for (const a of ourBookings) for (const b of theirBookings) {
        if (a.day !== b.day || (a.key === b.key && a.row === b.row) || !overlaps(a.row,b.row)) continue;
        if (a.key === b.key || a.classes.some(c=>b.classes.includes(c)))
            throw Error('다른 선생님이 같은 시간에 배정했습니다. 최신 배정을 확인하고 다시 입력해 주세요.');
    }
}
