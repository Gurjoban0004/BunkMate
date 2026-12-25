// Local emulator only. Never use a production project or credentials.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { initializeTestEnvironment, assertFails, assertSucceeds } = require('@firebase/rules-unit-testing');
const doc = (db,path) => db.doc(path);
const getDoc = ref => ref.get();
const setDoc = (ref,data) => ref.set(data);
const { initializeApp, deleteApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
process.env.ENCRYPTION_SECRET = require("node:crypto").randomBytes(32).toString("hex");
const { removeAccountData } = require('../api/_account-removal');

async function check() {
    const projectId = 'demo-presence';
    assert.match(process.env.FIRESTORE_EMULATOR_HOST || '', /^127\.0\.0\.1:\d+$/);
    const env = await initializeTestEnvironment({ projectId, firestore: { rules: fs.readFileSync('firestore.rules', 'utf8') } });
    const app = initializeApp({ projectId }, 'test-removal');
    const db = getFirestore(app);
    try {
        await env.clearFirestore();
        const owner = env.authenticatedContext('student', {auth_time: 100}).firestore();
        const other = env.authenticatedContext('other').firestore();
        const anon = env.unauthenticatedContext().firestore();
        const path = 'users/student/semesters/fall';
        await assertSucceeds(setDoc(doc(owner,path), {fixture:true}));
        await assertSucceeds(getDoc(doc(owner,path)));
        for (const client of [other, anon]) {
            await assertFails(getDoc(doc(client,path)));
            await assertFails(setDoc(doc(client,path),{fixture:false}));
        }
        for (const p of ['circles/a','circleProfiles/student','circleInvites/a','users/student/push/p','accountClosures/student','admin/activity/students/student']) {
            await assertFails(getDoc(doc(owner,p)));
            await assertFails(setDoc(doc(owner,p),{fixture:true}));
        }
        const ban = db.doc('admin/revokedUsers/items/student');
        await ban.set({revoked:true});
        await assertFails(getDoc(doc(owner,path)));
        await ban.delete();
        await db.doc('users/other').set({fixture:true});
        await db.doc('users/student/push/p').set({fixture:true});
        await removeAccountData(db,'student',200000);
        assert.equal((await db.doc(path).get()).exists,false);
        assert.equal((await db.doc('users/student/push/p').get()).exists,false);
        assert.equal((await db.doc('users/other').get()).exists,true);
        await assertFails(setDoc(doc(owner,path),{fixture:true}));
        const fresh = env.authenticatedContext('student',{auth_time:300}).firestore();
        await assertSucceeds(setDoc(doc(fresh,path),{fixture:true}));
        console.log('PASS: account isolation, revocation, server-only collections, scoped removal and reauthentication');
    } finally { await env.cleanup(); await deleteApp(app); }
}
check().catch(error => { console.error(error); process.exitCode=1; });
