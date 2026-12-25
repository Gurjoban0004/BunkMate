// Android downloads must identify an exact release in the project's distribution repository.
function validApk(version, url) {
    if (typeof version !== 'string' || !/^\d+\.\d+\.\d+$/.test(version) || typeof url !== 'string') return false;
    const base = 'https://github.com/Gurjoban0004/presence-releases/releases/download/v' + version + '/';
    return url.startsWith(base) && /^presence[-.\w]*\.apk$/i.test(url.slice(base.length));
}
module.exports = { validApk };
