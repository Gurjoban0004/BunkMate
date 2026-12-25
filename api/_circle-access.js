// A configured pilot always takes precedence over the public rollout switch.
// Losing eligibility must block both new requests and reads of a former member.
function eligible(uid) {
    const pilot = process.env.CIRCLES_PILOT_ROLLS;
    if (process.env.CIRCLES_ENABLED === 'false') return false;
    if (pilot === undefined) return process.env.CIRCLES_ENABLED === 'true';
    const ids = pilot.split(',').map(s => s.trim()).filter(Boolean);
    if (!ids.length || !ids.every(id => /^\d{6,16}$/.test(id))) return false;
    if (ids.includes(uid)) return true;
    const admins = (process.env.ADMIN_ROLL_NUMBERS || '').split(',').map(s => s.trim()).filter(Boolean);
    return admins.length === 1 && admins[0] === uid;
}
module.exports = { eligible };
