import test from 'node:test';import assert from 'node:assert/strict';import {releaseUrl,APP_RELEASE} from './app-update.mjs';
test('latest static release replaces stale address without repeated reload or losing other query fields',()=>{
 const url='https://example.test/live.html?store=HS#details';
 assert.equal(releaseUrl(url,APP_RELEASE),'');
 assert.equal(releaseUrl(url,'20261230-r1'),'https://example.test/live.html?store=HS&v=20261230-r1#details');
 assert.equal(releaseUrl('https://example.test/live.html?v=20261230-r1','20261230-r1'),'');
 assert.equal(releaseUrl(url,'https://bad.example'),'');
});
