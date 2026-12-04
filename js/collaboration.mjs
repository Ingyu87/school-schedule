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
